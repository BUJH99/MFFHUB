import { describe, expect, it } from 'vitest';
import { catalogCharacters } from '@mff-data-hub/data';
import { isMyCharacterOwned, normalizeMyBuild, uniformOwnershipKey, type StoredMyCharacterBuild } from './myCharacterBuild';
import { countEquippedUru, getCharacterTraitGroups, ledgerCharacterMatchesFilters, listLedgerCharacters, selectedBuildUniformIndex, tallyLedger, tallyTotal, type LedgerFilters, type LedgerSort } from './myCharacterLedger';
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
      ['스피드'], ['인간'], ['남성'], ['영웅'], ['정의'], ['무기 전문가', '영웅심'],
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

describe('My Character ledger list', () => {
  const list = (stored: Record<string, StoredMyCharacterBuild>, patch: Partial<LedgerFilters> = {}, sort: LedgerSort = { column: 'growth', descending: true }) => listLedgerCharacters(
    new Map(catalogCharacters.map((character) => [character.id, normalizeMyBuild(character, stored[character.id])])),
    new Set(catalogCharacters.filter((character) => isMyCharacterOwned(character, stored[character.id])).map((character) => character.id)),
    { scope: 'all', query: '', tier: 'all', type: 'all', gap: '', ctp: '', ctpGrade: '', artifact: '', uniform: '', blessing: '', iso: '', traits: emptyFilters(), ...patch }, sort,
  ).map((character) => character.id);

  it('splits owned and missing without losing anyone', () => {
    const owned = list({}, { scope: 'owned' });
    const missing = list({}, { scope: 'missing' });
    expect(owned.length + missing.length).toBe(catalogCharacters.length);
    expect(list({})).toEqual([...owned, ...missing]);
    const [first] = owned;
    expect(list({ [first]: { owned: false } }, { scope: 'owned' })).not.toContain(first);
    expect(list({ [missing[0]]: { owned: true } }, { scope: 'owned' })).toContain(missing[0]);
  });
  it('looks at owned characters only for tier and gap filters', () => {
    const owned = list({}, { scope: 'owned' });
    expect(list({}, { gap: 'blessing' })).toEqual(owned);
    expect(list({ [owned[0]]: { uruSlots: ['odin:heal'] } }, { gap: 'blessing' })).not.toContain(owned[0]);
    expect(list({}, { tier: 'T1' }).every((id) => owned.includes(id))).toBe(true);
  });
  it('lists exactly the characters behind a summary count', () => {
    const [plain, best, none] = list({}, { scope: 'owned' });
    const character = catalogCharacters.find(({ id }) => id === best)!;
    const index = character.uniforms.findIndex((uniform) => !uniform.baseCharacter);
    const key = uniformOwnershipKey(character.uniforms[index], index);
    const nobody = Object.fromEntries(catalogCharacters.map(({ id }) => [id, { owned: false }]));
    const empty = { owned: true, tier: 'T1', artifactStars: 0, ctp: '미장착', uruSlots: [] };
    const stored = {
      ...nobody, [none]: empty, [plain]: { ...empty, tier: 'T4', artifactStars: 4, typeEnhancement: 6, ctp: 'Mighty Rage', uruSlots: ['odin:heal'] },
      [best]: { ...empty, artifactStars: 6, ctp: 'Ultimate Obelisk (Damage)', uruSlots: ['odin:magic', 'normal:hp'], ownedUniforms: { [key]: true }, uniformRanks: { [key]: ['rare'] } },
    };
    expect(list(stored, { artifact: '6' })).toEqual([best]);
    expect(list(stored, { blessing: 'odin:heal' })).toEqual([plain]);
    expect(list(stored, { ctpGrade: 'mighty' })).toEqual([plain]);
    expect(list(stored, { ctpGrade: 'normal' })).toEqual([best]);
    expect(list(stored, { uniform: 'middle' })).toEqual([best]);
    expect(list(stored, { uniform: 'mythic' })).toEqual([]);
    expect(list(stored, { artifact: '6', blessing: 'odin:heal' })).toEqual([]);
    expect(list(stored, { gap: 'tier' }).sort()).toEqual([best, none].sort());
    expect(list(stored, { gap: 'artifact' })).toEqual([none]);
    expect(list(stored, { gap: 'blessing' })).toEqual([none]);
    expect(list(stored, { gap: 'type' })).not.toContain(plain);
  });
  it('sorts by instinct in one block each', () => {
    const labels = list({}, { scope: 'owned' }, { column: 'instinct', descending: true }).map((id) => getCharacterTraitGroups(catalogCharacters.find((character) => character.id === id)!)[4].icons[0].label);
    const blocks = labels.filter((label, index) => label !== labels[index - 1]);
    expect(new Set(blocks).size).toBe(blocks.length);
    expect(blocks[0]).toBe('정의');
  });
});

describe('My Character ledger summary', () => {
  const tally = (stored: StoredMyCharacterBuild) => tallyLedger([{ character: moonKnight, build: normalizeMyBuild(moonKnight, stored) }]);
  it('counts blessings per kind and skips normal uru and empty slots', () => {
    const { blessings } = tally({ uruSlots: ['odin:magic', 'odin:magic', 'odin:heal', 'normal:hp', 'none'] });
    expect(blessings).toEqual({ 'odin:magic': 2, 'odin:heal': 1 });
    expect(tallyTotal(blessings)).toBe(3);
  });
  it('merges the grades of one CTP and leaves the unequipped out', () => {
    expect(tally({ ctp: 'Brilliant Rage' })).toMatchObject({ ctps: { Rage: 1 }, ctpGrades: { brilliant: 1 } });
    expect(tally({ ctp: '미장착' })).toMatchObject({ ctps: {}, ctpGrades: {} });
  });
  it('counts owned uniforms once by their highest rank, unranked as normal', () => {
    const keys = moonKnight.uniforms.flatMap((uniform, index) => uniform.baseCharacter ? [] : [uniformOwnershipKey(uniform, index)]);
    expect(tally({ ownedUniforms: { [keys[0]]: true, [keys[1]]: true }, uniformRanks: { [keys[0]]: ['normal', 'mythic'] } }).uniforms).toMatchObject({ mythic: 1, normal: 1 });
  });
  it('keeps tiers apart and an artifact without stars in the total', () => {
    expect(tally({ tier: 'Awakened', artifactStars: 5 })).toMatchObject({ tiers: { Awakened: 1 }, artifacts: { 5: 1 } });
    expect(tally({ artifactStars: 0, artifactOwned: true }).artifacts).toEqual({ 0: 1 });
  });
});
