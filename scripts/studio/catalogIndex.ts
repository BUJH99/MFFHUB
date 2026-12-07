import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import type {
  AssetPeerComparison, SheetSourceConfig, StudioAssetsResponse, StudioCoverageRow, StudioDatasetSummary, StudioDoctorCheck,
  StudioOverviewResponse, StudioReviewItem, StudioTargetOption, UnifiedAsset, UnifiedAssetCategory,
} from '../../packages/data/src/syncStudioTypes';
import { normalizeMffSourceImageUrl, THANOSVIBS_ORIGIN } from '../../packages/data/src/imageUrls';
import { assetCategory, getReviewedAssets, isReviewedCategory, isSheetExcludedCategory, isStudioLocalAssetKey, X_SWORD_FOLIO_DIR } from '../../packages/data/src/assetIdentity';
import { comicCardAssetKeys } from '../../packages/data/src/comicCardAssetKeys';
import {
  assetDisplayImage, buildStudioCatalogEntities, mergeStudioCatalogImages, studioAssetSubcategory, studioAttribute, studioOriginCounts, studioOriginMatches,
} from '../../packages/data/src/studioCatalogAssets';
import type { SyncedComicCard } from '../../packages/data/scripts/thanosvibs/types';
import { parseCsv } from '../../packages/data/scripts/csv';
import { listSourceReviewManifests, type SourceReviewManifest } from '../../packages/data/scripts/sourceReview';
import { xSwordElements } from '../../packages/account/src/xSwords';
import { runImageJobs, sha256, type CachedImage } from '../assets/cache';
import { isMissing, PUBLIC_ROOT, readJson, readOptional, SHEET_LIBRARY, workspacePath } from '../assets/files';
import {
  ASSET_MAP_FILE, ASSET_METADATA_FILE, DEFAULT_SHEET_SOURCE, normalizeOverrideKey, OVERRIDES_FILE, readAssetOverrides,
} from '../assets/overrides';
import type { SheetAssetManifest } from '../sheets/sync-sheets-assets';
import { applyStudioAssetEdit, manuallyAddedStudioAssets, readStudioAssetEdits, STUDIO_EDITS_FILE, studioAssetKey } from './assetEdits';

const generated = 'packages/data/generated/';
const datasetFiles = {
  thanos: [generated + 'thanosvibs.json', 'THANO$VIB$'],
  worldboss: [generated + 'worldboss.json', 'World Boss'],
  runtime: [generated + 'catalog-runtime.json', 'Runtime catalog'],
  diagnostics: [generated + 'catalog-diagnostics.json', 'Catalog diagnostics'],
  mapping: [ASSET_MAP_FILE, 'Asset mappings'],
  metadata: [ASSET_METADATA_FILE, 'Cached image metadata'],
  overrides: [OVERRIDES_FILE, 'Asset overrides'],
  studioEdits: [STUDIO_EDITS_FILE, 'Studio asset edits'],
  sheets: [SHEET_LIBRARY + '/manifest.json', 'Google Sheets images'],
  quality: ['output/asset-cache-sync/qa/asset-quality.json', 'Asset quality'],
  sheetIndex: [SHEET_LIBRARY + '/index.csv', 'Google Sheets index'],
  charactersCsv: ['supabase/imports/characters.csv', 'Character import'],
  abCsv: ['supabase/imports/alliance_battle_conditions.csv', 'Alliance Battle import'],
  webExport: ['apps/web/.next/export-detail.json', 'Next.js static export'],
} as const;

const categoryLabels: Record<UnifiedAssetCategory, string> = {
  characters: 'Characters', uniforms: 'Uniforms', artifacts: 'Artifacts', 'comic-cards': 'Comic cards', ctp: 'CTP',
  attributes: 'Attributes', emblems: 'Emblems', items: 'Items', 'odins-blessings': "Uru & Odin's Blessings",
  materials: 'Materials', 'team-ups': 'Team-ups', 'epic-quests': 'Epic quests', 'character-types': 'Character types',
  'world-boss': 'World Boss', 'tier-growth': 'Tier & Growth', 'x-swords': 'X-Swords', other: 'Other',
};

type SourceImage = { name?: string; imageUrl?: string; sourceImageUrl?: string; localImageUrl?: string };
type Thanos = NonNullable<Parameters<typeof buildStudioCatalogEntities>[1]> & {
  syncedAt?: string;
  comicCards?: SyncedComicCard[];
  allianceBattleConditions?: unknown[];
  warnings?: string[];
};
type WorldBoss = { syncedAt?: string; bosses?: unknown[] };
type Quality = { generatedAt?: string; failures?: StudioOverviewResponse['assetQualityFailures'] };
type Index = {
  assets: UnifiedAsset[];
  listed: UnifiedAsset[];
  byId: Map<string, UnifiedAsset>;
  sheetSource?: SheetSourceConfig;
  overview: Omit<StudioOverviewResponse, 'generatedAt' | 'activeJob' | 'recentJobs' | 'recentReviews' | 'health'>;
};
type FileStamp = { mtimeMs: number; size: number; modifiedAt: string };
type JobSnapshot = Pick<StudioOverviewResponse, 'activeJob' | 'recentJobs'> & { doctorChecks?: StudioDoctorCheck[] };

const cache = new Map<string, { fingerprint: string; localPaths: string[]; index: Index }>();
const loading = new Map<string, Promise<Index>>();

export function isStudioAssetCategory(value: string): value is UnifiedAssetCategory {
  return Object.hasOwn(categoryLabels, value);
}

function categoryFor(value: string): UnifiedAssetCategory {
  return isStudioAssetCategory(value) ? value : 'other';
}

function assetCategories(asset: UnifiedAsset): string[] {
  return asset.studioEdit?.originalCategory ? [asset.category]
    : [...new Set([asset.category, ...asset.sheet?.placements.map(({ category }) => category) ?? []])];
}

function filename(source: string): string {
  return path.posix.basename(source.split(/[?#]/, 1)[0]);
}

function stem(value: string): string {
  return filename(value).replace(/\.[^.]+$/, '');
}

function sourceKey(url: string): string | undefined {
  try {
    return normalizeOverrideKey(url);
  } catch {
    return undefined;
  }
}

function mediaUrl(prefix: 'sheets' | 'public', file: string): string {
  return `/media/${prefix}/${file.replace(/^\//, '').split('/').map(encodeURIComponent).join('/')}`;
}

function publicPreview(url: string): string {
  return isStudioLocalAssetKey(url) ? mediaUrl('public', url) : normalizeMffSourceImageUrl(url);
}

function peer(asset: UnifiedAsset): AssetPeerComparison {
  const { id, origin, title, subtitle, previewUrl, width, height, bytes, format, sourceKey, sha256 } = asset;
  return { id, origin, title, subtitle, previewUrl, width, height, bytes, format, sourceKey, sha256 };
}

async function stamp(file: string): Promise<FileStamp | undefined> {
  try {
    const info = await stat(file);
    return { mtimeMs: info.mtimeMs, size: info.size, modifiedAt: info.mtime.toISOString() };
  } catch (error) {
    if (!isMissing(error)) throw error;
  }
}

async function listLocalAssets(root: string, folder: string, directories: string[], files: string[]) {
  directories.push(folder);
  const entries = await readdir(path.join(root, folder), { withFileTypes: true }).catch((error: unknown) => {
    if (!isMissing(error)) throw error;
    return [];
  });
  for (const entry of entries) {
    const child = folder + '/' + entry.name;
    if (entry.isDirectory() && entry.name !== 'cache') await listLocalAssets(root, child, directories, files);
    if (entry.isFile() && /\.(?:png|webp|jpe?g|svg|gif|avif)$/i.test(entry.name)) files.push(child.slice(PUBLIC_ROOT.length));
  }
}

async function fileStamps(root: string, files: string[]) {
  return new Map(await Promise.all(files.map(async (file) => [file, await stamp(path.join(root, file))] as const)));
}

function fingerprint(stamps: Map<string, FileStamp | undefined>): string {
  return JSON.stringify([...stamps].map(([name, info]) => [name, info?.mtimeMs, info?.size]));
}

function addToIndex<T>(index: Map<string, Set<T>>, key: string | undefined, value: T): void {
  if (!key) return;
  const entries = index.get(key) ?? new Set<T>();
  entries.add(value);
  index.set(key, entries);
}

async function inspectLocalImages(root: string, localFiles: string[]) {
  const result = new Map<string, Pick<UnifiedAsset, 'width' | 'height' | 'format' | 'bytes' | 'sha256'>>();
  await runImageJobs(localFiles, 8, async (key) => {
    const bytes = await readOptional(path.join(root, PUBLIC_ROOT + key));
    if (!bytes) return;
    const info = await sharp(bytes).metadata().catch(() => undefined);
    result.set(key, { width: info?.width, height: info?.height, format: info?.format?.toUpperCase(), bytes: bytes.length, sha256: sha256(bytes) });
  });
  return result;
}

async function buildIndex(root: string, stamps: Map<string, FileStamp | undefined>, localFiles: string[]): Promise<Index> {
  const warnings: string[] = [];
  async function load<T>(key: keyof typeof datasetFiles): Promise<T | undefined> {
    const [file, label] = datasetFiles[key];
    try {
      return await readJson<T>(path.join(root, file));
    } catch (error) {
      warnings.push(`${label}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  const [thanos, worldboss, runtime, diagnostics, mapping, metadata, sheets, quality, overrideManifest, webExport, studioEdits] = await Promise.all([
    load<Thanos>('thanos'), load<WorldBoss>('worldboss'), load<Parameters<typeof buildStudioCatalogEntities>[0]>('runtime'),
    load<Record<string, unknown>>('diagnostics'), load<Record<string, string>>('mapping'), load<CachedImage[]>('metadata'),
    load<SheetAssetManifest>('sheets'), load<Quality>('quality'), readAssetOverrides(root).catch((error: unknown) => {
      warnings.push('Asset overrides: ' + String(error));
      return undefined;
    }),
    load<{ success?: boolean }>('webExport'),
    readStudioAssetEdits(root).catch((error: unknown) => {
      warnings.push('Studio asset edits: ' + String(error));
      return undefined;
    }),
  ]);
  const catalogEntities = buildStudioCatalogEntities(runtime ?? [], thanos);
  const descriptions = new Map<string, { title: string; subtitle: string; fallback?: string }>();
  const sources = new Map<string, { url: string; image?: CachedImage }>();
  const overrides = overrideManifest?.overrides ?? {};
  const promoted = overrideManifest?.promoted ?? [];
  const promotedByUrl = new Map(promoted.map((item) => [item.publicUrl, item]));
  const reviewed = getReviewedAssets(overrideManifest);
  const cardsBySource = new Map<string, SyncedComicCard>();
  const cardsById = new Map(thanos?.comicCards?.map((card) => [card.id, card]));
  const sheetSource = sheets && {
    spreadsheetId: /\/spreadsheets\/d\/([^/]+)/.exec(sheets.source.url)?.[1] ?? '',
    gid: sheets.source.gid,
    tab: sheets.source.tab,
  };
  const overridesByUrl = new Map(Object.entries(overrides).map(([key, entry]) => [entry.publicUrl, { sourceKey: key, entry }]));

  function addSource(url: string | undefined, image?: CachedImage) {
    if (!url) return;
    const key = sourceKey(url);
    if (key && !key.startsWith('/mff-assets/cache/') && (!sources.has(key) || image)) {
      sources.set(key, { url: normalizeMffSourceImageUrl(url), image });
    }
  }

  function describe(image: SourceImage, title: string, subtitle: string) {
    const local = image.localImageUrl ?? (image.imageUrl?.startsWith('/mff-assets/') ? image.imageUrl : undefined);
    for (const url of [image.imageUrl, image.sourceImageUrl, image.localImageUrl]) {
      if (!url) continue;
      addSource(url);
      const key = sourceKey(url);
      if (key) descriptions.set(key, { title, subtitle, fallback: local && local !== url ? local : undefined });
    }
  }

  for (const entity of catalogEntities) {
    for (const key of entity.sources) addSource(key);
  }
  for (const card of cardsById.values()) {
    describe(card, card.name, '');
    const review = reviewed.byCardId.get(card.id);
    for (const key of [...comicCardAssetKeys(card), ...review?.sources ?? [], review?.preferred?.publicUrl]) {
      if (key) cardsBySource.set(key, card);
    }
  }
  for (const url of localFiles) addSource(url);
  for (const item of xSwordElements) {
    const title = item.koreanName + ' X-소드';
    const localKey = `${X_SWORD_FOLIO_DIR}/${item.id}.png`;
    describe({ imageUrl: item.sourceImageUrl }, title, item.name);
    if (sources.has(localKey)) describe({ imageUrl: localKey }, title, item.name);
  }
  for (const url of Object.keys(mapping ?? {})) addSource(url);
  for (const image of metadata ?? []) addSource(image.source, image);
  for (const asset of reviewed.assets) for (const key of asset.sources ?? []) addSource(key);
  for (const [key, entry] of Object.entries(overrides)) {
    addSource(key);
    addSource(entry.publicUrl);
  }

  const localAssets = new Set(localFiles);
  const localImages = await inspectLocalImages(root, localFiles);
  const assets: UnifiedAsset[] = [];
  const bySource = new Map<string, UnifiedAsset>();
  const byHash = new Map<string, Set<UnifiedAsset>>();
  for (const [key, { url, image }] of sources) {
    const description = descriptions.get(key);
    const local = isStudioLocalAssetKey(key);
    const card = cardsBySource.get(key);
    const review = (card && reviewed.byCardId.get(card.id)) ?? reviewed.bySource.get(key);
    const category = review?.category ?? assetCategory(key);
    const attribute = category === 'attributes' ? studioAttribute(key, review?.id) : undefined;
    if (local && (card || review?.preferred || isSheetExcludedCategory(category)) && !localAssets.has(key)) continue;
    const cachedUrl = image?.url ?? (!card && !overrides[key] && !review?.preferred ? mapping?.[key] : undefined);
    const originalUrl = local ? key : url.startsWith('/') ? THANOSVIBS_ORIGIN + key : url;
    const checkedPublic = review?.preferred && localImages.get(review.preferred.publicUrl)?.sha256 === review.preferred.sha256;
    const fallback = !isReviewedCategory(category) || localAssets.has(description?.fallback ?? '') ? description?.fallback : undefined;
    const preview = local && localAssets.has(key) ? key
      : cachedUrl ?? (card ? originalUrl : fallback ?? (checkedPublic ? review.preferred!.publicUrl : originalUrl));
    const actual = localImages.get(key);
    const asset: UnifiedAsset = {
      id: (local ? 'local:' : 'thanos:') + key, origin: local ? 'local' : 'thanos', category,
      title: card?.name || review?.nameKo || attribute?.label || review?.nameEn || description?.title || stem(key),
      subtitle: (review?.nameKo ? review.nameEn : description?.subtitle) || key,
      cardId: card?.id, reviewedId: review?.id,
      previewUrl: publicPreview(preview), fallbackPreviewUrl: preview === originalUrl
        ? fallback && publicPreview(fallback) : publicPreview(originalUrl),
      sourceKey: key, sourceUrl: originalUrl, cachedUrl,
      catalogSourcePreviewUrl: isSheetExcludedCategory(category)
        ? local ? publicPreview(key) : publicPreview(image?.url ?? cachedUrl ?? originalUrl)
        : undefined,
      width: image?.width, height: image?.height, bytes: image?.sourceBytes,
      format: path.posix.extname(key).slice(1).toUpperCase(), sha256: image?.sourceSha256,
      ...actual,
      appliedOverride: overrides[key] ? { sourceKey: key, entry: overrides[key] } : overridesByUrl.get(key),
      promotedRecord: promotedByUrl.get(key), matchedPeers: [], tags: [category, filename(key)],
    };
    assets.push(asset);
    bySource.set(key, asset);
    addToIndex(byHash, asset.sha256, asset);
    if (!actual) addToIndex(byHash, image?.sha256, asset);
  }

  const overridesByCell = new Map(Object.entries(overrides).map(([key, entry]) => [entry.sheetCell, { sourceKey: key, entry }]));
  const promotedByCell = new Map(promoted.map((item) => [item.sheetCell, item]));
  let sheetsImages = 0;
  let sheetsCells = 0;
  let sheetsByteMatches = 0;
  let sheetsBytes = 0;
  for (const image of sheets?.images ?? []) {
    if (isSheetExcludedCategory(image.path.split('/')[1])) continue;
    const placements = image.placements.filter(({ category, cell }) => !isSheetExcludedCategory(category)
      && !reviewed.isExcludedSheetPlacement(sheetSource, cell, image.sha256)).map((location) => {
      const match = reviewed.sheet(sheetSource, location.cell, image.sha256);
      return match ? { ...location, category: match.category, label: match.sheet?.label ?? match.nameKo ?? match.nameEn } : location;
    });
    const placement = placements[0];
    if (!placement) continue;
    sheetsImages++;
    sheetsCells += placements.length;
    sheetsByteMatches += Number(image.matchesExistingMffSource.length > 0);
    sheetsBytes += image.bytes;
    const review = placements.map(({ cell }) => reviewed.sheet(sheetSource, cell, image.sha256)).find(Boolean);
    const card = review?.cardId ? cardsById.get(review.cardId) : undefined;
    const category = review?.category ?? categoryFor(placement.category);
    const categories = new Set([category, ...placements.map((location) => categoryFor(location.category))]);
    const matchingCategory = (asset: UnifiedAsset) => category === 'comic-cards' ? !!card && asset.cardId === card.id
      : categories.has(asset.category) && (!asset.reviewedId || !review || asset.reviewedId === review.id);
    const matches = new Set([...byHash.get(image.sha256) ?? []].filter(matchingCategory));
    for (const key of [...review?.sources ?? [], review?.preferred?.publicUrl, ...(card ? comicCardAssetKeys(card) : [])]) {
      const match = key && bySource.get(key);
      if (match) matches.add(match);
    }
    const applied = placements.map(({ cell }) => overridesByCell.get(cell)).find((item) => item?.entry.sheetSha256 === image.sha256);
    const promotion = placements.map(({ cell }) => promotedByCell.get(cell)).find((item) => item?.sha256 === image.sha256);
    if (applied) {
      const target = bySource.get(applied.sourceKey);
      if (target && matchingCategory(target)) matches.add(target);
    }
    const peers = [...matches].sort((a, b) => Number(b.sha256 === image.sha256) - Number(a.sha256 === image.sha256)
      || Number(b.origin === 'thanos') - Number(a.origin === 'thanos') || a.id.localeCompare(b.id));
    const isMatched = peers.some((item) => !item.promotedRecord || item.origin === 'thanos');
    const attribute = category === 'attributes' ? studioAttribute(applied?.sourceKey, review?.id) : undefined;
    const asset: UnifiedAsset = {
      id: 'sheets:' + image.sha256, origin: isMatched ? 'both' : 'sheets', category,
      title: card?.name || review?.nameKo || attribute?.label || review?.nameEn || placement.label || placement.cell,
      subtitle: [review?.sheet?.label ?? (review?.nameKo && review.nameEn), placement.cell, placement.class, placement.section].filter(Boolean).join(' · '),
      cardId: card?.id, reviewedId: review?.id,
      previewUrl: mediaUrl('sheets', image.path), fallbackPreviewUrl: peers[0]?.previewUrl,
      width: image.width, height: image.height, bytes: image.bytes, format: image.format, sha256: image.sha256,
      sourceKey: applied?.sourceKey, sourceUrl: placement.url,
      sheet: {
        cell: placement.cell, path: image.path, placements,
        matchesExistingMffSource: peers.filter((item) => byHash.get(image.sha256)?.has(item)).flatMap((item) => item.sourceKey ?? []),
      },
      matchedPeers: peers.map(peer), appliedOverride: applied, promotedRecord: promotion,
      tags: placements.flatMap((location) => [location.cell, location.category, location.label]),
    };
    assets.push(asset);
    for (const match of peers) match.matchedPeers.push(peer(asset));
  }

  const listed = new Set(assets);
  const groups = new Map<string, Set<UnifiedAsset>>();
  const reviewsById = new Map(reviewed.assets.map((review) => [review.id, review]));
  for (const { preferred } of reviewed.assets) {
    if (preferred && bySource.get(preferred.publicUrl)?.sha256 !== preferred.sha256) {
      warnings.push('Reviewed image is missing or changed: ' + preferred.publicUrl);
    }
  }
  for (const asset of assets) addToIndex(groups, asset.cardId ? 'card:' + asset.cardId : asset.reviewedId, asset);
  for (const group of groups.values()) {
    const members = [...group];
    const { cardId, reviewedId } = members[0];
    const card = cardId ? cardsById.get(cardId) : undefined;
    const review = reviewedId ? reviewsById.get(reviewedId) : undefined;
    const preferred = review?.preferred && bySource.get(review.preferred.publicUrl);
    const chosen = preferred && preferred.sha256 === review?.preferred?.sha256 ? preferred : undefined;
    const selectedLocal = card?.localImageUrl ? bySource.get(card.localImageUrl) : undefined;
    const sheet = members.find((item) => item.sheet);
    const main = sheet ?? chosen ?? selectedLocal ?? members[0];
    const display = chosen ?? (sheet && selectedLocal);
    if (display) {
      const image = peer(display);
      for (const item of members) item.preferredImage = image;
    }
    const aliases = [...review?.sources ?? [], review?.preferred?.publicUrl, cardId].filter((key): key is string => !!key);
    main.tags.push(...aliases);
    for (const item of members) {
      if (item === main) continue;
      listed.delete(item);
      if (!main.matchedPeers.some((existing) => existing.id === item.id)) main.matchedPeers.push(peer(item));
    }
  }

  const { listed: merged, aliases } = mergeStudioCatalogImages([...listed], catalogEntities);
  const savedEdits = studioEdits?.assets ?? [];
  const edits = new Map(savedEdits.filter(({ created }) => !created).map((edit) => [edit.key, edit]));
  const added = manuallyAddedStudioAssets(savedEdits);
  const withEdit = (asset: UnifiedAsset) => applyStudioAssetEdit(asset, edits.get(studioAssetKey(asset, sheetSource)));
  const unified = [...merged.map(withEdit), ...added];
  const byId = new Map([...assets.map((asset) => [asset.id, withEdit(asset)] as const),
    ...unified.map((asset) => [asset.id, asset] as const), ...[...aliases].map(([id, asset]) => [id, withEdit(asset)] as const)]);
  for (const asset of unified) {
    if (!asset.relatedAssets) continue;
    for (const related of [...asset.relatedAssets.uniforms, ...asset.relatedAssets.artifacts]) {
      const edited = byId.get(related.id);
      if (!edited?.studioEdit) continue;
      const { previewUrl, width, height, format } = assetDisplayImage(edited);
      Object.assign(related, { title: edited.title, previewUrl, width, height, format });
    }
  }
  const counts = {
    characters: unified.filter((asset) => asset.category === 'characters').length,
    uniforms: unified.filter((asset) => asset.category === 'uniforms').length,
    artifacts: unified.filter((asset) => asset.category === 'artifacts').length,
    comicCards: thanos?.comicCards?.length ?? 0, worldBosses: worldboss?.bosses?.length ?? 0,
    abConditions: thanos?.allianceBattleConditions?.length ?? 0,
    sheetsImages, sheetsCells, sheetsByteMatches, sheetsBytes,
    cachedImages: metadata?.length ?? 0, cachedUniqueFiles: new Set(metadata?.map((image) => image.url)).size,
    overridesApplied: Object.keys(overrides).length, promotedCount: promoted.length,
    warningsCount: 0, doctorFailCount: 0, doctorWarnCount: 0,
  };
  const rows: Record<string, number | undefined> = {
    thanos: thanos?.characters?.length, worldboss: counts.worldBosses, runtime: runtime?.length,
    diagnostics: typeof diagnostics?.syncedCatalogCharacterCount === 'number' ? diagnostics.syncedCatalogCharacterCount : undefined,
    mapping: mapping && Object.keys(mapping).length, metadata: metadata?.length, overrides: counts.overridesApplied,
    studioEdits: savedEdits.length,
    sheets: counts.sheetsImages, sheetIndex: counts.sheetsCells, quality: quality?.failures?.length,
  };
  const datasets: StudioDatasetSummary[] = [];
  for (const [key, [file, label]] of Object.entries(datasetFiles)) {
    const info = stamps.get(file);
    const kind = file.endsWith('.csv') ? 'csv' : 'json';
    const csv = kind === 'csv' && info && key !== 'sheetIndex' ? await readOptional(path.join(root, file)) : undefined;
    const rowsOrCount = csv ? Math.max(0, parseCsv(csv.toString('utf8')).length - 1) : rows[key];
    datasets.push({
      key, file, label, kind, exists: key === 'webExport' ? !!webExport?.success : !!info, sizeBytes: info?.size, modifiedAt: info?.modifiedAt,
      rowsOrCount: info ? rowsOrCount : undefined,
      summaryText: key === 'webExport' ? webExport?.success ? '정적 빌드 완료' : '완료된 정적 빌드 기록 없음'
        : info ? rowsOrCount === undefined ? 'Available' : rowsOrCount.toLocaleString() + ' entries' : 'File missing',
    });
  }
  for (const key of ['thanos', 'worldboss', 'runtime', 'metadata', 'sheets'] as const) {
    const [file, label] = datasetFiles[key];
    if (!stamps.get(file)) warnings.push(label + ' file is missing');
  }
  warnings.push(...thanos?.warnings ?? []);
  counts.warningsCount = warnings.length;
  const coverage: StudioCoverageRow[] = Object.entries(categoryLabels).map(([key, label]) => {
    const category = categoryFor(key);
    const categoryAssets = unified.filter((asset) => assetCategories(asset).includes(category));
    const sheetAssets = categoryAssets.filter((asset) => asset.sheet);
    return {
      category, label, assetCount: categoryAssets.length,
      thanosCount: categoryAssets.filter((asset) => studioOriginMatches(asset, 'thanos')).length,
      localCount: categoryAssets.filter((asset) => studioOriginMatches(asset, 'local')).length,
      sheetsCount: sheetAssets.length, matchedCount: sheetAssets.filter((asset) => asset.origin === 'both').length,
      overrideCount: Object.values(overrides).filter((entry) => entry.category === category).length,
    };
  });

  return {
    assets, listed: unified, byId, sheetSource,
    overview: {
      connected: true, mode: 'studio', sheetSource: overrideManifest?.sheetSource ?? DEFAULT_SHEET_SOURCE,
      freshness: {
        thanosSyncedAt: thanos?.syncedAt, worldbossSyncedAt: worldboss?.syncedAt,
        sheetsSyncedAt: sheets?.syncedAt ?? stamps.get(datasetFiles.sheets[0])?.modifiedAt,
        assetsSyncedAt: quality?.generatedAt ?? stamps.get(ASSET_METADATA_FILE)?.modifiedAt,
      },
      counts, warnings, coverage, datasets, assetQualityFailures: quality?.failures ?? [],
      recentOverrides: Object.entries(overrides).map(([sourceKey, entry]) => ({ sourceKey, entry }))
        .sort((a, b) => b.entry.appliedAt.localeCompare(a.entry.appliedAt)).slice(0, 10),
    },
  };
}

export function invalidateStudioIndexCache(): void {
  cache.clear();
  loading.clear();
}

function getIndex(projectRoot: string): Promise<Index> {
  const root = path.resolve(projectRoot);
  const pending = loading.get(root);
  if (pending) return pending;
  const build = async () => {
    const previous = cache.get(root);
    const datasetPaths = Object.values(datasetFiles).map(([file]) => file);
    if (previous) {
      const current = await fileStamps(root, [...datasetPaths, ...previous.localPaths]);
      if (previous.fingerprint === fingerprint(current)) return previous.index;
    }
    const localDirectories: string[] = [];
    const localFiles: string[] = [];
    await listLocalAssets(root, PUBLIC_ROOT + '/mff-assets', localDirectories, localFiles);
    await listLocalAssets(root, PUBLIC_ROOT + X_SWORD_FOLIO_DIR, localDirectories, localFiles);
    const localPaths = [...localDirectories, ...localFiles.map((key) => PUBLIC_ROOT + key)];
    const stamps = await fileStamps(root, [...datasetPaths, ...localPaths]);
    const index = await buildIndex(root, stamps, localFiles);
    if (loading.get(root) === promise) cache.set(root, { fingerprint: fingerprint(stamps), localPaths, index });
    return index;
  };
  const promise = build().finally(() => {
    if (loading.get(root) === promise) loading.delete(root);
  });
  loading.set(root, promise);
  return promise;
}

export async function getStudioReviews(root: string): Promise<StudioReviewItem[]> {
  return (await listSourceReviewManifests(root)).map((review) => {
    const folder = path.basename(path.dirname(path.dirname(review.path)));
    return { ...review, folder, path: path.relative(root, review.path).replace(/\\/g, '/') };
  });
}

export async function getReviewManifestDetail(root: string, folder: string): Promise<StudioReviewItem | undefined> {
  if (!/^source-sync-[0-9TZ]+-[a-f0-9]{8}$/.test(folder)) return undefined;
  const file = `output/${folder}/logs/source-review.json`;
  const manifest = await readJson<SourceReviewManifest>(await workspacePath(root, file));
  if (!manifest || manifest.schemaVersion !== 1 || !['thanosvibs', 'worldboss'].includes(manifest.source)
    || !['succeeded', 'failed'].includes(manifest.status) || !Array.isArray(manifest.changes)) return undefined;
  const { source, status, summary, completedAt, totalChangedEntities, changes } = manifest;
  return { folder, path: file, source, status, summary, completedAt, totalChangedEntities, changes };
}

export async function getStudioOverview(root: string, jobSnapshot: JobSnapshot): Promise<StudioOverviewResponse> {
  const [index, reviews] = await Promise.all([getIndex(root), getStudioReviews(root)]);
  const { overview } = index;
  const checks = jobSnapshot.doctorChecks ?? [];
  const counts = {
    ...overview.counts, doctorFailCount: checks.filter((check) => check.level === 'fail').length,
    doctorWarnCount: checks.filter((check) => check.level === 'warn').length,
  };
  const health = counts.doctorFailCount ? 'error'
    : counts.warningsCount || counts.doctorWarnCount || overview.assetQualityFailures.length ? 'warning' : 'healthy';
  return {
    ...overview, counts, health, generatedAt: new Date().toISOString(),
    activeJob: jobSnapshot.activeJob, recentJobs: jobSnapshot.recentJobs, recentReviews: reviews.slice(0, 10),
  };
}

type AssetQuery = { q?: string; origin?: string; category?: string; subcategory?: string; sort?: string; highRes?: string | boolean; page?: string | number; pageSize?: string | number };

function matchesQuery(asset: UnifiedAsset, query: string): boolean {
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!terms.length) return true;
  const text = [asset.title, asset.subtitle, asset.sourceKey, asset.sheet?.path, asset.sha256,
    asset.matchedCharacter?.id, asset.matchedCharacter?.name, asset.matchedCharacter?.englishName,
    ...asset.tags, ...asset.matchedPeers.map((item) => item.sourceKey)].join(' ').toLowerCase();
  return terms.every((term) => text.includes(term));
}

function positiveInt(value: string | number | undefined, fallback: number): number {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : fallback;
}

export async function queryUnifiedAssets(root: string, query: AssetQuery = {}): Promise<StudioAssetsResponse> {
  const { listed: assets } = await getIndex(root);
  const page = positiveInt(query.page, 1);
  const pageSize = Math.min(200, positiveInt(query.pageSize, 48));
  const highRes = query.highRes === true || query.highRes === 'true' || query.highRes === '1';
  const origin = query.origin || 'all';
  const matches = assets.filter((asset) => (!highRes || Math.max(assetDisplayImage(asset).width ?? 0, assetDisplayImage(asset).height ?? 0) >= 256)
    && matchesQuery(asset, query.q ?? ''));
  const originCounts = studioOriginCounts();
  const categoryCounts: Record<string, number> = { all: 0 };
  const subcategoryCounts: StudioAssetsResponse['subcategoryCounts'] = {};
  const category = query.category || 'all';
  const filtered: UnifiedAsset[] = [];
  for (const asset of matches) {
    const categories = assetCategories(asset);
    const inOrigin = studioOriginMatches(asset, origin);
    if ((category === 'all' || categories.includes(category)) &&
      (!query.subcategory || studioAssetSubcategory(asset, category) === query.subcategory)) {
      for (const key of Object.keys(originCounts) as Array<keyof typeof originCounts>) {
        if (studioOriginMatches(asset, key)) originCounts[key]++;
      }
      if (inOrigin) filtered.push(asset);
    }
    if (inOrigin) {
      categoryCounts.all++;
      for (const category of categories) {
        categoryCounts[category] = (categoryCounts[category] ?? 0) + 1;
        const subcategory = studioAssetSubcategory(asset, category);
        if (subcategory) subcategoryCounts[subcategory] = (subcategoryCounts[subcategory] ?? 0) + 1;
      }
    }
  }
  const title = (a: UnifiedAsset, b: UnifiedAsset) => a.title.localeCompare(b.title, undefined, { numeric: true }) || a.id.localeCompare(b.id);
  filtered.sort((a, b) => {
    if (query.sort === 'size' || query.sort === 'bytes') return (assetDisplayImage(b).bytes ?? 0) - (assetDisplayImage(a).bytes ?? 0) || title(a, b);
    if (query.sort === 'resolution') {
      const left = assetDisplayImage(a);
      const right = assetDisplayImage(b);
      return (right.width ?? 0) * (right.height ?? 0) - (left.width ?? 0) * (left.height ?? 0) || title(a, b);
    }
    if (query.sort === 'recent') {
      const time = (asset: UnifiedAsset) => asset.studioEdit?.updatedAt ?? asset.appliedOverride?.entry.appliedAt ?? asset.promotedRecord?.appliedAt ?? '';
      return time(b).localeCompare(time(a)) || title(a, b);
    }
    if (query.sort === 'cell') return (a.sheet?.cell ?? '').localeCompare(b.sheet?.cell ?? '', undefined, { numeric: true }) || title(a, b);
    if (query.sort === 'title-desc') return title(b, a);
    const cell = query.q?.trim().toUpperCase();
    const exactCell = (asset: UnifiedAsset) => !!cell && asset.sheet?.placements.some((item) => item.cell === cell);
    return Number(!!exactCell(b)) - Number(!!exactCell(a)) || title(a, b);
  });
  return { total: filtered.length, page, pageSize, items: filtered.slice((page - 1) * pageSize, page * pageSize), originCounts, categoryCounts, subcategoryCounts };
}

export async function getUnifiedAssetById(root: string, id: string): Promise<UnifiedAsset | undefined> {
  return (await getIndex(root)).byId.get(id);
}

export async function getStudioAssetEditKey(root: string, id: string): Promise<string | undefined> {
  const { byId, sheetSource } = await getIndex(root);
  const asset = byId.get(id);
  return asset && studioAssetKey(asset, sheetSource);
}

export async function searchOverrideTargets(root: string, query: { q?: string; category?: string } = {}): Promise<StudioTargetOption[]> {
  if (query.category && isSheetExcludedCategory(query.category)) return [];
  return (await getIndex(root)).assets.filter((asset) => !asset.sheet && asset.sourceKey && !asset.promotedRecord && !asset.preferredImage
    && !isSheetExcludedCategory(asset.category)
    && (!query.category || query.category === 'all' || asset.category === query.category) && matchesQuery(asset, query.q ?? ''))
    .sort((a, b) => Number(b.origin === 'thanos') - Number(a.origin === 'thanos') || a.title.localeCompare(b.title))
    .slice(0, 100)
    .map((asset) => ({
      sourceKey: asset.sourceKey!, label: asset.title, sublabel: asset.subtitle, category: asset.category,
      previewUrl: asset.previewUrl, width: asset.width, height: asset.height, overriddenBy: asset.appliedOverride?.entry,
    }));
}
