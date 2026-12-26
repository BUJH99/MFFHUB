import { catalogCharacters } from '@mff-data-hub/data';
import { ALLIANCE_BATTLE_ROTATION_START_DATE, allianceBattleRotation, restrictionLabels, type AllianceBattleCondition, type AllianceBattleRestriction } from './allianceBattle';
import { allianceCatalogId, appearanceMeetsAllianceCondition, buildRotationSheetCalendar, ctpOptions, getBestComboForDay, getCatalogCharacterForMember, getSlotRole, makeSlotKey, type RoleOverrides, type ScheduleContent, type SheetCustomizations, type SheetMember, type TeamKind, type UsageRoleGroup } from './allianceBattleSheet';
import type { ContentChange, ContentEntity } from './collaborationTypes';
import { parseCtpName } from './ctpInventory';
import { imageFileToken, uniformMatchesImageToken } from './catalogCharacterPicker';

export type BattleMemberPayload = { characterId: string; appearanceId: string; ctpId: string; ctpGrade?: 'normal' | 'mighty' | 'brilliant'; role: UsageRoleGroup; legacyName?: string; legacyPortraitUrl?: string; unresolved?: string };
export type BattleTeamPayload = { type: 'battle-team'; roundNo: number; teamKind: TeamKind; rotationId: string; members: BattleMemberPayload[] };
export type BattleConditionPayload = { type: 'battle-condition'; roundNo: number; rotationId: string; condition: AllianceBattleCondition };
export type AllianceTeams = Record<string, Array<SheetMember | null>>;
export type AllianceMemberIssue = { label: string; message: string; detail: string };
export type AllianceSlotIssues = Record<string, AllianceMemberIssue[]>;

export const allianceRotationId = `rotation-${ALLIANCE_BATTLE_ROTATION_START_DATE}-28`;
export const allianceNoCtpId = 'none';
const unrestrictedRounds = [2, 9, 16, 23];
const infinityRounds = new Set(allianceBattleRotation.filter(({ conditions }) => conditions.some(({ content }) => content === 'Infinity Challenge')).map(({ round }) => round));
const byCharacterId = new Map(catalogCharacters.map((character) => [character.id, character]));
const ctpIds = new Set([...ctpOptions.map((ctp) => ctp.toLowerCase()), allianceNoCtpId]);
export const allianceTeamKey = (content: ScheduleContent, roundNo: number, teamKind: TeamKind) => `${content}:${roundNo}:${teamKind}`;

function activeBattleTeam(entity: ContentEntity): entity is ContentEntity & { payload: BattleTeamPayload } {
  return !entity.deleted && entity.payload.type === 'battle-team' && Array.isArray(entity.payload.members);
}

/** Rounds edited as one team: the unrestricted days, or the Infinity Challenge days. */
export function allianceSharedTeamRounds(entities: ContentEntity[], roundNo: number): number[] {
  const infinity = infinityRounds.has(roundNo);
  const group = infinity ? [...infinityRounds] : unrestrictedRounds;
  if (!group.includes(roundNo)) return [roundNo];
  const conditions = entities.filter((entity): entity is ContentEntity & { payload: BattleConditionPayload } =>
    !entity.deleted && entity.payload.type === 'battle-condition' && group.includes(Number(entity.payload.roundNo))
    && isCondition(entity.payload.condition) && entity.payload.condition.restrictions.every((value) => value === 'No Restrictions'));
  const current = conditions.find(({ payload }) => payload.roundNo === roundNo)?.payload;
  if (!current || !(infinity ? ['Infinity Challenge'] : ['ABX', 'ABL']).includes(current.condition.content)) return [roundNo];
  return group.filter((round) => conditions.some(({ payload }) => payload.roundNo === round
    && payload.condition.content === current.condition.content && payload.rotationId === current.rotationId));
}

/** Read an older deck once per rotation and team kind, using the first available shared round. */
export function shareUnrestrictedAllianceTeams(entities: ContentEntity[]): ContentEntity[] {
  const teams = entities.filter(activeBattleTeam).filter(({ payload }) => unrestrictedRounds.includes(payload.roundNo));
  if (!teams.length) return entities;
  const roundsByRound = new Map(unrestrictedRounds.map((round) => [round, allianceSharedTeamRounds(entities, round)]));
  const replacements = new Map<string, ContentEntity>();
  for (const team of teams) {
    const { roundNo, teamKind, rotationId, members } = team.payload;
    const rounds = roundsByRound.get(roundNo)!;
    const source = rounds.map((round) => teams.find(({ payload }) => payload.roundNo === round && payload.teamKind === teamKind && payload.rotationId === rotationId)).find((entity) => entity !== undefined);
    if (source && source !== team && JSON.stringify(source.payload.members) !== JSON.stringify(members)) {
      replacements.set(team.id, { ...team, payload: { ...team.payload, members: source.payload.members } });
    }
  }
  return replacements.size ? entities.map((entity) => replacements.get(entity.id) ?? entity) : entities;
}

export function normalizeAllianceCtp(ctp: string) {
  return parseCtpName(ctp)?.ctpId ?? ctp.replace(/^(Mighty|Brilliant)\s+/i, '').replace(/\s+/g, '').toLowerCase();
}

export function setPersonalAllianceCharacterCtp(stored: SheetCustomizations, characterId: string, ctp: string): SheetCustomizations {
  const id = allianceCatalogId(characterId);
  return {
    ...stored,
    characterCtpOverrides: {
      ABX: { ...stored.characterCtpOverrides?.ABX, [id]: ctp },
      ABL: { ...stored.characterCtpOverrides?.ABL, [id]: ctp },
    },
  };
}

export function applyAllianceCharacterCtps(entities: ContentEntity[], overrides?: Record<string, string>): ContentEntity[] {
  if (!overrides || !Object.keys(overrides).length) return entities;
  const changes = new Map(Object.entries(overrides).map(([id, ctp]) => [id, {
    ctpId: normalizeAllianceCtp(ctp),
    ctpGrade: parseCtpName(ctp)?.grade ?? 'normal',
  }]));
  return entities.map((entity) => {
    if (entity.deleted || entity.payload.type !== 'battle-team' || !Array.isArray(entity.payload.members)) return entity;
    const payload = entity.payload as BattleTeamPayload;
    let changed = false;
    const members = payload.members.map((member) => {
      if (!isBattleMember(member) || !member.characterId) return member;
      const equipment = changes.get(allianceCatalogId(member.characterId));
      if (!equipment || (member.ctpId === equipment.ctpId && (member.ctpGrade ?? 'normal') === equipment.ctpGrade)) return member;
      changed = true;
      return { ...member, ...equipment };
    });
    return changed ? { ...entity, payload: { ...payload, members } } : entity;
  });
}

export function allianceMemberPayload(member: SheetMember | null, role: UsageRoleGroup): BattleMemberPayload {
  const character = member ? getCatalogCharacterForMember(member) : undefined;
  const portrait = imageFileToken(member?.portraitUrl);
  const appearance = character?.uniforms.find((uniform) => member?.appearanceId && uniform.portraitId === member.appearanceId)
    ?? character?.uniforms.find((uniform) => member?.uniformName && uniform.name === member.uniformName)
    ?? character?.uniforms.find((uniform) => uniformMatchesImageToken(uniform, portrait));
  return {
    characterId: character?.id ?? '', appearanceId: appearance?.portraitId ?? '', ctpId: normalizeAllianceCtp(member?.ctp ?? 'Rage'), role,
    ctpGrade: parseCtpName(member?.ctp)?.grade ?? 'normal',
    legacyName: member?.name, legacyPortraitUrl: member?.portraitUrl,
    ...(!character || !appearance?.portraitId ? { unresolved: '캐릭터와 유니폼 확인 필요' } : {}),
  };
}

export function createAllianceSeed(content: ScheduleContent): ContentEntity[] {
  const entities: ContentEntity[] = [];
  for (const day of buildRotationSheetCalendar(ALLIANCE_BATTLE_ROTATION_START_DATE)) {
    const condition = content === 'ABX' ? day.abx : day.abl ?? day.infinite;
    const combo = getBestComboForDay(day, content);
    if (condition) entities.push({ id: `condition-${day.round}`, version: 0, deleted: false, payload: { type: 'battle-condition', roundNo: day.round, rotationId: allianceRotationId, condition } satisfies BattleConditionPayload });
    for (const teamKind of ['tagPlay', 'soloDeal'] as const) {
      if (!combo?.[teamKind]) continue;
      const members = combo[teamKind];
      entities.push({ id: `team-${day.round}-${teamKind}`, version: 0, deleted: false, payload: {
        type: 'battle-team', roundNo: day.round, teamKind, rotationId: allianceRotationId,
        members: members.map((member, index) => allianceMemberPayload(member, getSlotRole(content, day.round, teamKind, index, {}, member))),
      } satisfies BattleTeamPayload });
    }
  }
  return entities;
}

export function battlePayloadMember(payload: BattleMemberPayload): SheetMember | null {
  if (!payload.characterId && !payload.legacyName) return null;
  const character = byCharacterId.get(allianceCatalogId(payload.characterId));
  const appearance = character?.uniforms.find((uniform) => uniform.portraitId === payload.appearanceId);
  const ctpName = ctpOptions.find((ctp) => ctp.toLowerCase() === payload.ctpId) ?? payload.ctpId;
  const prefix = payload.ctpGrade === 'mighty' ? 'Mighty ' : payload.ctpGrade === 'brilliant' ? 'Brilliant ' : '';
  return {
    id: character?.id ?? payload.characterId, name: character?.name ?? payload.legacyName ?? '확인 필요',
    portraitUrl: appearance?.imageUrl ?? payload.legacyPortraitUrl ?? character?.imageUrl ?? '/icon.svg',
    uniformName: appearance?.name ?? '유니폼 확인 필요', appearanceId: appearance?.portraitId,
    ctp: payload.ctpId === allianceNoCtpId ? allianceNoCtpId : `${prefix}${ctpName}`,
  };
}

function isCondition(value: unknown): value is AllianceBattleCondition {
  if (!value || typeof value !== 'object') return false;
  const condition = value as AllianceBattleCondition;
  return ['restrictions', 'cancelEffects', 'requiredTags'].every((key) => Array.isArray(condition[key as 'restrictions']) && condition[key as 'restrictions'].every((item) => typeof item === 'string'));
}

function isBattleMember(value: unknown): value is BattleMemberPayload {
  if (!value || typeof value !== 'object') return false;
  const member = value as BattleMemberPayload;
  return typeof member.characterId === 'string' && typeof member.appearanceId === 'string' && typeof member.ctpId === 'string';
}

export function allianceEntitiesToView(content: ScheduleContent, entities: ContentEntity[], calendar = buildRotationSheetCalendar(ALLIANCE_BATTLE_ROTATION_START_DATE)) {
  entities = shareUnrestrictedAllianceTeams(entities);
  const teamsByKey: AllianceTeams = {};
  const roles: RoleOverrides = {};
  const conditions = new Map<number, AllianceBattleCondition>();
  for (const entity of entities) {
    if (entity.deleted) continue;
    if (entity.payload.type === 'battle-condition' && isCondition(entity.payload.condition)) conditions.set(Number(entity.payload.roundNo), entity.payload.condition);
    if (entity.payload.type !== 'battle-team' || !Array.isArray(entity.payload.members)) continue;
    const team = entity.payload as BattleTeamPayload;
    teamsByKey[allianceTeamKey(content, team.roundNo, team.teamKind)] = team.members.map((member, index) => {
      if (!isBattleMember(member)) return null;
      roles[makeSlotKey(content, team.roundNo, team.teamKind, index)] = member.role === 'dealer' ? 'dealer' : 'buffer';
      return battlePayloadMember(member);
    });
  }
  const slotIssues: AllianceSlotIssues = {};
  const roundIssueCounts: Record<number, number> = {};
  for (const entity of entities) {
    if (entity.deleted || entity.payload.type !== 'battle-team' || !Array.isArray(entity.payload.members)) continue;
    const team = entity.payload as BattleTeamPayload;
    const seenCharacters = new Set<string>();
    for (let index = 0; index < 3; index += 1) {
      const member = team.members[index];
      const characterId = allianceCatalogId(member?.characterId ?? '');
      const warnings = getAllianceMemberIssues(member, conditions.get(team.roundNo), Boolean(characterId && seenCharacters.has(characterId)));
      if (!conditions.has(team.roundNo)) warnings.push({ label: '회차 확인', message: '회차 조건 등록 필요', detail: '편집자 작업실에서 이 회차의 입장 조건 등록 필요' });
      if (characterId) seenCharacters.add(characterId);
      if (warnings.length) {
        slotIssues[makeSlotKey(content, team.roundNo, team.teamKind, index)] = warnings;
        roundIssueCounts[team.roundNo] = (roundIssueCounts[team.roundNo] ?? 0) + 1;
      }
    }
  }
  return {
    teamsByKey, roleOverrides: roles, slotIssues, roundIssueCounts,
    calendar: calendar.map((day) => {
      const condition = conditions.get(day.round);
      return { ...day, conditions: condition ? [condition] : [],
        abx: content === 'ABX' && condition?.content !== 'Infinity Challenge' ? condition : undefined,
        abl: content === 'ABL' && condition?.content !== 'Infinity Challenge' ? condition : undefined,
        infinite: content === 'ABL' && condition?.content === 'Infinity Challenge' ? condition : undefined,
      };
    }),
    issues: validateAllianceEntities(entities),
  };
}

export function applyLegacyAllianceCustomizations(content: ScheduleContent, entities: ContentEntity[], stored: SheetCustomizations): ContentEntity[] {
  const roundsByRound = new Map(unrestrictedRounds.map((round) => [round, allianceSharedTeamRounds(entities, round)]));
  return entities.map((entity) => {
    if (!activeBattleTeam(entity)) return entity;
    const { payload } = entity;
    return { ...entity, payload: { ...payload, members: payload.members.map((member, index) => {
      const slots = (roundsByRound.get(payload.roundNo) ?? [payload.roundNo]).map((round) => makeSlotKey(content, round, payload.teamKind, index));
      if (content === 'ABL' && infinityRounds.has(payload.roundNo)) slots.push(makeSlotKey('ABX', payload.roundNo, payload.teamKind, index));
      const lookup = <T>(overrides: Record<string, T>) => slots.map((slot) => overrides[slot]).find((value) => value !== undefined);
      const role = lookup(stored.roleOverrides) ?? member.role;
      const override = lookup(stored.memberOverrides);
      const next = override ? allianceMemberPayload(override, role) : { ...member, role };
      const ctp = lookup(stored.ctpOverrides);
      return ctp ? { ...next, ctpId: normalizeAllianceCtp(ctp), ctpGrade: parseCtpName(ctp)?.grade ?? 'normal' } : next;
    }) } };
  });
}

/** Editor view of one shared document: Infinity rounds belong to ABL, filled from the ABX document's Infinity teams or the default. */
export function alignAllianceInfinityRounds(content: ScheduleContent, entities: ContentEntity[], companion: ContentEntity[] = []): ContentEntity[] {
  const inInfinityRound = (entity: ContentEntity) => infinityRounds.has(Number(entity.payload.roundNo));
  if (content === 'ABX') return entities.some(inInfinityRound) ? entities.filter((entity) => !inInfinityRound(entity)) : entities;
  if (!entities.some((entity) => !entity.deleted && entity.payload.type === 'battle-condition' && entity.payload.rotationId === allianceRotationId)) return entities;
  const present = new Set(entities.map((entity) => Number(entity.payload.roundNo)));
  const missing = [...infinityRounds].filter((round) => !present.has(round));
  if (!missing.length) return entities;
  const companionRounds = new Set(companion
    .filter((entity) => !entity.deleted && entity.payload.type === 'battle-condition' && (entity.payload as BattleConditionPayload).condition?.content === 'Infinity Challenge')
    .map((entity) => Number(entity.payload.roundNo)));
  const seed = createAllianceSeed('ABL');
  return [...entities, ...missing.flatMap((round) => (companionRounds.has(round) ? companion : seed)
    .filter((entity) => !entity.deleted && Number(entity.payload.roundNo) === round)
    .map((entity) => ({ ...entity, version: 0 })))];
}

/** Present earlier saved rotations in the current tables while preserving personal Infinity teams. */
export function resolveAllianceReadEntities(content: ScheduleContent, base: ContentEntity[], stored?: SheetCustomizations): ContentEntity[] {
  const personal = stored?.documents?.[content];
  const entities = personal?.entities ?? base;
  const applyPersonalChanges = (source: ContentEntity[]) => applyAllianceCharacterCtps(
    shareUnrestrictedAllianceTeams(stored && !personal ? applyLegacyAllianceCustomizations(content, source, stored) : source),
    stored?.characterCtpOverrides?.[content],
  );
  const belongsToInfinityRound = (entity: ContentEntity) => infinityRounds.has(Number(entity.payload.roundNo));
  if (content === 'ABX') {
    return applyPersonalChanges(entities.filter((entity) => !belongsToInfinityRound(entity)));
  }

  let aligned = entities;
  if (entities.some((entity) => !entity.deleted && entity.payload.type === 'battle-condition' && entity.payload.rotationId === allianceRotationId)) {
    const entriesByRound = new Set(entities.map((entity) => Number(entity.payload.roundNo)));
    const legacy = stored?.documents?.ABX?.entities ?? [];
    const legacyRounds = new Set(legacy
      .filter((entity) => !entity.deleted && entity.payload.type === 'battle-condition' && belongsToInfinityRound(entity))
      .filter((entity) => (entity.payload as BattleConditionPayload).condition?.content === 'Infinity Challenge')
      .map((entity) => Number(entity.payload.roundNo)));
    const missing = new Set([...infinityRounds].filter((round) => !entriesByRound.has(round)));
    const transfer = new Set([...legacyRounds].filter((round) => !personal || missing.has(round)));
    if (missing.size || transfer.size) {
      const defaults = createAllianceSeed('ABL').filter((entity) => missing.has(Number(entity.payload.roundNo)) && !transfer.has(Number(entity.payload.roundNo)));
      aligned = [...entities.filter((entity) => !transfer.has(Number(entity.payload.roundNo))), ...legacy.filter((entity) => transfer.has(Number(entity.payload.roundNo))), ...defaults];
    }
  }
  return applyPersonalChanges(aligned);
}

export function getAllianceMemberIssues(value: unknown, condition?: AllianceBattleCondition, duplicate = false): AllianceMemberIssue[] {
  if (!isBattleMember(value)) return [{ label: '슬롯 확인', message: '팀원 데이터 형식 확인 필요', detail: '이 슬롯의 캐릭터 다시 선택 필요' }];
  const character = byCharacterId.get(allianceCatalogId(value.characterId));
  const appearance = character?.uniforms.find((uniform) => uniform.portraitId === value.appearanceId && Boolean(value.appearanceId));
  const warnings: AllianceMemberIssue[] = [];
  if (!character || !appearance) warnings.push({ label: !value.characterId ? '캐릭터 선택' : '외형 확인', message: '캐릭터·유니폼 확인 필요', detail: !value.characterId ? '이 슬롯에 캐릭터 선택 필요' : '선택된 캐릭터의 외형 다시 확인 필요' });
  if (duplicate) warnings.push({ label: '중복 편성', message: '같은 캐릭터가 중복 편성됨', detail: '한 조합에 같은 캐릭터를 두 번 배치 불가' });
  if (!ctpIds.has(value.ctpId)) warnings.push({ label: 'CTP 확인', message: 'CTP 확인 필요', detail: '사용할 CTP 다시 선택 필요' });
  if (!['dealer', 'buffer'].includes(value.role)) warnings.push({ label: '역할 확인', message: '역할 확인 필요', detail: '딜러 또는 버퍼 역할 선택 필요' });
  if (character && appearance && condition && !appearanceMeetsAllianceCondition(appearance, character, condition)) {
    const required = condition.restrictions.filter((item) => item !== 'No Restrictions').map((item) => restrictionLabels[item] ?? item);
    warnings.push({ label: '조건 확인', message: '선택한 유니폼이 회차 조건과 맞지 않음', detail: `이 회차의 ${required.join(' · ') || '입장'} 조건에 맞는 캐릭터와 외형 선택 필요` });
  }
  return warnings;
}

export function validateAllianceEntities(entities: ContentEntity[]): string[] {
  const active = entities.filter((entity) => !entity.deleted);
  const issues: string[] = [];
  const teamKeys = new Set<string>();
  const conditions = new Map<number, AllianceBattleCondition>();
  for (const entity of active) {
    const round = Number(entity.payload.roundNo);
    if (!Number.isInteger(round) || round < 1 || round > 28) issues.push(`${entity.id}: 회차 범위 1~28`);
    if (entity.payload.type !== 'battle-condition') continue;
    if (!isCondition(entity.payload.condition)) { issues.push(`${entity.id}: 회차 조건 오류`); continue; }
    if (conditions.has(round)) issues.push(`${round}회차 조건 중복됨`);
    const condition = entity.payload.condition;
    if (condition.restrictions.some((restriction) => !(restriction in restrictionLabels))) issues.push(`${round}회차: 알 수 없는 입장 조건`);
    conditions.set(round, condition);
  }
  for (const entity of active) {
    if (entity.payload.type === 'battle-condition') continue;
    if (entity.payload.type !== 'battle-team') { issues.push(`${entity.id}: 지원하지 않는 조합표 데이터`); continue; }
    const team = entity.payload as BattleTeamPayload;
    const key = `${team.roundNo}:${team.teamKind}`;
    if (teamKeys.has(key)) issues.push(`${key}: 같은 회차·조합의 팀 중복됨`);
    teamKeys.add(key);
    if (!['tagPlay', 'soloDeal'].includes(team.teamKind)) issues.push(`${entity.id}: 조합 유형 오류`);
    if (!Array.isArray(team.members) || team.members.length !== 3) { issues.push(`${key}: 3인 팀 구성 필요`); continue; }
    const condition = conditions.get(team.roundNo);
    if (!condition) issues.push(`${key}: 회차 조건 등록 필요`);
    const characterIds = new Set<string>();
    for (const [index, member] of team.members.entries()) {
      const characterId = allianceCatalogId(member?.characterId ?? '');
      const warnings = getAllianceMemberIssues(member, condition, Boolean(characterId && characterIds.has(characterId)));
      if (characterId) characterIds.add(characterId);
      issues.push(...warnings.map((warning) => `${key} ${index + 1}번: ${warning.message}`));
    }
  }
  return issues;
}

export function allianceEntityChanges(before: ContentEntity[], after: ContentEntity[]): ContentChange[] {
  const byId = new Map(before.map((entity) => [entity.id, entity]));
  return after.flatMap((entity) => {
    const previous = byId.get(entity.id);
    if (previous && Boolean(previous.deleted) === Boolean(entity.deleted) && JSON.stringify(previous.payload) === JSON.stringify(entity.payload)) return [];
    return [{ id: entity.id, expectedVersion: previous?.version ?? 0, payload: entity.deleted ? null : entity.payload }];
  });
}

/** Personal editing changes members only; round definitions and team structure stay intact. */
export function restrictAlliancePersonalChanges(previous: ContentEntity[], next: ContentEntity[]): ContentEntity[] {
  const candidates = new Map(next.map((entity) => [entity.id, entity]));
  return previous.map((entity) => {
    if (entity.deleted || entity.payload.type !== 'battle-team') return entity;
    const candidate = candidates.get(entity.id);
    if (!candidate || candidate.deleted || candidate.payload.type !== 'battle-team' || !Array.isArray(candidate.payload.members) || candidate.payload.members.length !== 3) return entity;
    return { ...entity, payload: { ...entity.payload, members: candidate.payload.members } };
  });
}

const parseSlotKey = (content: ScheduleContent, slotKey: string) => {
  const [slotContent, roundText, teamKind, indexText] = slotKey.split(':');
  const roundNo = Number(roundText);
  const index = Number(indexText);
  if (slotContent !== content || (teamKind !== 'tagPlay' && teamKind !== 'soloDeal') || !Number.isInteger(roundNo) || !Number.isInteger(index) || index < 0 || index > 2) return null;
  return { roundNo, teamKind: teamKind as TeamKind, index };
};

export function changeAllianceSlot(entities: ContentEntity[], content: ScheduleContent, slotKey: string, change: Partial<BattleMemberPayload>): ContentEntity[] {
  const slot = parseSlotKey(content, slotKey);
  if (!slot) return entities;
  return updateAllianceTeamMembers(entities, slot.roundNo, slot.teamKind, (members) => members.map((member, index) => index === slot.index ? { ...member, ...change } : member));
}

/** Swap two members of one team (character, uniform, CTP and role move together). */
export function swapAllianceSlots(entities: ContentEntity[], content: ScheduleContent, fromKey: string, toKey: string): ContentEntity[] {
  const from = parseSlotKey(content, fromKey);
  const to = parseSlotKey(content, toKey);
  if (!from || !to || from.roundNo !== to.roundNo || from.teamKind !== to.teamKind || from.index === to.index) return entities;
  return updateAllianceTeamMembers(entities, from.roundNo, from.teamKind, (members) => members.map((member, index) => index === from.index ? members[to.index] : index === to.index ? members[from.index] : member));
}

function updateAllianceTeamMembers(entities: ContentEntity[], roundNo: number, teamKind: TeamKind, update: (members: BattleMemberPayload[]) => BattleMemberPayload[]): ContentEntity[] {
  const rounds = allianceSharedTeamRounds(entities, roundNo);
  const candidates = entities.filter(({ deleted, payload }) => !deleted && payload.type === 'battle-team' && payload.teamKind === teamKind && rounds.includes(Number(payload.roundNo)));
  const current = candidates.find(({ payload }) => payload.roundNo === roundNo);
  const condition = entities.find((entity) => !entity.deleted && entity.payload.type === 'battle-condition' && entity.payload.roundNo === roundNo);
  const rotationId = String(current?.payload.rotationId ?? condition?.payload.rotationId ?? allianceRotationId);
  const teams = new Map(candidates.filter((entity) => entity === current || entity.payload.rotationId === rotationId)
    .map((entity) => [Number(entity.payload.roundNo), entity]));
  // Unrestricted days are read from their first round; Infinity days keep older split teams until an edit copies the edited day.
  const source = (infinityRounds.has(roundNo) ? [roundNo, ...rounds] : rounds).map((round) => teams.get(round)).find((entity) => entity && activeBattleTeam(entity));
  const sourceMembers = Array.isArray(source?.payload.members) ? source.payload.members : [];
  const members = update(Array.from({ length: 3 }, (_, memberIndex) => {
    const candidate = sourceMembers[memberIndex];
    return isBattleMember(candidate) ? candidate : allianceMemberPayload(null, memberIndex === 1 ? 'dealer' : 'buffer');
  }));
  const ids = new Set([...teams.values()].map(({ id }) => id));
  const next = entities.map((entity) => ids.has(entity.id) ? { ...entity, payload: { ...entity.payload, members } } : entity);
  if (current) return next;
  const missing = rounds.filter((round) => !teams.has(round));
  return [...next, ...missing.map((round): ContentEntity => ({
    id: `team-${round}-${teamKind}-${crypto.randomUUID()}`, version: 0, deleted: false,
    payload: { type: 'battle-team', roundNo: round, teamKind, rotationId, members } satisfies BattleTeamPayload,
  }))];
}

export function makeAllianceCondition(content: ScheduleContent, restrictions: AllianceBattleRestriction[], cancelEffects: string[], previous?: AllianceBattleCondition): AllianceBattleCondition {
  const values = restrictions.length ? [...new Set(restrictions)].filter((value) => value !== 'No Restrictions') : [];
  const type = values.find((value) => ['Combat', 'Blast', 'Speed', 'Universal'].includes(value)) as AllianceBattleCondition['recommendedType'] | undefined;
  const alignment = values.find((value) => ['Hero', 'Villain', 'Neutral'].includes(value)) as AllianceBattleCondition['requiredAlignment'] | undefined;
  const gender = values.find((value) => ['Male', 'Female', 'Other'].includes(value)) as AllianceBattleCondition['requiredGender'] | undefined;
  return {
    mode: previous?.mode ?? (content === 'ABX' ? 'Extreme' : 'Legend'), content: previous?.content ?? content,
    restrictions: values.length ? values : ['No Restrictions'], recommendedType: type ?? 'Any', requiredAlignment: alignment ?? 'Any', requiredGender: gender ?? 'Any',
    requiredTags: values.filter((value) => !([type, alignment, gender] as Array<string | undefined>).includes(value)).map((value) => value.toLowerCase()),
    cancelEffects: [...new Set(cancelEffects)], label: values.length ? values.map((value) => restrictionLabels[value]).join(' + ') : '제한 없음',
  };
}
