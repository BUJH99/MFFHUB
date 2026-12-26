import { describe, expect, it } from 'vitest';
import { allianceChangeItems, revertAllianceItems } from './allianceChanges';
import { allianceEntityChanges, allianceMemberPayload, battlePayloadMember, changeAllianceSlot, createAllianceSeed, makeAllianceCondition, swapAllianceSlots, type BattleConditionPayload, type BattleTeamPayload } from './collabAlliance';
import { buildRotationSheetCalendar, getAllianceUniformOptions, getRestrictedPickerMembers } from './allianceBattleSheet';
import { allianceMemberAttributes, allianceUniformFix, findWorkshopPlacements, workshopCalendarOffset, workshopCandidates } from './allianceWorkshop';

const membersOf = (entities: ReturnType<typeof createAllianceSeed>, id: string) => (entities.find((entity) => entity.id === id)!.payload as BattleTeamPayload).members;

describe('alliance slot swap', () => {
  it('swaps two members of one team with their CTP and role, leaving the third slot intact', () => {
    const base = createAllianceSeed('ABX');
    const before = membersOf(base, 'team-1-tagPlay');
    const next = swapAllianceSlots(base, 'ABX', 'ABX:1:tagPlay:0', 'ABX:1:tagPlay:2');
    expect(membersOf(next, 'team-1-tagPlay')).toEqual([before[2], before[1], before[0]]);
    expect(allianceEntityChanges(base, next).map(({ id }) => id)).toEqual(['team-1-tagPlay']);
  });

  it('moves a member into an empty slot and keeps shared unrestricted rounds linked', () => {
    const base = changeAllianceSlot(createAllianceSeed('ABX'), 'ABX', 'ABX:9:soloDeal:1', allianceMemberPayload(null, 'dealer'));
    const moved = membersOf(base, 'team-9-soloDeal')[0];
    const next = swapAllianceSlots(base, 'ABX', 'ABX:9:soloDeal:0', 'ABX:9:soloDeal:1');
    for (const round of [2, 9, 16, 23]) {
      expect(membersOf(next, `team-${round}-soloDeal`)[1]).toEqual(moved);
      expect(membersOf(next, `team-${round}-soloDeal`)[0].characterId).toBe('');
    }
  });

  it('ignores swaps across teams, kinds or the same slot', () => {
    const base = createAllianceSeed('ABL');
    expect(swapAllianceSlots(base, 'ABL', 'ABL:1:tagPlay:0', 'ABL:1:soloDeal:1')).toBe(base);
    expect(swapAllianceSlots(base, 'ABL', 'ABL:1:tagPlay:0', 'ABL:4:tagPlay:1')).toBe(base);
    expect(swapAllianceSlots(base, 'ABL', 'ABL:1:tagPlay:2', 'ABL:1:tagPlay:2')).toBe(base);
    expect(swapAllianceSlots(base, 'ABL', 'ABX:1:tagPlay:0', 'ABX:1:tagPlay:1')).toBe(base);
  });
});

describe('alliance workshop', () => {
  it('reverts one changed slot, restores deleted teams and deletes teams the base never had', () => {
    const base = createAllianceSeed('ABX');
    const edited = swapAllianceSlots(base, 'ABX', 'ABX:1:tagPlay:0', 'ABX:1:tagPlay:1')
      .map((entity) => entity.id === 'team-4-tagPlay' ? { ...entity, deleted: true } : entity)
      .concat({ id: 'team-extra', version: 0, deleted: false, payload: { type: 'battle-team', roundNo: 3, teamKind: 'tagPlay', rotationId: 'r', members: [] } });
    const items = allianceChangeItems(base, edited);
    const reverted = revertAllianceItems(edited, base, items);
    expect(allianceChangeItems(base, reverted)).toEqual([]);
    expect(reverted.find(({ id }) => id === 'team-extra')?.deleted).toBe(true);
  });

  it('reports restriction icons for condition changes', () => {
    const base = createAllianceSeed('ABX');
    const entity = base.find((item) => item.payload.type === 'battle-condition' && item.payload.roundNo === 1)!;
    const payload = entity.payload as BattleConditionPayload;
    const next = base.map((item) => item === entity ? { ...item, payload: { ...payload, condition: makeAllianceCondition('ABX', ['Blast'], ['burn'], payload.condition) } } : item);
    const [item] = allianceChangeItems(base, next);
    expect(item).toMatchObject({ kind: 'condition', restrictionsAfter: ['Blast'], cancelAfter: ['burn'] });
  });

  it('lists only condition-eligible candidates, current first and benched members last', () => {
    const condition = makeAllianceCondition('ABX', ['Villain'], []);
    const [first, second] = getRestrictedPickerMembers(condition);
    const candidates = workshopCandidates(condition, second, [first, second, null], '');
    expect(candidates[0]).toMatchObject({ key: expect.any(String), current: true });
    expect(candidates.at(-1)).toMatchObject({ inTeam: true });
    expect(candidates.every(({ uniforms }) => uniforms.length > 0)).toBe(true);
    expect(workshopCandidates(condition, null, [], 'zzzz-없음')).toEqual([]);
    const spaced = candidates.find(({ member }) => member.name.includes(' '))!;
    expect(workshopCandidates(condition, null, [], spaced.member.name.replace(/\s/g, '')).map(({ key }) => key)).toContain(spaced.key);
  });

  it('finds every round, mode and slot holding the searched character', () => {
    const calendar = buildRotationSheetCalendar('2026-10-17');
    const members = getRestrictedPickerMembers(undefined);
    const a = members.find(({ name }) => name.includes(' '))!;
    const b = members.find(({ name }) => !name.includes(a.name.split(' ')[0]))!;
    const teams = { 'ABX:2:soloDeal': [null, a, b], 'ABX:1:tagPlay': [b, null, a], 'ABL:1:tagPlay': [a, null, null] };
    const spots = (query: string) => findWorkshopPlacements('ABX', calendar, teams, query).map(({ round, kind, index }) => [round, kind, index]);
    expect(spots(a.name)).toEqual([[1, 'tagPlay', 2], [2, 'soloDeal', 1]]);
    expect(spots(` ${a.name.replace(/\s/g, '')} `)).toEqual(spots(a.name));
    expect(spots('  ')).toEqual([]);
    expect(spots('zzzz-없음')).toEqual([]);
  });

  it('suggests a same-character uniform that satisfies the round', () => {
    const villain = makeAllianceCondition('ABX', ['Villain'], []);
    const hero = makeAllianceCondition('ABX', ['Hero'], []);
    const member = getRestrictedPickerMembers(villain).find((candidate) => getAllianceUniformOptions(candidate, hero).length > 0)!;
    expect(member).toBeDefined();
    const heroUniform = getAllianceUniformOptions(member, hero)[0];
    const pinned = battlePayloadMember({ ...allianceMemberPayload(member, 'buffer'), appearanceId: heroUniform.portraitId ?? '' })!;
    expect(allianceMemberAttributes(pinned)).toContain('Hero');
    expect(allianceUniformFix(pinned, villain)).toMatchObject({ head: '빌런 유니폼 있음' });
    expect(allianceUniformFix(pinned, hero)).toBeNull();
  });

  it('starts the round calendar on the rotation weekday', () => {
    const calendar = buildRotationSheetCalendar('2026-10-17');
    const weekday = (new Date(`${calendar[0].date}T00:00:00Z`).getUTCDay() + 6) % 7;
    expect(workshopCalendarOffset(calendar)).toBe(weekday);
  });
});
