import { describe, expect, it } from 'vitest';
import { getTeamUpStats, teamUpCollectionThemes } from '@mff-data-hub/account';
import {
  clampTeamUpOptionLevel,
  clampTeamUpLevel,
  createDefaultTeamUpCollections,
  normalizeTeamUpCollections,
  updateTeamUpCollectionLevel,
  updateTeamUpOption,
  updateTeamUpOptionLevel,
} from './teamUpEditor';

describe('team-up editor', () => {
  it('uses the seeded team-up collections as editable defaults', () => {
    const collections = createDefaultTeamUpCollections();
    const activeCollections = collections.filter((collection) => collection.collectionLevel > 0).length;

    expect(collections.length).toBeGreaterThan(0);
    expect(activeCollections).toBeGreaterThan(0);
    expect(activeCollections).toBeLessThanOrEqual(collections.length);
    expect(getTeamUpStats(collections).allBasicAttack ?? 0).toBeGreaterThan(0);
  });

  it('exposes all 8 team-up themes in the editable order', () => {
    const collections = createDefaultTeamUpCollections();
    const finalCollection = collections[collections.length - 1];

    expect(teamUpCollectionThemes).toHaveLength(8);
    expect(collections).toHaveLength(8);
    expect(finalCollection?.themeId).toBe('fantastic-four');
  });

  it('clamps levels to the in-game 0-18 collection range', () => {
    expect(clampTeamUpLevel(-3)).toBe(0);
    expect(clampTeamUpLevel(4.6)).toBe(5);
    expect(clampTeamUpLevel(99)).toBe(18);
  });

  it('keeps option levels independent in the 0-10 range', () => {
    const defaults = createDefaultTeamUpCollections();
    const updated = updateTeamUpOptionLevel(defaults, 0, 10);
    const collectionUpdated = updateTeamUpCollectionLevel(updated, 0, 1);

    expect(clampTeamUpOptionLevel(-1)).toBe(0);
    expect(clampTeamUpOptionLevel(99)).toBe(10);
    expect(collectionUpdated[0].collectionLevel).toBe(1);
    expect(collectionUpdated[0].optionLevel).toBe(10);
  });

  it('migrates the former collection-linked option state to the new seeded option slots', () => {
    const defaults = createDefaultTeamUpCollections();
    const legacy = defaults.map((collection) => ({
      themeId: collection.themeId,
      completedSteps: collection.completedSteps,
      collectionLevel: collection.collectionLevel,
      optionLevel: collection.collectionLevel,
      appliedOption: collection.appliedOption,
      stats: collection.stats,
      tokenProgress: collection.tokenProgress,
      tokenGoal: collection.tokenGoal,
      status: collection.status,
    }));
    const migrated = normalizeTeamUpCollections(legacy);

    expect(migrated[0].optionLevel).toBe(8);
    expect(migrated[0].selectedOptions.slice(0, 3)).toEqual(['energy-attack', 'all-basic-attack', 'skill-cooldown']);
    expect(migrated[4].optionLevel).toBe(10);
  });

  it('updates unlocked option slots, clears duplicates, and protects locked slots', () => {
    const defaults = createDefaultTeamUpCollections();
    const withDuplicateMoved = updateTeamUpOption(defaults, 0, 1, 'energy-attack');
    const lockedSlotAttempt = updateTeamUpOption(defaults, 0, 9, 'pierce');
    const loweredOptionLevel = updateTeamUpOptionLevel(defaults, 0, 3);

    expect(withDuplicateMoved[0].selectedOptions[0]).toBeNull();
    expect(withDuplicateMoved[0].selectedOptions[1]).toBe('energy-attack');
    expect(lockedSlotAttempt[0].selectedOptions[9]).toBeNull();
    expect(loweredOptionLevel[0].selectedOptions.slice(3)).toEqual(Array(7).fill(null));
  });

  it('uses the in-game cumulative all attack and additional pierce table by level', () => {
    const defaults = createDefaultTeamUpCollections();
    const xForceIndex = defaults.findIndex((collection) => collection.themeId === 'x-force');
    const levelSix = updateTeamUpCollectionLevel(defaults, xForceIndex, 6);
    const levelEighteen = updateTeamUpCollectionLevel(defaults, xForceIndex, 18);

    expect(xForceIndex).toBeGreaterThanOrEqual(0);
    expect(levelSix[xForceIndex].stats).toMatchObject({ allBasicAttack: 9, pierce: 1 });
    expect(levelSix[xForceIndex].stats).not.toHaveProperty('physicalAttack');
    expect(levelSix[xForceIndex].stats).not.toHaveProperty('energyAttack');
    expect(levelEighteen[xForceIndex].stats).toMatchObject({ allBasicAttack: 40, pierce: 10 });
  });

  it('recalculates stats from each collection level', () => {
    const defaults = createDefaultTeamUpCollections();
    const defaultActiveCollections = defaults.filter((collection) => collection.collectionLevel > 0).length;
    const raised = updateTeamUpCollectionLevel(defaults, 0, defaults[0].collectionLevel + 1);
    const lowered = updateTeamUpCollectionLevel(defaults, 0, 0);

    expect(raised[0].collectionLevel).toBe(defaults[0].collectionLevel + 1);
    expect(getTeamUpStats(raised).allBasicAttack ?? 0).toBeGreaterThan(getTeamUpStats(defaults).allBasicAttack ?? 0);
    expect(lowered.filter((collection) => collection.collectionLevel > 0).length).toBe(defaultActiveCollections - 1);
  });

  it('derives stats when a locked collection is raised from zero', () => {
    const defaults = createDefaultTeamUpCollections();
    const fantasticFourIndex = defaults.findIndex((collection) => collection.themeId === 'fantastic-four');
    const raised = updateTeamUpCollectionLevel(defaults, fantasticFourIndex, 1);

    expect(fantasticFourIndex).toBeGreaterThanOrEqual(0);
    expect(raised[fantasticFourIndex].status).toBe('farm');
    expect(raised[fantasticFourIndex].stats.allBasicAttack).toBeGreaterThan(0);
    expect(getTeamUpStats(raised).allBasicAttack ?? 0).toBeGreaterThan(getTeamUpStats(defaults).allBasicAttack ?? 0);
  });
});
