import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryStorage } from '../test/memoryStorage';
import { getAccountScope, setAccountScope } from './accountStorage';
import { fetchScoreEntries, saveScoreEntry, deleteScoreEntry } from './scoreData';
import { readLocalEntries, type ScoreEntry } from './userScores';

const sdk = vi.hoisted(() => ({ execute: vi.fn(), token: vi.fn(), calls: [] as Array<{ operation: string; payload?: unknown; filters: Array<[string, unknown]>; range?: [number, number]; orders: string[]; headers: Array<[string, string]> }> }));
vi.mock('./personalDataScope', () => ({ getScopedAccessToken: sdk.token }));
vi.mock('./supabase', () => ({ supabase: { from: () => {
  const call = { operation: 'read', filters: [] as Array<[string, unknown]>, orders: [] as string[], headers: [] as Array<[string, string]>, payload: undefined as unknown, range: undefined as [number, number] | undefined };
  const query = {
    select: () => query,
    gte: (key: string, value: unknown) => { call.filters.push([`${key}.gte`, value]); return query; },
    lte: (key: string, value: unknown) => { call.filters.push([`${key}.lte`, value]); return query; },
    eq: (key: string, value: unknown) => { call.filters.push([key, value]); return query; },
    order: (key: string) => { call.orders.push(key); return query; },
    range: (start: number, end: number) => { call.range = [start, end]; return query; },
    setHeader: (name: string, value: string) => { call.headers.push([name, value]); return query; },
    abortSignal: () => query,
    upsert: (payload: unknown) => { call.operation = 'upsert'; call.payload = payload; return query; },
    delete: () => { call.operation = 'delete'; return query; },
    then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => { sdk.calls.push(call); return Promise.resolve(sdk.execute(call)).then(resolve, reject); },
  };
  return query;
} } }));
const row = (index: number) => ({ user_id: `user-${index}`, player_nickname: `사용자 ${index}`, score_date: '2026-10-17', content: 'ABX', score: index + 1, is_public: true });
const entry: ScoreEntry = { userId: 'alice', playerNickname: 'Alice', scoreDate: '2026-10-17', content: 'ABX', score: 500, memo: 'memo', isPublic: false, updatedAt: '2026-10-17T10:00:00Z' };
const range = { start: '2026-10-01', end: '2026-10-18' };
beforeEach(() => {
  vi.clearAllMocks(); sdk.calls.length = 0; sdk.token.mockResolvedValue('alice-token'); sdk.execute.mockResolvedValue({ data: [], error: null });
  vi.stubGlobal('window', { localStorage: createMemoryStorage(), sessionStorage: createMemoryStorage() }); setAccountScope('alice');
});
afterEach(() => { setAccountScope(null); vi.unstubAllGlobals(); });

describe('score server transport', () => {
  it('loads all pages, including rows beyond the old 300-row cap, with a stable order', async () => {
    sdk.execute.mockResolvedValueOnce({ data: Array.from({ length: 500 }, (_, index) => row(index)), error: null }).mockResolvedValueOnce({ data: [row(500), row(501)], error: null });
    const result = await fetchScoreEntries(range, 'public');
    expect(result).toHaveLength(502);
    expect(sdk.calls.map((call) => call.range)).toEqual([[0, 499], [500, 999]]);
    for (const call of sdk.calls) {
      expect(call.orders).toEqual(['score_date', 'user_id', 'content']);
      expect(call.filters).toContainEqual(['is_public', true]);
      expect(call.headers).toContainEqual(['Authorization', 'Bearer alice-token']);
    }
  });
  it('always filters owner rows explicitly, even if the current account is an administrator', async () => {
    await fetchScoreEntries(range, 'own');
    expect(sdk.calls[0].filters).toContainEqual(['user_id', 'alice']);
  });
  it('discards data when the account switches while a read is in flight', async () => {
    sdk.execute.mockImplementation(async () => { setAccountScope('bob'); return { data: [row(1)], error: null }; });
    await expect(fetchScoreEntries(range, 'own')).rejects.toThrow('계정이 변경');
  });
  it('does not present a partially fetched ranking after a later page fails', async () => {
    sdk.execute.mockResolvedValueOnce({ data: Array.from({ length: 500 }, (_, index) => row(index)), error: null }).mockResolvedValueOnce({ data: null, error: { message: 'second page failed' } });
    await expect(fetchScoreEntries(range, 'public')).rejects.toThrow('second page failed');
  });
  it('pins upserts to the captured owner, privacy choice and frozen team JSON', async () => {
    await saveScoreEntry(entry);
    expect(sdk.calls[0]).toMatchObject({ operation: 'upsert', payload: { user_id: 'alice', score_date: '2026-10-17', score: 500, is_public: false, memo: 'memo' }, headers: [['Authorization', 'Bearer alice-token']] });
  });
  it('rejects an attempted cross-account write and invalid scores before making a request', async () => {
    await expect(saveScoreEntry({ ...entry, userId: 'bob' })).rejects.toThrow('현재 계정');
    await expect(saveScoreEntry({ ...entry, score: NaN })).rejects.toThrow('정수');
    expect(sdk.execute).not.toHaveBeenCalled();
  });
  it('checks scope again after credential refresh, before the write starts', async () => {
    const owner = getAccountScope();
    sdk.token.mockImplementation(async () => { setAccountScope('bob'); return 'alice-token'; });
    await expect(saveScoreEntry(entry, owner)).rejects.toThrow('계정이 변경');
    expect(sdk.execute).not.toHaveBeenCalled();
  });
  it('keeps guest scores local and private, even if a caller passes a public flag', async () => {
    setAccountScope(null);
    await saveScoreEntry({ ...entry, isPublic: true });
    expect(readLocalEntries()[0]).toMatchObject({ userId: 'local-user', isPublic: false, score: 500 });
    expect(await fetchScoreEntries(range, 'own')).toHaveLength(1);
    expect(sdk.execute).not.toHaveBeenCalled();
  });
  it('deletes exactly one owner/date/content record without touching other modes', async () => {
    await deleteScoreEntry('2026-10-17', 'ABL');
    expect(sdk.calls[0].filters).toEqual([['user_id', 'alice'], ['score_date', '2026-10-17'], ['content', 'ABL']]);
    expect(sdk.calls[0].headers).toContainEqual(['Authorization', 'Bearer alice-token']);
  });
});
