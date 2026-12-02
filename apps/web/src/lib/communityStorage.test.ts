import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryStorage } from '../test/memoryStorage';
import { boardStorageKey, normalizePost, readLocalPosts, writeLocalPosts, type BoardPost } from './boardPosts';
import {
  buildRankings,
  mergeEntries,
  normalizeEntry,
  readLocalEntries,
  userScoreStorageKey,
  writeLocalEntries,
  type ScoreEntry,
} from './userScores';

const post: BoardPost = { id: 'post-1', userId: 'user-1', authorNickname: 'Tester', category: 'notice', title: 'Title', body: 'Body', isPinned: true, createdAt: '2026-09-01T00:00:00Z', updatedAt: '2026-09-02T00:00:00Z' };
const score: ScoreEntry = { userId: 'user-1', playerNickname: 'Tester', scoreDate: '2026-09-01', content: 'ABX', score: 900, memo: 'saved', isPublic: true, updatedAt: '2026-09-02T00:00:00Z' };

beforeEach(() => vi.stubGlobal('window', { localStorage: createMemoryStorage() }));
afterEach(() => vi.unstubAllGlobals());

describe('community local data and server-row boundaries', () => {
  it('round-trips every local post field without resetting ownership, timestamps or pinned state', () => {
    writeLocalPosts([post]);
    expect(readLocalPosts()).toEqual([post]);
  });

  it('round-trips every local score field without resetting its date, player or privacy', () => {
    writeLocalEntries([score]);
    expect(readLocalEntries()).toEqual([score]);
  });

  it('still decodes snake_case database rows', () => {
    expect(normalizePost({ ...post, user_id: 'server', author_nickname: 'Server', is_pinned: false, created_at: post.createdAt, updated_at: post.updatedAt })).toEqual({ ...post, userId: 'server', authorNickname: 'Server', isPinned: false });
    expect(normalizeEntry({ user_id: score.userId, player_nickname: score.playerNickname, score_date: score.scoreDate, content: score.content, score: '900', memo: score.memo, is_public: score.isPublic, updated_at: score.updatedAt })).toEqual(score);
  });

  it('preserves good rows when another local row is malformed', () => {
    window.localStorage.setItem(boardStorageKey, JSON.stringify([null, {}, post]));
    window.localStorage.setItem(userScoreStorageKey, JSON.stringify([null, { content: 'PVP' }, score]));
    expect(readLocalPosts()).toEqual([post]);
    expect(readLocalEntries()).toEqual([score]);
  });

  it.each(['{', '{}', 'null', '42'])('tolerates corrupt or non-array saved data: %s', (raw) => {
    window.localStorage.setItem(boardStorageKey, raw);
    window.localStorage.setItem(userScoreStorageKey, raw);
    expect(readLocalPosts()).toEqual([]);
    expect(readLocalEntries()).toEqual([]);
  });

  it('coerces invalid scores to zero and keeps valid non-negative integer scores', () => {
    for (const value of ['bad', Infinity, -10]) expect(normalizeEntry({ ...score, score: value })?.score).toBe(0);
    expect(normalizeEntry({ ...score, score: 1.7 })?.score).toBe(2);
  });

  it('overrides the same player/date/mode only, and builds per-date rankings', () => {
    const otherDate = { ...score, scoreDate: '2026-09-02', score: 5000 };
    const abl = { ...score, content: 'ABL' as const, score: 200 };
    const override = { ...score, score: 1000 };
    const merged = mergeEntries([score, otherDate, abl], [override]);
    expect(merged).toEqual([override, otherDate, abl]);
    expect(buildRankings(merged, score.scoreDate, score.userId)).toEqual([{ userId: 'user-1', playerNickname: 'Tester', total: 1200, scores: { ABX: 1000, ABL: 200, 'Infinity Challenge': 0 }, isMine: true }]);
  });
});
