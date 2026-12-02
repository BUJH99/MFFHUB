import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

export type SourceReviewSource = 'thanosvibs' | 'worldboss';
export type SourceReviewChange = {
  characterId?: string;
  appearanceId?: string;
  kind: 'added' | 'removed' | 'updated' | 'overflow';
  details: {
    entityId: string;
    collections: string[];
    fields: string[];
    records: { added: number; removed: number; updated: number };
    omittedEntities?: number;
  };
};
export type SourceReviewManifest = {
  schemaVersion: 1;
  runId: string;
  source: SourceReviewSource;
  status: 'succeeded' | 'failed';
  startedAt: string;
  completedAt: string;
  summary: string;
  changes: SourceReviewChange[];
  totalChangedEntities: number;
  snapshot: {
    sourceUrl: string;
    fetchedAt: string;
    beforeSha256: string | null;
    afterSha256: string | null;
    beforeAvailable: boolean;
    afterAvailable: boolean;
  };
  failure?: { category: string; code?: string; reason: string };
};

type Row = Record<string, unknown>;
type IndexedRow = { value: Row; collection: string; entityId: string; characterId?: string; appearanceId?: string };
const sourceUrls: Record<SourceReviewSource, string> = {
  thanosvibs: 'https://thanosvibs.money',
  worldboss: 'https://thanosvibs.money/api/world-bosses',
};
const ignoredFields = /^(?:syncedAt|createdAt|updatedAt|fetchedAt|source|sourceUrl|pages|assetStats|warnings)$|url$|path$|token|secret|password|authorization|cookie|credential|apiKey/i;
const row = (value: unknown): Row => value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {};
const rows = (value: unknown): Row[] => Array.isArray(value) ? value.map(row) : [];
const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const safeId = (value: unknown) => typeof value === 'string' && /^[a-z0-9][a-z0-9_.:-]{0,199}$/i.test(value) ? value : undefined;

/** Ignore transport/cache metadata and set ordering, retaining gameplay fields. */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).filter(([key]) => !ignoredFields.test(key)).sort(([a], [b]) => a.localeCompare(b)).map(([key, field]) => [key, canonical(field)]));
  }
  return value;
}

function indexSnapshot(source: SourceReviewSource, snapshot: unknown): Map<string, IndexedRow> {
  const data = row(snapshot);
  const result = new Map<string, IndexedRow>();
  const abilities = new Map(rows(data.appearanceAbilities).map((ability) => [ability.id, ability]));
  const collections = source === 'worldboss'
    ? ['bosses']
    : ['characters', 'uniforms', 'attributes', 'artifacts', 'comicCards', 'allianceBattleConditions', 'supports', 'characterEffects', 'appearanceAbilities', 'appearanceAbilityEffects', 'appearanceAbilityCoverage'];
  for (const collection of collections) {
    for (const value of rows(data[collection])) {
      const ability = abilities.get(value.appearanceAbilityId) ?? {};
      const characterId = safeId(collection === 'characters' ? value.id : value.characterId ?? ability.characterId);
      const appearanceId = safeId(value.portraitId ?? ability.portraitId);
      const explicitId = safeId(value.id);
      const identity = explicitId ?? (appearanceId
        ? `${appearanceId}:${String(value.kind ?? '')}:${String(value.sourceKind ?? '')}:${String(value.effectName ?? '')}`
        : `${characterId ?? ''}:${String(value.name ?? value.uniform ?? '')}:${String(value.sourceKind ?? '')}:${String(value.effectName ?? '')}`);
      const key = `${collection}:${hash(identity)}`;
      const entityId = appearanceId ? `appearance:${appearanceId}` : characterId ? `character:${characterId}` : `${collection}:${explicitId ?? hash(identity).slice(0, 16)}`;
      // Duplicate unkeyed effects have separate stable content keys; preserve every change.
      const finalKey = result.has(key) ? `${key}:${hash(canonical(value))}` : key;
      result.set(finalKey, { value: canonical(value) as Row, collection, entityId, characterId, appearanceId });
    }
  }
  return result;
}

export function diffSourceSnapshots(source: SourceReviewSource, before: unknown, after: unknown): SourceReviewChange[] {
  const oldRows = indexSnapshot(source, before);
  const newRows = indexSnapshot(source, after);
  const groups = new Map<string, SourceReviewChange>();
  for (const key of new Set([...oldRows.keys(), ...newRows.keys()])) {
    const oldRow = oldRows.get(key);
    const newRow = newRows.get(key);
    if (oldRow && newRow && hash(oldRow.value) === hash(newRow.value)) continue;
    const current = newRow ?? oldRow!;
    const kind = !oldRow ? 'added' : !newRow ? 'removed' : 'updated';
    const group = groups.get(current.entityId) ?? {
      ...(current.characterId ? { characterId: current.characterId } : {}),
      ...(current.appearanceId ? { appearanceId: current.appearanceId } : {}),
      kind,
      details: { entityId: current.entityId, collections: [], fields: [], records: { added: 0, removed: 0, updated: 0 } },
    };
    group.details.records[kind]++;
    if (!group.details.collections.includes(current.collection)) group.details.collections.push(current.collection);
    const fields = new Set([...Object.keys(oldRow?.value ?? {}), ...Object.keys(newRow?.value ?? {})]);
    for (const field of fields) {
      if (JSON.stringify(oldRow?.value[field]) !== JSON.stringify(newRow?.value[field]) && !group.details.fields.includes(field)) group.details.fields.push(field);
    }
    const kinds = Object.values(group.details.records).filter((count) => count > 0).length;
    group.kind = kinds > 1 ? 'updated' : kind;
    groups.set(current.entityId, group);
  }
  return [...groups.values()].sort((a, b) => a.details.entityId.localeCompare(b.details.entityId)).map((change) => ({
    ...change,
    details: { ...change.details, collections: change.details.collections.sort(), fields: change.details.fields.sort() },
  }));
}

export function createSourceReviewManifest(options: {
  source: SourceReviewSource;
  before: unknown;
  after: unknown;
  startedAt: string;
  completedAt: string;
  runId?: string;
  error?: unknown;
}): SourceReviewManifest {
  // An unreadable/missing result is unknown, not evidence that every source row was deleted.
  const allChanges = options.after == null ? [] : diffSourceSnapshots(options.source, options.before, options.after);
  // Uploads match collab_command's 2,000-change bound. Overflow remains explicit.
  const changes = allChanges.length <= 2000 ? allChanges : [
    ...allChanges.slice(0, 1999),
    { kind: 'overflow' as const, details: { entityId: 'additional-changes', collections: [], fields: [], records: { added: 0, removed: 0, updated: 0 }, omittedEntities: allChanges.length - 1999 } },
  ];
  const failed = options.error !== undefined;
  const failure = row(options.error);
  const code = typeof failure.code === 'string' && /^[A-Z][A-Z0-9_]{0,39}$/.test(failure.code) ? failure.code : undefined;
  const category = options.error instanceof Error && /^[a-z]+error$/i.test(options.error.name) ? options.error.name : 'Error';
  const errorMessage = options.error instanceof Error ? options.error.message.toLowerCase() : '';
  const reason = /ffmpeg|webp/.test(errorMessage) ? '이미지 처리 도구 실행에 실패했습니다.'
    : /fetch|network|timeout|timed out|econn/.test(`${errorMessage} ${code?.toLowerCase() ?? ''}`) ? '원천 데이터 요청에 실패했습니다.'
      : /invalid|parse|json|validation|duplicate|join|canonical/.test(errorMessage) ? '원천 데이터 형식 또는 연결 검증에 실패했습니다.'
        : /enoent|eacces|eperm|enospc/.test(code?.toLowerCase() ?? '') ? '수집 파일을 읽거나 저장하지 못했습니다.'
          : '수집이 완료되기 전에 오류가 발생했습니다. 실행 로그를 확인해 주세요.';
  return {
    schemaVersion: 1, runId: options.runId ?? randomUUID(), source: options.source,
    status: failed ? 'failed' : 'succeeded', startedAt: options.startedAt, completedAt: options.completedAt,
    summary: `${options.source} 수집 ${failed ? '실패' : '완료'} · 변경 항목 ${allChanges.length}개${allChanges.length > 2000 ? ' (일부 항목 요약)' : ''}${failed ? ` · ${reason}` : ''}`,
    changes, totalChangedEntities: allChanges.length,
    // This records source/fetch provenance like raw_source_snapshots, without raw data or credentials.
    snapshot: {
      sourceUrl: sourceUrls[options.source], fetchedAt: options.completedAt,
      beforeSha256: options.before == null ? null : hash(canonical(options.before)),
      afterSha256: options.after == null ? null : hash(canonical(options.after)),
      beforeAvailable: options.before != null, afterAvailable: options.after != null,
    },
    ...(failed ? { failure: { category, ...(code ? { code } : {}), reason } } : {}),
  };
}

async function readSnapshot(file: string): Promise<unknown> {
  try { return JSON.parse(await readFile(file, 'utf8')); } catch { return undefined; }
}

export async function writeSourceReviewManifest(projectRoot: string, manifest: SourceReviewManifest): Promise<string> {
  const safeRunId = /^[0-9a-f-]+$/i.test(manifest.runId) ? manifest.runId.slice(0, 8).toLowerCase() : hash(manifest.runId).slice(0, 8);
  const folder = `source-sync-${manifest.startedAt.replace(/[^0-9TZ]/g, '')}-${safeRunId}`;
  const target = path.join(projectRoot, 'output', folder, 'logs', 'source-review.json');
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, `${JSON.stringify(manifest, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
  return target;
}

/** Wrap existing sync writers; records partial snapshot changes on failure without DB writes. */
export async function runSourceSyncWithReview<T>(options: {
  source: SourceReviewSource;
  projectRoot: string;
  snapshotPath: string;
}, run: () => Promise<T>): Promise<T> {
  const startedAt = new Date().toISOString();
  const before = await readSnapshot(options.snapshotPath);
  let output!: T;
  let error: unknown;
  let failed = false;
  try { output = await run(); } catch (caught) { error = caught; failed = true; }
  const after = await readSnapshot(options.snapshotPath);
  const manifest = createSourceReviewManifest({ source: options.source, before, after, startedAt, completedAt: new Date().toISOString(), ...(failed ? { error: error ?? new Error('Sync failed') } : {}) });
  const manifestPath = await writeSourceReviewManifest(options.projectRoot, manifest);
  console.log(`[mff] Source review: ${manifestPath}`);
  console.log(`[mff] ${manifest.summary}. 공동 편집 관리 화면에서 검토 파일을 가져올 수 있습니다.`);
  if (failed) throw error;
  return output;
}

export type SourceReviewListing = Pick<SourceReviewManifest, 'source' | 'status' | 'summary' | 'completedAt' | 'totalChangedEntities'> & { path: string };
export async function listSourceReviewManifests(projectRoot: string): Promise<SourceReviewListing[]> {
  const outputRoot = path.join(projectRoot, 'output');
  const folders = await readdir(outputRoot, { withFileTypes: true }).catch(() => []);
  const reviews: SourceReviewListing[] = [];
  for (const folder of folders.filter((entry) => entry.isDirectory() && /^source-sync-[0-9TZ]+-[a-f0-9]{8}$/.test(entry.name))) {
    const file = path.join(outputRoot, folder.name, 'logs', 'source-review.json');
    const value = row(await readSnapshot(file));
    if (!['thanosvibs', 'worldboss'].includes(String(value.source)) || !['succeeded', 'failed'].includes(String(value.status)) || typeof value.completedAt !== 'string' || typeof value.totalChangedEntities !== 'number') continue;
    reviews.push({ source: value.source as SourceReviewSource, status: value.status as 'succeeded' | 'failed', summary: typeof value.summary === 'string' ? value.summary : '', completedAt: value.completedAt, totalChangedEntities: value.totalChangedEntities, path: file });
  }
  return reviews.sort((a, b) => b.completedAt.localeCompare(a.completedAt)).slice(0, 30);
}
