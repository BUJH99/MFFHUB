import type { CatalogUniform } from '@mff-data-hub/data';
import { restrictionLabels, type AllianceBattleCalendarDay, type AllianceBattleCondition, type AllianceBattleRestriction } from './allianceBattle';
import { appearanceMeetsAllianceCondition, getAllianceUniformOptions, getCatalogCharacterForMember, getRestrictedPickerMembers, usageTeamKinds, type ScheduleContent, type SheetMember, type TeamKind } from './allianceBattleSheet';
import { filterAlliancePickerCharacters, pickerCharacterKey } from './allianceBattlePicker';
import { allianceNoCtpId, allianceTeamKey, makeAllianceCondition, type AllianceTeams } from './collabAlliance';
import { ctpDefinitions, parseCtpName } from './ctpInventory';

export const allianceRestrictionGroups: Array<{ label: string; values: AllianceBattleRestriction[] }> = [
  { label: '타입', values: ['Combat', 'Blast', 'Speed', 'Universal'] },
  { label: '진영', values: ['Hero', 'Villain', 'Neutral'] },
  { label: '성별', values: ['Male', 'Female', 'Other'] },
  { label: '종족', values: ['Human', 'Alien', 'Mutant', 'Inhuman'] },
];
export const allianceCancelEffectOrder = ['silence', 'paralyze', 'burn', 'snare', 'shock', 'fracture'];
const singleConditions = new Map(allianceRestrictionGroups.flatMap(({ values }) => values).map((value) => [value, makeAllianceCondition('ABX', [value], [])]));

/** Choices offered in the workshop CTP row: dealer, semi-PVE and support gear plus "none". */
export const workshopCtpChoices = [allianceNoCtpId, ...ctpDefinitions.filter((ctp) => ['PVE', 'SEMI PVE', 'Support'].includes(ctp.role)).map((ctp) => ctp.name)];
export const allianceCtpId = (value?: string) => !value ? '' : value === allianceNoCtpId ? allianceNoCtpId : parseCtpName(value)?.ctpId ?? value;

const memberAppearance = (member: SheetMember) => {
  const character = getCatalogCharacterForMember(member);
  const appearance = character?.uniforms.find((uniform) => member.appearanceId && uniform.portraitId === member.appearanceId)
    ?? character?.uniforms.find((uniform) => member.uniformName && uniform.name === member.uniformName) ?? character?.uniforms[0];
  return character && appearance ? { character, appearance } : null;
};

/** Type, side, gender and species of the member's pinned appearance. */
export function allianceMemberAttributes(member: SheetMember): AllianceBattleRestriction[] {
  const found = memberAppearance(member);
  if (!found) return [];
  return allianceRestrictionGroups.flatMap(({ values }) => values.filter((value) => appearanceMeetsAllianceCondition(found.appearance, found.character, singleConditions.get(value))));
}

export const allianceConditionValues = (condition?: AllianceBattleCondition): AllianceBattleRestriction[] => condition?.restrictions.filter((value) => value !== 'No Restrictions') ?? [];

/** A uniform of the same character that satisfies the round when the pinned one does not. */
export function allianceUniformFix(member: SheetMember | null | undefined, condition?: AllianceBattleCondition): { uniform: CatalogUniform; head: string } | null {
  if (!member?.id || !allianceConditionValues(condition).length) return null;
  const uniforms = getAllianceUniformOptions(member, condition);
  const found = memberAppearance(member);
  if (!uniforms.length || !found || appearanceMeetsAllianceCondition(found.appearance, found.character, condition)) return null;
  const attributes = allianceMemberAttributes(member);
  const missing = allianceConditionValues(condition).find((value) => !attributes.includes(value));
  return { uniform: uniforms[0], head: `${missing ? `${restrictionLabels[missing]} ` : ''}유니폼 있음` };
}

export type WorkshopCandidate = { member: SheetMember; key: string; uniforms: CatalogUniform[]; current: boolean; inTeam: boolean };

/** Characters with at least one appearance meeting the round, current character first and benched team members last. */
export function workshopCandidates(condition: AllianceBattleCondition | undefined, current: SheetMember | null, team: Array<SheetMember | null>, query: string): WorkshopCandidate[] {
  const currentKey = current?.id ? pickerCharacterKey(current) : '';
  const teamKeys = new Set(team.filter((member): member is SheetMember => Boolean(member?.id)).map(pickerCharacterKey));
  return filterAlliancePickerCharacters(getRestrictedPickerMembers(condition), query)
    .map((member) => {
      const key = pickerCharacterKey(member);
      return { member, key, uniforms: getAllianceUniformOptions(member, condition), current: key === currentKey, inTeam: key !== currentKey && teamKeys.has(key) };
    })
    .sort((a, b) => Number(b.current) - Number(a.current) || Number(a.inTeam) - Number(b.inTeam));
}

export type WorkshopPlacement = { key: string; round: number; kind: TeamKind; index: number; member: SheetMember };

/** Every slot of the rotation holding a character that matches the search, in round order. */
export function findWorkshopPlacements(content: ScheduleContent, calendar: AllianceBattleCalendarDay[], teams: AllianceTeams, query: string): WorkshopPlacement[] {
  if (!query.trim()) return [];
  return calendar.flatMap(({ round }) => usageTeamKinds.flatMap((kind) => {
    const teamKey = allianceTeamKey(content, round, kind);
    return (teams[teamKey] ?? []).flatMap((member, index) => member?.id && filterAlliancePickerCharacters([member], query).length
      ? [{ key: `${teamKey}:${index}`, round, kind, index, member }] : []);
  }));
}

/** Monday-first offset of the first rotation day, for a 7-column calendar. */
export function workshopCalendarOffset(calendar: AllianceBattleCalendarDay[]) {
  const first = calendar[0]?.date;
  return first ? (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7 : 0;
}
