import type { MffAttributeGroup, mffAttributeGroups } from './mffAttributes';

export type SheetSourceConfig = { spreadsheetId: string; gid: number; tab: string };

export type AssetOverrideEntry = {
  publicUrl: string;
  source: 'sheets';
  sheetCell: string;
  sheetPath: string;
  sheetSha256: string;
  label: string;
  category: string;
  appliedAt: string;
};

export type PromotedSheetAsset = {
  id: string;
  sheetCell: string;
  sheetPath: string;
  publicUrl: string;
  category: string;
  label: string;
  characterId?: string;
  replacesSource?: string;
  width: number;
  height: number;
  format: string;
  sha256: string;
  appliedAt: string;
};

export type AssetOverridesManifest = {
  schemaVersion: 1;
  sheetSource: SheetSourceConfig;
  overrides: Record<string, AssetOverrideEntry>;
  promoted: PromotedSheetAsset[];
  reviewed?: {
    sheetSource: SheetSourceConfig;
    assets: ReviewedAsset[];
    excludedPlacements?: SheetAssetIdentity[];
  };
};

export type UnifiedAssetOrigin = 'sheets' | 'thanos' | 'local' | 'both';
export type UnifiedAssetCategory = 'characters' | 'uniforms' | 'artifacts' | 'comic-cards' | 'ctp' | 'attributes' | 'emblems'
  | 'items' | 'odins-blessings' | 'materials' | 'team-ups' | 'epic-quests' | 'character-types' | 'world-boss' | 'tier-growth' | 'x-swords' | 'other';

export type StudioCharacterType = typeof mffAttributeGroups.type.options[number][1];
export type StudioAssetSubcategory = StudioCharacterType | 'unclassified' | Exclude<MffAttributeGroup, 'type'>;

type SheetAssetIdentity = { cell: string; sha256: string };

export type ReviewedAsset = {
  id: string;
  category: Exclude<UnifiedAssetCategory, 'characters' | 'uniforms' | 'artifacts'>;
  nameKo?: string;
  nameEn: string;
  cardId?: string;
  sources?: string[];
  sheet?: SheetAssetIdentity & { slug?: string; label?: string };
  preferred?: { publicUrl: string; sha256: string };
};

export type SheetPlacementInfo = {
  cell: string;
  url: string;
  category: string;
  class?: string;
  section?: string;
  label: string;
};

export type AssetPeerComparison = {
  id: string;
  origin: UnifiedAssetOrigin;
  title: string;
  subtitle: string;
  previewUrl: string;
  width?: number;
  height?: number;
  bytes?: number;
  format?: string;
  sourceKey?: string;
  sha256?: string;
};

export const STUDIO_IMAGE_MAX_BYTES = 8 * 1024 * 1024;
export const STUDIO_ASSET_TITLE_MAX_LENGTH = 120;

export type StudioAssetChanges = {
  title?: string;
  category?: UnifiedAssetCategory;
  image?: string | null;
};

export type StudioAssetEdit = {
  version: string;
  updatedAt: string;
  created?: true;
  originalCategory?: UnifiedAssetCategory;
  image?: AssetPeerComparison;
};

export type CatalogImageKind = 'portrait' | 'uniform' | 'artifact';
export type CatalogImageVariant = AssetPeerComparison & {
  role: CatalogImageKind | 'original' | 'full-portrait';
  sourceUrl?: string;
};

export type CatalogCharacterReference = { id: string; name: string; englishName?: string; assetId?: string };
export type CatalogAssetSource = 'thanos' | 'local';
export type RelatedCatalogAsset = Pick<AssetPeerComparison, 'id' | 'title' | 'origin' | 'previewUrl' | 'width' | 'height' | 'format'> & {
  fallbackPreviewUrl?: string;
  catalogSources: CatalogAssetSource[];
  baseAppearance?: boolean;
};

export type UnifiedAsset = AssetPeerComparison & {
  category: UnifiedAssetCategory;
  characterType?: StudioCharacterType;
  studioEdit?: StudioAssetEdit;
  cardId?: string;
  reviewedId?: string;
  preferredImage?: AssetPeerComparison;
  catalogImages?: CatalogImageVariant[];
  catalogPreview?: CatalogImageVariant;
  catalogSources?: CatalogAssetSource[];
  catalogEntityId?: string;
  baseAppearance?: boolean;
  catalogUnlinked?: 'banner' | 'unlinked' | 'ambiguous';
  relatedAssets?: { uniforms: RelatedCatalogAsset[]; artifacts: RelatedCatalogAsset[] };
  catalogSourcePreviewUrl?: string;
  fallbackPreviewUrl?: string;
  cachedUrl?: string;
  sourceUrl?: string;
  sheet?: {
    cell: string;
    path: string;
    placements: SheetPlacementInfo[];
    matchesExistingMffSource: string[];
  };
  matchedCharacter?: CatalogCharacterReference;
  matchedPeers: AssetPeerComparison[];
  appliedOverride?: { sourceKey: string; entry: AssetOverrideEntry };
  promotedRecord?: PromotedSheetAsset;
  tags: string[];
};

export type StudioJobName = 'thanosvibs' | 'worldboss' | 'sheets' | 'runtime' | 'assets' | 'all';
export type StudioJobStatus = 'running' | 'succeeded' | 'failed' | 'cancelled';
export type StudioJob = {
  id: string;
  name: StudioJobName;
  label: string;
  status: StudioJobStatus;
  startedAt: string;
  completedAt?: string;
  exitCode?: number;
  currentStep?: string;
  stepIndex?: number;
  totalSteps?: number;
  logs: string[];
  error?: string;
};

export type StudioDoctorCheck = { level: 'ok' | 'warn' | 'fail'; label: string; detail: string };

export type StudioReviewItem = {
  folder: string;
  source: 'thanosvibs' | 'worldboss';
  status: 'succeeded' | 'failed';
  summary: string;
  completedAt: string;
  totalChangedEntities: number;
  path: string;
  changes?: Array<{
    characterId?: string;
    appearanceId?: string;
    kind: string;
    details: {
      entityId: string;
      collections: string[];
      fields: string[];
      records: { added: number; removed: number; updated: number };
      omittedEntities?: number;
    };
  }>;
};

export type StudioTargetOption = {
  sourceKey: string;
  label: string;
  sublabel: string;
  category: UnifiedAssetCategory;
  previewUrl: string;
  width?: number;
  height?: number;
  overriddenBy?: AssetOverrideEntry;
};

export type StudioDatasetSummary = {
  key: string;
  label: string;
  kind: 'json' | 'csv';
  file: string;
  exists: boolean;
  modifiedAt?: string;
  sizeBytes?: number;
  rowsOrCount?: number;
  summaryText: string;
};

export type StudioCoverageRow = {
  category: UnifiedAssetCategory;
  label: string;
  assetCount: number;
  localCount: number;
  thanosCount: number;
  sheetsCount: number;
  matchedCount: number;
  overrideCount: number;
};

export type StudioOverviewResponse = {
  connected: boolean;
  mode: 'studio' | 'readonly';
  generatedAt: string;
  sheetSource: SheetSourceConfig;
  freshness: { thanosSyncedAt?: string; worldbossSyncedAt?: string; sheetsSyncedAt?: string; assetsSyncedAt?: string };
  counts: {
    characters: number;
    uniforms: number;
    artifacts: number;
    comicCards: number;
    worldBosses: number;
    abConditions: number;
    sheetsImages: number;
    sheetsCells: number;
    sheetsByteMatches: number;
    sheetsBytes: number;
    cachedImages: number;
    cachedUniqueFiles: number;
    overridesApplied: number;
    promotedCount: number;
    warningsCount: number;
    doctorFailCount: number;
    doctorWarnCount: number;
  };
  health: 'healthy' | 'warning' | 'error';
  warnings: string[];
  assetQualityFailures: Array<{ source: string; error: string }>;
  coverage: StudioCoverageRow[];
  datasets: StudioDatasetSummary[];
  recentOverrides: Array<{ sourceKey: string; entry: AssetOverrideEntry }>;
  recentReviews: StudioReviewItem[];
  activeJob: StudioJob | null;
  recentJobs: StudioJob[];
};

export type StudioAssetsResponse = {
  total: number;
  page: number;
  pageSize: number;
  items: UnifiedAsset[];
  originCounts: Record<'all' | 'matched' | 'sheets-only' | 'thanos' | 'local' | 'applied', number>;
  categoryCounts: Record<string, number>;
  subcategoryCounts: Partial<Record<StudioAssetSubcategory, number>>;
};
