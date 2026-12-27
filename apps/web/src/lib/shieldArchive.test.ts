import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { shieldArchiveStore } from './accountEditorStores';
import { getAccountStorageKey, setAccountScope } from './accountStorage';
import { personalKeyForStorage } from './personalization';
import { createDefaultShieldArchive, normalizeShieldArchive, parseShieldArchiveInput, shieldArchiveStats, summarizeShieldArchive } from './shieldArchive';
import { createMemoryStorage } from '../test/memoryStorage';

const full = Object.fromEntries(shieldArchiveStats.map(({ id, max }) => [id, max]));

describe('shield archive values', () => {
  it('lists the eight in-game effects with their maximums and starts every account at zero', () => {
    expect(shieldArchiveStats.map(({ side, max }) => [side, max])).toEqual([
      ['offense', 4950], ['offense', 1100], ['offense', 1100], ['offense', 1295],
      ['defense', 5000], ['defense', 1100], ['defense', 1150], ['defense', 1280],
    ]);
    expect(Object.values(createDefaultShieldArchive())).toEqual(Array(8).fill(0));
  });

  it('keeps saved values inside 0…max and drops damaged or unknown ones', () => {
    expect(normalizeShieldArchive({ attack: 4951, accuracy: -5, criticalRate: '420', criticalDamage: 10.9, defense: 'x', dodge: Infinity, extra: 3 }))
      .toEqual({ ...createDefaultShieldArchive(), attack: 4950, criticalRate: 420, criticalDamage: 10 });
    for (const broken of [undefined, null, 7, 'text', []]) expect(normalizeShieldArchive(broken)).toEqual(createDefaultShieldArchive());
  });

  it.each([
    ['', 0], ['0', 0], ['042', 42], ['1,100', 1100], [' 300 ', 300], ['1101', 1100], ['99999999999999999999', 1100], ['450.5', 450],
    ['-1', null], ['4-', null], ['abc', null], ['1e3', null],
  ])('reads the typed text %j as %j', (text, expected) => {
    expect(parseShieldArchiveInput(text, 1100)).toBe(expected);
  });

  it('averages ratios instead of points and shows 100% only when everything is full', () => {
    expect(summarizeShieldArchive(createDefaultShieldArchive())).toEqual({ total: 0, offense: 0, defense: 0, full: 0 });
    expect(summarizeShieldArchive(normalizeShieldArchive({ accuracy: 1100 }))).toEqual({ total: 13, offense: 25, defense: 0, full: 1 });
    expect(summarizeShieldArchive(normalizeShieldArchive(full))).toEqual({ total: 100, offense: 100, defense: 100, full: 8 });
    expect(summarizeShieldArchive(normalizeShieldArchive({ ...full, attack: 4949 }))).toMatchObject({ total: 99, offense: 99, full: 7 });
  });
});

describe('shield archive storage', () => {
  let local: Storage;
  beforeEach(() => {
    local = createMemoryStorage();
    vi.stubGlobal('window', { localStorage: local, sessionStorage: createMemoryStorage(), location: { pathname: '/', search: '', hash: '' }, history: { state: null, replaceState: vi.fn() } });
  });
  afterEach(() => { setAccountScope(null); vi.unstubAllGlobals(); });

  it('saves per account and syncs under its own content key', () => {
    const { storageKey } = shieldArchiveStore;
    setAccountScope('alice');
    shieldArchiveStore.write(normalizeShieldArchive({ attack: 1200 }));
    expect(JSON.parse(local.getItem(getAccountStorageKey(storageKey))!)).toMatchObject({ attack: 1200 });
    setAccountScope('bob');
    expect(shieldArchiveStore.read()).toEqual(createDefaultShieldArchive());
    setAccountScope('alice');
    expect(shieldArchiveStore.read().attack).toBe(1200);
    expect(personalKeyForStorage(storageKey)?.contentKey).toBe('character_info.shield_archive');
  });
});
