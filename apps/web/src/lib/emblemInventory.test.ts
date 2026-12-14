import { emblemById, emblemCatalog, emblemCollections, emblemLevelTable, emblemUnaffiliatedLogoUrl } from '@mff-data-hub/data';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMemoryStorage } from '../test/memoryStorage';
import { accountStorage, getAccountScope, getAccountStorageKey, isCurrentAccountScope, setAccountScope, subscribeScopedAccountData } from './accountStorage';
import {
  emblemInventoryStorageKey, emblemStarMilestones, getEmblemStars, getEmblemStatValue, getEmblemUpgradeCost,
  normalizeEmblemInventory, readEmblemInventory, summarizeEmblemInventory, writeEmblemInventory,
} from './emblemInventory';

const peter = 'emblem-peter-parker';
const thanos = 'emblem-thanos';
const proxima = 'emblem-proxima-midnight';
const dwarf = 'emblem-black-dwarf';
const ebony = 'emblem-ebony-maw';

describe('emblem inventory storage', () => {
  afterEach(() => {
    setAccountScope(null);
    vi.unstubAllGlobals();
  });

  it('keeps only known IDs with integer levels from 1 to 60', () => {
    expect(normalizeEmblemInventory({ version: 1, levels: {
      [peter]: 1, [thanos]: 60, [proxima]: 0, [dwarf]: 61, [ebony]: 12.5,
      'emblem-corvus-glaive': '20', 'unknown-emblem': 15,
    } })).toEqual({ version: 1, levels: { [peter]: 1, [thanos]: 60 } });
    for (const input of [undefined, null, [], { version: 2, levels: { [peter]: 20 } }, { version: 1, levels: [] }]) {
      expect(normalizeEmblemInventory(input)).toEqual({ version: 1, levels: {} });
    }
  });

  it('keeps guest, signed-in and switched accounts isolated while offline', () => {
    const localStorage = createMemoryStorage();
    vi.stubGlobal('window', Object.assign(new EventTarget(), { localStorage }));
    vi.stubGlobal('navigator', { onLine: false });
    localStorage.setItem(getAccountStorageKey(emblemInventoryStorageKey), '{invalid');
    expect(readEmblemInventory().levels).toEqual({});
    const unrelatedKey = 'mff-data-hub:my-character-builds:v1';
    accountStorage.setItem(unrelatedKey, '{"untouched":true}');
    writeEmblemInventory({ [peter]: 20, [thanos]: 0 });
    expect(localStorage.getItem(getAccountStorageKey(emblemInventoryStorageKey))).toBe(JSON.stringify({ version: 1, levels: { [peter]: 20 } }));

    const refresh = vi.fn(() => readEmblemInventory().levels);
    const unsubscribe = subscribeScopedAccountData([emblemInventoryStorageKey], refresh);
    try {
      const guest = getAccountScope();
      setAccountScope('emblem-alice');
      expect(isCurrentAccountScope(guest)).toBe(false);
      expect(refresh).toHaveLastReturnedWith({});
      writeEmblemInventory({ [thanos]: 60 });
      setAccountScope('emblem-bob');
      expect(refresh).toHaveLastReturnedWith({});
      writeEmblemInventory({ [dwarf]: 25 });
      setAccountScope('emblem-alice');
      expect(refresh).toHaveLastReturnedWith({ [thanos]: 60 });
      writeEmblemInventory({});
      expect(readEmblemInventory().levels).toEqual({});
      setAccountScope(null);
      expect(refresh).toHaveLastReturnedWith({ [peter]: 20 });
      expect(accountStorage.getItem(unrelatedKey)).toBe('{"untouched":true}');
    } finally { unsubscribe(); }
  });
});

describe('emblem levels and collections', () => {
  it('uses the level table at each star boundary and each emblem’s own stat curve', () => {
    expect(emblemStarMilestones.map(getEmblemStars)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect([19, 29, 39, 49, 59].map(getEmblemStars)).toEqual([1, 2, 3, 4, 5]);
    const emblem = emblemById.get(peter)!;
    expect([0, 1, 20, 60].map(level => getEmblemStatValue(emblem, level))).toEqual([0, 2, 4.6, 10]);
    expect(getEmblemStatValue(emblemById.get(proxima)!, 60)).toBe(36);
  });

  it('subtracts cumulative costs and includes initial activation', () => {
    expect(getEmblemUpgradeCost(0, 1)).toEqual({ data: 0, kits: 0, gold: 100_000 });
    expect(getEmblemUpgradeCost(19, 20)).toEqual({ data: 20, kits: 100, gold: 200_000 });
    expect(getEmblemUpgradeCost(20, 60)).toEqual({ data: 1800, kits: 900, gold: 11_700_000 });
    expect(getEmblemUpgradeCost(60, 20)).toEqual({ data: 0, kits: 0, gold: 0 });
  });

  it('progresses passive and unlock milestones using only the collection’s stars', () => {
    const spider = emblemCatalog.filter(emblem => emblem.collectionId === 'amazing-spider-man');
    const before = summarizeEmblemInventory({ [spider[0].id]: 60, [spider[1].id]: 59, [thanos]: 60 });
    expect(before).toMatchObject({ ownedCount: 3, totalStars: 17, collectionStars: 11, allModeOwnedCount: 3, totalPassiveLevel: 0 });
    expect(before.collections['amazing-spider-man']).toMatchObject({ activePassiveLevel: 0, unlockedCount: 1, starsRemaining: 1 });
    expect(before.collections.none).toMatchObject({ ownedCount: 1, totalCount: 5, stars: 6, maxStars: 30, totalUnlockCount: 0 });

    const after = summarizeEmblemInventory({ [spider[0].id]: 60, [spider[1].id]: 60 });
    expect(after.collections['amazing-spider-man']).toMatchObject({
      stars: 12, activePassiveLevel: 1, activePassiveReward: { collectionStars: 12 },
      nextUnlockReward: { collectionStars: 18, rewardKo: '티어-2 승급권' }, unlockedCount: 2, starsRemaining: 6,
    });
    expect(after.investedMaterials).toEqual({ data: 4180, kits: 2100, gold: 28_500_000 });

    const full = summarizeEmblemInventory(Object.fromEntries(emblemCatalog.map(emblem => [emblem.id, 60])));
    expect(full).toMatchObject({ ownedCount: 87, totalCount: 87, totalStars: 522, maxTotalStars: 522, collectionStars: 492,
      maxCollectionStars: 492, allModeOwnedCount: 9, allModeTotalCount: 9, totalPassiveLevel: 18, maxPassiveLevel: 18 });
    expect(full.collections['incredible-hulks']).toMatchObject({ ownedCount: 24, stars: 144, maxStars: 144, totalUnlockCount: 0 });
    expect(full.collections.shield).toMatchObject({ activePassiveLevel: 6, nextUnlockReward: undefined, starsRemaining: 0, unlockedCount: 17 });
  });

  it('keeps mode-scoped buffs separate and adds unrestricted buffs to the World Boss totals', () => {
    const summary = summarizeEmblemInventory({ [ebony]: 60, [proxima]: 1, [peter]: 20 });
    const energy = (row: { buffEn: string }) => row.buffEn === 'Energy Attack';
    expect(summary.statsByMode.all.find(energy)).toMatchObject({ current: 21, ownedCount: 1 });
    expect(summary.statsByMode['world-boss'].find(energy)).toMatchObject({ current: 7, ownedCount: 1 });
    const combined = summary.worldBossCombinedStats.find(energy)!;
    expect(combined).toMatchObject({ current: 28, ownedCount: 2 });
    expect(combined.max).toBeCloseTo(summary.statsByMode.all.find(energy)!.max + summary.statsByMode['world-boss'].find(energy)!.max);
    expect(summary.statsByMode.timeline.find(row => row.buffEn === 'All Resistances')).toMatchObject({ current: 4.6, ownedCount: 1 });
    expect(summary.statsByMode['dimension-rift'].every(row => row.current === 0)).toBe(true);
  });

  it('assigns WBL+ mode scopes independently of collection membership', () => {
    expect(emblemCatalog.filter(emblem => emblem.collectionId === 'none').map(({ id, modeScope }) => [id, modeScope])).toEqual([
      ['emblem-corvus-glaive', 'all'], [ebony, 'all'], [thanos, 'all'], [proxima, 'world-boss'], [dwarf, 'world-boss'],
    ]);
    expect(emblemCatalog.filter(emblem => emblem.modeScope === 'all')).toHaveLength(9);
    for (const emblem of emblemCatalog) {
      const mode = emblemCollections.find(collection => collection.id === emblem.collectionId)?.modeScope ?? 'world-boss';
      expect(emblem.modeScope).toBe(emblem.rarity === 'Mythic' ? 'all' : mode);
    }
  });

  it('contains every reviewed emblem, buff, reward and level without mojibake', () => {
    expect(emblemById.size).toBe(87);
    const sourced = emblemCatalog.filter(emblem => emblem.emblemId !== undefined);
    expect(sourced.sort((a, b) => a.numericId - b.numericId).map(emblem => emblem.emblemId)).toEqual(Array.from({ length: 63 }, (_, index) => 32_000_001 + index));
    expect(new Set(emblemCatalog.map(emblem => emblem.buffEn)).size).toBe(37);
    expect(emblemCatalog.every(emblem => emblem.levels.length === 60)).toBe(true);
    expect(sourced.every(emblem => emblem.farmingSources.length > 0)).toBe(true);
    expect(emblemCollections.map(collection => [collection.nameEn, collection.emblemCount, collection.maxStars, collection.passiveRewards.length, collection.unlockRewards.length])).toEqual([
      ['AMAZING SPIDER-MAN', 23, 138, 6, 23], ['IRON MAN', 18, 108, 6, 18], ['S.H.I.E.L.D.', 17, 102, 6, 17], ['THE INCREDIBLE HULKS', 24, 144, 0, 0],
    ]);
    expect(emblemCollections.every(collection => collection.logoUrl?.startsWith('/mff-assets/emblems/collections/'))).toBe(true);
    expect(emblemUnaffiliatedLogoUrl).toBe('/mff-assets/emblems/collections/wbl-plus.webp');
    const hulks = emblemCatalog.filter(emblem => emblem.collectionId === 'incredible-hulks');
    expect(hulks).toHaveLength(24);
    expect(hulks.every(emblem => emblem.emblemId === undefined && emblem.modeScope === (emblem.rarity === 'Mythic' ? 'all' : 'alliance'))).toBe(true);
    expect(emblemById.get('emblem-skaar')).toMatchObject({ rarity: 'Advanced', buffKo: '냉기 피해량', levels: expect.arrayContaining([1.8]) });
    expect(emblemCollections[0].unlockRewards[0]).toMatchObject({ rewardEn: '6★ Rank Up Ticket', rewardKo: '6★ 진급권' });
    expect(emblemCollections.every(collection => collection.passiveRewards.every(tier => tier.rewards.reduce((sum, reward) => sum + reward.probability, 0) === 100))).toBe(true);
    expect(emblemLevelTable).toHaveLength(60);
    expect(JSON.stringify([emblemCatalog, emblemCollections])).not.toMatch(/â|[\u0080-\u009f\ufffd]|S\.H\.I\.E\.L\.D\. \(S\.H\.I\.E\.L\.D\.\)/);
  });
});
