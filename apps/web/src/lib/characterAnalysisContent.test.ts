import { describe, expect, it } from 'vitest';
import { catalogCharacters, type CatalogCharacter } from '@mff-data-hub/data';
import { buildTierBoard } from './analysisBoards';
import { buildAnalysisDataset } from './characterAnalysis';
import {
  buildAllianceContentAnalysis,
  buildOverviewTierSummary,
  buildOverviewUniformSummary,
  buildPvpAnalysis,
  buildTierListAnalysisBundle,
  buildTierModeAnalysis,
  buildWorldBossAnalysis,
  readLiveAnalysisContext,
} from './characterAnalysisContent';

const mockCatalog: CatalogCharacter[] = [
  {
    id: 'doctorstrange',
    name: '닥터 스트레인지',
    imageUrl: '/ds.webp',
    type: 'Blast',
    side: 'Hero',
    tags: [],
    sourceStatus: 'manual',
    uniforms: [
      { name: 'Modern', baseCharacter: true },
      { name: 'Zombie Strange' },
      { name: 'Multiverse of Madness' },
    ],
  },
  {
    id: 'valkyrie',
    name: '발키리',
    imageUrl: '/valk.webp',
    type: 'Combat',
    side: 'Hero',
    tags: [],
    sourceStatus: 'manual',
    uniforms: [
      { name: 'Modern', baseCharacter: true },
      { name: 'Love and Thunder' },
    ],
  },
  {
    id: 'sentry',
    name: '센트리',
    imageUrl: '/sentry.webp',
    type: 'Universal',
    side: 'Hero',
    tags: [],
    sourceStatus: 'manual',
    uniforms: [
      { name: 'Modern', baseCharacter: true },
      { name: 'Darkness Merged' },
    ],
  },
];

describe('gameplay-connected analysis engine', () => {
  it('ranks the PVP letter tiers from SS to F above Poop', () => {
    const titles = ['SS-Tier', 'S-Tier', 'A-Tier', 'B-Tier', 'C-Tier', 'D-Tier', 'E-Tier', 'F-Tier', 'Poop Tier'];
    const { ranks } = buildTierModeAnalysis('pvp', { rows: titles.map((title) => ({ tier: title, title, entries: [] })), ctpByKey: {} }, []);
    expect(ranks.map((rank) => [rank.shortLabel, rank.tone])).toEqual([
      ['SS', 'meta'], ['S', 's'], ['A', 'a'], ['B', 'b'], ['C', 'c'], ['D', 'd'], ['E', 'e'], ['F', 'f'], ['POOP', 'poop'],
    ]);
    expect(buildTierBoard('pvp', { pvp: { mode: 'pvp', ranks, entries: [], upgradeQueue: [] } } as never, []).topLabel).toBe('SS');
  });

  it('computes character ownership and uniform grade distributions', () => {
    const dataset = buildAnalysisDataset(mockCatalog, {
      doctorstrange: {
        tier: 'T4',
        level: 90,
        ctp: 'Mighty Rage',
        ownedUniforms: { '1:Zombie Strange': true, '2:Multiverse of Madness': false },
        uniformRanks: { '1:Zombie Strange': ['mythic'] },
      },
      valkyrie: {
        tier: '초월',
        level: 70,
        ctp: 'Liberation',
        ownedUniforms: { '1:Love and Thunder': true },
        uniformRanks: { '1:Love and Thunder': ['heroic'] },
      },
    });

    const tierSummary = buildOverviewTierSummary(dataset.rows, mockCatalog);
    expect(tierSummary.items.map((item) => [item.key, item.count])).toEqual([
      ['lv90', 1],
      ['T4', 0],
      ['T3', 0],
      ['초월', 1],
      ['T2', 0],
      ['T1', 0],
      ['unowned', 1],
    ]);
    expect(tierSummary.items.at(-1)).toMatchObject({ ids: ['sentry'], percent: 33.3 });
    expect(tierSummary.items[0].percent).toBe(33.3);
    expect(tierSummary.t4Count).toBe(1);
    expect(tierSummary.totalWithTier).toBe(2);
    expect(tierSummary.unregisteredCount).toBe(1);

    const catalogUniforms = buildOverviewUniformSummary(dataset.rows, mockCatalog, 'catalog');
    expect(catalogUniforms.totalUniforms).toBe(4);
    expect(catalogUniforms.ownedCount).toBe(2);
    expect(catalogUniforms.unownedCount).toBe(2);
    expect(catalogUniforms.mythicCount).toBe(1);
    expect(catalogUniforms.unownedItem.label).toBe('미보유');
    expect(catalogUniforms.gradeItems.find((item) => item.key === 'mythic')?.count).toBe(1);
    expect(catalogUniforms.gradeItems.find((item) => item.key === 'heroic')?.count).toBe(1);
    expect(catalogUniforms.gradeItems.find((item) => item.key === 'normal')?.count).toBe(0);

    const ownedOnlyUniforms = buildOverviewUniformSummary(dataset.rows, mockCatalog, 'owned');
    expect(ownedOnlyUniforms.totalUniforms).toBe(3);
    expect(ownedOnlyUniforms.ownedCount).toBe(2);
    expect(ownedOnlyUniforms.unownedCount).toBe(1);
  });

  it('connects My Characters against Tier List, ABX/ABL, World Boss, and PVP decks', () => {
    const context = readLiveAnalysisContext();
    const realIds = context.tierSources.pve.rows[0]?.entries.slice(0, 2).map((entry) => entry.character?.id).filter((id): id is string => Boolean(id)) ?? [];
    const pvpId = context.tierSources.pvp.rows[0]?.entries[0]?.character?.id;

    const stored: Record<string, unknown> = {};
    if (realIds[0]) {
      stored[realIds[0]] = { tier: 'T4', level: 80, ctp: 'Mighty Rage', artifactStars: 4 };
    }
    if (realIds[1]) {
      stored[realIds[1]] = { tier: 'T3', level: 70, ctp: 'none', artifactStars: 0 };
    }
    if (pvpId) {
      stored[pvpId] = { tier: 'T4', level: 80, ctp: 'Conquest', artifactStars: 0, typeEnhancement: 6 };
    }

    const dataset = buildAnalysisDataset(catalogCharacters, stored);
    const tierBundle = buildTierListAnalysisBundle(dataset.rows, context.tierSources);
    expect(tierBundle.pve.metaTotal).toBeGreaterThan(0);
    expect(tierBundle.pvp.metaTotal).toBeGreaterThan(0);
    expect(tierBundle.support.ranks.length).toBeGreaterThan(0);

    if (realIds[1]) {
      const evalEntry = tierBundle.pve.entries.find((item) => item.characterId === realIds[1]);
      expect(evalEntry?.status).toBe('needs_tier');
      expect(evalEntry?.gaps.some((g) => g.code === 'tier')).toBe(true);
    }

    const alliance = buildAllianceContentAnalysis(dataset.rows, context.allianceSources, 'tagPlay', 'ALL');
    expect(alliance.totalSlots).toBeGreaterThan(0);
    expect(alliance.dealers.length).toBeGreaterThan(0);
    expect(alliance.buffers.length).toBeGreaterThan(0);
    expect(alliance.requiredCtps.length).toBeGreaterThan(0);

    const worldBoss = buildWorldBossAnalysis(dataset.rows, context.worldBossSources, tierBundle);
    expect(worldBoss.bosses.length).toBeGreaterThan(0);
    expect(worldBoss.wblFiveClear.targetDealers).toBe(5);

    const pvp = buildPvpAnalysis(dataset.rows, context.pvpOverrides, tierBundle);
    expect(pvp.modes.map((mode) => mode.badge)).toEqual(['TLB', 'OWB', 'TBA']);
    expect(pvp.deployed.length).toBeGreaterThan(0);
  });
});
