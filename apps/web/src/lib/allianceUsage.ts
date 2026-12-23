import { catalogCharacters } from '@mff-data-hub/data';
import { getAccountScope, isCurrentAccountScope } from './accountStorage';
import { allianceNoCtpId, battlePayloadMember, createAllianceSeed, normalizeAllianceCtp, resolveAllianceReadEntities, shareUnrestrictedAllianceTeams, type BattleMemberPayload } from './collabAlliance';
import { isContentConnectionError, readCachedPublishedContent, readContent } from './collaboration';
import { ctpDefinitions, parseCtpName } from './ctpInventory';
import type { ContentEntity, ContentMode, ContentSnapshot } from './collaborationTypes';
import type { ScheduleContent, SheetCustomizations, SheetMember, TeamKind, UsageCombatType, UsageRoleGroup } from './allianceBattleSheet';
import { ctpIconSrc } from './allianceBattleSheet';

export type AllianceUsageSource = { content: ScheduleContent; entities: ContentEntity[] };
export type AllianceUsageEquipment = { id: string; value: string; label: string; count: number };
export type AllianceUsagePartner = {
  id: string; name: string; portraitUrl: string; count: number;
  /** Rounds the pair shares, with whoever fills the third slot. */
  rounds: Array<{ content: ScheduleContent; round: number; third: { name: string; portraitUrl: string } | null }>;
};
export type AllianceUsageRow = {
  id: string; member: SheetMember; count: number; rank: number;
  types: Array<{ type: UsageCombatType; count: number }>;
  equipment: AllianceUsageEquipment[];
  /** Characters fielded in the same team, most frequent first; row filters never drop a partner. */
  partners: AllianceUsagePartner[];
};
export type AllianceUsageNeed = { id: string; value: string; label: string; count: number; characters: string[] };
export type AllianceUsageSummary = { dealers: AllianceUsageRow[]; buffers: AllianceUsageRow[]; equipment: AllianceUsageNeed[]; slots: number };
export type AllianceUsageFilters = { teamKind: TeamKind; type?: UsageCombatType | 'all'; equipment?: string; query?: string };

const charactersById = new Map(catalogCharacters.map((character) => [character.id, character]));
const equipmentById = new Map(ctpDefinitions.map((equipment) => [equipment.id, equipment]));
const coreEquipment = ['competition', 'rage', 'insight', 'liberation', 'ascent'];
const normalizeSearch = (value: string) => value.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
const equipmentId = (value: string) => normalizeAllianceCtp(value).replace('ultimateobelisk', 'ultimate-obelisk');

export async function readAllianceUsageSource(content: ScheduleContent, mode: ContentMode, stored: SheetCustomizations, offline = false): Promise<AllianceUsageSource> {
  const personal = mode === 'personal' ? stored.documents?.[content] : undefined;
  if (personal) return { content, entities: resolveAllianceReadEntities(content, [], stored) };

  const documentId = content === 'ABX' ? 'alliance-abx' : 'alliance-abl';
  if (mode === 'draft') return { content, entities: (await readContent(documentId, 'draft')).entities };

  const owner = getAccountScope();
  let snapshot: ContentSnapshot | null;
  if (offline) {
    snapshot = readCachedPublishedContent(documentId);
  } else {
    try {
      snapshot = await readContent(documentId, 'published');
    } catch (cause) {
      if (!isCurrentAccountScope(owner) || !isContentConnectionError(cause)) throw cause;
      snapshot = readCachedPublishedContent(documentId);
    }
  }

  const base = snapshot?.release ? snapshot.entities : createAllianceSeed(content);
  return { content, entities: resolveAllianceReadEntities(content, base, mode === 'personal' ? stored : undefined) };
}

export function allianceUsageEquipmentLabel(value: string) {
  const id = equipmentId(value);
  if (id === allianceNoCtpId) return 'CTP 없음';
  const label = equipmentById.get(id)?.koreanName ?? (id === 'ultimate-obelisk' ? '궁극의 오벨리스크' : value);
  const grade = parseCtpName(value)?.grade;
  return `${grade === 'mighty' || /^Mighty\s/i.test(value) ? '강력 ' : grade === 'brilliant' || /^Brilliant\s/i.test(value) ? '찬란 ' : ''}${label}`;
}

export function allianceUsageEquipmentIcon(value: string) {
  return equipmentId(value) === 'ultimate-obelisk' ? '/mff-assets/items/ultimate-obelisk.svg' : ctpIconSrc(value);
}

/** Count actual selected slots, including the type of the pinned appearance, before grouping. */
export function summarizeAllianceUsage(sources: AllianceUsageSource[], filters: AllianceUsageFilters): AllianceUsageSummary {
  const buckets: Record<UsageRoleGroup, Map<string, AllianceUsageRow>> = { dealer: new Map(), buffer: new Map() };
  const needs = new Map<string, { value: string; members: Map<string, string> }>();
  const query = normalizeSearch(filters.query ?? '');
  const selectedEquipment = filters.equipment && filters.equipment !== 'all' ? filters.equipment : undefined;
  const seenSources = new Set<ScheduleContent>();
  let slots = 0;
  for (const source of sources) {
    if (seenSources.has(source.content)) continue;
    seenSources.add(source.content);
    for (const entity of shareUnrestrictedAllianceTeams(source.entities)) {
      if (entity.deleted || entity.payload.type !== 'battle-team' || entity.payload.teamKind !== filters.teamKind || !Array.isArray(entity.payload.members)) continue;
      const team = entity.payload.members.slice(0, 3).flatMap((value) => {
        if (!value || typeof value !== 'object' || typeof value.characterId !== 'string' || !value.characterId) return [];
        const payload = value as BattleMemberPayload;
        const member = battlePayloadMember(payload);
        return member ? [{ payload, member }] : [];
      });
      for (const { payload, member } of team) {
        const id = equipmentId(member.ctp);
        if (selectedEquipment && selectedEquipment !== id) continue;
        const character = charactersById.get(member.id);
        const appearance = character?.uniforms.find((uniform) => uniform.portraitId === payload.appearanceId);
        const appearanceType = appearance?.type;
        const type: UsageCombatType = appearanceType === 'Combat' || appearanceType === 'Blast' || appearanceType === 'Speed' || appearanceType === 'Universal' ? appearanceType : 'Unknown';
        if (filters.type && filters.type !== 'all' && filters.type !== type) continue;
        if (query && !normalizeSearch(`${member.name} ${member.id}`).includes(query)) continue;
        const role = payload.role === 'dealer' ? 'dealer' : 'buffer';
        const current = buckets[role].get(member.id) ?? { id: member.id, member, count: 0, rank: 0, types: [], equipment: [], partners: [] };
        current.count += 1;
        slots += 1;
        const typeUsage = current.types.find((entry) => entry.type === type);
        if (typeUsage) typeUsage.count += 1;
        else current.types.push({ type, count: 1 });
        const equipment = current.equipment.find((entry) => entry.value === member.ctp);
        if (equipment) equipment.count += 1;
        else current.equipment.push({ id, value: member.ctp, label: allianceUsageEquipmentLabel(member.ctp), count: 1 });
        for (const { member: mate } of team) {
          if (mate.id === member.id) continue;
          const partner = current.partners.find((entry) => entry.id === mate.id);
          const third = team.find((entry) => entry.member.id !== member.id && entry.member.id !== mate.id)?.member;
          const shared = { content: source.content, round: Number(entity.payload.roundNo), third: third ? { name: third.name, portraitUrl: third.portraitUrl } : null };
          if (partner) { partner.count += 1; partner.rounds.push(shared); }
          else current.partners.push({ id: mate.id, name: mate.name, portraitUrl: mate.portraitUrl, count: 1, rounds: [shared] });
        }
        buckets[role].set(member.id, current);
        if (id === allianceNoCtpId) continue;
        const need = needs.get(id) ?? { value: equipmentById.get(id)?.name ?? member.ctp.replace(/^(Mighty|Brilliant)\s+/i, ''), members: new Map<string, string>() };
        need.members.set(member.id, member.name);
        needs.set(id, need);
      }
    }
  }
  // Equal counts share a rank (1, 1, 3).
  const ranked = (role: UsageRoleGroup) => [...buckets[role].values()]
    .sort((left, right) => right.count - left.count || left.member.name.localeCompare(right.member.name, 'ko'))
    .map((row, _index, rows) => ({ ...row, rank: rows.findIndex((other) => other.count === row.count) + 1, types: row.types.sort((a, b) => b.count - a.count || a.type.localeCompare(b.type)), equipment: row.equipment.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'ko')), partners: row.partners.map((partner) => ({ ...partner, rounds: partner.rounds.sort((a, b) => b.content.localeCompare(a.content) || a.round - b.round) })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ko')) }));
  const ids = selectedEquipment
    ? [selectedEquipment].filter((id) => id !== allianceNoCtpId)
    : [...coreEquipment, ...[...needs.keys()].filter((id) => !coreEquipment.includes(id))];
  return {
    dealers: ranked('dealer'), buffers: ranked('buffer'), slots,
    equipment: ids.map((id) => {
      const need = needs.get(id);
      const value = need?.value ?? equipmentById.get(id)?.name ?? id;
      return { id, value, label: allianceUsageEquipmentLabel(value), count: need?.members.size ?? 0, characters: [...(need?.members.values() ?? [])].sort((a, b) => a.localeCompare(b, 'ko')) };
    }),
  };
}
