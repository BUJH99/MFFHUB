import { catalogCharacters } from '@mff-data-hub/data';
import { shadowland } from '@mff-data-hub/data/shadowland';
import { describe, expect, it } from 'vitest';
import { createCatalogSearchIndex } from './characterCatalog';
import {
  bestShadowlandFloor, canClearShadowlandFloor, clearShadowlandFloor, currentShadowlandFloor, emptyShadowlandSeason, emptyShadowlandStore, emptyShadowlandTeams, heroHasShadowlandAdvantage,
  normalizeShadowlandStore, openShadowlandTeam, parseShadowlandStore, pickShadowlandStage, reachedShadowlandFloor, reopenShadowlandFloor, setShadowlandSeason, shadowlandAdvantages, shadowlandEffectLabel,
  shadowlandEntry, shadowlandFloorStages, shadowlandModes, shadowlandModeStages, shadowlandSeasonAt, shadowlandStage, toggleShadowlandHero, usedShadowlandHeroes, type ShadowlandSeason,
} from './shadowland';

const add = (season: ShadowlandSeason, floor: number, ids: string[], team = 0) => ids.reduce((current, id) => toggleShadowlandHero(current, floor, id, team), season);
const clearWith = (season: ShadowlandSeason, stage: string, ids: string[]) => {
  const floor = currentShadowlandFloor(season);
  return clearShadowlandFloor(add(pickShadowlandStage(season, floor, stage), floor, ids));
};

describe('shadowland season', () => {
  it('turns over on Friday 10:00 KST', () => {
    const reset = Date.UTC(2027, 0, 1, 1);
    expect(shadowlandSeasonAt(reset - 1)).toEqual({ key: '2026-12-25', endsAt: reset });
    expect(shadowlandSeasonAt(reset)).toEqual({ key: '2027-01-01', endsAt: Date.UTC(2027, 0, 8, 1) });
    expect(shadowlandSeasonAt(Date.UTC(2026, 11, 29, 5)).key).toBe('2026-12-25');
  });
});

describe('shadowland stages', () => {
  it('offers the stages of a fixed floor and 기타 only where stages are unseen', () => {
    expect(shadowlandFloorStages(1).map((stage) => stage.key)).toEqual(['relay:ironman', 'relay:spiderman', 'relay:captainamerica']);
    expect(shadowlandFloorStages(17).map((stage) => stage.key)).toEqual(['boss:rocketraccoon', 'boss:?']);
    expect(shadowlandModes.map(({ id }) => [id, shadowlandModeStages(id).at(-1)!.key.endsWith(':?')])).toEqual([['relay', false], ['rumble', true], ['wave', true], ['boss', true], ['entry', true]]);
  });

  it('picks the only stage of a floor by itself', () => {
    expect(shadowlandEntry(emptyShadowlandSeason(), 25)).toEqual({ stage: 'entry:cyclops', teams: [[], []] });
    expect(shadowlandEntry(emptyShadowlandSeason(), 33).stage).toBeUndefined();
    expect(shadowlandEntry(emptyShadowlandSeason(), 17).stage).toBeUndefined();
  });

  it('labels every rule in Korean', () => {
    const labels = shadowland.conditions.flatMap((condition) => condition.effects.map(shadowlandEffectLabel));
    expect(labels).toContain('뮤턴트 외 유리');
    expect(labels).toContain('항아리 파괴 → 적 회피 감소');
    expect(labels.filter((label) => /[A-Za-z]/.test(label))).toEqual([]);
  });

  it('reads advantages like the character DB filters', () => {
    const index = createCatalogSearchIndex(catalogCharacters);
    const count = (key: string) => index.filter((entry) => heroHasShadowlandAdvantage(entry.attributes, shadowlandAdvantages(shadowlandStage(key)))).length;
    const having = (group: 'type' | 'gender' | 'species', trait: string) => index.filter((entry) => entry.attributes[group].has(trait));
    expect(count('relay:ironman')).toBe(having('type', 'speed').length);
    expect(count('relay:sif')).toBe(having('gender', 'female').length);
    expect(count('boss:scarletwitch')).toBe(index.length - having('species', 'mutant').filter((entry) => entry.attributes.species.size === 1).length);
    expect(count('wave:vision')).toBe(index.length);
  });
});

describe('shadowland record', () => {
  it('spends a hero once a season and gives it back when removed', () => {
    const season = add(emptyShadowlandSeason(), 3, ['thor', 'loki']);
    expect(toggleShadowlandHero(season, 4, 'thor')).toBe(season);
    expect([...usedShadowlandHeroes(season)]).toEqual([['thor', 3], ['loki', 3]]);
    expect(usedShadowlandHeroes(toggleShadowlandHero(season, 3, 'thor')).has('thor')).toBe(false);
    expect(emptyShadowlandTeams(season, 3).floors).toEqual({});
  });

  it('holds three heroes, and two teams of three in 엔트리', () => {
    expect(shadowlandEntry(add(emptyShadowlandSeason(), 3, ['a', 'b', 'c', 'd']), 3).teams).toEqual([['a', 'b', 'c']]);
    const entry = shadowlandEntry(add(add(emptyShadowlandSeason(), 25, ['a'], 1), 25, ['b', 'c', 'd', 'e', 'f', 'g']), 25);
    expect(entry.teams).toEqual([['b', 'c', 'd'], ['a', 'e', 'f']]);
    expect(openShadowlandTeam({ teams: [['a', 'b', 'c'], []] }, 0)).toBe(1);
  });

  it('keeps the first three heroes when the stage leaves 엔트리', () => {
    const entry = add(add(pickShadowlandStage(emptyShadowlandSeason(), 36, 'entry:hawkeye'), 36, ['a', 'b']), 36, ['c', 'd'], 1);
    expect(shadowlandEntry(pickShadowlandStage(entry, 36, 'relay:sif'), 36)).toEqual({ stage: 'relay:sif', teams: [['a', 'b', 'c']] });
  });

  it('clears a floor only with a stage and a hero, and reopens the last one', () => {
    const start = emptyShadowlandSeason();
    expect(currentShadowlandFloor(start)).toBe(36);
    expect(canClearShadowlandFloor(add(start, 36, ['a']))).toBe(false);
    expect(clearShadowlandFloor(pickShadowlandStage(start, 36, 'relay:sif')).cleared).toBe(35);
    const second = clearWith(clearWith(start, 'relay:sif', ['a']), 'boss:kingpin', ['b']);
    const reopened = reopenShadowlandFloor(add(second, 38, ['c']));
    expect(second.cleared).toBe(37);
    expect(reopened.cleared).toBe(36);
    expect(Object.keys(reopened.floors)).toEqual(['36', '37']);
    expect(reopenShadowlandFloor(start)).toBe(start);
  });

  it('counts the best record from typed and recorded floors, not from floors 1 to 35', () => {
    const store = emptyShadowlandStore();
    expect(bestShadowlandFloor(setShadowlandSeason(store, '2026-12-25', add(emptyShadowlandSeason(), 12, ['a'])))).toBe(0);
    expect(reachedShadowlandFloor(add(emptyShadowlandSeason(), 12, ['a']))).toBe(12);
    const played = setShadowlandSeason({ ...store, best: 36 }, '2026-12-25', { cleared: 40, floors: {} });
    expect(bestShadowlandFloor(played)).toBe(40);
    expect(bestShadowlandFloor({ ...played, best: 80 })).toBe(80);
  });
});

describe('shadowland saved value', () => {
  it('survives a round trip and broken text', () => {
    const store = setShadowlandSeason({ best: 80, seasons: {} }, '2026-12-25', clearWith(add(pickShadowlandStage(emptyShadowlandSeason(), 25, 'entry:cyclops'), 25, ['a'], 1), 'boss:?', ['b']));
    expect(parseShadowlandStore(JSON.stringify(store))).toEqual(store);
    expect(parseShadowlandStore('{')).toEqual(emptyShadowlandStore());
    expect(parseShadowlandStore(null)).toEqual(emptyShadowlandStore());
  });

  it('drops unknown stages, repeated heroes and floors past the current one', () => {
    const { seasons } = normalizeShadowlandStore({ best: -3, seasons: { nope: {}, '2026-12-25': { cleared: 36, floors: {
      1: { stage: 'relay:sif', teams: [['a', 'a', 5]] }, 36: { stage: 'relay:gone', teams: [['a', 'b']] }, 37: { stage: 'relay:sif', teams: [] }, 38: { stage: 'relay:sif', teams: [['c']] },
    } } } });
    expect(seasons).toEqual({ '2026-12-25': { cleared: 36, floors: { 1: { teams: [['a']] }, 36: { teams: [['b']] }, 37: { stage: 'relay:sif', teams: [[]] } } } });
  });

  it('keeps the newest four seasons and the best record of the dropped one', () => {
    const seasons = Object.fromEntries(['2026-11-20', '2026-11-27', '2026-12-04', '2026-12-11', '2026-12-18'].map((key, index) => [key, { cleared: index ? 40 : 90, floors: {} }]));
    const store = normalizeShadowlandStore({ best: 50, seasons });
    expect(Object.keys(store.seasons)).toEqual(['2026-12-18', '2026-12-11', '2026-12-04', '2026-11-27']);
    expect(bestShadowlandFloor(store)).toBe(90);
  });
});
