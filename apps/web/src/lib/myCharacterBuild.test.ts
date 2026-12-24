import { existsSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CatalogCharacter } from '@mff-data-hub/data';
import { createMemoryStorage } from '../test/memoryStorage';
import {
  composeCtpValue,
  countUruStats,
  ctpBaseValueFor,
  isMyCharacterOwned,
  ctpBaseOptions,
  ctpGradeForValue,
  ctpOptionForValue,
  defaultOwnedUniforms,
  myCharacterStorageKey,
  myTierPatch,
  normalizeMyBuild,
  normalizeUniformRanks,
  normalizeUruSlots,
  readStoredMyBuilds,
  uniformOwnershipKey,
} from './myCharacterBuild';
import { obeliskOptions, parseCtpName } from './ctpInventory';
import { countEquippedUru } from './myCharacterLedger';
import { parseAnalysisGear } from './characterAnalysis';

const character: CatalogCharacter = { id: 'test-build', name: 'Test', imageUrl: '/test.webp', type: 'Blast', side: 'Hero', tags: [], sourceStatus: 'manual', uniforms: [{ name: 'Modern', baseCharacter: true }, { name: 'Uniform' }] };
afterEach(() => vi.unstubAllGlobals());

describe('personal character build boundary', () => {
  it('keeps an explicit ownership choice and treats older saved builds as owned', () => {
    expect(isMyCharacterOwned(character)).toBe(false);
    expect(isMyCharacterOwned(character, { tier: 'T1' })).toBe(true);
    expect(isMyCharacterOwned(character, { tier: 'T1', owned: false })).toBe(false);
    expect(normalizeMyBuild(character, { owned: false }).owned).toBe(false);
    expect('owned' in normalizeMyBuild(character, { tier: 'T1' })).toBe(false);
  });
  it('normalizes all growth bounds and preserves the selected appearance', () => {
    const saved = { tier: 'Native T4', level: 900, typeEnhancement: 10, eliteGearLevel: -4, artifactStars: 9, selectedUniformKey: '1:Uniform' };
    expect(normalizeMyBuild(character, saved)).toMatchObject({ tier: 'T4', level: 90, typeEnhancement: 6, eliteGearLevel: 0, artifactStars: 6, selectedUniformKey: '1:Uniform' });
    expect(normalizeMyBuild(character, { eliteGearUnlocked: true, eliteGearLevel: 150 }).eliteGearLevel).toBe(150);
    expect(normalizeMyBuild(character, { eliteGearUnlocked: true, eliteGearLevel: 999 }).eliteGearLevel).toBe(200);
    expect(myTierPatch('T3')).toEqual({ tier: 'T3', level: 70 });
    expect(myTierPatch('Awakened', 60)).toEqual({ tier: 'Awakened', level: 70 });
    expect(normalizeMyBuild(character, { tier: 'Awakened', level: 71 })).toMatchObject({ tier: 'Awakened', level: 71 });
    expect(normalizeMyBuild(character, { tier: 'Native T3' }).tier).toBe('T3');
    expect(myTierPatch('T4')).toEqual({ tier: 'T4', level: 80 });
    expect(myTierPatch('T4', 90)).toEqual({ tier: 'T4', level: 90 });
    expect(saved.level).toBe(900);
  });

  it('keeps explicit uniform ownership and deduplicates valid saved ranks', () => {
    expect(defaultOwnedUniforms(character, undefined)).toEqual({ '0:Modern': false, '1:Uniform': false });
    expect(uniformOwnershipKey(character.uniforms[1], 1)).toBe('1:Uniform');
    expect(normalizeUniformRanks({ a: ['normal', 'mythic', 'mythic', 'bad'] })).toEqual({ a: ['normal', 'mythic'] });
    expect(normalizeMyBuild(character, { ownedUniforms: { '1:Uniform': true }, uniformRanks: { '1:Uniform': ['mythic'] } })).toMatchObject({ ownedUniforms: { '1:Uniform': true }, uniformRanks: { '1:Uniform': ['mythic'] } });
  });

  it('migrates both legacy Odin formats to twenty bounded slots', () => {
    const counted = normalizeUruSlots({ odinBlessingCount: 2, odinBlessingType: '물리 공격' });
    expect(counted).toHaveLength(20);
    expect(counted.slice(0, 3)).toEqual(['odin:strike', 'odin:strike', 'none']);
    expect(normalizeUruSlots({ odinBlessings: ['magic', 'heal'] }).slice(0, 3)).toEqual(['odin:magic', 'odin:heal', 'none']);
    expect(normalizeUruSlots({ odinBlessingCount: 99, odinBlessingType: 'HP' }).filter(value => value !== 'none')).toHaveLength(20);
  });

  it('counts occupied slots separately from multi-stat blessing contributions', () => {
    const slots = normalizeUruSlots({ uruSlots: ['normal:physical-attack', 'odin:strike'] });
    expect(countEquippedUru(slots)).toMatchObject({ equipped: 2, normal: 1, odin: 1, empty: 18 });
    expect(countUruStats(slots).find(row => row.stat === 'Physical Attack')?.count).toBe(3);
  });

  it('keeps CTP base and grade changes separate and leaves obelisks ungraded', () => {
    expect(ctpBaseValueFor('Brilliant Rage')).toBe('Rage');
    expect(composeCtpValue('Rage', 'mighty')).toBe('Mighty Rage');
    expect(composeCtpValue('Ultimate Obelisk', 'brilliant')).toBe('Ultimate Obelisk');
    expect(composeCtpValue('미장착', 'mighty')).toBe('미장착');
  });

  it('offers each Obelisk option once and keeps it through storage, the editor and analysis', () => {
    expect(ctpBaseOptions.slice(1, 5).map((option) => option.label))
      .toEqual(['궁극의 오벨리스크', '오벨리스크 · 무적', '오벨리스크 · 1회 데미지 증가', '오벨리스크 · 데미지 증가']);
    for (const option of obeliskOptions) {
      expect(ctpBaseValueFor(option.value)).toBe(option.value);
      expect(composeCtpValue(option.value, 'brilliant')).toBe(option.value);
      expect(ctpOptionForValue(option.value)).toMatchObject({ label: option.label, iconSrc: option.iconSrc });
      expect(parseCtpName(option.value)).toBeUndefined();
      expect(existsSync(new URL(`../../public${option.iconSrc}`, import.meta.url))).toBe(true);
    }
    expect(ctpOptionForValue('Future Unknown CTP').value).toBe('미장착');
  });

  it.each(['normal', 'mighty', 'brilliant'] as const)('preserves %s Ascent through the editor, storage and analysis', (grade) => {
    const value = composeCtpValue('Ascent', grade);
    expect(ctpBaseOptions.find((option) => option.value === 'Ascent')).toMatchObject({ label: '도약', iconSrc: '/mff-assets/items/ctp_ascent.png?v=2' });
    expect(ctpBaseValueFor(value)).toBe('Ascent');
    expect(ctpGradeForValue(value)).toBe(grade);
    expect(ctpOptionForValue(value)).toMatchObject({ value, iconSrc: '/mff-assets/items/ctp_ascent.png?v=2' });
    const build = normalizeMyBuild(character, JSON.parse(JSON.stringify({ ctp: value })));
    expect(build.ctp).toBe(value);
    expect(parseAnalysisGear(build.ctp)).toMatchObject({ kind: 'ctp', ctpId: 'ascent', grade, role: 'Support', label: '도약' });
  });

  it('reads the existing v1 key and tolerates unavailable or invalid storage', () => {
    expect(myCharacterStorageKey).toBe('mff-data-hub:my-character-builds:v1');
    const localStorage = createMemoryStorage({ [myCharacterStorageKey]: JSON.stringify({ 'test-build': { level: 80 } }) });
    vi.stubGlobal('window', { localStorage });
    expect(readStoredMyBuilds()).toEqual({ 'test-build': { level: 80 } });
    for (const raw of ['{', '[]', 'null']) { localStorage.setItem(myCharacterStorageKey, raw); expect(readStoredMyBuilds()).toEqual({}); }
    vi.stubGlobal('window', undefined);
    expect(readStoredMyBuilds()).toEqual({});
  });
});
