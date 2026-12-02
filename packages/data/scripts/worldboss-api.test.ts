import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import rawSnapshot from '../generated/worldboss.json';
import { mergeWorldBossSnapshot, parseWorldBossApi, parseWorldBossSyncArgs, WORLD_BOSS_STAGE_RANGES } from './worldboss-api';

const unlockNames = [
  ['starlord', 'Star-Lord'], ['thanos', 'Thanos'], ['groot', 'Groot'],
  ['greengoblin', 'Green Goblin'], ['thing', 'The Thing'], ['emmafrost', 'Emma Frost'],
  ['humantorch', 'Human Torch'], ['hades', 'Hades (Pluto)'], ['hellstorm', 'Hellstorm'],
];
const characters = () => unlockNames.map(([portrait, character], index) => ({
  character, portrait, uniform: 'Modern', type: index ? 'Blast' : 'Combat', allies: 'Human',
  gender: index ? 'Female' : 'Male', side: index ? 'Super Villain' : 'Super Hero',
  ability: index ? ['Magic'] : ['Mind Resist', 'Weapons Master'],
}));
const bossFixture = (name = 'Annihilus', type = 'Mythic') => ({
  name, type, portrait: name === 'Annihilus' ? 'annihilus' : 'knull', banner: '12.2_annihilus',
  requirements: Object.fromEntries(unlockNames.map(([portrait], index) => [String((index + 1) * 10), portrait])),
  restrictions: WORLD_BOSS_STAGE_RANGES.map((stage, index) => ({
    stage, type: '-', side: '-', gender: '-', allies: '-', abilities: index === 18 ? 'Mind Resist' : 'No Restrictions',
  })),
});
const options = { bossId: 'annihilus', syncedAt: '2026-10-14T00:00:00.000Z' };

describe('current World Boss JSON API parser', () => {
  it('parses Mythic with real unlock names, modern asset URLs and all 19 stage rules', () => {
    const [boss] = parseWorldBossApi([bossFixture()], characters(), { localBossPortraits: { annihilus: '/mff-assets/characters/annihilus.webp' } });
    expect(boss).toMatchObject({ id: 'annihilus', name: 'Annihilus', mode: 'Mythic', portraitUrl: '/mff-assets/characters/annihilus.webp', bannerUrl: 'https://thanosvibs.money/images/banners/upscale_jpg/12.2_annihilus.jpg' });
    expect(boss.unlocks.map(({ character }) => character)).toEqual(unlockNames.map(([, name]) => name));
    expect(boss.stages.map(({ range }) => range)).toEqual(WORLD_BOSS_STAGE_RANGES);
    expect(boss.stages[0]).toMatchObject({ restrictions: [], candidateCount: 9 });
    expect(boss.stages[18]).toMatchObject({ restrictions: [{ label: 'Mind Resist', iconUrl: 'https://thanosvibs.money/images/attributes/mindresist.png' }], candidateCount: 1 });
    expect(boss.stages[18].candidates[0].name).toBe('Star-Lord Modern');
  });

  it('matches each restriction dimension with AND and normalizes Super Hero and abilities', () => {
    const row = bossFixture();
    row.restrictions[1] = { stage: '10-14', type: 'Combat', side: 'Hero', gender: 'Male', allies: 'Human', abilities: 'Weapon Master' };
    row.restrictions[2].side = 'Villain';
    const [boss] = parseWorldBossApi([row], characters());
    expect(boss.stages[1].candidateCount).toBe(1);
    expect(boss.stages[2].candidateCount).toBe(8);
    row.restrictions[1].allies = 'Combat';
    expect(() => parseWorldBossApi([row], characters())).toThrow(/no eligible/);
  });

  it('uses ability membership, not stats or world-boss striker ability, for Mind Resist', () => {
    const pool = characters().map((character) => ({ ...character, stats: { mind_resist: '99.00' }, world_boss_ability: 'Mind Resist' }));
    expect(parseWorldBossApi([bossFixture()], pool)[0].stages[18].candidateCount).toBe(1);
    pool[0].ability = ['Magic'];
    expect(() => parseWorldBossApi([bossFixture()], pool)).toThrow(/95-99 has no eligible/);
  });

  it('supports Legend, Legend+ and Mythic while deliberately excluding Ultimate', () => {
    const rows = [bossFixture('Knull', 'Legend'), bossFixture('Black Swan', 'Legend+'), bossFixture(), { name: 'Proxima Midnight', type: 'Ultimate - Thanos and the Black Order', restrictions: null }];
    expect(parseWorldBossApi(rows, characters()).map(({ mode }) => mode)).toEqual(['Legend', 'Legend+', 'Mythic']);
    expect(parseWorldBossApi(rows, characters(), { bossId: 'annihilus' }).map(({ id }) => id)).toEqual(['annihilus']);
  });

  it('keeps deterministic top-ten examples while reporting the complete eligible variant count', () => {
    const pool = [...characters(), ...Array.from({ length: 6 }, (_, index) => ({ ...characters()[0], portrait: `extra${index}`, character: `Extra ${index}` }))];
    const [boss] = parseWorldBossApi([bossFixture()], pool);
    expect(boss.stages[0].candidateCount).toBe(15);
    expect(boss.stages[0].candidates).toHaveLength(10);
  });

  it.each([null, {}, [], { error: 'Unavailable' }, '<html>error</html>'])('rejects an invalid or empty boss response before producing output', (value) => {
    expect(() => parseWorldBossApi(value, characters())).toThrow();
  });
  it.each([null, {}, [], { error: 'Unavailable' }])('rejects an invalid or empty character response', (value) => {
    expect(() => parseWorldBossApi([bossFixture()], value)).toThrow();
  });

  it('rejects unknown modes, missing targets and duplicate records', () => {
    expect(() => parseWorldBossApi([bossFixture('Annihilus', 'Unknown')], characters())).toThrow(/Unsupported/);
    expect(() => parseWorldBossApi([bossFixture()], characters(), { bossId: 'missing' })).toThrow(/not found/);
    expect(() => parseWorldBossApi([bossFixture(), bossFixture()], characters())).toThrow(/duplicate/);
    expect(() => parseWorldBossApi([bossFixture()], [...characters(), characters()[0]])).toThrow(/Duplicate character/);
  });

  it('rejects missing unlocks, unresolved portraits, invalid ranges and missing condition fields', () => {
    const noUnlock = bossFixture(); delete noUnlock.requirements['90'];
    expect(() => parseWorldBossApi([noUnlock], characters())).toThrow(/nine unlock/);
    const missingPortrait = bossFixture(); missingPortrait.requirements['90'] = 'unknown';
    expect(() => parseWorldBossApi([missingPortrait], characters())).toThrow(/missing from characters/);
    const badRange = bossFixture(); badRange.restrictions[1].stage = '14-10';
    expect(() => parseWorldBossApi([badRange], characters())).toThrow(/invalid or duplicate floor/);
    const duplicateRange = bossFixture(); duplicateRange.restrictions[1].stage = '1-10';
    expect(() => parseWorldBossApi([duplicateRange], characters())).toThrow(/invalid or duplicate floor/);
    const missingStage = bossFixture(); missingStage.restrictions.pop();
    expect(() => parseWorldBossApi([missingStage], characters())).toThrow(/19 restriction/);
    const emptyField = bossFixture(); emptyField.restrictions[1].gender = '';
    expect(() => parseWorldBossApi([emptyField], characters())).toThrow(/nonempty string/);
    const invalidAbility = characters().map((character) => ({ ...character, ability: 'Mind Resist' }));
    expect(() => parseWorldBossApi([bossFixture()], invalidAbility)).toThrow(/ability must be an array/);
  });

  it('rejects unsafe asset IDs instead of treating remote data as paths or code', () => {
    expect(() => parseWorldBossApi([{ ...bossFixture(), banner: '../../escape' }], characters())).toThrow(/safe image/);
    expect(() => parseWorldBossApi([{ ...bossFixture(), portrait: 'https://other.test/image' }], characters())).toThrow(/safe image/);
    expect(() => parseWorldBossApi([bossFixture()], characters(), { localBossPortraits: { annihilus: '/wrong/image.webp' } })).toThrow(/local portrait/);
  });
});

describe('scoped World Boss snapshot merge', () => {
  const existing = { ...rawSnapshot, bosses: rawSnapshot.bosses.filter((boss) => boss.id !== 'annihilus') };

  it('appends only Annihilus and preserves the previous ten exact objects, values and order', () => {
    const before = JSON.stringify(existing);
    const incoming = parseWorldBossApi([bossFixture()], characters());
    const merged = mergeWorldBossSnapshot(existing, incoming, options);
    expect(merged.bosses).toHaveLength(11);
    expect(merged.bosses.slice(0, 10)).toEqual(existing.bosses);
    merged.bosses.slice(0, 10).forEach((boss, index) => expect(boss).toBe(existing.bosses[index]));
    expect(merged.bosses[10]).toBe(incoming[0]);
    expect(JSON.stringify(existing)).toBe(before);
  });

  it('updates an already-added target in place without duplicating or moving other bosses', () => {
    const incoming = parseWorldBossApi([bossFixture()], characters());
    const first = mergeWorldBossSnapshot(existing, incoming, options);
    const replacement = { ...incoming[0], bannerUrl: 'updated-banner.jpg' };
    const second = mergeWorldBossSnapshot(first, [replacement], options);
    expect(second.bosses).toHaveLength(11);
    expect(second.bosses[10]).toBe(replacement);
    expect(second.bosses.slice(0, 10)).toEqual(existing.bosses);
  });

  it('refuses scoped writes with a missing/corrupt snapshot or non-target incoming data', () => {
    const incoming = parseWorldBossApi([bossFixture()], characters());
    expect(() => mergeWorldBossSnapshot(undefined, incoming, options)).toThrow(/Existing/);
    expect(() => mergeWorldBossSnapshot({ ...existing, bosses: [] }, incoming, options)).toThrow(/nonempty array/);
    expect(() => mergeWorldBossSnapshot(existing, [], options)).toThrow(/nonempty array/);
    expect(() => mergeWorldBossSnapshot(existing, incoming, { ...options, bossId: 'knull' })).toThrow(/exactly the requested/);
  });

  it('allows full replacement only when no scope is requested', () => {
    const incoming = parseWorldBossApi([bossFixture('Knull', 'Legend'), bossFixture()], characters());
    expect(mergeWorldBossSnapshot(undefined, incoming, { syncedAt: options.syncedAt }).bosses).toEqual(incoming);
  });
});

describe('World Boss scoped runner contract', () => {
  it('accepts only explicit supported scope syntax', () => {
    expect(parseWorldBossSyncArgs([])).toEqual({});
    expect(parseWorldBossSyncArgs(['--boss', 'annihilus'])).toEqual({ bossId: 'annihilus' });
    expect(parseWorldBossSyncArgs(['--boss=annihilus'])).toEqual({ bossId: 'annihilus' });
    for (const args of [['--boss'], ['--boss='], ['--unknown'], ['--boss', '../x'], ['--boss', 'annihilus', '--full']]) expect(() => parseWorldBossSyncArgs(args)).toThrow(/Usage/);
  });

  it('validates and merges before the runner can write its destination', () => {
    const runner = readFileSync(new URL('./worldboss-sync.ts', import.meta.url), 'utf8');
    expect(runner.indexOf('const payload = mergeWorldBossSnapshot')).toBeLessThan(runner.indexOf('await writeFile('));
    expect(runner).toContain('await rename(temporaryPath, OUT_JSON)');
    expect(runner).toContain('AbortSignal.timeout(30_000)');
    expect(runner).not.toContain('cheerio');
    expect(runner).not.toContain('attributes_popup');
  });
});
