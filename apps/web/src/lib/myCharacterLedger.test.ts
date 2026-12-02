import { describe, expect, it } from 'vitest';
import { catalogCharacters } from '@mff-data-hub/data';
import { countEquippedUru, getCharacterTraitGroups, ledgerCharacterMatchesFilters, selectedBuildUniformIndex } from './myCharacterLedger';
import type { AttributeFilterKey } from './mffAttributeIcons';

const moonKnight = catalogCharacters.find((character) => character.id === 'moonknight')!;
const emptyFilters = (): Record<AttributeFilterKey, string[]> => ({ type: [], species: [], gender: [], side: [], instinct: [], ability: [] });

describe('My Character ledger slot counts', () => {
  it('counts eight blessings as eight slots, not sixteen stat effects', () => {
    const slots = [...Array<string>(8).fill('odin:strike'), ...Array<string>(12).fill('normal:physical-attack')];
    expect(countEquippedUru(slots)).toEqual({ total: 20, equipped: 20, normal: 12, odin: 8, empty: 0 });
  });
  it('keeps zero and partial equipment truthful', () => {
    expect(countEquippedUru([])).toEqual({ total: 20, equipped: 0, normal: 0, odin: 0, empty: 20 });
    expect(countEquippedUru(['none', 'odin:magic', 'normal:hp'])).toMatchObject({ equipped: 2, odin: 1, normal: 1, empty: 18 });
    expect(countEquippedUru(['none', 'odin:none', 'normal:none', '', 'odin:', 'normal:'])).toMatchObject({ equipped: 0, empty: 20 });
  });
  it('never counts more than the twenty editable slots', () => {
    expect(countEquippedUru(Array<string>(25).fill('odin:magic'))).toEqual({ total: 20, equipped: 20, normal: 0, odin: 20, empty: 0 });
  });
  it('updates both category counts when replacing rather than adding a slot', () => {
    const slots = ['odin:strike', 'normal:hp'];
    slots[0] = 'normal:physical-attack';
    expect(countEquippedUru(slots)).toMatchObject({ equipped: 2, odin: 0, normal: 2 });
    slots[1] = 'none';
    expect(countEquippedUru(slots)).toMatchObject({ equipped: 1, odin: 0, normal: 1, empty: 19 });
  });
});

describe('My Character ledger appearance traits', () => {
  it('resolves all six groups including instinct, sex and every ability', () => {
    const uniform = moonKnight.uniforms.find((entry) => entry.name === 'Blood Moon Knight')!;
    expect(uniform).toBeTruthy();
    const groups = getCharacterTraitGroups(moonKnight, uniform);
    expect(groups.map((group) => group.key)).toEqual(['type', 'species', 'gender', 'side', 'instinct', 'ability']);
    expect(groups.map((group) => group.icons.map((icon) => icon.label))).toEqual([
      ['스피드'], ['인간'], ['남성'], ['영웅'], ['정의'], ['무기 전문가', '리더십'],
    ]);
  });
  it('keeps female and male icon values distinct', () => {
    const widow = catalogCharacters.find((character) => character.name === '블랙 위도우')!;
    expect(getCharacterTraitGroups(widow, widow.uniforms.find((entry) => entry.name === 'Venomous'))[2].icons[0].key).toBe('Female');
    expect(getCharacterTraitGroups(moonKnight)[2].icons[0].key).toBe('Male');
  });
  it('filters the chosen appearance with OR within a group and AND across groups', () => {
    const modern = moonKnight.uniforms.find((entry) => entry.name === 'Modern')!;
    const blood = moonKnight.uniforms.find((entry) => entry.name === 'Blood Moon Knight')!;
    const filters = { ...emptyFilters(), type: ['Speed'], gender: ['Male'], ability: ['Weaponsmaster', 'Magic'] };
    expect(ledgerCharacterMatchesFilters(moonKnight, blood, filters)).toBe(true);
    expect(ledgerCharacterMatchesFilters(moonKnight, modern, filters)).toBe(false);
    expect(ledgerCharacterMatchesFilters(moonKnight, blood, { ...filters, gender: ['Female'] })).toBe(false);
  });
  it('persists an appearance by its key and recovers from catalog reordering', () => {
    const index = moonKnight.uniforms.findIndex((entry) => entry.name === 'Blood Moon Knight');
    const key = `${index}:Blood Moon Knight`;
    expect(selectedBuildUniformIndex(moonKnight, key)).toBe(index);
    expect(selectedBuildUniformIndex(moonKnight, '999:Blood Moon Knight')).toBe(index);
    expect(selectedBuildUniformIndex(moonKnight, '999:removed-uniform')).toBe(0);
    expect(selectedBuildUniformIndex(moonKnight)).toBe(0);
  });
});
