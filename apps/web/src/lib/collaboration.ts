import { supabase } from './supabase';
import { accountStorage, getAccountScope, isCurrentAccountScope } from './accountStorage';
import { getScopedAccessToken } from './personalDataScope';
import { isLocalAdmin } from './localAdmin';
import type { ContentChange, ContentCommandResult, ContentEntity, ContentManagement, ContentSnapshot } from './collaborationTypes';

const unconfiguredServerMessage = '공동 편집 서버가 설정 안 됨';
const publishedCacheKey = (documentId: string) => `mff-data-hub:collab-cache:v1:${documentId}`;
let supportsConditionalRead = true;

export function readCachedPublishedContent(documentId: string): ContentSnapshot | null {
  if (isLocalAdmin()) return null;
  try {
    const cached = JSON.parse(accountStorage.getItem(publishedCacheKey(documentId)) ?? 'null') as ContentSnapshot | null;
    // A cached release can be viewed but cannot authorize a server write.
    if (cached?.document?.id === documentId && cached.document.visibility === 'public'
      && cached.release && Array.isArray(cached.entities)) {
      return { ...cached, role: 'viewer' };
    }
  } catch { /* Use basic content if the optional cache cannot be read. */ }
  return null;
}

function cachePublishedContent(snapshot: ContentSnapshot) {
  try {
    if (snapshot.release && snapshot.document.visibility === 'public') {
      accountStorage.setItem(publishedCacheKey(snapshot.document.id), JSON.stringify(snapshot));
    } else {
      accountStorage.removeItem(publishedCacheKey(snapshot.document.id));
    }
  } catch { /* Optional cache failures do not invalidate a server read. */ }
}

export function stableContentJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableContentJson).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, entry]) => `${JSON.stringify(key)}:${stableContentJson(entry)}`).join(',')}}`;
  return JSON.stringify(value) ?? 'null';
}

export function diffContentEntities(base: ContentEntity[], proposed: ContentEntity[]): ContentChange[] {
  const before = new Map(base.map((entity) => [entity.id, entity]));
  const after = new Map(proposed.map((entity) => [entity.id, entity]));
  const changes: ContentChange[] = [];
  for (const [id, entity] of after) {
    const old = before.get(id);
    if (entity.deleted) {
      if (old && !old.deleted) changes.push({ id, expectedVersion: old.version, payload: null });
    } else if (!old || old.deleted || stableContentJson(old.payload) !== stableContentJson(entity.payload)) {
      changes.push({ id, expectedVersion: old?.version ?? 0, payload: entity.payload });
    }
  }
  for (const [id, entity] of before) {
    if (!entity.deleted && !after.has(id)) changes.push({ id, expectedVersion: entity.version, payload: null });
  }
  return changes;
}

export function overlayContentChanges(base: ContentEntity[], changes: ContentChange[]): ContentEntity[] {
  const rows = new Map(base.map((entity) => [entity.id, entity]));
  for (const change of changes) {
    const before = rows.get(change.id);
    rows.set(change.id, {
      ...before,
      id: change.id,
      payload: change.payload ?? before?.payload ?? {},
      version: before?.version ?? change.expectedVersion,
      deleted: change.payload === null,
    });
  }
  return [...rows.values()];
}

export function stageContentChanges(base: ContentEntity[], pending: ContentChange[], changes: ContentChange[]): ContentChange[] {
  const baseById = new Map(base.map((entity) => [entity.id, entity]));
  const staged = new Map(pending.map((change) => [change.id, change]));
  for (const change of changes) {
    const original = baseById.get(change.id);
    const previous = staged.get(change.id);
    const expectedVersion = previous?.expectedVersion ?? change.expectedVersion;
    if ((!original || original.deleted) && change.payload === null) staged.delete(change.id);
    else if (original && !original.deleted && change.payload !== null && stableContentJson(original.payload) === stableContentJson(change.payload)) staged.delete(change.id);
    else staged.set(change.id, { ...change, expectedVersion });
  }
  return [...staged.values()];
}

function contentErrorMessage(error: unknown) {
  return (error as { message?: string } | null)?.message ?? String(error);
}

export function isContentConnectionError(error: unknown) {
  const message = contentErrorMessage(error);
  return message === unconfiguredServerMessage || /fetch|network|ERR_NAME_NOT_RESOLVED/i.test(message);
}

export function contentError(error: unknown): string {
  const value = error as { message?: string; code?: string };
  const message = contentErrorMessage(error);
  if (value?.code === 'PGRST202' || message.includes('schema cache')) return '공동 편집 서버 설정 확인 불가 · 잠시 후 다시 시도';
  if (value?.code === '42501' || /permission|access denied|sign in required/i.test(message)) return '이 작업의 권한이 없거나 로그인 만료됨 · 계정과 편집 권한 확인 필요';
  if (message !== unconfiguredServerMessage && isContentConnectionError(error)) return '서버에 연결 실패 · 입력 내용은 유지됨 · 연결 후 다시 저장 필요';
  if (/unresolved|appearance/i.test(message)) return `캐릭터 또는 유니폼 연결 확인 필요 ${message}`;
  if (/duplicate|restriction|invalid|missing/i.test(message)) return `자료 검증 통과 실패 ${message}`;
  return message;
}

async function rpc<T>(name: string, params: Record<string, unknown>, authenticated: boolean): Promise<T> {
  if (!supabase) throw new Error(unconfiguredServerMessage);
  const scope = getAccountScope();
  const token = scope.userId ? await getScopedAccessToken(scope) : null;
  if (authenticated && !token) throw new Error('로그인 후 사용 가능');
  if (!isCurrentAccountScope(scope)) throw new Error('계정 변경됨 · 다시 시도');
  let request = supabase.rpc(name, params);
  if (token) request = request.setHeader('Authorization', `Bearer ${token}`);
  const { data, error } = await request;
  if (!isCurrentAccountScope(scope)) throw new Error('계정 변경됨 · 다시 시도');
  if (error) throw error;
  return data as T;
}

export async function readContent(documentId: string, mode: 'published' | 'draft') {
  if (isLocalAdmin()) {
    const { readLocalContent } = await import('./localContent');
    return readLocalContent(documentId, mode);
  }
  const owner = getAccountScope();
  const cached = mode === 'published' ? readCachedPublishedContent(documentId) : null;
  type SnapshotResponse = Omit<ContentSnapshot, 'entities'> & { entities: ContentEntity[] | null };
  let response: SnapshotResponse | undefined;
  try {
    if (cached?.release && supportsConditionalRead) {
      try {
        response = await rpc<SnapshotResponse>('collab_read_if_changed', {
          p_document_id: documentId, p_known_release_id: cached.release.id,
        }, false);
      } catch (error) {
        const code = (error as {code?: string} | null)?.code;
        if (code !== 'PGRST202' && code !== '42883') throw error;
        supportsConditionalRead = false;
        if (!isCurrentAccountScope(owner)) throw new Error('계정 변경됨 · 다시 시도');
      }
    }
    response ??= await rpc<ContentSnapshot>('collab_read', { p_document_id: documentId, p_mode: mode }, mode === 'draft');
  } catch (error) {
    if (cached && isCurrentAccountScope(owner) && (error as {code?: string} | null)?.code === '42501') {
      try { accountStorage.removeItem(publishedCacheKey(documentId)); } catch { /* Optional cache. */ }
    }
    throw error;
  }
  if (!isCurrentAccountScope(owner)) throw new Error('계정 변경됨 · 다시 시도');
  if (!response?.document || response.document.id !== documentId) throw new Error('서버 자료 형식 오류');
  if (response.entities === null && cached?.release && response.release?.id === cached.release.id) {
    const snapshot = { ...response, entities: cached.entities };
    if (snapshot.document.visibility !== 'public') cachePublishedContent(snapshot);
    return snapshot;
  }
  if (!Array.isArray(response.entities)) throw new Error('서버 자료 형식 오류');
  const snapshot = response as ContentSnapshot;
  if (mode === 'published' && (snapshot.release || cached)) cachePublishedContent(snapshot);
  return snapshot;
}

export function commandContent(documentId: string, operation: string, payload: Record<string, unknown>, requestId = crypto.randomUUID()) {
  if (isLocalAdmin()) return import('./localContent').then(({ commandLocalContent }) => commandLocalContent(documentId, operation, payload, requestId));
  return rpc<ContentCommandResult>('collab_command', { p_document_id: documentId, p_operation: operation, p_payload: payload, p_request_id: requestId }, true);
}

/** Release history and the caller's own proposals (anyone who can read the document). */
export function historyContent(documentId: string) {
  if (isLocalAdmin()) return import('./localContent').then(({ localContentHistory }) => localContentHistory(documentId));
  return rpc<Pick<ContentManagement, 'releases' | 'proposals'>>('collab_history', { p_document_id: documentId }, false);
}

export function manageContent(documentId: string) {
  if (isLocalAdmin()) return import('./localContent').then(({ manageLocalContent }) => manageLocalContent(documentId));
  return rpc<ContentManagement>('collab_manage', { p_document_id: documentId }, true);
}

export function releaseEntities(payload: unknown): ContentEntity[] {
  const rows = Array.isArray(payload) ? payload : payload && typeof payload === 'object' && 'entities' in payload ? (payload as { entities: unknown }).entities : [];
  return Array.isArray(rows) ? rows.filter((row): row is ContentEntity => Boolean(row && typeof row.id === 'string' && typeof row.payload === 'object' && row.payload !== null)) : [];
}
