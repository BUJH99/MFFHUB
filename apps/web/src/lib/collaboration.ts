import { supabase } from './supabase';
import { accountStorage, getAccountScope, isCurrentAccountScope } from './accountStorage';
import { getScopedAccessToken } from './personalDataScope';
import type { ContentChange, ContentCommandResult, ContentEntity, ContentManagement, ContentSnapshot } from './collaborationTypes';

const unconfiguredServerMessage = '공동 편집 서버가 설정되지 않았습니다.';
const publishedCacheKey = (documentId: string) => `mff-data-hub:collab-cache:v1:${documentId}`;

export function readCachedPublishedContent(documentId: string): ContentSnapshot | null {
  try {
    const cached = JSON.parse(accountStorage.getItem(publishedCacheKey(documentId)) ?? 'null') as ContentSnapshot | null;
    // A cached release can be viewed but cannot authorize a server write.
    if (cached?.document?.id === documentId && cached.release && Array.isArray(cached.entities)) {
      return { ...cached, role: 'viewer' };
    }
  } catch { /* Use basic content if the optional cache cannot be read. */ }
  return null;
}

export function cachePublishedContent(snapshot: ContentSnapshot) {
  try {
    if (snapshot.release) accountStorage.setItem(publishedCacheKey(snapshot.document.id), JSON.stringify(snapshot));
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
  if (value?.code === 'PGRST202' || message.includes('schema cache')) return '공동 편집 서버 설정을 확인할 수 없습니다. 잠시 후 다시 시도해 주세요.';
  if (value?.code === '42501' || /permission|access denied|sign in required/i.test(message)) return '이 작업의 권한이 없거나 로그인이 만료되었습니다. 계정과 편집 권한을 확인해 주세요.';
  if (message !== unconfiguredServerMessage && isContentConnectionError(error)) return '서버에 연결하지 못했습니다. 입력 내용은 유지됩니다. 연결 후 다시 저장해 주세요.';
  if (/unresolved|appearance/i.test(message)) return `캐릭터 또는 유니폼 연결을 확인해 주세요. ${message}`;
  if (/duplicate|restriction|invalid|missing/i.test(message)) return `자료 검증을 통과하지 못했습니다. ${message}`;
  return message;
}

async function rpc<T>(name: string, params: Record<string, unknown>, authenticated: boolean): Promise<T> {
  if (!supabase) throw new Error(unconfiguredServerMessage);
  const scope = getAccountScope();
  const token = scope.userId ? await getScopedAccessToken(scope) : null;
  if (authenticated && !token) throw new Error('로그인 후 사용할 수 있습니다.');
  if (!isCurrentAccountScope(scope)) throw new Error('계정이 변경되었습니다. 다시 시도해 주세요.');
  let request = supabase.rpc(name, params);
  if (token) request = request.setHeader('Authorization', `Bearer ${token}`);
  const { data, error } = await request;
  if (!isCurrentAccountScope(scope)) throw new Error('계정이 변경되었습니다. 다시 시도해 주세요.');
  if (error) throw error;
  return data as T;
}

export async function readContent(documentId: string, mode: 'published' | 'draft') {
  const result = await rpc<ContentSnapshot>('collab_read', { p_document_id: documentId, p_mode: mode }, mode === 'draft');
  if (!result?.document || result.document.id !== documentId || !Array.isArray(result.entities)) throw new Error('서버 자료 형식이 올바르지 않습니다.');
  return result;
}

export function commandContent(documentId: string, operation: string, payload: Record<string, unknown>, requestId = crypto.randomUUID()) {
  return rpc<ContentCommandResult>('collab_command', { p_document_id: documentId, p_operation: operation, p_payload: payload, p_request_id: requestId }, true);
}

export function manageContent(documentId: string) {
  return rpc<ContentManagement>('collab_manage', { p_document_id: documentId }, true);
}

export function releaseEntities(payload: unknown): ContentEntity[] {
  const rows = Array.isArray(payload) ? payload : payload && typeof payload === 'object' && 'entities' in payload ? (payload as { entities: unknown }).entities : [];
  return Array.isArray(rows) ? rows.filter((row): row is ContentEntity => Boolean(row && typeof row.id === 'string' && typeof row.payload === 'object' && row.payload !== null)) : [];
}
