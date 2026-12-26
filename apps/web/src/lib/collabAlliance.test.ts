import { describe, expect, it } from 'vitest';
import { alignAllianceInfinityRounds, allianceEntitiesToView, allianceEntityChanges, allianceMemberPayload, allianceNoCtpId, applyAllianceCharacterCtps, applyLegacyAllianceCustomizations, battlePayloadMember, changeAllianceSlot, createAllianceSeed, getAllianceMemberIssues, resolveAllianceReadEntities, restrictAlliancePersonalChanges, setPersonalAllianceCharacterCtp, validateAllianceEntities, type BattleConditionPayload, type BattleTeamPayload } from './collabAlliance';
import { buildRotationSheetCalendar, emptySheetCustomizations } from './allianceBattleSheet';
import { summarizeAllianceUsage } from './allianceUsage';
import { adoptAllianceChanges, allianceChangeItems, allianceProposalMatches, allianceReviewSelection, applyAllianceItems, linkedAllianceChangeItems } from './allianceChanges';
import type { ContentEntity } from './collaborationTypes';

describe('shared unrestricted alliance teams', () => {
  const rounds = [2, 9, 16, 23];

  it.each([['ABX', 'tagPlay'], ['ABX', 'soloDeal'], ['ABL', 'tagPlay'], ['ABL', 'soloDeal']] as const)('saves a %s round 23 %s edit into all four rounds', (content, teamKind) => {
    const base = createAllianceSeed(content);
    const replacement = (base.find(({ id }) => id === 'team-1-tagPlay')!.payload as BattleTeamPayload).members[2];
    const next = changeAllianceSlot(base, content, `${content}:23:${teamKind}:0`, { ...replacement, role: 'dealer' });
    const changes = allianceEntityChanges(base, next);
    expect(changes.map(({ id }) => id)).toEqual(rounds.map((round) => `team-${round}-${teamKind}`));
    const saved = restrictAlliancePersonalChanges(base, JSON.parse(JSON.stringify(next)));
    const stored = { ...emptySheetCustomizations(), documents: { [content]: { entities: saved, baseReleaseId: null } } };
    const view = allianceEntitiesToView(content, resolveAllianceReadEntities(content, base, stored));
    for (const round of rounds) {
      expect(view.teamsByKey[`${content}:${round}:${teamKind}`][0]).toMatchObject({ id: replacement.characterId, appearanceId: replacement.appearanceId });
      expect(view.roleOverrides[`${content}:${round}:${teamKind}:0`]).toBe('dealer');
    }
    const items = allianceChangeItems(base, next);
    const linked = linkedAllianceChangeItems(items[3], items, base);
    expect(linked).toHaveLength(4);
    expect(applyAllianceItems(next, base, linked)).toEqual(base);
  });

  it('retains a legacy slot override saved on any of the unrestricted rounds', () => {
    const base = createAllianceSeed('ABX');
    const stored = { ...emptySheetCustomizations(), ctpOverrides: { 'ABX:16:tagPlay:1': 'Brilliant Rage' } };
    const view = allianceEntitiesToView('ABX', resolveAllianceReadEntities('ABX', base, stored));
    for (const round of rounds) expect(view.teamsByKey[`ABX:${round}:tagPlay`][1]?.ctp).toBe('Brilliant Rage');
    expect(view.teamsByKey['ABX:2:soloDeal'][1]?.ctp).toBe('Liberation');
  });

  it('uses the round 2 deck for older split data and leaves a custom restricted condition independent', () => {
    const base = createAllianceSeed('ABL').map((entity) => {
      if (entity.id === 'team-23-soloDeal' || entity.id === 'team-16-soloDeal') {
        const payload = entity.payload as BattleTeamPayload;
        return { ...entity, payload: { ...payload, members: [{ ...payload.members[0], ctpId: 'rage' }, ...payload.members.slice(1)] } };
      }
      if (entity.id !== 'condition-16') return entity;
      const payload = entity.payload as BattleConditionPayload;
      return { ...entity, payload: { ...payload, condition: { ...payload.condition, restrictions: ['Universal'] } } };
    });
    const view = allianceEntitiesToView('ABL', base);
    expect(view.teamsByKey['ABL:23:soloDeal']).toEqual(view.teamsByKey['ABL:2:soloDeal']);
    expect(view.teamsByKey['ABL:16:soloDeal'][0]?.ctp).toBe('Rage');
    const next = changeAllianceSlot(base, 'ABL', 'ABL:9:soloDeal:0', { ctpId: 'none' });
    expect(allianceEntityChanges(base, next).map(({ id }) => id)).toEqual([2, 9, 23].map((round) => `team-${round}-soloDeal`));
  });
});

describe('shared Infinity Challenge teams', () => {
  const rounds = [3, 10, 17, 24];
  const membersOf = (entities: ContentEntity[], round: number, kind = 'tagPlay') => (entities.find(({ id }) => id === `team-${round}-${kind}`)!.payload as BattleTeamPayload).members;

  it.each([[3, 'tagPlay'], [17, 'tagPlay'], [24, 'soloDeal']] as const)('saves a round %s %s edit into all four Infinity days', (round, teamKind) => {
    const base = createAllianceSeed('ABL');
    const next = changeAllianceSlot(base, 'ABL', `ABL:${round}:${teamKind}:0`, { ctpId: 'none' });
    expect(allianceEntityChanges(base, next).map(({ id }) => id)).toEqual(rounds.map((value) => `team-${value}-${teamKind}`));
    const items = allianceChangeItems(base, next);
    expect(applyAllianceItems(next, base, linkedAllianceChangeItems(items[1], items, base))).toEqual(base);
  });

  it('keeps older split teams on read and spreads the edited day, not the first one', () => {
    const seed = createAllianceSeed('ABL');
    const split = seed.map((entity) => entity.id === 'team-17-tagPlay' ? { ...entity, payload: { ...entity.payload, members: membersOf(seed, 3, 'soloDeal') } } : entity);
    const view = allianceEntitiesToView('ABL', split);
    expect(view.teamsByKey['ABL:17:tagPlay']).not.toEqual(view.teamsByKey['ABL:3:tagPlay']);
    const next = changeAllianceSlot(split, 'ABL', 'ABL:17:tagPlay:2', { ctpId: 'none' });
    for (const round of rounds) expect(membersOf(next, round)).toEqual([...membersOf(split, 17).slice(0, 2), { ...membersOf(split, 17)[2], ctpId: 'none' }]);
    expect(membersOf(next, 3, 'soloDeal')).toEqual(membersOf(seed, 3, 'soloDeal'));
  });

  it('leaves an Infinity day with its own restriction independent', () => {
    const base = createAllianceSeed('ABL').map((entity) => {
      if (entity.id !== 'condition-10') return entity;
      const payload = entity.payload as BattleConditionPayload;
      return { ...entity, payload: { ...payload, condition: { ...payload.condition, restrictions: ['Universal'] } } };
    });
    const edited = (round: number) => allianceEntityChanges(base, changeAllianceSlot(base, 'ABL', `ABL:${round}:tagPlay:0`, { ctpId: 'none' })).map(({ id }) => id);
    expect(edited(3)).toEqual(['team-3-tagPlay', 'team-17-tagPlay', 'team-24-tagPlay']);
    expect(edited(10)).toEqual(['team-10-tagPlay']);
  });
});

describe('alliance slot review and personal updates', () => {
  const base = createAllianceSeed('ABX');
  const teamId = 'team-1-tagPlay';
  const published = changeAllianceSlot(changeAllianceSlot(base, 'ABX', 'ABX:1:tagPlay:0', { ctpId: 'none' }), 'ABX', 'ABX:1:tagPlay:1', { ctpGrade: 'mighty' });
  const personal = changeAllianceSlot(base, 'ABX', 'ABX:1:tagPlay:0', { ctpGrade: 'brilliant' });

  it('adopts an unrelated slot in the same team without overwriting the personal edit', () => {
    const adopted = adoptAllianceChanges(base, published, personal);
    expect(adopted).toMatchObject({ total: 2, adoptable: 1, kept: 1 });
    expect(adopted.next).toEqual(changeAllianceSlot(personal, 'ABX', 'ABX:1:tagPlay:1', { ctpGrade: 'mighty' }));
  });

  it('projects and credits only the selected slot in a multi-slot request', () => {
    const items = allianceChangeItems(base, published);
    const selection = allianceReviewSelection([items[1]]);
    const proposal = { id: 'proposal', status: 'accepted' as const, createdAt: '', message: '', changes: allianceEntityChanges(base, published), reviewSelection: selection };
    expect(selection).toEqual({ [teamId]: [1] });
    expect(applyAllianceItems(base, published, [items[1]])).toEqual(changeAllianceSlot(base, 'ABX', 'ABX:1:tagPlay:1', { ctpGrade: 'mighty' }));
    expect(items.map((item) => allianceProposalMatches(item, proposal))).toEqual([false, true]);
  });
});

describe('canonical collaborative alliance documents', () => {
  it.each([['none', 'none', 'normal'], ['Brilliant Rage', 'rage', 'brilliant']] as const)('applies %s to one character across personal ABX and ABL including pinned documents and both team kinds', (ctp, ctpId, ctpGrade) => {
    const abx = createAllianceSeed('ABX');
    const abl = createAllianceSeed('ABL');
    const snapshot = { ...emptySheetCustomizations(), documents: { ABX: { entities: abx, baseReleaseId: 'pinned-abx' } } };
    const stored = JSON.parse(JSON.stringify(setPersonalAllianceCharacterCtp(snapshot, 'lunasnow', ctp)));
    expect(stored.documents).toEqual(snapshot.documents);
    for (const [content, seed] of [['ABX', abx], ['ABL', abl]] as const) {
      const actual = resolveAllianceReadEntities(content, seed, stored);
      const adjusted = actual.filter((entity) => entity.payload.type === 'battle-team'
        && (entity.payload as BattleTeamPayload).members.some((member) => member.characterId === 'lunasnow'));
      expect(adjusted.length).toBeGreaterThan(1);
      expect(adjusted.flatMap((entry) => (entry.payload as BattleTeamPayload).members)
        .filter((member) => member.characterId === 'lunasnow').every((member) => member.ctpId === ctpId && member.ctpGrade === ctpGrade)).toBe(true);
      const original = seed.find((entity) => entity.id === adjusted[0].id)!.payload as BattleTeamPayload;
      expect((adjusted[0].payload as BattleTeamPayload).members).toEqual(original.members.map((member) =>
        member.characterId === 'lunasnow' ? { ...member, ctpId, ctpGrade } : member));
    }
  });

  it('stages equipment for alternate catalog IDs and leaves unrelated and deleted teams alone', () => {
    const seed = createAllianceSeed('ABX');
    const team = seed.find((entity) => entity.id === 'team-1-tagPlay')!;
    const original = team.payload as BattleTeamPayload;
    const members = [{ ...original.members[0], characterId: 'hades', appearanceId: 'hades' }, ...original.members.slice(1)];
    const draft = [{ ...team, payload: { ...original, members } }, { ...team, id: 'deleted', deleted: true }];
    const next = applyAllianceCharacterCtps(draft, { hadespluto: 'Mighty Rage' });
    expect((next[0].payload as BattleTeamPayload).members).toEqual([{ ...members[0], ctpId: 'rage', ctpGrade: 'mighty' }, ...members.slice(1)]);
    expect(next[1]).toBe(draft[1]);
    expect(allianceEntityChanges(draft, next)).toHaveLength(1);
  });

  it.each(['hades', 'hadespluto'])('reads a saved Hades slot with ID %s', (characterId) => {
    const saved = { characterId, appearanceId: 'hades', ctpId: 'competition', ctpGrade: 'brilliant', role: 'dealer', legacyName: '하데스 (플루토)' } as const;
    const member = battlePayloadMember(saved);
    expect(member).toMatchObject({ id: 'hadespluto', name: '하데스', appearanceId: 'hades', ctp: 'Brilliant Competition' });
    expect(getAllianceMemberIssues(saved)).toEqual([]);
    expect(allianceMemberPayload(member, saved.role)).toMatchObject({ ...saved, characterId: 'hadespluto', legacyName: '하데스' });
  });

  it.each(['normal', 'mighty', 'brilliant'] as const)('round-trips %s Ascent in collaborative team payloads', (grade) => {
    const seed = createAllianceSeed('ABX');
    const source = (seed.find((entity) => entity.id === 'team-1-tagPlay')!.payload as BattleTeamPayload).members[0];
    const saved = { ...source, ctpId: 'ascent', ctpGrade: grade };
    const view = battlePayloadMember(saved)!;
    const expected = { characterId: source.characterId, appearanceId: source.appearanceId, role: source.role, ctpId: 'ascent', ctpGrade: grade };
    expect(allianceMemberPayload(view, saved.role)).toMatchObject(expected);
    const korean = `${grade === 'mighty' ? '강력한 ' : grade === 'brilliant' ? '찬란한 ' : ''}도약의 C.T.P.`;
    expect(allianceMemberPayload({ ...view, ctp: korean }, saved.role)).toMatchObject(expected);
    const next = changeAllianceSlot(seed, 'ABX', 'ABX:1:tagPlay:0', { ctpId: 'ascent', ctpGrade: grade });
    expect(validateAllianceEntities(next)).toEqual(validateAllianceEntities(seed));
  });
  it.each(['ABX', 'ABL'] as const)('keeps a %s member and its role when clearing its CTP', (content) => {
    const seed = createAllianceSeed(content);
    const team = (seed.find((entity) => entity.id === 'team-1-tagPlay')!.payload as BattleTeamPayload);
    const slot = `${content}:1:tagPlay:0`;
    const next = changeAllianceSlot(seed, content, slot, { ctpId: allianceNoCtpId, ctpGrade: 'normal' });
    const updated = (next.find((entity) => entity.id === 'team-1-tagPlay')!.payload as BattleTeamPayload);

    expect(updated.members[0]).toEqual({ ...team.members[0], ctpId: 'none', ctpGrade: 'normal' });
    expect(updated.members.slice(1)).toEqual(team.members.slice(1));
    expect(getAllianceMemberIssues(updated.members[0])).toEqual([]);
    const saved = JSON.parse(JSON.stringify(next));
    const view = allianceEntitiesToView(content, saved);
    expect(view.teamsByKey[`${content}:1:tagPlay`][0]?.ctp).toBe(allianceNoCtpId);
    expect(view.roleOverrides[slot]).toBe(team.members[0].role);
    expect(validateAllianceEntities(saved)).toEqual(validateAllianceEntities(seed));
  });

  it('places Infinity Challenge in ABL and leaves those four ABX rounds empty', () => {
    const abx = createAllianceSeed('ABX');
    const abl = createAllianceSeed('ABL');
    expect(abx.filter((entity) => entity.payload.type === 'battle-team')).toHaveLength(48);
    expect(abx.filter((entity) => entity.payload.type === 'battle-condition')).toHaveLength(24);
    expect(abl.filter((entity) => entity.payload.type === 'battle-team')).toHaveLength(56);
    expect(abl.filter((entity) => entity.payload.type === 'battle-condition')).toHaveLength(28);
    expect(allianceEntitiesToView('ABL', abl).calendar.filter((day) => day.infinite).map((day) => day.round)).toEqual([3, 10, 17, 24]);
    expect(Math.max(...abx.map((entity) => Number(entity.payload.roundNo)))).toBe(28);
    expect(new Set(abx.map((entity) => entity.id)).size).toBe(abx.length);
    for (const entity of abx.filter((item) => item.payload.type === 'battle-team')) {
      expect((entity.payload as BattleTeamPayload).members.every((member) => member.ctpId === member.ctpId.toLowerCase())).toBe(true);
    }
    expect(validateAllianceEntities(abx)).toEqual([]);
    expect(validateAllianceEntities(abl)).toEqual([]);

    const team = (round: number, kind: string) => (abx.find((entity) => entity.id === `team-${round}-${kind}`)!.payload as BattleTeamPayload).members;
    expect(team(1, 'tagPlay').map(({ appearanceId, ctpId }) => [appearanceId, ctpId])).toEqual([
      ['lunasnow5', 'competition'], ['mistyknight', 'ascent'], ['whitefox3', 'liberation'],
    ]);
    expect(team(4, 'soloDeal')[1]).toMatchObject({ characterId: 'deathbird', appearanceId: 'deathbird', ctpId: 'rage', role: 'dealer' });
    expect(team(6, 'soloDeal')[1]).toMatchObject({ characterId: 'hadespluto', ctpId: 'competition', role: 'buffer' });
    expect(team(14, 'tagPlay')[0]).toMatchObject({ characterId: 'jeangrey', appearanceId: 'jeangrey3' });
  });

  it('moves saved Infinity members from an earlier ABX document into the earlier ABL rotation', () => {
    const infinityRounds = [3, 10, 17, 24];
    const abl = createAllianceSeed('ABL');
    const moved = abl.filter(({ payload }) => infinityRounds.includes(Number(payload.roundNo)));
    const edited = changeAllianceSlot([...createAllianceSeed('ABX'), ...moved], 'ABX', 'ABX:3:soloDeal:0', { ctpId: 'rage', role: 'dealer' });
    const stored = { ...emptySheetCustomizations(), documents: {
      ABX: { entities: edited, baseReleaseId: null },
      ABL: { entities: abl.filter(({ payload }) => !infinityRounds.includes(Number(payload.roundNo))), baseReleaseId: null },
    } };
    expect(resolveAllianceReadEntities('ABX', [], stored)).toEqual(createAllianceSeed('ABX'));
    const view = allianceEntitiesToView('ABL', resolveAllianceReadEntities('ABL', [], stored));
    expect(view.calendar.filter((day) => day.infinite).map((day) => day.round)).toEqual(infinityRounds);
    expect(view.teamsByKey['ABL:3:soloDeal'][0]).toMatchObject({ id: 'mephisto', ctp: 'Rage' });
    expect(view.teamsByKey['ABL:2:soloDeal'][1]).toMatchObject({ id: 'odin' });
  });

  it('shows shared-document Infinity teams in the ABL editor instead of ABX', () => {
    const infinityRounds = [3, 10, 17, 24];
    const isInfinity = (entity: ContentEntity) => infinityRounds.includes(Number(entity.payload.roundNo));
    const ablSeed = createAllianceSeed('ABL');
    const abxDoc = [...createAllianceSeed('ABX'), ...ablSeed.filter(isInfinity)].map((entity) => ({ ...entity, version: 4 }));
    const curated = changeAllianceSlot(abxDoc, 'ABX', 'ABX:10:tagPlay:1', { characterId: 'cyclops' });
    const ablDoc = ablSeed.filter((entity) => !isInfinity(entity)).map((entity) => ({ ...entity, version: 2 }));

    expect(alignAllianceInfinityRounds('ABX', curated).some(isInfinity)).toBe(false);
    const aligned = alignAllianceInfinityRounds('ABL', ablDoc, curated);
    const view = allianceEntitiesToView('ABL', aligned);
    expect(view.calendar.filter((day) => day.infinite).map((day) => day.round)).toEqual(infinityRounds);
    expect(view.teamsByKey['ABL:10:tagPlay'][1]).toMatchObject({ id: 'cyclops' });
    expect(aligned.filter(isInfinity).every((entity) => entity.version === 0)).toBe(true);
    expect(alignAllianceInfinityRounds('ABL', ablDoc).filter(isInfinity)).toHaveLength(12);
    expect(alignAllianceInfinityRounds('ABL', aligned, curated)).toBe(aligned);
    expect(alignAllianceInfinityRounds('ABL', [], curated)).toEqual([]);
  });

  it('changes a whole team atomically, preserving other members and the server version', () => {
    const seed = createAllianceSeed('ABX').map((entity) => ({ ...entity, version: 9 }));
    const next = changeAllianceSlot(seed, 'ABX', 'ABX:1:tagPlay:1', { ctpId: 'energy', role: 'dealer' });
    const changes = allianceEntityChanges(seed, next);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ id: 'team-1-tagPlay', expectedVersion: 9 });
    const members = (changes[0].payload as BattleTeamPayload).members;
    expect(members).toHaveLength(3);
    expect(members[1].ctpId).toBe('energy');
    expect(members[0]).toEqual((seed.find((entity) => entity.id === 'team-1-tagPlay')!.payload as BattleTeamPayload).members[0]);
  });

  it('does not resurrect deleted teams and counts exactly the displayed snapshot', () => {
    const source = createAllianceSeed('ABX').map((entity) => entity.id === 'team-1-tagPlay' ? { ...entity, deleted: true } : entity);
    const calendar = buildRotationSheetCalendar('2026-10-17').slice(0, 1);
    const view = allianceEntitiesToView('ABX', source, calendar);
    expect(view.teamsByKey['ABX:1:tagPlay']).toBeUndefined();
    const deletedOnly = source.filter((entity) => entity.id === 'team-1-tagPlay');
    expect(summarizeAllianceUsage([{ content: 'ABX', entities: deletedOnly }], { teamKind: 'tagPlay' }).slots).toBe(0);
  });

  it('migrates private CTP and role overrides without changing a public seed', () => {
    const seed = createAllianceSeed('ABL');
    const stored = { ...emptySheetCustomizations(), ctpOverrides: { 'ABL:1:soloDeal:0': 'Mighty Rage' }, roleOverrides: { 'ABL:1:soloDeal:0': 'dealer' as const } };
    const next = applyLegacyAllianceCustomizations('ABL', seed, stored);
    const team = next.find((entity) => entity.id === 'team-1-soloDeal')!.payload as BattleTeamPayload;
    expect(team.members[0]).toMatchObject({ ctpId: 'rage', role: 'dealer' });
    expect((seed.find((entity) => entity.id === 'team-1-soloDeal')!.payload as BattleTeamPayload).members[0].ctpId).not.toBe('rage');
  });

  it('attaches an ineligible appearance warning to the edited member slot', () => {
    const seed = changeAllianceSlot(createAllianceSeed('ABX'), 'ABX', 'ABX:14:tagPlay:0', { appearanceId: 'jeangrey4' });
    const view = allianceEntitiesToView('ABX', seed);
    expect(Object.keys(view.slotIssues)).toEqual(['ABX:14:tagPlay:0']);
    expect(view.roundIssueCounts).toEqual({ 14: 1 });
    expect(view.slotIssues['ABX:14:tagPlay:0'][0]).toMatchObject({ label: '조건 확인' });
    expect(view.slotIssues['ABX:1:tagPlay:0']).toBeUndefined();
  });

  it('clears only the affected member warning when its round condition is corrected', () => {
    const seed = changeAllianceSlot(createAllianceSeed('ABX'), 'ABX', 'ABX:14:tagPlay:0', { appearanceId: 'jeangrey4' });
    const fixed = seed.map((entity) => {
      if (entity.id !== 'condition-14') return entity;
      const payload = entity.payload as BattleConditionPayload;
      return { ...entity, payload: { ...payload, condition: { ...payload.condition, restrictions: ['No Restrictions'], requiredTags: [], requiredAlignment: 'Any', label: '제한 없음' } } };
    });
    const view = allianceEntitiesToView('ABX', fixed);
    expect(view.slotIssues['ABX:14:tagPlay:0']).toBeUndefined();
    expect(Object.keys(view.slotIssues)).toEqual([]);
    expect(validateAllianceEntities(fixed)).toEqual([]);
  });

  it('identifies duplicate characters on the repeated slot and explains invalid gear and roles locally', () => {
    const seed = createAllianceSeed('ABX');
    const original = seed.find((entity) => entity.id === 'team-1-tagPlay')!.payload as BattleTeamPayload;
    const duplicate = seed.map((entity) => entity.id === 'team-1-tagPlay' ? { ...entity, payload: { ...original, members: [original.members[0], original.members[0], original.members[2]] } } : entity);
    const view = allianceEntitiesToView('ABX', duplicate);
    expect(view.slotIssues['ABX:1:tagPlay:1'].map((issue) => issue.label)).toEqual(['중복 편성']);
    expect(view.slotIssues['ABX:1:tagPlay:0']).toBeUndefined();
    expect(getAllianceMemberIssues({ ...original.members[0], ctpId: 'missing', role: 'missing' }).map((issue) => issue.label)).toEqual(['CTP 확인', '역할 확인']);
  });

  it('permits personal member edits while preserving round definitions and team structure', () => {
    const seed = createAllianceSeed('ABX');
    const changed = changeAllianceSlot(seed, 'ABX', 'ABX:1:tagPlay:0', { ctpId: 'energy', role: 'dealer' }).map((entity) => {
      if (entity.id === 'condition-1') return { ...entity, deleted: true };
      if (entity.id === 'team-1-tagPlay') return { ...entity, payload: { ...entity.payload, roundNo: 99, teamKind: 'soloDeal' } };
      if (entity.id === 'team-2-tagPlay') return { ...entity, deleted: true };
      return entity;
    });
    changed.push({ ...seed.find((entity) => entity.id === 'team-1-tagPlay')!, id: 'extra-team' });
    const result = restrictAlliancePersonalChanges(seed, changed);
    expect(result.map((entity) => entity.id)).toEqual(seed.map((entity) => entity.id));
    expect(result.find((entity) => entity.id === 'condition-1')).toEqual(seed.find((entity) => entity.id === 'condition-1'));
    expect(result.find((entity) => entity.id === 'team-2-tagPlay')).toEqual(seed.find((entity) => entity.id === 'team-2-tagPlay'));
    const team = result.find((entity) => entity.id === 'team-1-tagPlay')!.payload as BattleTeamPayload;
    expect(team).toMatchObject({ roundNo: 1, teamKind: 'tagPlay' });
    expect(team.members[0]).toMatchObject({ ctpId: 'energy', role: 'dealer' });
    expect((seed.find((entity) => entity.id === 'team-1-tagPlay')!.payload as BattleTeamPayload).members[0].ctpId).toBe('competition');
  });

  it('keeps missing round conditions discoverable after removing the global warning list', () => {
    const source = createAllianceSeed('ABX').filter((entity) => entity.id !== 'condition-1');
    const view = allianceEntitiesToView('ABX', source);
    expect(view.roundIssueCounts[1]).toBe(6);
    expect(view.slotIssues['ABX:1:tagPlay:0'].some((issue) => issue.label === '회차 확인')).toBe(true);
    expect(validateAllianceEntities(source).some((issue) => issue.includes('회차 조건 등록 필요'))).toBe(true);
  });
});
