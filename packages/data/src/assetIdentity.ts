import type { AssetOverridesManifest, SheetSourceConfig, UnifiedAssetCategory } from './syncStudioTypes';

const combatTypes = new Set(['combat', 'blast', 'speed', 'universal']);
export const SHEET_EXCLUDED_CATEGORIES = ['characters', 'artifacts'] as const;
export const X_SWORD_FOLIO_DIR = '/brand/xswords/folio';
const categories = new Set([
  'characters', 'artifacts', 'comic-cards', 'ctp', 'attributes', 'emblems',
  'items', 'odins-blessings', 'materials', 'team-ups', 'epic-quests', 'character-types', 'world-boss', 'tier-growth', 'x-swords',
]);

export function isStudioLocalAssetKey(key: string): boolean {
  return key.startsWith('/mff-assets/') || key.startsWith(X_SWORD_FOLIO_DIR + '/');
}

export function assetCategory(key: string): UnifiedAssetCategory {
  const [, , directory, nested] = key.split('/');
  const name = key.split('/').at(-1)?.replace(/\.[^.]+$/, '') ?? '';
  if (directory === 'banners' && nested === 'upscale_jpg' && /^\d+\.\d+_[\w-]+$/.test(name)) return 'world-boss';
  if (['portraits', 'uniforms', 'banners'].includes(directory)) return 'characters';
  if (directory === 'cards') return 'comic-cards';
  if (directory === 'teamups') return 'team-ups';
  if (key.startsWith(X_SWORD_FOLIO_DIR + '/') || (directory === 'items' && /^sword_[a-z]+$/i.test(name))) return 'x-swords';
  if (directory === 'attributes' && combatTypes.has(name)) return 'character-types';
  if (directory === 'items' && /^ctp[_-]/i.test(name)) return 'ctp';
  if (directory === 'items' && name.startsWith('uru_')) return 'odins-blessings';
  const category = directory === 'sheets' ? nested : directory;
  return categories.has(category) ? category as UnifiedAssetCategory : 'other';
}

export function isReviewedCategory(category: UnifiedAssetCategory): boolean {
  return !isSheetExcludedCategory(category);
}

export function isSheetExcludedCategory(category: string): boolean {
  return category === 'uniforms' || SHEET_EXCLUDED_CATEGORIES.some((excluded) => excluded === category);
}

export function getReviewedAssets(manifest?: AssetOverridesManifest) {
  const assets = manifest?.reviewed?.assets ?? [];
  const bySource = new Map(assets.flatMap((asset) =>
    [...new Set([...(asset.sources ?? []), asset.preferred?.publicUrl])]
      .filter((source): source is string => source !== undefined)
      .map((source) => [source, asset] as const)));
  const byCell = new Map(assets.flatMap((asset) => asset.sheet ? [[asset.sheet.cell, asset] as const] : []));
  const excludedByCell = new Map(manifest?.reviewed?.excludedPlacements?.map(({ cell, sha256 }) => [cell, sha256]));
  const sheetSource = manifest?.reviewed?.sheetSource;
  const matchesSheetSource = (source: SheetSourceConfig | undefined) => !!source && !!sheetSource &&
    source.spreadsheetId === sheetSource.spreadsheetId && source.gid === sheetSource.gid && source.tab === sheetSource.tab;
  return {
    assets,
    bySource,
    byCardId: new Map(assets.flatMap((asset) => asset.cardId ? [[asset.cardId, asset] as const] : [])),
    sheet(source: SheetSourceConfig | undefined, cell: string, sha256: string) {
      if (!matchesSheetSource(source)) return undefined;
      const asset = byCell.get(cell);
      return asset?.sheet?.sha256 === sha256 ? asset : undefined;
    },
    isExcludedSheetPlacement(source: SheetSourceConfig | undefined, cell: string, sha256: string) {
      return matchesSheetSource(source) && excludedByCell.get(cell) === sha256;
    },
  };
}
