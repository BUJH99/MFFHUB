import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import catalog from '../generated/catalog-runtime.json';
import { findShadowlandBaseFloors, getShadowlandCondition, getShadowlandReward, shadowland } from './shadowland';

const catalogIds = new Set((catalog as unknown as { id: string }[]).map((character) => character.id));

describe('shadowland data', () => {
  it('covers floors 1 to 35 once and names the floors that still miss stages', () => {
    expect(shadowland.floors.map((entry) => entry.floor)).toEqual(Array.from({ length: 35 }, (_, index) => index + 1));
    expect(shadowland.floors.filter((entry) => !entry.complete).map((entry) => entry.floor)).toEqual([15, 17, 18, 19, 20]);
    for (const entry of shadowland.floors) {
      expect(entry.stages.length).toBeGreaterThan(0);
      if (entry.complete) expect([1, 3]).toContain(entry.stages.length);
    }
  });

  it('uses catalog characters and portraits that exist', () => {
    const ids = [
      ...shadowland.floors.flatMap((entry) => entry.stages.map((stage) => stage.characterId)),
      ...shadowland.clears.flatMap((clear) => [clear.boss, ...clear.heroes, ...(clear.fillers ?? [])]),
    ];
    expect(ids.filter((id) => !catalogIds.has(id))).toEqual([]);
    for (const stage of shadowland.floors.flatMap((entry) => entry.stages)) {
      const file = new URL(`../../../apps/web/public/mff-assets/uniforms/${stage.portraitId}.webp`, import.meta.url);
      expect(existsSync(file), stage.portraitId).toBe(true);
    }
  });

  it('keeps conditions, stat samples and clears inside the stage pool', () => {
    for (const { characterId, mode } of shadowland.conditions) {
      expect(findShadowlandBaseFloors(characterId, mode), characterId).not.toEqual([]);
    }
    const sourceIds = shadowland.sources.map((source) => source.id);
    for (const sample of shadowland.statBonusSamples) {
      expect(findShadowlandBaseFloors(sample.characterId, sample.mode).map((entry) => entry.floor)).toContain(sample.baseFloor);
      expect(sourceIds).toContain(sample.source);
      expect(sample.attack).toBeLessThanOrEqual(shadowland.statBonusCap.attack);
      expect(sample.defense).toBeLessThanOrEqual(shadowland.statBonusCap.defense);
      expect(sample.hp).toBeLessThanOrEqual(shadowland.statBonusCap.hp);
    }
    expect(shadowland.clears.map((clear) => clear.floor)).toEqual(Array.from({ length: 200 }, (_, index) => index + 36));
    for (const clear of shadowland.clears) {
      expect(findShadowlandBaseFloors(clear.boss, clear.mode), `floor ${clear.floor}`).not.toEqual([]);
    }
  });

  it('reads the condition of the drawn stage and keeps the reflecting floor 2 stages apart', () => {
    const stage = (floor: number, id: string) => {
      const entry = shadowland.floors[floor - 1];
      return getShadowlandCondition(entry.stages.find((item) => item.characterId === id)!, entry.mode);
    };
    expect(stage(2, 'punisher')?.effects).toEqual([{ effect: 'reflect' }]);
    expect(stage(23, 'punisher')?.effects).toEqual([{ effect: 'advantage', trait: 'Blast' }]);
    expect(stage(14, 'blackwidow')).toBeUndefined();
    expect(stage(10, 'waspnadiavandyne')?.effects).toContainEqual({ effect: 'reflect', trait: 'Energy' });
  });

  it('repeats the first-clear rewards every 100 floors from floor 36', () => {
    expect(getShadowlandReward(35)).toBeNull();
    expect(getShadowlandReward(36)?.item.id).toBe('shadowland-chest');
    expect(getShadowlandReward(55)).toMatchObject({ item: { id: 'cosmic-cube-fragment' }, count: 75 });
    expect(getShadowlandReward(136)?.item.id).toBe('shadowland-chest');
    expect(getShadowlandReward(140)?.item.id).toBe('custom-gear-chest-6');
    // Read from entry popups of these floors.
    expect(getShadowlandReward(185)?.item.id).toBe('mega-uniform-mythic');
    expect(getShadowlandReward(210)?.item.id).toBe('tier-2-mega-ticket');
    expect(getShadowlandReward(235)?.item.id).toBe('ctp-selector');
    expect(getShadowlandReward(285)?.item.id).toBe('mega-uniform-mythic');
  });
});
