import { assetDisplayImage, studioAssetSubcategory } from '@mff-data-hub/data/studio-catalog-assets';
import type { StudioAssetSubcategory, UnifiedAsset, UnifiedAssetCategory } from '@mff-data-hub/data/studio';
import {
  CATEGORY_LABELS, preferredOverrideTarget, resolveStudioMediaUrl, studioPublicPreview, type StudioClient,
} from './syncStudioClient';

export const studioCategories = Object.keys(CATEGORY_LABELS) as UnifiedAssetCategory[];
export type StudioCategory = UnifiedAssetCategory | 'all';

/** What an asset needs, as one badge: missing from the app, different from the sheet, and so on. */
export const assetStates = {
  new: { label: '앱에 없음', tone: '#c2570c' },
  diff: { label: '시트와 다름', tone: '#c8453b' },
  applied: { label: '적용됨', tone: '#08694c' },
  edit: { label: '직접 수정', tone: '#2f6fb8' },
  loose: { label: '연결 안 됨', tone: '#6b7682' },
} as const;
export type AssetState = keyof typeof assetStates;

export const isApplied = (asset: UnifiedAsset) => Boolean(asset.preferredImage || asset.appliedOverride || asset.promotedRecord);

/** The app image a sheet image would replace. */
export function sheetCounterpart(asset: UnifiedAsset) {
  const target = preferredOverrideTarget(asset);
  return target ? asset.matchedPeers.find((peer) => peer.sourceKey === target) : undefined;
}

export function sheetState(asset: UnifiedAsset): 'new' | 'diff' | 'same' | null {
  if (!asset.sheet || isApplied(asset)) return null;
  const peer = sheetCounterpart(asset);
  if (!peer) return 'new';
  return peer.sha256 && peer.sha256 === asset.sha256 ? 'same' : 'diff';
}

export function assetState(asset: UnifiedAsset): AssetState | null {
  if (asset.studioEdit) return 'edit';
  if (asset.catalogUnlinked) return 'loose';
  const sheet = sheetState(asset);
  if (sheet === 'new' || sheet === 'diff') return sheet;
  return isApplied(asset) ? 'applied' : null;
}

export const assetSources = { all: '전체', sheet: '시트', thanos: 'THANO$VIB$', local: '앱' } as const;
export type AssetSource = keyof typeof assetSources;

export function sourcesOf(asset: UnifiedAsset): Exclude<AssetSource, 'all'>[] {
  if (asset.catalogSources) return asset.catalogSources;
  const own = asset.origin === 'both' || asset.origin === 'sheets' ? ['sheet' as const] : [asset.origin];
  const peers = asset.sheet ? asset.matchedPeers.flatMap((peer) => peer.origin === 'thanos' || peer.origin === 'local' ? [peer.origin] : []) : [];
  return [...new Set([...own, ...peers])];
}

export function displayAssetUrl(asset: UnifiedAsset, baseUrl?: string) {
  const applied = asset.appliedOverride?.entry.publicUrl ?? asset.promotedRecord?.publicUrl;
  const src = asset.studioEdit?.image?.previewUrl ?? asset.preferredImage?.previewUrl
    ?? (baseUrl && applied ? studioPublicPreview(applied) : assetDisplayImage(asset).previewUrl);
  return resolveStudioMediaUrl(baseUrl, src);
}

export function fallbackAssetUrl(asset: UnifiedAsset, baseUrl?: string) {
  return resolveStudioMediaUrl(baseUrl, asset.preferredImage ? asset.previewUrl : asset.fallbackPreviewUrl ?? asset.previewUrl);
}

/** The character an item belongs to; a character has no owner of its own. */
export function assetOwner(asset: UnifiedAsset) {
  const kind = asset.studioEdit?.originalCategory ?? asset.category;
  return kind === 'uniforms' || kind === 'artifacts' ? asset.matchedCharacter : undefined;
}

/** English or alternative name; raw file paths and repeats add nothing next to the title. */
export function assetSubtitle(asset: UnifiedAsset) {
  const text = assetOwner(asset)?.name ?? (asset.sheet ? asset.subtitle.split(' · ')[0] : asset.subtitle);
  return !text || text === asset.title || text.startsWith('/') ? '' : text;
}

export const assetSorts = { name: '이름순', resolution: '큰 이미지순', bytes: '큰 파일순', cell: '시트 셀 순', recent: '최근 변경순' } as const;
export type AssetSortKey = keyof typeof assetSorts;

export type AssetFilter = {
  category: StudioCategory; subcategory?: StudioAssetSubcategory; state: AssetState | 'all'; source: AssetSource; query: string; highRes: boolean; sort: AssetSortKey;
};

const pixels = (asset: UnifiedAsset) => { const image = assetDisplayImage(asset); return (image.width ?? 0) * (image.height ?? 0); };
const changedAt = (asset: UnifiedAsset) => [asset.studioEdit?.updatedAt, asset.appliedOverride?.entry.appliedAt, asset.promotedRecord?.appliedAt]
  .filter((value): value is string => Boolean(value)).sort().at(-1) ?? '';
const cellOrder = (asset: UnifiedAsset) => {
  const match = /^([A-Z]+)(\d+)$/.exec(asset.sheet?.cell ?? '');
  return match ? Number(match[2]) * 1000 + [...match[1]].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) : Infinity;
};
const byTitle = (a: UnifiedAsset, b: UnifiedAsset) => a.title.localeCompare(b.title, 'ko-KR', { numeric: true }) || a.id.localeCompare(b.id);

/**
 * One pass over the library. Category counts ignore the chosen category and state counts ignore the chosen state,
 * so each always answers "how many would I see if I pressed this".
 */
export function viewAssets(assets: readonly UnifiedAsset[], filter: AssetFilter) {
  const terms = filter.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const categoryCounts: Partial<Record<StudioCategory, number>> = { all: 0 };
  const subcategoryCounts: Partial<Record<StudioAssetSubcategory, number>> = {};
  const stateCounts: Partial<Record<AssetState, number>> = {};
  const items: UnifiedAsset[] = [];
  for (const asset of assets) {
    if (filter.source !== 'all' && !sourcesOf(asset).includes(filter.source)) continue;
    if (filter.highRes) { const image = assetDisplayImage(asset); if (Math.max(image.width ?? 0, image.height ?? 0) < 256) continue; }
    if (terms.length) {
      const text = [asset.title, asset.subtitle, asset.sourceKey, asset.sheet?.cell, asset.matchedCharacter?.id, asset.matchedCharacter?.name, asset.matchedCharacter?.englishName, ...asset.tags].join(' ').toLowerCase();
      if (!terms.every((term) => text.includes(term))) continue;
    }
    const state = assetState(asset), subcategory = studioAssetSubcategory(asset);
    const inState = filter.state === 'all' || state === filter.state;
    if (inState) {
      categoryCounts.all!++;
      categoryCounts[asset.category] = (categoryCounts[asset.category] ?? 0) + 1;
      if (subcategory && asset.category === filter.category) subcategoryCounts[subcategory] = (subcategoryCounts[subcategory] ?? 0) + 1;
    }
    if (filter.category !== 'all' && (asset.category !== filter.category || (filter.subcategory && subcategory !== filter.subcategory))) continue;
    if (state) stateCounts[state] = (stateCounts[state] ?? 0) + 1;
    if (inState) items.push(asset);
  }
  const order = new Map(studioCategories.map((category, index) => [category, index]));
  const compare: Record<AssetSortKey, (a: UnifiedAsset, b: UnifiedAsset) => number> = {
    // Uniforms and artifacts stay together under their character.
    name: (a, b) => order.get(a.category)! - order.get(b.category)! || (assetOwner(a)?.name ?? '').localeCompare(assetOwner(b)?.name ?? '', 'ko-KR'),
    resolution: (a, b) => pixels(b) - pixels(a),
    bytes: (a, b) => (assetDisplayImage(b).bytes ?? 0) - (assetDisplayImage(a).bytes ?? 0),
    cell: (a, b) => { const left = cellOrder(a), right = cellOrder(b); return left === right ? 0 : left - right; },
    recent: (a, b) => changedAt(b).localeCompare(changedAt(a)),
  };
  items.sort((a, b) => compare[filter.sort](a, b) || byTitle(a, b));
  return { items, categoryCounts, subcategoryCounts, stateCounts };
}

const PAGE = 200;
/** The whole library in one go: about two thousand small records, so every filter can answer at once. */
export async function loadStudioAssets(client: StudioClient, signal?: AbortSignal): Promise<UnifiedAsset[]> {
  const page = (number: number) => client.assets({ page: number, pageSize: PAGE }, signal);
  const first = await page(1);
  const rest = await Promise.all(Array.from({ length: Math.max(0, Math.ceil(first.total / PAGE) - 1) }, (_, index) => page(index + 2)));
  return [...new Map([first, ...rest].flatMap((result) => result.items).map((asset) => [asset.id, asset])).values()];
}
