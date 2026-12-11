import { stableContentJson } from './collaboration';
import type { ContentChange, ContentEntity, ContentPayload, ContentProposal } from './collaborationTypes';
import { allianceSharedTeamRounds, battlePayloadMember, type BattleMemberPayload } from './collabAlliance';
import { restrictionLabels, type AllianceBattleCondition } from './allianceBattle';
import { allianceUsageEquipmentIcon, allianceUsageEquipmentLabel } from './allianceUsage';
import { usageTeamLabels, type SheetMember, type TeamKind } from './allianceBattleSheet';

export type AllianceChangeKind = 'character' | 'ctp' | 'role' | 'team' | 'condition';
/** One changed slot (or condition) between two alliance entity lists. */
export type AllianceChangeItem = {
  key: string; entityId: string; round: number; teamKind?: TeamKind; slot?: number; kind: AllianceChangeKind;
  subject?: string; fromImg?: string; fromText: string; toImg?: string; toText: string;
  before: Array<SheetMember | null>; after: Array<SheetMember | null>;
  cancelBefore?: string[]; cancelAfter?: string[]; restrictionsBefore?: string[]; restrictionsAfter?: string[];
  afterPayload?: ContentPayload | null;
};

export const allianceChangeKindText: Record<AllianceChangeKind, string> = { character: '캐릭터 교체', ctp: 'CTP 변경', role: '역할 변경', team: '팀 변경', condition: '조건 변경' };
export const allianceChangeMeta = (item: AllianceChangeItem) => item.teamKind ? usageTeamLabels[item.teamKind] : '조건';

const rawMembers = (payload?: ContentPayload | null): BattleMemberPayload[] =>
  payload?.type === 'battle-team' && Array.isArray(payload.members) ? payload.members as BattleMemberPayload[] : [];
const toMember = (value?: BattleMemberPayload) => {
  if (!value || !value.characterId && !value.legacyName) return null;
  try { return battlePayloadMember(value); } catch { return null; }
};
const teamOf = (payload?: ContentPayload | null) => [0, 1, 2].map((index) => toMember(rawMembers(payload)[index]));
const conditionOf = (payload?: ContentPayload | null) => payload?.type === 'battle-condition' ? payload.condition as AllianceBattleCondition | undefined : undefined;
const restrictionText = (condition?: AllianceBattleCondition) => condition?.restrictions.filter((value) => value !== 'No Restrictions').map((value) => restrictionLabels[value] ?? value).join(' · ') || '제한 없음';

/** Changed slots between one entity's before/after payload. */
export function allianceEntityChangeItems(entityId: string, before?: ContentPayload | null, after?: ContentPayload | null): AllianceChangeItem[] {
  const payload = after ?? before;
  if (!payload) return [];
  const round = Number(payload.roundNo) || 0;
  if (payload.type === 'battle-condition') {
    const a = conditionOf(before); const b = conditionOf(after);
    return [{ key: `${entityId}:cond`, entityId, round, kind: 'condition', afterPayload: after, fromText: before ? restrictionText(a) : '없음', toText: after ? restrictionText(b) : '삭제',
      before: [], after: [], cancelBefore: a?.cancelEffects ?? [], cancelAfter: b?.cancelEffects ?? [],
      restrictionsBefore: a?.restrictions.filter((value) => value !== 'No Restrictions') ?? [], restrictionsAfter: b?.restrictions.filter((value) => value !== 'No Restrictions') ?? [] }];
  }
  if (payload.type !== 'battle-team') return [];
  const teamKind = payload.teamKind as TeamKind;
  const beforeTeam = teamOf(before); const afterTeam = teamOf(after);
  const base = { entityId, round, teamKind, before: beforeTeam, after: afterTeam, afterPayload: after };
  if (!before || !after) return [{ ...base, key: `${entityId}:team`, kind: 'team', fromText: before ? '팀' : '없음', toText: after ? '팀 추가' : '삭제' }];
  if (stableContentJson({ ...before, members: [] }) !== stableContentJson({ ...after, members: [] })) {
    return [{ ...base, key: `${entityId}:team`, kind: 'team', fromText: '이전 팀', toText: '팀 변경' }];
  }
  const items: AllianceChangeItem[] = [];
  const beforeRaw = rawMembers(before); const afterRaw = rawMembers(after);
  for (let slot = 0; slot < 3; slot += 1) {
    const b = beforeRaw[slot]; const a = afterRaw[slot];
    if (stableContentJson(b ?? null) === stableContentJson(a ?? null)) continue;
    const bm = beforeTeam[slot]; const am = afterTeam[slot];
    const key = `${entityId}:${slot}`;
    if ((b?.characterId ?? '') !== (a?.characterId ?? '') || (b?.appearanceId ?? '') !== (a?.appearanceId ?? '') || bm?.name !== am?.name || bm?.portraitUrl !== am?.portraitUrl) {
      items.push({ ...base, key, slot, kind: 'character', fromImg: bm?.portraitUrl, fromText: bm?.name ?? '빈 칸', toImg: am?.portraitUrl, toText: am?.name ?? '빈 칸' });
    } else if ((b?.ctpId ?? '') !== (a?.ctpId ?? '') || (b?.ctpGrade ?? '') !== (a?.ctpGrade ?? '')) {
      items.push({ ...base, key, slot, kind: 'ctp', subject: am?.name, fromImg: bm ? allianceUsageEquipmentIcon(bm.ctp) : undefined, fromText: bm ? allianceUsageEquipmentLabel(bm.ctp) : '—',
        toImg: am ? allianceUsageEquipmentIcon(am.ctp) : undefined, toText: am ? allianceUsageEquipmentLabel(am.ctp) : '—' });
    } else if ((b?.role ?? '') !== (a?.role ?? '')) {
      items.push({ ...base, key, slot, kind: 'role', subject: am?.name, fromText: b?.role === 'dealer' ? '딜러' : '버퍼', toText: a?.role === 'dealer' ? '딜러' : '버퍼' });
    } else {
      items.push({ ...base, key, slot, kind: 'character', fromImg: bm?.portraitUrl, fromText: bm?.name ?? '빈 칸', toImg: am?.portraitUrl, toText: am?.name ?? '빈 칸' });
    }
  }
  return items;
}

const liveMap = (entities: ContentEntity[]) => new Map(entities.filter((entity) => !entity.deleted).map((entity) => [entity.id, entity.payload]));

/** All changed slots from `base` to `next`, in round order. */
export function allianceChangeItems(base: ContentEntity[], next: ContentEntity[]): AllianceChangeItem[] {
  const before = liveMap(base); const after = liveMap(next);
  const ids = new Set([...before.keys(), ...after.keys()]);
  const items: AllianceChangeItem[] = [];
  for (const id of ids) {
    const b = before.get(id); const a = after.get(id);
    if (stableContentJson(b ?? null) !== stableContentJson(a ?? null)) items.push(...allianceEntityChangeItems(id, b, a));
  }
  return sortItems(items);
}

/** Changed slots of a proposal's change list on top of `base`. */
export function allianceProposalItems(base: ContentEntity[], changes: ContentChange[]): AllianceChangeItem[] {
  const before = liveMap(base);
  return sortItems(changes.flatMap((change) => allianceEntityChangeItems(change.id, before.get(change.id), change.payload)));
}

function sortItems(items: AllianceChangeItem[]) {
  const order = (item: AllianceChangeItem) => item.round * 10 + (item.kind === 'condition' ? 0 : item.teamKind === 'tagPlay' ? 1 : 2);
  return items.sort((a, b) => order(a) - order(b) || (a.slot ?? 0) - (b.slot ?? 0));
}

export function linkedAllianceChangeItems(item: AllianceChangeItem, items: AllianceChangeItem[], entities: ContentEntity[]): AllianceChangeItem[] {
  if (!item.teamKind) return [item];
  const rounds = allianceSharedTeamRounds(entities, item.round);
  if (rounds.length === 1) return [item];
  const nextValue = (entry: AllianceChangeItem) => entry.slot == null ? rawMembers(entry.afterPayload) : rawMembers(entry.afterPayload)[entry.slot];
  const value = stableContentJson(nextValue(item) ?? null);
  return items.filter((entry) => entry.teamKind === item.teamKind && entry.slot === item.slot && rounds.includes(entry.round)
    && stableContentJson(nextValue(entry) ?? null) === value);
}

export type AllianceReviewSelection = Record<string, number[] | null>;

export function allianceReviewSelection(items: AllianceChangeItem[]): AllianceReviewSelection {
  const selected = new Map<string, number[] | null>();
  for (const { entityId, slot } of items) {
    if (slot == null) selected.set(entityId, null);
    else if (selected.get(entityId) !== null) selected.set(entityId, [...(selected.get(entityId) ?? []), slot]);
  }
  return Object.fromEntries(selected);
}

export function allianceProposalMatches(item: AllianceChangeItem, proposal: ContentProposal) {
  const change = proposal.changes.find(({ id }) => id === item.entityId);
  if (!change) return false;
  const selection = proposal.reviewSelection?.[item.entityId];
  if (proposal.reviewSelection && selection !== null && (item.slot == null || !selection?.includes(item.slot))) return false;
  const value = (payload?: ContentPayload | null) => item.slot == null ? payload : rawMembers(payload)[item.slot];
  return stableContentJson(value(change.payload) ?? null) === stableContentJson(value(item.afterPayload) ?? null);
}

/** Copy whole entities or individual slots, retaining the target's other slots. */
export function applyAllianceItems(target: ContentEntity[], source: ContentEntity[], items: AllianceChangeItem[]): ContentEntity[] {
  const next = new Map(target.map((entity) => [entity.id, entity]));
  const from = new Map(source.map((entity) => [entity.id, entity]));
  for (const [id, slots] of Object.entries(allianceReviewSelection(items))) {
    const incoming = from.get(id);
    const current = next.get(id);
    if (slots && current && !current.deleted && incoming && !incoming.deleted) {
      const members = rawMembers(current.payload);
      const replacements = rawMembers(incoming.payload);
      next.set(id, { ...current, payload: { ...current.payload, members: members.map((member, slot) => slots.includes(slot) ? replacements[slot] : member) } });
    } else if (incoming) next.set(id, incoming);
    else next.delete(id);
  }
  return [...next.values()];
}

/** Revert items in `current` to `base`; entities absent from `base` become deleted so the change can be staged. */
export function revertAllianceItems(current: ContentEntity[], base: ContentEntity[], items: AllianceChangeItem[]): ContentEntity[] {
  const next = new Map(applyAllianceItems(current, base, items).map((entity) => [entity.id, entity]));
  return current.map((entity) => next.get(entity.id) ?? { ...entity, deleted: true }).concat([...next.values()].filter((entity) => !current.some(({ id }) => id === entity.id)));
}

export function adoptAllianceChanges(base: ContentEntity[], latest: ContentEntity[], personal: ContentEntity[]) {
  const changes = allianceChangeItems(base, latest);
  const personalChanges = allianceChangeItems(base, personal);
  const adoptable = changes.filter((item) => {
    const rounds = item.teamKind ? allianceSharedTeamRounds(latest, item.round) : [item.round];
    return !personalChanges.some((mine) => {
      const sameTeam = mine.entityId === item.entityId || (rounds.length > 1 && mine.teamKind === item.teamKind && rounds.includes(mine.round));
      return sameTeam && (item.slot == null || mine.slot == null || mine.slot === item.slot);
    });
  });
  return { total: changes.length, adoptable: adoptable.length, kept: changes.length - adoptable.length, next: applyAllianceItems(personal, latest, adoptable) };
}

/** Plain-text line for publish notes and request summaries. */
export function allianceChangeLine(item: AllianceChangeItem) {
  const where = `${item.round}회차 ${allianceChangeMeta(item)}`;
  if (item.kind === 'condition') return `${where}: ${item.fromText === item.toText ? '해제 효과 변경' : `${item.fromText} → ${item.toText}`}`;
  if (item.kind === 'team') return `${where}: ${item.toText}`;
  if (item.kind === 'character') return `${where}: ${item.fromText} → ${item.toText}`;
  return `${where}: ${item.subject ?? ''} ${item.kind === 'ctp' ? 'CTP ' : ''}${item.fromText} → ${item.toText}`.replace(/\s+/g, ' ');
}
