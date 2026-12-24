import { describe, expect, it } from 'vitest';
import type { CatalogCharacter } from '@mff-data-hub/data';
import { createMemoryStorage } from '../test/memoryStorage';
import { myCharacterStorageKey } from './myCharacterBuild';
import {
  analysisRowsCsv, artifactDistribution, buildAnalysisDataset, ctpDistribution, emptyAnalysisFilters, formatPercent,
  gearDistribution, hasMythicUniform, hasOwnedUniform, matchesAnalysisFilters, normalizeAnalysisRow, numericalSummary,
  parseAnalysisGear, readAnalysisSource, readAnalysisUru, savedInteger, uniformDistribution,
} from './characterAnalysis';

const character: CatalogCharacter = {
  id: 'captain-test', name: '테스트', imageUrl: '/test.webp', type: 'Combat', side: 'Hero', tags: ['Gender:Male'], sourceStatus: 'manual',
  uniforms: [{ name: 'Base', baseCharacter: true }, { name: 'Alternate', type: 'Blast', side: 'Villain', gender: 'Female', imageUrl: '/alternate.webp' }, { name: 'Second' }],
};
const row = (patch: Record<string, unknown> = {}) => normalizeAnalysisRow(character, patch);

describe('saved-only character analysis', () => {
  it('leaves out a character whose base uniform was unchecked', () => {
    expect(buildAnalysisDataset([character], { [character.id]: { tier: 'T4', owned: true } }).rows).toHaveLength(1);
    expect(buildAnalysisDataset([character], { [character.id]: { tier: 'T4', owned: false } })).toMatchObject({ rows: [], skipped: [] });
  });

  it('does not add a roster or default build when no entries exist', () => {
    expect(buildAnalysisDataset([character], {})).toMatchObject({ rows: [], catalogCount: 1, savedEntryCount: 0 });
    expect(buildAnalysisDataset([character], null).rows).toEqual([]);
  });

  it('preserves missing fields rather than filling them from runtime defaults', () => {
    const result = row({ tier: 'T4' });
    expect(result.build).toMatchObject({ tier: 'T4', level: null, artifactStars: null, typeEnhancement: null, eliteGearUnlocked: null, iso8Set: null });
    expect(result.gear.kind).toBe('missing');
    expect(result.uru.knownSlots).toBe(0);
    expect(hasOwnedUniform(result)).toBeNull();
    expect(hasMythicUniform(result)).toBeNull();
  });

  it('distinguishes explicit zero, false and missing values', () => {
    expect(row({ artifactStars: 0, typeEnhancement: 0, eliteGearUnlocked: false, eliteGearLevel: 0 }).build)
      .toMatchObject({ artifactStars: 0, typeEnhancement: 0, eliteGearUnlocked: false, eliteGearLevel: 0 });
    expect(row({ artifactStars: null, typeEnhancement: '', eliteGearUnlocked: 0 }).build)
      .toMatchObject({ artifactStars: null, typeEnhancement: null, eliteGearUnlocked: null });
  });

  it('rejects invalid ranges without clamping or mutating saved values', () => {
    const saved = Object.freeze({ tier: 'Awakened', level: 999, artifactStars: 2, typeEnhancement: -1, eliteGearLevel: 201 });
    expect(row(saved).build).toMatchObject({ tier: '초월', level: null, artifactStars: null, typeEnhancement: null, eliteGearLevel: null });
    expect(saved.level).toBe(999);
    expect(savedInteger(false, 0, 6)).toBeNull();
    expect(savedInteger(' 6 ', 0, 6)).toBe(6);
    expect(savedInteger(1.5, 0, 6)).toBeNull();
  });

  it('resolves saved appearance traits without assuming the first uniform was selected', () => {
    expect(row({ tier: 'T3' })).toMatchObject({ type: 'Combat', side: 'Hero', appearance: { status: 'unspecified' } });
    expect(row({ selectedUniformKey: '1:Alternate' })).toMatchObject({ type: 'Blast', side: 'Villain', gender: 'Female', imageUrl: '/alternate.webp', appearance: { status: 'selected' } });
    expect(row({ selectedUniformKey: 'missing:Unknown' })).toMatchObject({ type: 'Combat', appearance: { status: 'unresolved' } });
  });

  it('rejoins uniform names after catalogue order changes, but excludes base appearances', () => {
    const result = row({ selectedUniformKey: '9:Alternate', ownedUniforms: { '0:Base': true, '9:Alternate': true, '2:Second': false }, uniformRanks: { '0:Base': ['mythic'], '9:Alternate': ['normal', 'MYTHIC'] } });
    expect(result.uniforms).toHaveLength(2);
    expect(result.appearance).toMatchObject({ status: 'selected', rank: 'mythic', owned: true });
    expect(uniformDistribution([result]).reduce((sum, item) => sum + item.value, 0)).toBe(1);
    expect(hasMythicUniform(result)).toBe(true);
  });

  it('counts each owned uniform once at its highest valid rank and keeps missing ranks separate', () => {
    const result = row({ ownedUniforms: { '1:Alternate': true, '2:Second': true }, uniformRanks: { '1:Alternate': ['rare', 'mythic', 'mythic'], '2:Second': [] } });
    const counts = Object.fromEntries(uniformDistribution([result]).map(item => [item.key, item.value]));
    expect(counts).toMatchObject({ mythic: 1, unknown: 1, normal: 0, rare: 0 });
    expect(uniformDistribution([result]).find(item => item.key === 'mythic')?.ids).toEqual([character.id]);
  });

  it('never treats ranks on an explicitly unowned uniform as ownership', () => {
    const result = row({ ownedUniforms: { '1:Alternate': false, '2:Second': false }, uniformRanks: { '1:Alternate': ['mythic'] } });
    expect(hasOwnedUniform(result)).toBe(false);
    expect(hasMythicUniform(result)).toBe(false);
    expect(uniformDistribution([result]).every(item => item.value === 0)).toBe(true);
  });

  it('classifies CTPs, obelisks, empty, missing and unknown gear separately', () => {
    expect(parseAnalysisGear(' Mighty Rage ')).toMatchObject({ kind: 'ctp', ctpId: 'rage', grade: 'mighty' });
    expect(parseAnalysisGear('찬란 심판')).toMatchObject({ kind: 'ctp', ctpId: 'judgement', grade: 'brilliant' });
    expect(parseAnalysisGear('Ultimate Obelisk').kind).toBe('obelisk');
    expect(parseAnalysisGear('Ultimate Obelisk')).toMatchObject({ label: '오벨리스크', iconSrc: '/mff-assets/items/ultimate-obelisk.svg' });
    expect(parseAnalysisGear('Ultimate Obelisk (Invincible)')).toMatchObject({ kind: 'obelisk', label: '오벨리스크 · 무적', iconSrc: '/mff-assets/items/ultimate-obelisk-invincible.webp' });
    expect(parseAnalysisGear('오벨리스크 · 데미지 증가')).toMatchObject({ kind: 'obelisk', label: '오벨리스크 · 데미지 증가' });
    expect(parseAnalysisGear('none').kind).toBe('empty');
    expect(parseAnalysisGear('').kind).toBe('missing');
    expect(parseAnalysisGear('Future Unknown CTP').kind).toBe('unrecognized');
    const rows = ['Rage', 'Mighty Rage', 'Ultimate Obelisk', '미장착', '', 'Future Unknown CTP'].map(ctp => row({ ctp }));
    expect(gearDistribution(rows).map(item => item.value)).toEqual([2, 1, 1, 1, 1]);
    expect(ctpDistribution(rows).map(item => item.value)).toEqual([2]);
  });

  it('uses exclusive artifact bins, with invalid stars in the unknown bin', () => {
    expect(artifactDistribution([undefined, 0, 2, 3, 4, 5, 6].map(artifactStars => row({ artifactStars }))).map(item => item.value))
      .toEqual([1, 1, 1, 1, 1, 2]);
  });

  it('uses exact canonical saved IDs before aliases and reports malformed or unmatched entries', () => {
    const data = buildAnalysisDataset([character], {
      CAPTAIN_TEST: { tier: 'T2' }, 'captain-test': { tier: 'T4' }, missing: { tier: 'T3' }, junk: [], empty: {},
    });
    expect(data.rows).toHaveLength(1);
    expect(data.rows[0].build.tier).toBe('T4');
    expect(data.skipped.filter(item => item.reason === 'duplicate')).toHaveLength(1);
    expect(buildAnalysisDataset([character], { 'captain-test': {} }).skipped[0].reason).toBe('invalid');
  });

  it('filters by the saved appearance, stage, gear state and text', () => {
    const result = row({ tier: 'T4', selectedUniformKey: '1:Alternate', ctp: 'Rage' });
    expect(matchesAnalysisFilters(result, { ...emptyAnalysisFilters, type: 'Blast', side: 'Villain', tier: 'T4', gear: 'ctp', search: 'alternate' })).toBe(true);
    expect(matchesAnalysisFilters(result, { ...emptyAnalysisFilters, type: 'Combat' })).toBe(false);
  });

  it('excludes unknown values from numeric statistics, preserving explicit zero', () => {
    expect(numericalSummary([null, 0, 60, 80])).toMatchObject({ count: 3, unknown: 1, total: 140, median: 60, min: 0, max: 80 });
    expect(numericalSummary([null]).average).toBeNull();
    expect(formatPercent(null)).toBe('—');
    expect(formatPercent(0)).toBe('0%');
  });
});

describe('saved uru semantics', () => {
  it('counts slots, not stat contributions, without zero-filling absent slots', () => {
    const result = readAnalysisUru({ uruSlots: ['odin:heal', 'normal:hp', 'none', 'bad'] });
    expect(result).toMatchObject({ knownSlots: 3, equipped: 2, odin: 1, normal: 1, empty: 1, odinKnown: false });
    expect(result.slots).toHaveLength(20);
    expect(result.slots[3]).toBeNull();
  });

  it('recognizes twenty explicitly empty slots', () => {
    expect(readAnalysisUru({ uruSlots: Array(20).fill('none') })).toMatchObject({ knownSlots: 20, equipped: 0, empty: 20, odinKnown: true });
  });

  it('does not invent full slot states from either legacy Odin format', () => {
    expect(readAnalysisUru({ odinBlessingCount: 8, odinBlessingType: 'HP' })).toMatchObject({ source: 'legacy-count', odin: 8, knownSlots: 0, normal: 0, empty: 0, odinKnown: true });
    expect(readAnalysisUru({ odinBlessings: ['magic', 'heal'] })).toMatchObject({ source: 'legacy-odin', odin: 2, knownSlots: 0, odinKnown: false });
  });

  it('lets current explicit empty slots override old blessing counts', () => {
    expect(readAnalysisUru({ uruSlots: Array(20).fill('none'), odinBlessingCount: 20 })).toMatchObject({ source: 'slots', odin: 0, empty: 20 });
  });
});

describe('source and export boundaries', () => {
  it('reads only the real v1 key without writing or creating defaults', () => {
    const storage = createMemoryStorage();
    expect(readAnalysisSource(storage)).toEqual({ status: 'missing', value: {} });
    expect(storage.length).toBe(0);
    storage.setItem(myCharacterStorageKey, JSON.stringify({ 'captain-test': { tier: 'T4' } }));
    expect(readAnalysisSource(storage).value).toEqual({ 'captain-test': { tier: 'T4' } });
  });

  it('distinguishes malformed data and blocked storage access', () => {
    expect(readAnalysisSource(createMemoryStorage({ [myCharacterStorageKey]: '[]' })).status).toBe('invalid');
    expect(readAnalysisSource(createMemoryStorage({ [myCharacterStorageKey]: '{bad' })).status).toBe('invalid');
    expect(readAnalysisSource({ getItem() { throw new Error('blocked'); } }).status).toBe('unavailable');
  });

  it('exports input values with blanks for missing fields and neutralizes spreadsheet formulas', () => {
    const result = normalizeAnalysisRow({ ...character, name: '=SUM(A1:A2)' }, { tier: 'T4', ctp: 'Ultimate Obelisk' });
    const csv = analysisRowsCsv([result]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"\u0027=SUM(A1:A2)"');
    expect(csv).toContain('"T4","","","","","Ultimate Obelisk","obelisk"');
    expect(csv).not.toContain('NaN');
  });
});
