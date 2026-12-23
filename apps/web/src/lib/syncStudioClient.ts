import { catalogSourceSummary, worldBosses, worldBossSyncedAt } from '@mff-data-hub/data';
import imageAssets from '@mff-data-hub/data/image-assets';
import imageMetadata from '@mff-data-hub/data/image-assets-metadata';
import assetOverrides from '@mff-data-hub/data/overrides';
import sheetSummary from '@mff-data-hub/data/studio-sheet-summary';
import catalogImages from '@mff-data-hub/data/studio-catalog-images';
import { normalizeMffSourceImageUrl, THANOSVIBS_ORIGIN } from '@mff-data-hub/data/images';
import { assetCategory, getReviewedAssets, isSheetExcludedCategory, isStudioLocalAssetKey, X_SWORD_FOLIO_DIR } from '@mff-data-hub/data/asset-identity';
import { comicCardDatabase, xSwordElements } from '@mff-data-hub/account';
import { comicCardAssetKeys } from '@mff-data-hub/data/comic-card-assets';
import { assetDisplayImage, mergeStudioCatalogImages, studioAssetSubcategory, studioAttribute, studioOriginCounts, studioOriginMatches } from '@mff-data-hub/data/studio-catalog-assets';
import type {
  AssetOverridesManifest, SheetSourceConfig, StudioAssetChanges, StudioAssetsResponse, StudioDoctorCheck, StudioJob,
  StudioAssetSubcategory, StudioJobName, StudioOverviewResponse, StudioReviewItem, StudioTargetOption, UnifiedAsset,
  UnifiedAssetCategory, UnifiedAssetOrigin,
} from '@mff-data-hub/data/studio';

export const CATEGORY_LABELS: Record<UnifiedAssetCategory, string> = {
  characters: '캐릭터', uniforms: '유니폼', artifacts: '아티팩트', attributes: '특성', ctp: 'CTP', 'comic-cards': '카드',
  emblems: '엠블럼', items: '아이템', 'odins-blessings': '우루 · 오딘의 축복', materials: '재료', 'team-ups': '팀업',
  'epic-quests': '에픽', 'character-types': '캐릭터 타입', 'world-boss': '월드보스', 'tier-growth': '티어 및 성장', 'x-swords': 'X-소드', other: '기타',
};

export const ORIGIN_LABELS: Record<UnifiedAssetOrigin, string> = {
  both: '시트 + 기존 소스', sheets: '시트', thanos: 'Thanos', local: '로컬',
};

export type AssetOriginFilter = keyof StudioAssetsResponse['originCounts'];
export type AssetSort = 'title' | 'title-desc' | 'size' | 'bytes' | 'resolution' | 'recent' | 'cell';
export type StudioAssetQuery = {
  q?: string;
  origin?: AssetOriginFilter;
  category?: UnifiedAssetCategory | 'all';
  subcategory?: StudioAssetSubcategory;
  sort?: AssetSort;
  highRes?: boolean;
  page?: number;
  pageSize?: number;
};

export type StudioHealth = { ok: true; service: 'mff-sync-studio'; version: 1; port: number; activeJobId: string | null };
export type StudioJobs = { activeJob: StudioJob | null; recentJobs: StudioJob[] };
export type StudioJobOptions = { offline?: boolean; refresh?: boolean };
export type StudioEvent =
  | { type: 'job:started' | 'job:progress' | 'job:finished'; data: StudioJob }
  | { type: 'job:log'; data: { id: string; line: string; stream: 'stdout' | 'stderr' } }
  | { type: 'assets:updated'; data: { jobId?: string } };

export type StudioApplyParams = {
  sheetPath: string;
  sheetCell: string;
  category: string;
  label?: string;
  replacesSource?: string;
  targetPublicUrl?: string;
  characterId?: string;
  sheetSha256?: string;
  width?: number;
  height?: number;
  format?: string;
};

export type StudioApplyResult = {
  publicUrl: string;
  cachedUrl: string;
  overrideKey?: string;
  manifest: AssetOverridesManifest;
};

type BatchResult =
  | ({ ok: true; sheetCell: string } & Omit<StudioApplyResult, 'manifest'>)
  | { ok: false; sheetCell: string; status: number; error: string };

type StudioRevertResult = { overrideKey: string; manifest: AssetOverridesManifest };

export class StudioRequestError extends Error {
  constructor(readonly status: number, message: string, readonly code?: string) { super(message); }
}

async function request<T>(baseUrl: string, route: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(new URL('/api/studio' + route, baseUrl), { cache: 'no-store', ...options });
  if (!response.ok) {
    const problem = await response.json().catch(() => null) as { error?: string; code?: string } | null;
    throw new StudioRequestError(response.status, problem?.error ?? ('Studio 요청 실패 (' + response.status + ')'), problem?.code);
  }
  return response.json() as Promise<T>;
}

function queryString(values: Record<string, string | number | boolean | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  return params.size ? '?' + params.toString() : '';
}

export function createStudioClient(baseUrl: string) {
  const get = <T>(route: string, signal?: AbortSignal) => request<T>(baseUrl, route, { signal });
  const post = <T>(route: string, body: object) => request<T>(baseUrl, route, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });

  return {
    baseUrl,
    health: (signal?: AbortSignal) => get<StudioHealth>('/health', signal),
    overview: (signal?: AbortSignal) => get<StudioOverviewResponse>('/overview', signal),
    assets: (query: StudioAssetQuery = {}, signal?: AbortSignal) => get<StudioAssetsResponse>('/assets' + queryString(query), signal),
    asset: (id: string, signal?: AbortSignal) => get<UnifiedAsset>('/assets/' + encodeURIComponent(id), signal),
    createAsset: (createId: string, changes: StudioAssetChanges) => post<UnifiedAsset>('/assets/create', { createId, changes }),
    editAsset: (id: string, expectedVersion: string | null, changes: StudioAssetChanges) =>
      post<UnifiedAsset>('/assets/' + encodeURIComponent(id) + '/edit', { expectedVersion, changes }),
    targets: (query: { q?: string; category?: UnifiedAssetCategory } = {}, signal?: AbortSignal) =>
      get<StudioTargetOption[]>('/targets' + queryString(query), signal),
    reviews: (signal?: AbortSignal) => get<StudioReviewItem[]>('/reviews', signal),
    review: (folder: string, signal?: AbortSignal) => get<StudioReviewItem>('/reviews/' + encodeURIComponent(folder), signal),
    doctor: (signal?: AbortSignal) => get<StudioDoctorCheck[]>('/doctor', signal),
    jobs: (signal?: AbortSignal) => get<StudioJobs>('/jobs', signal),
    startJob: (target: StudioJobName, options?: StudioJobOptions) => post<StudioJob>('/jobs', { target, ...options }),
    cancelJob: (id: string) => post<StudioJob>('/jobs/' + encodeURIComponent(id) + '/cancel', {}),
    apply: (params: StudioApplyParams) => post<StudioApplyResult>('/overrides/apply', params),
    batchApply: (items: StudioApplyParams[]) => post<{ results: BatchResult[] }>('/overrides/batch-apply', { items }),
    revert: (sourceKey: string) => post<StudioRevertResult>('/overrides/revert', { sourceKey }),
    configureSheets: (config: Partial<SheetSourceConfig>) => post<{ sheetSource: SheetSourceConfig }>('/config/sheets', config),
    subscribe(onEvent: (event: StudioEvent) => void, onOpen: () => void, onError: () => void) {
      const events = new EventSource(new URL('/api/studio/events', baseUrl));
      const types = ['job:started', 'job:progress', 'job:log', 'job:finished', 'assets:updated'] as const;
      for (const type of types) {
        events.addEventListener(type, (event: MessageEvent<string>) => {
          onEvent({ type, data: JSON.parse(event.data) } as StudioEvent);
        });
      }
      events.onopen = onOpen;
      events.onerror = onError;
      return () => events.close();
    },
  };
}

export type StudioClient = ReturnType<typeof createStudioClient>;

export async function resolveStudioClient(signal?: AbortSignal): Promise<StudioClient | null> {
  if (typeof window === 'undefined') return null;
  const { hostname, origin, port } = window.location;
  if (!['127.0.0.1', 'localhost'].includes(hostname)) return null;

  const configured = process.env.NEXT_PUBLIC_STUDIO_URL ?? 'http://127.0.0.1:3710';
  const candidates = port === '3710' || configured === origin ? [origin] : [origin, configured];
  for (const baseUrl of candidates) {
    if (signal?.aborted) return null;
    const client = createStudioClient(baseUrl);
    const timeout = AbortSignal.timeout(1500);
    const health = await client.health(signal ? AbortSignal.any([signal, timeout]) : timeout).catch(() => null);
    if (health?.ok && health.service === 'mff-sync-studio' && health.version === 1) return client;
  }
  return null;
}

export function resolveStudioMediaUrl(baseUrl: string | null | undefined, pathOrUrl: string): string {
  if (!baseUrl || !pathOrUrl.startsWith('/media/')) return pathOrUrl;
  const url = new URL(pathOrUrl, baseUrl);
  return typeof window !== 'undefined' && url.origin === window.location.origin ? pathOrUrl : url.href;
}

export function studioPublicPreview(publicUrl: string) {
  return '/media/public/' + publicUrl.slice(1).split('/').map(encodeURIComponent).join('/');
}

export function sheetLink({ spreadsheetId, gid }: SheetSourceConfig, cell?: string) {
  const url = 'https://docs.google.com/spreadsheets/d/' + encodeURIComponent(spreadsheetId) + '/edit?gid=' + gid;
  return cell ? url + '#gid=' + gid + '&range=' + encodeURIComponent(cell) : url;
}

export function formatBytes(bytes?: number): string {
  if (bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const unit = bytes < 1024 ? 0 : Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return new Intl.NumberFormat('ko-KR', { maximumFractionDigits: unit && bytes < 10 * 1024 ** unit ? 1 : 0 })
    .format(bytes / 1024 ** unit) + ' ' + units[unit];
}

export function formatTimestamp(value?: string): string {
  const time = Date.parse(value ?? '');
  if (!Number.isFinite(time)) return '—';
  return new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul' }).format(time);
}

export function formatRelativeTime(value?: string, now = Date.now()): string {
  const time = Date.parse(value ?? '');
  if (!Number.isFinite(time)) return '기록 없음';
  const minutes = Math.round((time - now) / 60_000);
  const hours = Math.round(minutes / 60);
  const days = Math.round(hours / 24);
  const relative = new Intl.RelativeTimeFormat('ko-KR', { numeric: 'auto' });
  if (Math.abs(minutes) < 1) return '방금';
  if (Math.abs(minutes) < 60) return relative.format(minutes, 'minute');
  if (Math.abs(hours) < 24) return relative.format(hours, 'hour');
  return relative.format(days, 'day');
}

export function assetDimensions(asset: Pick<UnifiedAsset, 'width' | 'height' | 'format'>) {
  const dimensions = asset.width && asset.height ? asset.width + '×' + asset.height : '';
  return [dimensions, asset.format?.toUpperCase()].filter(Boolean).join(' ') || '—';
}

export function normalizeAssetSlug(value: string) {
  return value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
}

export function preferredOverrideTarget(asset: UnifiedAsset) {
  return asset.appliedOverride?.sourceKey ?? asset.matchedPeers.find((peer) => peer.sourceKey && peer.origin === 'thanos')?.sourceKey
    ?? asset.matchedPeers.find((peer) => peer.origin === 'local' && peer.sourceKey && peer.sourceKey !== asset.promotedRecord?.publicUrl)?.sourceKey;
}

export function makeApplyParams(asset: UnifiedAsset, destination: Pick<StudioApplyParams, 'replacesSource' | 'targetPublicUrl'>): StudioApplyParams {
  if (!asset.sheet) throw new Error('시트 원본이 있는 에셋 선택 필요');
  return {
    sheetPath: asset.sheet.path, sheetCell: asset.sheet.cell, category: asset.studioEdit?.originalCategory ?? asset.category,
    label: asset.title, characterId: asset.matchedCharacter?.id, sheetSha256: asset.sha256,
    width: asset.width, height: asset.height, format: asset.format, ...destination,
  };
}

const manifest = assetOverrides as AssetOverridesManifest;
const mapping: Record<string, string> = imageAssets;
const categories = Object.keys(CATEGORY_LABELS) as UnifiedAssetCategory[];
const reviewed = getReviewedAssets(manifest);
const reviewedBySource = reviewed.bySource;

function sourceKey(url: string) {
  return normalizeMffSourceImageUrl(url).replace(/^https?:\/\/(?:www\.)?thanosvibs\.money/i, '').split(/[?#]/, 1)[0];
}

let snapshot: { assets: UnifiedAsset[]; byId: Map<string, UnifiedAsset> } | undefined;
function getSnapshot() {
  if (snapshot) return snapshot;
  const entities = catalogImages as Parameters<typeof mergeStudioCatalogImages>[1];

  const metadata = new Map(imageMetadata.map((image) => [sourceKey(image.source), image]));
  const cached = new Map(Object.entries(mapping).map(([key, url]) => [sourceKey(key), url]));
  const promoted = new Map(manifest.promoted.map((item) => [item.publicUrl, item]));
  const overrides = Object.entries(manifest.overrides);
  const overrideByUrl = new Map(overrides.map(([key, entry]) => [entry.publicUrl, { sourceKey: key, entry }]));
  const reviewedLocal = [...reviewedBySource.keys()].filter(isStudioLocalAssetKey);
  const swordsBySource = new Map(xSwordElements.flatMap((sword) =>
    [sourceKey(sword.sourceImageUrl), `${X_SWORD_FOLIO_DIR}/${sword.id}.png`].map((key) => [key, sword] as const)));
  const keys = new Set([...cached.keys(), ...metadata.keys(), ...entities.flatMap(({ sources }) => sources), ...reviewedLocal,
    ...swordsBySource.keys(), ...promoted.keys(), ...overrides.flatMap(([key, entry]) => [key, entry.publicUrl])]);
  const cardsBySource = new Map(comicCardDatabase.flatMap((card) => {
    const review = reviewed.byCardId.get(card.id);
    return [...comicCardAssetKeys({ imageUrl: card.sourceImageUrl, localImageUrl: card.localImageUrl }), ...review?.sources ?? []]
      .map((key) => [key, card] as const);
  }));
  const groupKey = (key: string) => {
    const card = cardsBySource.get(key);
    return card ? 'card:' + card.id : reviewedBySource.get(key)?.id;
  };
  const representatives = new Map<string, string>();
  for (const key of keys) {
    const group = groupKey(key);
    if (group && (!representatives.has(group) || key === (reviewedBySource.get(key)?.preferred?.publicUrl ?? cardsBySource.get(key)?.localImageUrl))) {
      representatives.set(group, key);
    }
  }
  const assets: UnifiedAsset[] = Array.from(keys).filter((key) => {
    const group = groupKey(key);
    return !group || representatives.get(group) === key;
  }).map((key) => {
    const review = reviewedBySource.get(key);
    const card = cardsBySource.get(key);
    const sword = swordsBySource.get(key);
    const image = metadata.get(key);
    const promotion = promoted.get(key);
    const applied = manifest.overrides[key] ? { sourceKey: key, entry: manifest.overrides[key] } : overrideByUrl.get(key);
    const entry = applied?.entry;
    const local = isStudioLocalAssetKey(key);
    const origin: UnifiedAssetOrigin = local ? 'local' : 'thanos';
    const category = review?.category ?? promotion?.category ?? entry?.category ?? assetCategory(key);
    const attribute = category === 'attributes' ? studioAttribute(key, review?.id) : undefined;
    const filename = key.split('/').at(-1) ?? key;
    const original = local || !key.startsWith('/') ? key : THANOSVIBS_ORIGIN + key;
    const cachedUrl = cached.get(key);
    const swordTitle = sword && sword.koreanName + ' X-소드';
    const title = card?.name || review?.nameKo || attribute?.label || review?.nameEn || entry?.label || promotion?.label || swordTitle || filename.replace(/\.[^.]+$/, '');
    const preferred = review?.preferred && image?.sourceSha256 === review.preferred.sha256 ? review.preferred : undefined;
    const format = promotion?.format ?? filename.split('.').at(-1)?.toUpperCase();
    return {
      id: origin + ':' + key, origin, category: Object.hasOwn(CATEGORY_LABELS, category) ? category as UnifiedAssetCategory : 'other',
      title, subtitle: (review?.nameKo ? review.nameEn : undefined) ?? entry?.sheetCell ?? promotion?.sheetCell ?? sword?.name ?? key,
      cardId: card?.id, reviewedId: review?.id,
      previewUrl: preferred?.publicUrl ?? entry?.publicUrl ?? promotion?.publicUrl ?? cachedUrl ?? original,
      fallbackPreviewUrl: cachedUrl ?? original, sourceKey: key, sourceUrl: original, cachedUrl,
      catalogSourcePreviewUrl: isSheetExcludedCategory(category)
        ? local ? (image || cachedUrl ? original : undefined) : image?.url ?? cachedUrl ?? original
        : undefined,
      matchedPeers: [],
      width: promotion?.width ?? image?.width, height: promotion?.height ?? image?.height,
      format, bytes: image?.sourceBytes,
      sha256: promotion?.sha256 ?? image?.sourceSha256, appliedOverride: applied, promotedRecord: promotion,
      preferredImage: preferred && {
        id: origin + ':' + key, origin, title, subtitle: review?.nameEn ?? key, sourceKey: key,
        width: image?.width, height: image?.height, format, bytes: image?.sourceBytes,
        sha256: preferred.sha256, previewUrl: preferred.publicUrl,
      },
      tags: [filename, entry?.sheetPath ?? promotion?.sheetPath ?? '', ...review?.sources ?? [], review?.sheet?.cell ?? '', card?.id ?? ''],
    };
  });
  const { listed, aliases } = mergeStudioCatalogImages(assets, entities);
  snapshot = { assets: listed, byId: new Map([...listed.map((asset) => [asset.id, asset] as const), ...aliases]) };
  return snapshot;
}

/** Every asset the static bundle knows about, for use without the local Studio server. */
export function bundledStudioAssets(): readonly UnifiedAsset[] {
  return getSnapshot().assets;
}

export function buildReadOnlyFallbackAsset(id: string): UnifiedAsset | undefined {
  return getSnapshot().byId.get(id);
}

export function buildReadOnlyFallbackOverview(): StudioOverviewResponse {
  const { assets } = getSnapshot();
  const { sheetSource } = manifest;
  const hasSheetSnapshot = sheetSummary.source.url === sheetLink(sheetSource) && sheetSummary.source.tab === sheetSource.tab;
  const sheetCounts = hasSheetSnapshot ? sheetSummary.counts : undefined;
  const sheetCategories: Record<string, { images: number }> = hasSheetSnapshot ? sheetSummary.categories : {};
  const overrides = Object.entries(manifest.overrides).map(([sourceKey, entry]) => ({ sourceKey, entry }))
    .sort((a, b) => b.entry.appliedAt.localeCompare(a.entry.appliedAt));
  const counts = {
    characters: assets.filter((asset) => asset.category === 'characters').length,
    uniforms: assets.filter((asset) => asset.category === 'uniforms').length,
    artifacts: assets.filter((asset) => asset.category === 'artifacts').length, comicCards: catalogSourceSummary.comicCards,
    worldBosses: worldBosses.length, abConditions: catalogSourceSummary.abConditions, sheetsImages: sheetCounts?.images ?? 0, sheetsCells: sheetCounts?.cells ?? 0,
    sheetsByteMatches: sheetCounts?.byteMatchesInMff ?? 0, sheetsBytes: sheetCounts?.bytes ?? 0,
    cachedImages: Object.keys(mapping).length, cachedUniqueFiles: new Set(Object.values(mapping)).size,
    overridesApplied: overrides.length, promotedCount: manifest.promoted.length, warningsCount: catalogSourceSummary.warnings.length,
    doctorFailCount: 0, doctorWarnCount: 0,
  };
  return {
    connected: false, mode: 'readonly', generatedAt: sheetSummary.syncedAt, sheetSource,
    freshness: { thanosSyncedAt: catalogSourceSummary.syncedAt ?? undefined, sheetsSyncedAt: hasSheetSnapshot ? sheetSummary.syncedAt : undefined, worldbossSyncedAt: worldBossSyncedAt },
    counts, health: counts.warningsCount ? 'warning' : 'healthy', warnings: catalogSourceSummary.warnings,
    assetQualityFailures: [], activeJob: null, recentJobs: [], recentReviews: [],
    recentOverrides: overrides.slice(0, 10),
    coverage: categories.map((category) => ({
      category, label: CATEGORY_LABELS[category],
      assetCount: assets.filter((asset) => asset.category === category).length,
      thanosCount: assets.filter((asset) => studioOriginMatches(asset, 'thanos') && asset.category === category).length,
      localCount: assets.filter((asset) => studioOriginMatches(asset, 'local') && asset.category === category).length,
      sheetsCount: isSheetExcludedCategory(category) ? 0 : sheetCategories[category]?.images ?? 0, matchedCount: 0,
      overrideCount: overrides.filter(({ entry }) => entry.category === category).length,
    })),
    datasets: [
      { key: 'runtime', label: '런타임 카탈로그', file: 'packages/data/generated/catalog-runtime.json', rowsOrCount: counts.characters },
      { key: 'mapping', label: '이미지 캐시', file: 'packages/data/generated/image-assets.json', rowsOrCount: counts.cachedImages },
      { key: 'overrides', label: '에셋 오버라이드', file: 'packages/data/asset-overrides.json', rowsOrCount: counts.overridesApplied },
    ].map((entry) => ({ ...entry, kind: 'json', exists: true, summaryText: '번들 포함' })),
  };
}

export function buildReadOnlyFallbackAssets(query: StudioAssetQuery = {}): StudioAssetsResponse {
  const { q = '', origin = 'all', category = 'all', subcategory, sort = 'title', highRes } = query;
  const positive = (value: number | undefined, fallback: number) =>
    value !== undefined && Number.isSafeInteger(value) && value > 0 ? value : fallback;
  const page = positive(query.page, 1);
  const pageSize = Math.min(200, positive(query.pageSize, 48));
  const terms = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const originCounts = studioOriginCounts();
  const categoryCounts: Record<string, number> = { all: 0 };
  const subcategoryCounts: StudioAssetsResponse['subcategoryCounts'] = {};
  const results: UnifiedAsset[] = [];
  for (const asset of getSnapshot().assets) {
    const display = assetDisplayImage(asset);
    if (highRes && Math.max(display.width ?? 0, display.height ?? 0) < 256) continue;
    const text = [asset.title, asset.subtitle, asset.sourceKey, asset.matchedCharacter?.id, asset.matchedCharacter?.name,
      asset.matchedCharacter?.englishName, ...asset.tags].join(' ').toLowerCase();
    if (!terms.every((term) => text.includes(term))) continue;
    const assetSubcategory = studioAssetSubcategory(asset);
    const inOrigin = studioOriginMatches(asset, origin);
    if (inOrigin) {
      categoryCounts.all++;
      categoryCounts[asset.category] = (categoryCounts[asset.category] ?? 0) + 1;
      if (assetSubcategory) subcategoryCounts[assetSubcategory] = (subcategoryCounts[assetSubcategory] ?? 0) + 1;
    }
    if (category !== 'all' && asset.category !== category) continue;
    if (subcategory && (category === 'all' || subcategory !== assetSubcategory)) continue;
    for (const key of Object.keys(originCounts) as AssetOriginFilter[]) {
      if (studioOriginMatches(asset, key)) originCounts[key]++;
    }
    if (inOrigin) results.push(asset);
  }
  const title = (a: UnifiedAsset, b: UnifiedAsset) => a.title.localeCompare(b.title, 'ko-KR', { numeric: true }) || a.id.localeCompare(b.id);
  const appliedAt = (asset: UnifiedAsset) => asset.appliedOverride?.entry.appliedAt ?? asset.promotedRecord?.appliedAt ?? '';
  results.sort((a, b) => {
    if (sort === 'title-desc') return title(b, a);
    if (sort === 'size' || sort === 'bytes') return (assetDisplayImage(b).bytes ?? 0) - (assetDisplayImage(a).bytes ?? 0) || title(a, b);
    if (sort === 'resolution') {
      const left = assetDisplayImage(a), right = assetDisplayImage(b);
      return (right.width ?? 0) * (right.height ?? 0) - (left.width ?? 0) * (left.height ?? 0) || title(a, b);
    }
    if (sort === 'recent') return appliedAt(b).localeCompare(appliedAt(a)) || title(a, b);
    if (sort === 'cell') return a.subtitle.localeCompare(b.subtitle, 'ko-KR', { numeric: true }) || title(a, b);
    return title(a, b);
  });
  return { total: results.length, items: results.slice((page - 1) * pageSize, page * pageSize), page, pageSize, originCounts, categoryCounts, subcategoryCounts };
}
