import { describe, expect, it } from 'vitest';
import { applyUniformToMember, getAllianceUniformOptions, getRestrictedPickerMembers, getUniformOptionsForMember, type SheetMember } from './allianceBattleSheet';
import { makeAllianceCondition } from './collabAlliance';
import { alliancePickerSlot, chooseAlliancePickerCharacter, createAllianceCharacterDraft, equipmentChangeLabel, filterAlliancePickerCharacters, getAlliancePickerMember, hasAlliancePickerChange, pickerCharacterKey, pickerUniformKey } from './allianceBattlePicker';

const candidates = getRestrictedPickerMembers();
const blackCat = candidates.find((member) => member.name === '블랙 캣')!;
const sin = candidates.find((member) => member.name === '신')!;
const current = { ...applyUniformToMember(sin, getUniformOptionsForMember(sin)[0]), ctp: 'Brilliant Ascent' };

describe('alliance character picker draft boundaries', () => {
  it('shows only the uniforms that meet every restriction for the same appearance', () => {
    const loki = candidates.find((member) => pickerCharacterKey(member) === 'loki')!;
    const heroicMale = makeAllianceCondition('ABX', ['Universal', 'Hero', 'Male'], []);
    const heroicFemale = makeAllianceCondition('ABL', ['Hero', 'Female'], []);
    expect(getUniformOptionsForMember(loki).map(({ name }) => name)).toContain('Lady Loki');
    expect(getAllianceUniformOptions(loki, heroicMale).map(({ name }) => name)).toEqual(['Young Avengers']);
    expect(getRestrictedPickerMembers(heroicMale)).toContain(loki);
    expect(getRestrictedPickerMembers(heroicFemale)).not.toContain(loki);

    const current = applyUniformToMember(loki, getUniformOptionsForMember(loki).find(({ name }) => name === 'Lady Loki')!);
    const getUniforms = (member: SheetMember) => getAllianceUniformOptions(member, heroicMale);
    expect(createAllianceCharacterDraft(current, getUniforms)).toEqual({ member: current, uniformKey: null });
    expect(getAlliancePickerMember(current, { member: loki, uniformKey: 'loki1' }, getUniforms)).toBeUndefined();
  });

  it('opens the current appearance as an unchanged draft', () => {
    const draft = createAllianceCharacterDraft(current);
    expect(draft.uniformKey).toBeTruthy();
    expect(getAlliancePickerMember(current, draft)).toEqual(current);
    expect(hasAlliancePickerChange(current, getAlliancePickerMember(current, draft))).toBe(false);
  });

  it('requires a deliberate uniform choice before a different character can be applied', () => {
    const draft = chooseAlliancePickerCharacter(current, createAllianceCharacterDraft(current), blackCat);
    expect(draft.member).toBe(blackCat);
    expect(getAlliancePickerMember(current, draft)).toBeUndefined();
    const uniforms = getUniformOptionsForMember(blackCat);
    const index = uniforms.findIndex((uniform) => uniform.name === 'Queen in Black');
    expect(index).toBeGreaterThanOrEqual(0);
    const next = getAlliancePickerMember(current, { ...draft, uniformKey: pickerUniformKey(uniforms[index], index) });
    expect(next).toMatchObject({ name: '블랙 캣', uniformName: 'Queen in Black' });
    expect(hasAlliancePickerChange(current, next)).toBe(true);
    expect(current.name).toBe('신');
    expect(current.ctp).toBe('Brilliant Ascent');
  });

  it('retains an explicitly chosen uniform when its row is reopened, and restores the current one when returning', () => {
    const selected = { member: blackCat, uniformKey: pickerUniformKey(getUniformOptionsForMember(blackCat)[0], 0) };
    expect(chooseAlliancePickerCharacter(current, selected, blackCat)).toBe(selected);
    expect(chooseAlliancePickerCharacter(current, selected, sin)).toEqual(createAllianceCharacterDraft(current));
  });

  it('preserves CTP identity and grade through a uniform-only change', () => {
    const uniforms = getUniformOptionsForMember(blackCat);
    const equipped = { ...applyUniformToMember(blackCat, uniforms[0]), ctp: 'Mighty Ascent' };
    const next = getAlliancePickerMember(equipped, { member: blackCat, uniformKey: pickerUniformKey(uniforms[1], 1) });
    expect(next?.ctp).toBe('Mighty Ascent');
    expect(hasAlliancePickerChange(equipped, next)).toBe(true);
    expect(pickerCharacterKey(next)).toBe(pickerCharacterKey(equipped));
  });

  it('recognizes an unchanged legacy appearance without an appearance ID', () => {
    const legacy = { ...current, appearanceId: undefined };
    expect(hasAlliancePickerChange(legacy, getAlliancePickerMember(legacy, createAllianceCharacterDraft(legacy)))).toBe(false);
  });

  it('keeps empty and unknown slots unselected and ignores invalid draft uniform IDs', () => {
    const empty: SheetMember = { id: '', name: '빈 슬롯', portraitUrl: '/icon.svg', ctp: 'Rage' };
    expect(createAllianceCharacterDraft(empty)).toEqual({ member: null, uniformKey: null });
    expect(createAllianceCharacterDraft({ ...empty, id: 'unknown-character', name: 'Unknown Character' }).member).toBeNull();
    expect(getAlliancePickerMember(current, { member: blackCat, uniformKey: 'not-a-real-appearance' })).toBeUndefined();
  });

  it('searches Korean and English names irrespective of spaces, case, and ID separators', () => {
    for (const query of ['블랙캣', '블랙 캣', 'BLACK CAT', 'black-cat']) {
      expect(filterAlliancePickerCharacters([blackCat, sin], query)).toEqual([blackCat]);
    }
    expect(filterAlliancePickerCharacters(candidates, '   ')).toBe(candidates);
    expect(filterAlliancePickerCharacters(candidates, 'no-such-character-xyz')).toEqual([]);
  });

  it('returns one Hades candidate by Korean name or the catalog ID', () => {
    const hades = filterAlliancePickerCharacters(candidates, '하데스');
    expect(hades).toHaveLength(1);
    expect(hades[0].name).toBe('하데스');
    expect(pickerCharacterKey(hades[0])).toBe('hadespluto');
    expect(filterAlliancePickerCharacters(candidates, 'hadespluto')).toEqual(hades);
    expect(getUniformOptionsForMember(hades[0]).map((option) => option.portraitId)).toContain('hades');
  });

  it('reads the mode, round, team and one-based slot used by both picker headers', () => {
    expect(alliancePickerSlot('ABL:4:tagPlay:0')).toEqual({ content: 'ABL', round: '4', solo: false, slot: 1 });
    expect(alliancePickerSlot('ABX:8:soloDeal:2')).toEqual({ content: 'ABX', round: '8', solo: true, slot: 3 });
    expect(alliancePickerSlot('world-boss:knull:95-99:0')).toBeUndefined();
  });

  it.each([['도약', '도약으로 교체'], ['분노', '분노로 교체'], ['통찰', '통찰로 교체']])('uses the correct Korean particle for %s', (name, label) => {
    expect(equipmentChangeLabel(name)).toBe(label);
  });
});
