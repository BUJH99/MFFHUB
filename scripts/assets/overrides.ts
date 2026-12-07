import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';
import type { AssetOverridesManifest, PromotedSheetAsset, SheetSourceConfig } from '../../packages/data/src/syncStudioTypes';
import { normalizeMffSourceImageUrl, THANOSVIBS_ORIGIN } from '../../packages/data/src/imageUrls';
import { assetCategory, getReviewedAssets, isReviewedCategory, isSheetExcludedCategory } from '../../packages/data/src/assetIdentity';
import { uniformPortraitAliases } from '../../packages/data/src/uniformPortraitAliases';
import { cacheImage, isImageDowngrade, sha256, type CachedImage } from './cache';
import { atomicWrite, jsonBytes, PUBLIC_ROOT, readJson, readOptional, replaceFiles, resolveInside, SHEET_LIBRARY, workspacePath } from './files';

export const OVERRIDES_FILE = 'packages/data/asset-overrides.json';
export const ASSET_MAP_FILE = 'packages/data/generated/image-assets.json';
export const ASSET_METADATA_FILE = 'packages/data/generated/image-assets-metadata.json';
export const DEFAULT_SHEET_SOURCE: SheetSourceConfig = {
  spreadsheetId: '1nqXDG-uy3-3NBiEa7Y0gxQs4tEAgY6m-PQXOU7lsaqc',
  gid: 403000142,
  tab: '이미지',
};

export class AssetInputError extends Error {}

export function validateSheetSource(config: SheetSourceConfig): SheetSourceConfig {
  if (!config || typeof config.spreadsheetId !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(config.spreadsheetId)
    || !Number.isSafeInteger(config.gid) || config.gid < 0
    || typeof config.tab !== 'string' || !config.tab.trim() || config.tab.length > 100) {
    throw new AssetInputError('Provide a valid spreadsheetId, non-negative integer gid and tab');
  }
  return config;
}

export async function readAssetOverrides(root: string): Promise<AssetOverridesManifest> {
  const manifest = await readJson<AssetOverridesManifest>(await workspacePath(root, OVERRIDES_FILE));
  if (!manifest) return { schemaVersion: 1, sheetSource: { ...DEFAULT_SHEET_SOURCE }, overrides: {}, promoted: [] };
  if (manifest.schemaVersion !== 1 || !manifest.overrides || typeof manifest.overrides !== 'object'
    || Array.isArray(manifest.overrides) || !Array.isArray(manifest.promoted)) {
    throw new Error('Invalid asset override manifest');
  }
  validateSheetSource(manifest.sheetSource);
  if (manifest.reviewed) {
    validateSheetSource(manifest.reviewed.sheetSource);
    const ids = new Set<string>();
    const keys = new Set<string>();
    const cells = new Set<string>();
    const cardIds = new Set<string>();
    const placements = (manifest.reviewed.excludedPlacements ?? []).concat(
      manifest.reviewed.assets.flatMap(({ sheet }) => sheet ? [sheet] : []),
    );
    for (const { cell, sha256 } of placements) {
      if (!/^[A-Z]+[1-9]\d*$/.test(cell) || cells.has(cell) || !/^[a-f0-9]{64}$/.test(sha256)) {
        throw new AssetInputError('Invalid or duplicate reviewed sheet placement');
      }
      cells.add(cell);
    }
    for (const asset of manifest.reviewed.assets) {
      if (!/^[a-z0-9-]+$/.test(asset.id) || ids.has(asset.id) || (asset.nameKo !== undefined && !asset.nameKo.trim()) || !asset.nameEn?.trim()
        || !isReviewedCategory(asset.category)) throw new AssetInputError('Invalid reviewed asset identity');
      ids.add(asset.id);
      if (asset.cardId !== undefined) {
        if (asset.category !== 'comic-cards' || !/^[a-z0-9-]+$/.test(asset.cardId) || cardIds.has(asset.cardId)) {
          throw new AssetInputError('Invalid reviewed comic card ID');
        }
        cardIds.add(asset.cardId);
      }
      if (asset.sheet?.slug !== undefined && !/^[a-z0-9-]+$/.test(asset.sheet.slug)) {
        throw new AssetInputError('Invalid reviewed sheet filename');
      }
      if (asset.preferred) {
        validateTargetPublicUrl(asset.preferred.publicUrl);
        if (!/^[a-f0-9]{64}$/.test(asset.preferred.sha256)) throw new AssetInputError('Invalid reviewed image digest');
      }
      for (const key of new Set([...(asset.sources ?? []), asset.preferred?.publicUrl].filter(Boolean) as string[])) {
        if (keys.has(key) || normalizeOverrideKey(key) !== key || !isReviewedCategory(assetCategory(key))) {
          throw new AssetInputError('Invalid or duplicate reviewed source key');
        }
        keys.add(key);
      }
    }
  }
  return manifest;
}

export async function writeAssetOverrides(root: string, manifest: AssetOverridesManifest): Promise<void> {
  await atomicWrite(await workspacePath(root, OVERRIDES_FILE), jsonBytes(manifest));
}

export function normalizeOverrideKey(value: string): string {
  // Validate before URL parsing can collapse dot segments or treat backslashes as separators.
  const raw = value.split(/[?#]/, 1)[0];
  if (!raw || /[\\%\s\x00-\x1f]/u.test(raw) || /(?:^|\/)\.{1,2}(?:\/|$)/.test(raw)) {
    throw new AssetInputError('Invalid asset source key');
  }
  const normalized = normalizeMffSourceImageUrl(value);
  let key: string;
  if (normalized.startsWith('/') && !normalized.startsWith('//')) {
    key = normalized.split(/[?#]/, 1)[0];
  } else {
    let url: URL;
    try {
      url = new URL(normalized);
    } catch {
      throw new AssetInputError('Invalid asset source key');
    }
    if (!['http:', 'https:'].includes(url.protocol) || !['thanosvibs.money', 'www.thanosvibs.money'].includes(url.hostname)
      || url.username || url.password || url.port) {
      throw new AssetInputError('Invalid asset source key');
    }
    key = url.pathname;
  }
  resolveInside(PUBLIC_ROOT, key.slice(1));
  return key;
}

function extensionFor(value: string): string {
  const extension = value.toLowerCase().replace(/^\./, '').replace(/^jpeg$/, 'jpg');
  if (!['png', 'jpg', 'webp'].includes(extension)) throw new AssetInputError('Unsupported image extension');
  return '.' + extension;
}

function validateTargetPublicUrl(url: string): string {
  if (!url.startsWith('/mff-assets/') || url.toLowerCase().startsWith('/mff-assets/cache/')) {
    throw new AssetInputError('The destination must be under /mff-assets/');
  }
  resolveInside(path.join(PUBLIC_ROOT, 'mff-assets'), url.slice('/mff-assets/'.length));
  extensionFor(path.posix.extname(url));
  return url;
}

export function safeTargetPublicUrl(category: string, slug: string, extension: string): string {
  if (!/^[a-z0-9-]+$/.test(category) || /[\\/%:\x00-\x1f]|\.\./u.test(slug)) {
    throw new AssetInputError('Invalid sheet asset category or filename');
  }
  const cleaned = slug.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
  if (!cleaned) throw new AssetInputError('The sheet asset needs a filename');
  return validateTargetPublicUrl(`/mff-assets/sheets/${category}/${cleaned}${extensionFor(extension)}`);
}

export async function readVerifiedPublicAsset(root: string, publicUrl: string, hash: string) {
  const file = await workspacePath(root, PUBLIC_ROOT + validateTargetPublicUrl(publicUrl));
  const bytes = await readOptional(file);
  if (!bytes || sha256(bytes) !== hash) throw new AssetInputError('Reviewed public image is missing or has changed: ' + publicUrl);
  return { file, bytes };
}

export async function applyReviewedMappings(
  root: string, manifest: AssetOverridesManifest, mapping: Record<string, string>, images: Map<string, CachedImage>,
) {
  const publicRoot = await workspacePath(root, PUBLIC_ROOT);
  for (const asset of manifest.reviewed?.assets ?? []) {
    if (!asset.preferred) continue;
    const { publicUrl, sha256: hash } = asset.preferred;
    const { bytes, file } = await readVerifiedPublicAsset(root, publicUrl, hash);
    const cached = await cacheImage(publicUrl, bytes, path.extname(file), publicRoot);
    images.set(publicUrl, cached);
    for (const key of [...asset.sources ?? [], publicUrl]) mapping[key] = cached.url;
  }
}

export async function applyUniformPortraitMappings(root: string, mapping: Record<string, string>, images: Map<string, CachedImage>) {
  for (const { legacy, uniform, thumbnail, full } of uniformPortraitAliases) {
    const old = images.get(legacy);
    const current = images.get(uniform);
    const original = images.get(THANOSVIBS_ORIGIN + full);
    if (!old?.sourceSha256 || !current || old.sourceSha256 !== current.sourceSha256 || !original?.width || !original.height
      || original.width <= (current.width ?? 0) || original.height <= (current.height ?? 0)) continue;
    const bytes = await readOptional(await workspacePath(root, PUBLIC_ROOT + original.url));
    if (!bytes || sha256(bytes) !== original.sha256) continue;
    for (const key of [legacy, uniform, thumbnail]) mapping[key] = original.url;
  }
}

export type ApplySheetAssetParams = {
  sheetPath: string;
  sheetCell: string;
  label?: string;
  category: string;
  replacesSource?: string;
  targetPublicUrl?: string;
  characterId?: string;
  sheetSha256?: string;
  width?: number;
  height?: number;
  format?: string;
};

export async function applySheetAssetOverride(root: string, params: ApplySheetAssetParams) {
  if (!/^[A-Z]+[1-9]\d*$/i.test(params.sheetCell) || !/^[a-z0-9-]+$/.test(params.category)) {
    throw new AssetInputError('Invalid sheet cell or category');
  }
  resolveInside(SHEET_LIBRARY, params.sheetPath);
  const overrideKey = params.replacesSource !== undefined ? normalizeOverrideKey(params.replacesSource) : undefined;
  const targetUrl = params.targetPublicUrl !== undefined ? validateTargetPublicUrl(params.targetPublicUrl) : undefined;
  const sourceCategories = [params.category, params.sheetPath.split('/')[1], assetCategory(overrideKey ?? ''), assetCategory(targetUrl ?? '')];
  if (sourceCategories.some(isSheetExcludedCategory)) {
    throw new AssetInputError('Sheets assets are unavailable for characters, uniforms, and artifacts');
  }
  const source = await workspacePath(root, `${SHEET_LIBRARY}/${params.sheetPath}`);
  const bytes = await readOptional(source);
  if (!bytes) throw new AssetInputError('Sheet asset file was not found');

  const checksum = sha256(bytes);
  const extension = extensionFor(path.posix.extname(params.sheetPath));
  const metadata = await sharp(bytes).metadata().catch(() => { throw new AssetInputError('Invalid sheet image'); });
  const { format, width, height } = metadata;
  if (!format || !width || !height || extensionFor(format) !== extension) throw new AssetInputError('Invalid sheet image format or dimensions');
  if ((params.sheetSha256 !== undefined && params.sheetSha256 !== checksum)
    || (params.width !== undefined && params.width !== width)
    || (params.height !== undefined && params.height !== height)
    || (params.format !== undefined && extensionFor(params.format) !== extension)) {
    throw new AssetInputError('Sheet image no longer matches the supplied metadata');
  }
  const sheetCell = params.sheetCell.toUpperCase();
  const manifest = await readAssetOverrides(root);
  const reviewed = getReviewedAssets(manifest);
  if (reviewed.isExcludedSheetPlacement(manifest.sheetSource, sheetCell, checksum)) {
    throw new AssetInputError('This sheet image has been excluded from the asset library');
  }
  const reviewedSheet = reviewed.sheet(manifest.sheetSource, sheetCell, checksum);
  const publicUrl = targetUrl ?? safeTargetPublicUrl(params.category, reviewedSheet?.id ?? path.posix.basename(params.sheetPath, path.posix.extname(params.sheetPath)), extension);
  if (extensionFor(path.posix.extname(publicUrl)) !== extension) throw new AssetInputError('Destination extension must match the image');
  if (overrideKey?.toLowerCase() === publicUrl.toLowerCase()) throw new AssetInputError('Use a different file for the replacement image');
  const reviewedTarget = overrideKey && reviewed.bySource.get(overrideKey);
  if (reviewedSheet?.preferred || (reviewedTarget && reviewedTarget.preferred)
    || reviewed.assets.some((asset) => asset.preferred?.publicUrl.toLowerCase() === publicUrl.toLowerCase())) {
    throw new AssetInputError('This image is managed by the reviewed asset manifest');
  }

  const [destination, publicRoot, mappingFile, metadataFile, manifestFile] = await Promise.all([
    workspacePath(root, PUBLIC_ROOT + publicUrl), workspacePath(root, PUBLIC_ROOT),
    workspacePath(root, ASSET_MAP_FILE), workspacePath(root, ASSET_METADATA_FILE), workspacePath(root, OVERRIDES_FILE),
  ]);
  const [mapping, images] = await Promise.all([
    readJson<Record<string, string>>(mappingFile), readJson<CachedImage[]>(metadataFile),
  ]);
  const otherOverride = Object.entries(manifest.overrides).some(([key, entry]) =>
    key !== overrideKey && entry.publicUrl.toLowerCase() === publicUrl.toLowerCase() && entry.sheetSha256 !== checksum);
  if (otherOverride) throw new AssetInputError('The destination is already used by another override with different bytes');

  if (isReviewedCategory(assetCategory(overrideKey ?? publicUrl))) {
    const sourceUrl = overrideKey?.startsWith('/mff-assets/') ? overrideKey : undefined;
    const candidates = new Set([publicUrl, sourceUrl, overrideKey && mapping?.[overrideKey]].filter((value): value is string => !!value));
    for (const url of candidates) {
      if (path.extname(url) === '.svg') continue;
      const current = await readOptional(await workspacePath(root, PUBLIC_ROOT + url));
      if (current && await isImageDowngrade(bytes, current)) {
        throw new AssetInputError('The replacement would reduce the image resolution or quality');
      }
    }
  }

  await mkdir(publicRoot, { recursive: true });
  const cached = await cacheImage(publicUrl, bytes, extension, publicRoot);
  const newMapping = { ...mapping, [publicUrl]: cached.url };
  const newImages = [...(images ?? []).filter((image) => image.source !== publicUrl), cached]
    .sort((a, b) => a.source.localeCompare(b.source));
  const appliedAt = new Date().toISOString();
  const label = reviewedSheet?.nameKo || reviewedSheet?.nameEn || params.label?.trim() || sheetCell;
  if (overrideKey) {
    newMapping[overrideKey] = cached.url;
    manifest.overrides[overrideKey] = {
      source: 'sheets', publicUrl, sheetCell, sheetPath: params.sheetPath, sheetSha256: checksum,
      label, category: params.category, appliedAt,
    };
  }
  const record: PromotedSheetAsset = {
    id: `${sheetCell}:${publicUrl}`, sheetCell, sheetPath: params.sheetPath, publicUrl, label,
    category: params.category, characterId: params.characterId, replacesSource: overrideKey,
    width, height, format: format.toUpperCase(), sha256: checksum, appliedAt,
  };
  manifest.promoted = manifest.promoted.filter((item) =>
    item.id !== record.id && !(item.sheetCell === sheetCell && item.publicUrl === publicUrl)
    && !(overrideKey && item.replacesSource === overrideKey));
  manifest.promoted.push(record);
  await replaceFiles([
    [destination, bytes], [metadataFile, jsonBytes(newImages)], [mappingFile, jsonBytes(newMapping, false)],
    [manifestFile, jsonBytes(manifest)],
  ]);
  return { publicUrl, cachedUrl: cached.url, overrideKey, manifest };
}

export async function revertAssetOverride(root: string, sourceKey: string) {
  const overrideKey = normalizeOverrideKey(sourceKey);
  const [manifest, mappingFile, manifestFile, metadataFile] = await Promise.all([
    readAssetOverrides(root), workspacePath(root, ASSET_MAP_FILE), workspacePath(root, OVERRIDES_FILE),
    workspacePath(root, ASSET_METADATA_FILE),
  ]);
  if (!Object.hasOwn(manifest.overrides, overrideKey)) return { overrideKey, manifest };
  delete manifest.overrides[overrideKey];
  manifest.promoted = manifest.promoted.filter((item) =>
    !item.replacesSource || normalizeOverrideKey(item.replacesSource) !== overrideKey);
  const mapping = await readJson<Record<string, string>>(mappingFile) ?? {};
  const images = await readJson<CachedImage[]>(metadataFile) ?? [];
  delete mapping[overrideKey];
  for (const originalSource of [THANOSVIBS_ORIGIN + overrideKey, overrideKey]) {
    const original = images.find((item) => item.source === originalSource);
    if (!original?.url.startsWith('/mff-assets/cache/')) continue;
    if (await readOptional(await workspacePath(root, PUBLIC_ROOT + original.url))) {
      mapping[overrideKey] = original.url;
      break;
    }
  }
  await replaceFiles([[mappingFile, jsonBytes(mapping, false)], [manifestFile, jsonBytes(manifest)]]);
  return { overrideKey, manifest };
}
