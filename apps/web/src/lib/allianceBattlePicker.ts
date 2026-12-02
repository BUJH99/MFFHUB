import type { CatalogUniform } from '@mff-data-hub/data';
import { applyUniformToMember, getCatalogCharacterForMember, getUniformOptionsForMember, type SheetMember } from './allianceBattleSheet';

export type AllianceCharacterDraft = { member: SheetMember | null; uniformKey: string | null };
export type CharacterPickerUniforms = (member: SheetMember) => CatalogUniform[];

export function pickerCharacterKey(member?: SheetMember | null) {
  return member ? getCatalogCharacterForMember(member)?.id ?? member.id : '';
}

export function pickerUniformKey(uniform: CatalogUniform, index: number) {
  return uniform.portraitId ?? `${index}:${uniform.name}`;
}

export function createAllianceCharacterDraft(current: SheetMember, getUniforms: CharacterPickerUniforms = getUniformOptionsForMember): AllianceCharacterDraft {
  if (!current.id || !getCatalogCharacterForMember(current)) return { member: null, uniformKey: null };
  const uniforms = getUniforms(current);
  const index = uniforms.findIndex((uniform) => current.appearanceId
    ? uniform.portraitId === current.appearanceId
    : uniform.name === current.uniformName || uniform.imageUrl === current.portraitUrl);
  return { member: current, uniformKey: index < 0 ? null : pickerUniformKey(uniforms[index], index) };
}

/** Browsing a candidate is a local draft; a different character needs an explicit uniform choice. */
export function chooseAlliancePickerCharacter(current: SheetMember, previous: AllianceCharacterDraft, candidate: SheetMember, getUniforms: CharacterPickerUniforms = getUniformOptionsForMember): AllianceCharacterDraft {
  const key = pickerCharacterKey(candidate);
  if (key === pickerCharacterKey(previous.member)) return previous;
  return key === pickerCharacterKey(current)
    ? createAllianceCharacterDraft(current, getUniforms)
    : { member: candidate, uniformKey: null };
}

export function getAlliancePickerUniform(draft: AllianceCharacterDraft, getUniforms: CharacterPickerUniforms = getUniformOptionsForMember) {
  if (!draft.member || draft.uniformKey === null) return undefined;
  return getUniforms(draft.member).find((uniform, index) => pickerUniformKey(uniform, index) === draft.uniformKey);
}

export function getAlliancePickerMember(current: SheetMember, draft: AllianceCharacterDraft, getUniforms: CharacterPickerUniforms = getUniformOptionsForMember): SheetMember | undefined {
  const uniform = getAlliancePickerUniform(draft, getUniforms);
  if (!draft.member || !uniform) return undefined;
  const next = applyUniformToMember(draft.member, uniform);
  // A uniform-only change must retain the user's explicitly selected CTP and grade.
  return pickerCharacterKey(current) === pickerCharacterKey(next) ? { ...next, ctp: current.ctp } : next;
}

export function hasAlliancePickerChange(current: SheetMember, next?: SheetMember) {
  if (!next) return false;
  if (pickerCharacterKey(current) !== pickerCharacterKey(next)) return true;
  const currentAppearance = current.appearanceId ?? getAlliancePickerUniform(createAllianceCharacterDraft(current))?.portraitId;
  if (currentAppearance || next.appearanceId) return currentAppearance !== next.appearanceId;
  return current.uniformName !== next.uniformName || current.portraitUrl !== next.portraitUrl;
}

export function filterAlliancePickerCharacters(members: SheetMember[], query: string) {
  const normalize = (value: string) => value.normalize('NFKC').toLowerCase().replace(/[\s_-]+/g, '');
  const needle = normalize(query.trim());
  return needle ? members.filter((member) => normalize(`${member.name} ${member.id}`).includes(needle)
    || normalize(pickerCharacterKey(member)).includes(needle)) : members;
}

export function alliancePickerSlot(slotKey: string) {
  const [content, round, kind, slot] = slotKey.split(':');
  if ((content !== 'ABL' && content !== 'ABX') || !/^\d+$/.test(round) || !/^\d+$/.test(slot)) return undefined;
  return { content, round, solo: kind === 'soloDeal', slot: Number(slot) + 1 };
}

export function equipmentChangeLabel(name: string) {
  const last = name.charCodeAt(name.length - 1) - 0xac00;
  const consonant = last >= 0 && last <= 11171 ? last % 28 : 0;
  return `${name}${consonant && consonant !== 8 ? '으로' : '로'} 교체`;
}
