import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchJsonWithRetry, runLimited } from './network';
import { fetchCharacterSkillPayloads } from './appearanceSync';

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('bounded sync transport without external requests', () => {
  it('caps concurrent workers and visits every input once', async () => {
    let active = 0;
    let maximum = 0;
    const visited: number[] = [];
    await runLimited([1, 2, 3, 4, 5], 2, async item => {
      active += 1; maximum = Math.max(maximum, active);
      await Promise.resolve(); visited.push(item); active -= 1;
    });
    expect(maximum).toBe(2);
    expect(visited.sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it('retries transient HTTP errors with the existing bounded attempts', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response('', { status: 503 })).mockResolvedValueOnce(new Response('', { status: 503 })).mockResolvedValue(new Response('{"ok":true}'));
    vi.stubGlobal('fetch', fetchMock);
    const result = fetchJsonWithRetry('https://example.test/skills');
    await vi.runAllTimersAsync();
    expect(await result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('keeps portrait requests ordered and rejects mismatched source identities', async () => {
    const fetchMock = vi.fn(async (url: string) => new Response(JSON.stringify({ portrait: url.split('/').at(-2) })));
    vi.stubGlobal('fetch', fetchMock);
    expect(await fetchCharacterSkillPayloads('https://example.test', ['hero1', 'hero2'])).toEqual([{ portrait: 'hero1' }, { portrait: 'hero2' }]);
    fetchMock.mockImplementation(async () => new Response('{"portrait":"wrong"}'));
    await expect(fetchCharacterSkillPayloads('https://example.test', ['hero1'])).rejects.toThrow(/response mismatch/);
  });

  it('allows an unpublished skill response for an unnamed uniform only', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })));
    const pending = fetchCharacterSkillPayloads('https://example.test', ['hero1'], new Set(['hero1']));
    await vi.runAllTimersAsync();
    expect(await pending).toEqual([]);
    const named = expect(fetchCharacterSkillPayloads('https://example.test', ['hero1'])).rejects.toThrow(/404/);
    await vi.runAllTimersAsync();
    await named;
  });
});
