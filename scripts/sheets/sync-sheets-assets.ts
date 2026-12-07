import path from 'node:path';
import { readFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { getReviewedAssets, isSheetExcludedCategory, SHEET_EXCLUDED_CATEGORIES } from '../../packages/data/src/assetIdentity';
import type { SheetPlacementInfo } from '../../packages/data/src/syncStudioTypes';
import { runImageJobs, sha256, type CachedImage } from '../assets/cache';
import { jsonBytes, readJson, readOptional, replaceFiles, SHEET_LIBRARY, workspacePath } from '../assets/files';
import { ASSET_METADATA_FILE, readAssetOverrides, validateSheetSource } from '../assets/overrides';
import { ROOT } from '../cli/runtime';
import { extractSheetPlacementsFromXlsx, type SheetAnchor } from './xlsx';

const CHARACTER_TYPE_HEADERS = [
  ['A1', '컴뱃'], ['A176', '블래스트'], ['A343', '스피드'], ['A486', '유니버셜'],
] as const;
const FIRST_ITEM_ROW = 617;
const ITEM_GROUPS = [
  [618, 'epic-quests', '에픽'], [620, 'comic-cards', '카드'], [622, 'ctp', 'CTP'], [624, 'odins-blessings', '우루 · 오딘의 축복'],
  [626, 'materials', '재료'], [628, 'items', '아이템'], [630, 'attributes', '특성'], [636, 'emblems', '엠블럼'],
  [641, 'team-ups', '팀업'],
] as const;
const CATEGORIES: Record<string, string> = {
  'character-types': '캐릭터 타입',
  'tier-growth': '티어 및 성장',
  other: '기타',
  ...Object.fromEntries(ITEM_GROUPS.map(([, key, label]) => [key, label])),
};

export type SheetImage = {
  path: string;
  sha256: string;
  bytes: number;
  width: number;
  height: number;
  format: string;
  matchesExistingMffSource: string[];
  placements: SheetPlacementInfo[];
};

export type SheetAssetManifest = {
  source: { url: string; tab: string; gid: number };
  counts: { images: number; cells: number; byteMatchesInMff: number; bytes: number; formats: Record<string, number> };
  categories: Record<string, { name: string; images: number }>;
  images: SheetImage[];
  syncedAt?: string;
};

type SyncOptions = { offline: boolean; spreadsheetId?: string; gid?: number };
type ItemGroup = readonly [row: number, category: string, label: string];

function classify(anchor: SheetAnchor, typeLabel: string | undefined, groups: ItemGroup[], cellUrl: string): SheetPlacementInfo | undefined {
  const { cell, row } = anchor;
  const base = { cell, url: cellUrl + cell };
  if (typeLabel) {
    return { ...base, category: 'character-types', label: typeLabel };
  }
  if (row < FIRST_ITEM_ROW) return undefined;
  const [, category, section] = groups.find(([first]) => first <= row) ?? [FIRST_ITEM_ROW, 'other', undefined];
  if (isSheetExcludedCategory(category)) return undefined;
  return { ...base, category, section, label: '' };
}

function existingByHash(records: CachedImage[]) {
  const sourcesByHash = new Map<string, Set<string>>();
  for (const record of records) {
    for (const hash of [record.sourceSha256, record.sha256]) {
      if (!hash) continue;
      const sources = sourcesByHash.get(hash) ?? new Set<string>();
      sources.add(record.source);
      sourcesByHash.set(hash, sources);
    }
  }
  return sourcesByHash;
}

function csvField(value: string | number | undefined): string {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

function indexCsv(images: SheetImage[]): string {
  const header = ['셀', '분류', '타입', '구간', '이름', '파일', '가로(px)', '세로(px)', '형식', '바이트', 'SHA-256', '시트 위치', '기존 MFF 동일 소스'];
  const rows = images.flatMap((image) => image.placements.map((placement) => [
    placement.cell, CATEGORIES[placement.category] ?? placement.category, placement.class, placement.section,
    placement.label, image.path, image.width, image.height, image.format, image.bytes, image.sha256,
    placement.url, image.matchesExistingMffSource.join(' | '),
  ]));
  return '\uFEFF' + [header, ...rows].map((row) => row.map(csvField).join(',')).join('\r\n') + '\r\n';
}

export async function syncSheetAssets(root: string, options: SyncOptions) {
  const overrides = await readAssetOverrides(root);
  const reviewed = getReviewedAssets(overrides);
  const source = validateSheetSource({
    ...overrides.sheetSource,
    spreadsheetId: options.spreadsheetId ?? overrides.sheetSource.spreadsheetId,
    gid: options.gid ?? overrides.sheetSource.gid,
  });
  const baseUrl = `https://docs.google.com/spreadsheets/d/${source.spreadsheetId}`;
  const sourcePath = await workspacePath(root, 'output/mff-sheet-assets/source.xlsx');
  let xlsxBuffer: Buffer;
  if (options.offline) {
    xlsxBuffer = await readFile(sourcePath);
  } else {
    const response = await fetch(`${baseUrl}/export?format=xlsx&gid=${source.gid}`, { signal: AbortSignal.timeout(90_000) });
    if (!response.ok) throw new Error(`Google Sheets export failed with HTTP ${response.status}`);
    xlsxBuffer = Buffer.from(await response.arrayBuffer());
  }
  const { anchors, values, entries, sheetName } = extractSheetPlacementsFromXlsx(xlsxBuffer, source.tab);
  if (!anchors.length) throw new Error(`No images found in worksheet ${sheetName}`);

  const records = await readJson<CachedImage[]>(path.join(root, ASSET_METADATA_FILE));
  const sourcesByHash = existingByHash(records ?? []);
  const groups: ItemGroup[] = [...ITEM_GROUPS];
  for (const [cell, value] of values) {
    if (/^A\d+$/.test(cell) && /^(?:아티팩트|artifacts?)$/i.test(value.trim())) {
      groups.push([Number(cell.slice(1)), 'artifacts', value]);
    }
  }
  groups.sort(([a, categoryA], [b, categoryB]) => b - a || Number(categoryB === 'artifacts') - Number(categoryA === 'artifacts'));
  const typeLabels = new Map<string, string>();
  for (const [header, label] of CHARACTER_TYPE_HEADERS) {
    const anchor = anchors.find(({ cell }) => cell === header);
    if (anchor) typeLabels.set(sha256(entries.get(anchor.part)!), label);
  }
  for (const asset of reviewed.assets) {
    if (asset.category === 'character-types' && asset.sheet && reviewed.sheet(source, asset.sheet.cell, asset.sheet.sha256)) {
      typeLabels.set(asset.sheet.sha256, asset.nameKo ?? asset.nameEn);
    }
  }

  const url = `${baseUrl}/edit?gid=${source.gid}`;
  const cellUrl = `${url}#gid=${source.gid}&range=`;
  const grouped = new Map<string, { bytes: Buffer; placements: SheetPlacementInfo[] }>();
  for (const anchor of anchors) {
    const bytes = entries.get(anchor.part)!;
    const hash = sha256(bytes);
    if (reviewed.isExcludedSheetPlacement(source, anchor.cell, hash)) continue;
    const placement = classify(anchor, typeLabels.get(hash), groups, cellUrl);
    if (!placement) continue;
    const match = reviewed.sheet(source, placement.cell, hash);
    if (match) {
      if (placement.category !== match.category) placement.section = CATEGORIES[match.category];
      placement.category = match.category;
      placement.label = match.sheet?.label ?? match.nameKo ?? match.nameEn;
    }
    const group = grouped.get(hash);
    if (group) group.placements.push(placement);
    else grouped.set(hash, { bytes, placements: [placement] });
  }

  const jobs = [...grouped.entries()];
  const images: SheetImage[] = new Array(jobs.length);
  const files: Array<[string, string | Buffer]> = [];
  await runImageJobs(jobs.map(([hash, group], index) => ({ hash, group, index })), 8, async ({ hash, group, index }) => {
    const { bytes, placements } = group;
    const reviewedPlacement = placements.find(({ cell }) => reviewed.sheet(source, cell, hash));
    const info = reviewedPlacement ?? placements[0];
    const { width, height, format } = await sharp(bytes).metadata();
    const extension = format === 'jpeg' ? 'jpg' : format;
    if (!width || !height || !format || !extension || !['png', 'jpg', 'webp'].includes(extension)) {
      throw new Error(`Unsupported sheet image at ${info.cell}`);
    }
    const identity = reviewed.sheet(source, info.cell, hash);
    const typeSlug = typeLabels.get(hash)?.toLowerCase().replace(/[^\p{L}\p{N}_]+/gu, '-').replace(/^-+|-+$/g, '');
    const slug = identity?.sheet?.slug ?? typeSlug;
    const imagePath = `assets/${info.category}/${info.cell.toLowerCase()}${slug ? '-' + slug : ''}.${extension}`;
    const file = await workspacePath(root, `${SHEET_LIBRARY}/${imagePath}`);
    if (!(await readOptional(file))?.equals(bytes)) files.push([file, bytes]);
    images[index] = {
      path: imagePath, sha256: hash, bytes: bytes.length, width, height, format: format.toUpperCase(),
      matchesExistingMffSource: [...(sourcesByHash.get(hash) ?? [])].sort(),
      placements,
    };
  });

  const syncedAt = new Date().toISOString();
  const categories = Object.fromEntries(Object.entries(CATEGORIES).map(([category, name]) => [
    category, { name, images: images.filter((image) => image.placements.some((placement) => placement.category === category)).length },
  ]));
  const counts: SheetAssetManifest['counts'] = {
    images: images.length, cells: 0, byteMatchesInMff: 0, bytes: 0, formats: {},
  };
  for (const image of images) {
    counts.cells += image.placements.length;
    counts.bytes += image.bytes;
    if (image.matchesExistingMffSource.length) counts.byteMatchesInMff++;
    counts.formats[image.format] = (counts.formats[image.format] ?? 0) + 1;
  }
  const manifest: SheetAssetManifest = { source: { url, tab: sheetName, gid: source.gid }, counts, categories, images, syncedAt };
  files.push(
    [await workspacePath(root, SHEET_LIBRARY + '/index.csv'), indexCsv(images)],
    [await workspacePath(root, SHEET_LIBRARY + '/manifest.json'), jsonBytes(manifest)],
    [await workspacePath(root, 'packages/data/generated/sync-studio-sheet-summary.json'), jsonBytes({
      source: manifest.source, syncedAt, counts, categories,
    })],
  );
  if (!options.offline) files.push([sourcePath, xlsxBuffer]);
  const retiredFolders = await Promise.all(SHEET_EXCLUDED_CATEGORIES.map((category) => workspacePath(root, `${SHEET_LIBRARY}/assets/${category}`)));
  await replaceFiles(files);
  await Promise.all(retiredFolders.map((folder) => rm(folder, { recursive: true, force: true })));
  return { counts, categories, syncedAt };
}

function parseOptions(args: string[]): SyncOptions {
  const options: SyncOptions = { offline: false };
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === '--offline') options.offline = true;
    else if (arg === '--sheet-id' && /^[a-zA-Z0-9_-]+$/.test(args[index + 1] ?? '') && !args[index + 1].startsWith('--')) {
      options.spreadsheetId = args[++index];
    } else if (arg === '--gid' && /^\d+$/.test(args[index + 1] ?? '')) {
      options.gid = Number(args[++index]);
    } else {
      throw new Error(`Unknown or incomplete Sheets option ${arg}`);
    }
  }
  return options;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const main = async () => {
    const options = parseOptions(process.argv.slice(2));
    const result = await syncSheetAssets(ROOT, options);
    console.log(JSON.stringify(result, null, 2));
  };
  void main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
