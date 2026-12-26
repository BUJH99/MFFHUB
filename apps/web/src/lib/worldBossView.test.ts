import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { catalogCharacters, worldBosses, type WorldBossStageRule } from '@mff-data-hub/data';
import {
  findWorldBossStage,
  getWorldBossName,
  getWorldBossRestrictionLabel,
  getWorldBossStageUnlocks,
  getWorldBossUnlockPortrait,
  isT4WorldBoss,
  myWorldBossUniforms,
  uniformMatchesWorldBossStage,
  worldBossStageUniforms,
} from './worldBossView';

const stage = (range: string): WorldBossStageRule => ({ range, restrictions: [], candidateCount: 0, candidates: [] });
const stages = ['1-10', '10-14', '15-19', '20-24', '25-29', '30-34', '35-39', '95-99'].map(stage);

describe('World Boss selected range', () => {
  it.each([
    [1, '1-10'], [9, '1-10'], [10, '10-14'], [14, '10-14'],
    [15, '15-19'], [19, '15-19'], [20, '20-24'], [29, '25-29'],
    [30, '30-34'], [32, '30-34'], [34, '30-34'], [35, '35-39'], [99, '95-99'],
  ])('selects the expected range for floor %s', (floor, range) => {
    expect(findWorldBossStage(stages, floor)?.range).toBe(range);
  });

  it('chooses the greatest matching start even when input ranges are out of order', () => {
    const unordered = [stage('10-14'), stage('1-10'), stage('5-12')];
    expect(findWorldBossStage(unordered, 10)).toBe(unordered[0]);
    expect(findWorldBossStage(unordered, 8)).toBe(unordered[2]);
    expect(unordered.map((item) => item.range)).toEqual(['10-14', '1-10', '5-12']);
  });

  it.each([undefined, 0, -1, 10.5, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 100, 999])(
    'falls back to the first valid source range for unset, invalid or unmatched floor %s',
    (floor) => expect(findWorldBossStage(stages, floor)).toBe(stages[0]),
  );

  it('skips malformed ranges before choosing a fallback or a matching floor', () => {
    const malformed = ['', 'abc', '10-', '-14', '20-10', '0-9', '1.5-9', '1-2-3', '1e2', '9007199254740992'].map(stage);
    const valid = stage(' 20 - 24 ');
    expect(findWorldBossStage([...malformed, valid])).toBe(valid);
    expect(findWorldBossStage([...malformed, valid], 22)).toBe(valid);
    expect(findWorldBossStage(malformed, 10)).toBeUndefined();
    expect(findWorldBossStage([], 10)).toBeUndefined();
  });

  it('accepts a valid single-floor range and does not synthesize a replacement object', () => {
    const single = stage('42');
    expect(findWorldBossStage([stage('1-10'), single], 42)).toBe(single);
  });

  it('handles the existing Knull range overlap without modifying the generated data', () => {
    const knull = worldBosses.find((boss) => boss.name === 'Knull')!;
    expect(findWorldBossStage(knull.stages, 10)?.range).toBe('10-14');
    expect(findWorldBossStage(knull.stages, 32)?.range).toBe('30-34');
    expect(knull.stages[0]?.range).toBe('1-10');
  });
});

describe('World Boss unlock portrait routing', () => {
  it('displays each unlock only in the second half of its ten-floor group', () => {
    const knull = worldBosses.find((boss) => boss.id === 'knull')!;
    const unlockFloors = (range: string) => getWorldBossStageUnlocks(knull.unlocks, range).map((unlock) => unlock.stage);

    expect(unlockFloors('1-10')).toEqual([]);
    expect(unlockFloors('10-14')).toEqual([]);
    expect(unlockFloors('15-19')).toEqual([10]);
    expect(unlockFloors('20-24')).toEqual([]);
    expect(unlockFloors('25-29')).toEqual([20]);
    expect(unlockFloors('90-94')).toEqual([]);
    expect(unlockFloors('95-99')).toEqual([90]);
  });

  it.each([
    'https://thanosvibs.money/images-thumbnails/portraits/md/apocalypse.png',
    'https://thanosvibs.money/images/portraits/apocalypse.png',
    'https://thanosvibs.money/static/assets/portraits_128/apocalypse.png',
    'https://www.thanosvibs.money/static/assets/portraits/apocalypse.png',
    'http://thanosvibs.money/images/portraits/apocalypse.png?version=2',
  ])('uses the checked-in portrait for recognized source %s', (url) => {
    expect(getWorldBossUnlockPortrait(url)).toBe('/mff-assets/uniforms/apocalypse.webp');
  });

  it('normalizes the X-23 source alias and retains actual numbered portrait IDs', () => {
    expect(getWorldBossUnlockPortrait('https://thanosvibs.money/images-thumbnails/portraits/md/x-23.png'))
      .toBe('/mff-assets/uniforms/x23.webp');
    expect(getWorldBossUnlockPortrait('https://thanosvibs.money/images-thumbnails/portraits/md/gorr1.png'))
      .toBe('/mff-assets/uniforms/gorr1.webp');
  });

  it.each([
    '/mff-assets/uniforms/apocalypse.webp', '/custom-portraits/hero.png',
    'C:\\assets\\apocalypse.png', '', 'not a url',
    'https://example.com/images/portraits/apocalypse.png',
    'https://thanosvibs.money.example.com/images/portraits/apocalypse.png',
    'https://thanosvibs.money/images/portraits/unknown-unlock.png',
    'https://thanosvibs.money/images/banners/apocalypse.png',
    'https://thanosvibs.money/images/portraits/apocalypse.svg',
    'ftp://thanosvibs.money/images/portraits/apocalypse.png',
  ])('preserves existing local paths and unrecognized URLs: %s', (url) => {
    expect(getWorldBossUnlockPortrait(url)).toBe(url);
  });

  it('routes every current unlock entry, including Annihilus, to a real local asset', () => {
    const publicRoot = fileURLToPath(new URL('../../public/', import.meta.url));
    const unlocks = worldBosses.flatMap((boss) => boss.unlocks);
    expect(unlocks).toHaveLength(99);
    for (const unlock of unlocks) {
      const portrait = getWorldBossUnlockPortrait(unlock.portraitUrl);
      expect(portrait, unlock.character).toMatch(/^\/mff-assets\/uniforms\/[a-z0-9]+\.webp$/);
      expect(existsSync(join(publicRoot, portrait.slice(1))), `${unlock.character}: ${portrait}`).toBe(true);
    }
  });
});

describe('World Boss readable restriction labels', () => {
  it.each([
    ['Male', '남성'], ['Female', '여성'], ['Human', '인간'], ['Hero', '영웅'],
    ['Blast', '블래스트'], ['Villain', '슈퍼빌런'], ['Energy Projection', '에너지 투사'],
    ['Pure Evil', '사악'], ['Weapons Master', '무기 전문가'], ['Weapon Master', '무기 전문가'],
    ['No Restrictions', '제한 없음'], ['no_restrictions', '제한 없음'],
    ['Future_Restriction', 'Future Restriction'], ['', ''],
  ])('shows %s as %s using the shared attribute registry', (label, expected) => {
    expect(getWorldBossRestrictionLabel(label)).toBe(expected);
  });

  it('has a Korean display label for every current restriction without changing source labels', () => {
    const labels = new Set(worldBosses.flatMap((boss) => boss.stages.flatMap((item) => item.restrictions.map((restriction) => restriction.label))));
    expect(labels.size).toBeGreaterThan(20);
    for (const label of labels) {
      expect(getWorldBossRestrictionLabel(label), label).toMatch(/[가-힣]/);
    }
  });
});

describe('World Boss Korean names', () => {
  it('covers every current boss and falls back to the source name', () => {
    for (const boss of worldBosses) expect(getWorldBossName(boss), boss.id).toMatch(/[가-힣]/);
    expect(getWorldBossName({ id: 'new-boss', name: 'New Boss' })).toBe('New Boss');
  });
});

describe('World Boss entry conditions', () => {
  const uniforms = catalogCharacters.flatMap((character) => character.uniforms.map((uniform) => ({ character, uniform })));

  it('allows as many uniforms as the source lists for every stage', () => {
    const differences = worldBosses.flatMap((boss) => boss.stages.map((rule) => ({
      stage: `${boss.id} ${rule.range}`, source: rule.candidateCount,
      ours: uniforms.filter(({ character, uniform }) => uniformMatchesWorldBossStage(character, uniform, rule)).length,
    }))).filter(({ source, ours }) => source !== ours);
    expect(differences).toEqual([]);
  });

  it('judges the worn uniform, not the character', () => {
    const hero = { ...stage('20-24'), restrictions: [{ label: 'Hero', iconUrl: '' }] };
    const villain = { ...stage('25-29'), restrictions: [{ label: 'Villain', iconUrl: '' }] };
    const turned = uniforms.find(({ character, uniform }) => character.side === 'Hero' && uniform.side === 'Villain')!;
    expect(uniformMatchesWorldBossStage(turned.character, turned.uniform, hero)).toBe(false);
    expect(uniformMatchesWorldBossStage(turned.character, turned.uniform, villain)).toBe(true);
  });

  it('falls back to the character for details a uniform leaves out', () => {
    const { character } = uniforms.find((entry) => entry.character.side === 'Hero' && entry.character.tags.includes('Gender:Male'))!;
    const rule = { ...stage('1-10'), restrictions: [{ label: 'Hero', iconUrl: '' }, { label: 'Male', iconUrl: '' }] };
    expect(uniformMatchesWorldBossStage(character, { name: 'Bare' }, rule)).toBe(true);
  });
});

describe('World Boss T4 bosses', () => {
  const byId = (id: string) => catalogCharacters.find((character) => character.id === id)!;
  const bossOf = (id: string) => worldBosses.find((boss) => boss.id === id)!;
  const open = stage('1-10');

  it('starts at Black Swan and runs through the Mythic boss', () => {
    expect(worldBosses.filter(isT4WorldBoss).map((boss) => boss.id)).toEqual([
      'black-swan', 'corvus-and-proxima', 'black-dwarf-and-ebony-maw', 'thanos-and-the-black-order', 'annihilus',
    ]);
  });

  it('lets in only characters that have a T4, and leaves enough for a team on every stage', () => {
    // Angela transcends instead and has no T4.
    expect(worldBossStageUniforms(bossOf('knull'), open, byId('angela')).length).toBeGreaterThan(0);
    expect(worldBossStageUniforms(bossOf('black-swan'), open, byId('angela'))).toEqual([]);
    expect(worldBossStageUniforms(bossOf('annihilus'), open, byId('thanos'))).toHaveLength(byId('thanos').uniforms.length);
    for (const boss of worldBosses.filter(isT4WorldBoss)) for (const rule of boss.stages) {
      expect(catalogCharacters.filter((character) => worldBossStageUniforms(boss, rule, character).length).length, `${boss.id} ${rule.range}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('counts owned uniforms of owned characters, at T4 where the boss needs it', () => {
    const thanos = byId('thanos');
    const index = thanos.uniforms.findIndex((uniform) => !uniform.baseCharacter);
    const mine = (bossId: string, stored: Parameters<typeof myWorldBossUniforms>[3]) => myWorldBossUniforms(bossOf(bossId), thanos, thanos.uniforms, stored);
    const ownedUniforms = Object.fromEntries(thanos.uniforms.map((uniform, at) => [`${at}:${uniform.name}`, at === index]));
    const expected = thanos.uniforms.filter((uniform, at) => uniform.baseCharacter || at === index);
    expect(mine('knull', { owned: true, tier: 'T3', ownedUniforms })).toEqual(expected);
    expect(mine('black-swan', { owned: true, tier: 'T3', ownedUniforms })).toEqual([]);
    expect(mine('black-swan', { owned: true, tier: 'T4', ownedUniforms })).toEqual(expected);
    expect(mine('knull', { owned: false, tier: 'T4', ownedUniforms })).toEqual([]);
  });
});
