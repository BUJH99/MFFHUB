import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ContentEntity } from './collaborationTypes';

const mocks = vi.hoisted(() => ({
  scope: { userId: 'user-a', generation: 1 } as { userId: string | null; generation: number },
  current: true,
  token: vi.fn<() => Promise<string | null>>(),
  rpc: vi.fn(),
  storage: new Map<string, string>(),
}));
vi.mock('./supabase', () => ({ supabase: { rpc: mocks.rpc } }));
vi.mock('./accountStorage', () => ({
  getAccountScope: () => mocks.scope,
  isCurrentAccountScope: () => mocks.current,
  accountStorage: {
    getItem: (key: string) => mocks.storage.get(key),
    setItem: (key: string, value: string) => mocks.storage.set(key, value),
    removeItem: (key: string) => mocks.storage.delete(key),
  },
}));
vi.mock('./personalDataScope', () => ({ getScopedAccessToken: mocks.token }));

import { commandContent, contentError, diffContentEntities, manageContent, overlayContentChanges, readContent, releaseEntities, stableContentJson, stageContentChanges } from './collaboration';

const entity = (id: string, version: number, title: string, deleted = false): ContentEntity => ({ id, version, payload: { title }, deleted });
const snapshot = { document: { id: 'tier-pve' }, entities: [entity('a', 2, 'current')], role: 'editor' };
function response(data: unknown, error: unknown = null) {
  const query = { setHeader: vi.fn(), then: (resolve: (value: unknown) => unknown) => Promise.resolve({ data, error }).then(resolve) };
  query.setHeader.mockReturnValue(query);
  mocks.rpc.mockReturnValue(query);
  return query;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.storage.clear();
  mocks.scope = { userId: 'user-a', generation: 1 }; mocks.current = true;
  mocks.token.mockResolvedValue('scoped-token');
  response(snapshot);
});

describe('collaboration change algebra', () => {
  it('compares object keys canonically while preserving ordered arrays', () => {
    expect(stableContentJson({ z: { b: 1, a: 2 }, a: [1, 2] })).toBe(stableContentJson({ a: [1, 2], z: { a: 2, b: 1 } }));
    expect(stableContentJson([1, 2])).not.toBe(stableContentJson([2, 1]));
    expect(diffContentEntities([{ id: 'a', version: 9, payload: { a: 1, b: 2 } }], [{ id: 'a', version: 0, payload: { b: 2, a: 1 } }])).toEqual([]);
  });

  it('uses the server version for edits/deletions and zero for new entries', () => {
    const base = [entity('edit', 8, 'before'), entity('remove', 5, 'gone')];
    const next = [entity('edit', 100, 'after'), entity('new', 100, 'new')];
    expect(diffContentEntities(base, next)).toEqual([
      { id: 'edit', expectedVersion: 8, payload: { title: 'after' } },
      { id: 'new', expectedVersion: 0, payload: { title: 'new' } },
      { id: 'remove', expectedVersion: 5, payload: null },
    ]);
    expect(base[0].payload.title).toBe('before');
  });

  it('resurrects tombstones using their latest version and avoids repeated deletion', () => {
    const base = [entity('restore', 12, 'old', true), entity('deleted', 3, 'old', true)];
    expect(diffContentEntities(base, [entity('restore', 0, 'new'), entity('deleted', 0, 'old', true)])).toEqual([{ id: 'restore', expectedVersion: 12, payload: { title: 'new' } }]);
  });

  it('overlays edits without inventing a server acknowledgement or mutating its base', () => {
    const base = [entity('a', 6, 'old'), entity('b', 4, 'keep')];
    const output = overlayContentChanges(base, [{ id: 'a', expectedVersion: 6, payload: null }, { id: 'c', expectedVersion: 0, payload: { title: 'new' } }]);
    expect(output).toMatchObject([{ id: 'a', version: 6, deleted: true, payload: { title: 'old' } }, { id: 'b', version: 4, deleted: false }, { id: 'c', version: 0, deleted: false }]);
    expect(base[0].deleted).toBe(false);
  });

  it('retains the original CAS version through several unsaved edits', () => {
    const base = [entity('a', 6, 'old')];
    const first = stageContentChanges(base, [], [{ id: 'a', expectedVersion: 6, payload: { title: 'first' } }]);
    const second = stageContentChanges(base, first, [{ id: 'a', expectedVersion: 99, payload: { title: 'second' } }]);
    expect(second).toEqual([{ id: 'a', expectedVersion: 6, payload: { title: 'second' } }]);
    expect(stageContentChanges(base, second, [{ id: 'a', expectedVersion: 99, payload: { title: 'old' } }])).toEqual([]);
  });

  it('cancels an unsaved creation or tombstone resurrection when deleted again', () => {
    const base = [entity('tombstone', 6, 'old', true)];
    const staged = stageContentChanges(base, [], [{ id: 'new', expectedVersion: 0, payload: { title: 'new' } }, { id: 'tombstone', expectedVersion: 6, payload: { title: 'new' } }]);
    expect(stageContentChanges(base, staged, [{ id: 'new', expectedVersion: 0, payload: null }, { id: 'tombstone', expectedVersion: 6, payload: null }])).toEqual([]);
  });

  it('reads both versioned and legacy release snapshots while ignoring malformed rows', () => {
    const rows = [entity('a', 3, 'current')];
    expect(releaseEntities({ schemaVersion: 1, entities: rows })).toEqual(rows);
    expect(releaseEntities(rows)).toEqual(rows);
    expect(releaseEntities({ entities: [null, { id: 1 }, { id: 'missing' }, { id: 'null', payload: null }] })).toEqual([]);
  });
});

describe('collaboration scoped RPC transport', () => {
  const released = {
    ...snapshot, document: { ...snapshot.document, visibility: 'public', publishedReleaseId: 'release-1' },
    release: { id: 'release-1', version: 1 },
  };

  it('reuses the released entities while accepting updated role and document metadata', async () => {
    response(released);
    await readContent('tier-pve', 'published');
    response({ ...released, document: { ...released.document, draftRevision: 7 }, role: 'viewer', entities: null });
    expect(await readContent('tier-pve', 'published')).toMatchObject({ entities: released.entities, role: 'viewer', document: { draftRevision: 7 } });
    expect(mocks.rpc).toHaveBeenLastCalledWith('collab_read_if_changed', { p_document_id: 'tier-pve', p_known_release_id: 'release-1' });

    const next = { ...released, release: { id: 'release-2', version: 2 }, entities: [entity('b', 1, 'replacement')] };
    response(next);
    expect(await readContent('tier-pve', 'published')).toEqual(next);
    response({ ...next, entities: null });
    expect((await readContent('tier-pve', 'published')).entities).toEqual(next.entities);
    expect(mocks.rpc).toHaveBeenLastCalledWith('collab_read_if_changed', { p_document_id: 'tier-pve', p_known_release_id: 'release-2' });
  });

  it('drops the published cache on a permission denial and keeps the server error', async () => {
    response(released);
    await readContent('tier-pve', 'published');
    const error = { code: '42501', message: 'document access denied' };
    response(null, error);
    await expect(readContent('tier-pve', 'published')).rejects.toBe(error);
    expect(mocks.storage.size).toBe(0);
  });

  it('pins the account access token on an authorized read', async () => {
    const query = response(snapshot);
    expect(await readContent('tier-pve', 'draft')).toBe(snapshot);
    expect(mocks.rpc).toHaveBeenCalledWith('collab_read', { p_document_id: 'tier-pve', p_mode: 'draft' });
    expect(query.setHeader).toHaveBeenCalledWith('Authorization', 'Bearer scoped-token');
    expect(mocks.token).toHaveBeenCalledWith(mocks.scope);
  });

  it('allows guest published reads but blocks guest mutations before any request', async () => {
    mocks.scope = { userId: null, generation: 2 };
    await readContent('tier-pve', 'published');
    expect(mocks.token).not.toHaveBeenCalled();
    mocks.rpc.mockClear();
    await expect(commandContent('tier-pve', 'save', {}, 'request-1')).rejects.toThrow('로그인');
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('does not send a request if account scope changes during token acquisition', async () => {
    mocks.token.mockImplementation(async () => { mocks.current = false; return 'old-token'; });
    await expect(readContent('tier-pve', 'draft')).rejects.toThrow('계정 변경됨');
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('discards responses that arrive after account switching', async () => {
    const query = { setHeader: vi.fn(), then: (resolve: (value: unknown) => unknown) => { mocks.current = false; return Promise.resolve({ data: snapshot, error: null }).then(resolve); } };
    query.setHeader.mockReturnValue(query); mocks.rpc.mockReturnValue(query);
    await expect(readContent('tier-pve', 'draft')).rejects.toThrow('계정 변경됨');
  });

  it('keeps a caller-provided request ID unchanged for safe retry', async () => {
    response({ status: 'ok', documentRevision: 12 });
    const payload = { expectedRevision: 11, changes: [{ id: 'a', expectedVersion: 6, payload: null }] };
    await commandContent('tier-pve', 'save', payload, 'fixed-request');
    await commandContent('tier-pve', 'save', payload, 'fixed-request');
    expect(mocks.rpc.mock.calls).toEqual(Array.from({ length: 2 }, () => ['collab_command', { p_document_id: 'tier-pve', p_operation: 'save', p_payload: payload, p_request_id: 'fixed-request' }]));
  });

  it('rejects wrong-document or malformed snapshots', async () => {
    response({ ...snapshot, document: { id: 'tier-pvp' } });
    await expect(readContent('tier-pve', 'published')).rejects.toThrow('자료 형식');
    response({ ...snapshot, entities: null });
    await expect(readContent('tier-pve', 'published')).rejects.toThrow('자료 형식');
  });

  it('propagates server authorization errors and authenticates management reads', async () => {
    const error = { code: '42501', message: 'publisher permission required' };
    response(null, error);
    await expect(manageContent('tier-pve')).rejects.toBe(error);
    expect(mocks.rpc).toHaveBeenCalledWith('collab_manage', { p_document_id: 'tier-pve' });
    expect(contentError(error)).toContain('권한');
    expect(contentError({ code: 'PGRST202', message: 'schema cache' })).toContain('서버 설정');
    expect(contentError(new Error('Failed to fetch'))).toContain('입력 내용은 유지');
  });
});
