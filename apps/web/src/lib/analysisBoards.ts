import { catalogCharacters, worldBosses, type CatalogCharacter, type TierListMode, type WorldBoss } from '@mff-data-hub/data';
import {
  allianceBattleRotation,
  getAllianceBattleRoundForDate,
  getCancelEffectIcons,
  getKstDateKey,
  getRestrictionIcons,
  type AllianceBattleCondition,
  type AllianceBattleIcon,
} from './allianceBattle';
import { artifactBuffsTeam } from './artifactInventory';
import { pvpMemberCharacterId } from './pvpCtp';
import { allianceCatalogId, buildRotationSheetCalendar, getSlotRole, type ScheduleContent, type TeamKind, type UsageRoleGroup } from './allianceBattleSheet';
import { allianceEntitiesToView, allianceTeamKey } from './collabAlliance';
import type { ContentEntity } from './collaborationTypes';
import { combatTypeLabels, type AnalysisRow, type AnalysisTier } from './characterAnalysis';
import type { TierCharacterEval, TierListAnalysisBundle, WorldBossSourceData } from './characterAnalysisContent';
import type { SavedScoreRow } from './characterAnalysisRecords';
import {
  ctpDefinitions,
  ctpGradeLabels,
  getCtpIconSrc,
  getCtpSelectorIconSrc,
  combineCtpInventories,
  equippedCtpCounts,
  normalizeCtpInventory,
  parseCtpName,
  type CtpGrade,
  type CtpRole,
} from './ctpInventory';
import { pvpDecks } from './data';
import { getMffAttributeIcon } from './mffAttributeIcons';
import { normalUruOptions, odinBlessingOptions } from './myCharacterBuild';
import { getOtherworldBestRows, otherworldDeckGroupLabels } from './otherworldDeck';
import { getPvpDeckRows } from './pvpDeck';
import type { PvpDeckMember, PvpDeckOverrideStore, PvpDeckSlot } from './pvpDeckState';
import { pvpTierIconUrl } from './pvpTiers';
import { getTeamBattleBestRows, getTeamBattleRows } from './teamBattleDeck';
import { getTimelineBestSlots } from './timelineDeck';
import { findWorldBossStage, getWorldBossStageUnlocks, uniformMatchesWorldBossStage } from './worldBossView';

/* Shared ------------------------------------------------------------------ */

const catalogById = new Map(catalogCharacters.map((character) => [character.id, character]));
const combatTypes = ['Combat', 'Blast', 'Speed', 'Universal'] as const;
const tierRank: Record<string, number> = { T4: 0, T3: 1, 초월: 2, T2: 3, T1: 4 };

export const pct = (n: number, of: number) => (of > 0 ? Math.round((n / of) * 100) : 0);

export const analysisIcons = {
  t4: '/mff-assets/tier/ingame-tier-4.png',
  ctp: getCtpSelectorIconSrc('brilliant'),
  art: '/mff-assets/sheets/items/selector-6-star-artifact.png',
  uru: '/mff-assets/items/uru_balance.png',
} as const;

export type GapKey = 't4' | 'ctp' | 'art';
export const gapKeys: readonly GapKey[] = ['t4', 'ctp', 'art'];
export const gapLabels: Record<GapKey, string> = { t4: 'T4 미달', ctp: 'CTP 미장착', art: '아티팩트 3★ 미만' };
/** ABX/ABL need T4 on dealers only, so their tier gap is not always a T4 gap. */
export const allianceGapLabels: Record<GapKey, string> = { ...gapLabels, t4: '티어 미달' };

export type TypeIcon = { type: string; label: string; icon?: string };
export function typeIconOf(type: string): TypeIcon {
  return { type, label: combatTypeLabels[type as CatalogCharacter['type']] ?? type, icon: getMffAttributeIcon(type, 'type')?.src };
}
export const combatTypeIcons: TypeIcon[] = combatTypes.map(typeIconOf);

export type BoardMember = {
  id: string;
  name: string;
  imageUrl: string;
  type: TypeIcon;
  owned: boolean;
  tier: AnalysisTier | null;
  ctpId: string | null;
  ctpIcon?: string;
  ctpLabel: string;
  artStars: number;
  artIcon?: string;
  gaps: GapKey[];
  ready: boolean;
  warn: string;
  title: string;
};

/** Dealers need T4; ABX/ABL buffers are ready from T3 (or 초월, which some characters reach instead). */
function meetsTier(tier: AnalysisTier | null, role: UsageRoleGroup) {
  return tier === 'T4' || (role === 'buffer' && (tier === 'T3' || tier === '초월'));
}

/** One character's tier · CTP · artifact state; the same three checks feed every board. Only ABX/ABL pass a buffer role. */
export function boardMember(characterId: string, row: AnalysisRow | undefined, fallback: { name?: string; imageUrl?: string } = {}, role: UsageRoleGroup = 'dealer'): BoardMember {
  const catalog = catalogById.get(characterId) ?? row?.character;
  const name = catalog?.name ?? fallback.name ?? characterId;
  const imageUrl = fallback.imageUrl || row?.imageUrl || catalog?.imageUrl || '/icon.svg';
  const type = typeIconOf(row?.type ?? catalog?.type ?? 'Unknown');
  const tier = row?.build.tier ?? null;
  const tierOk = meetsTier(tier, role);
  const gear = row?.gear;
  const ctpEquipped = gear?.kind === 'ctp' || gear?.kind === 'obelisk';
  const ctpIcon = gear?.kind === 'ctp' ? getCtpIconSrc(gear.ctpId) : gear?.kind === 'obelisk' ? gear.iconSrc : undefined;
  const ctpLabel = gear?.kind === 'ctp' ? `${ctpGradeLabels[gear.grade]} ${gear.label}` : gear?.kind === 'obelisk' ? gear.label : 'CTP 없음';
  const artStars = row?.build.artifactStars ?? 0;
  // A buffer's artifact matters only when it buffs teammates; one that affects its owner alone (or no artifact) is no shortfall.
  const artExempt = role === 'buffer' && Boolean(catalog) && !artifactBuffsTeam(catalog?.artifact?.effects ?? []);
  const artOk = artStars >= 3 || artExempt;
  const gaps: GapKey[] = [];
  if (!tierOk) gaps.push('t4');
  if (!ctpEquipped) gaps.push('ctp');
  if (!artOk) gaps.push('art');
  const warn = !row ? '미보유' : [!tierOk ? tier ?? '티어 없음' : '', !ctpEquipped ? 'CTP 없음' : '', !artOk ? `${artStars}★` : ''].filter(Boolean).join(' · ');
  return {
    id: characterId,
    name,
    imageUrl,
    type,
    owned: Boolean(row),
    tier,
    ctpId: gear?.kind === 'ctp' ? gear.ctpId : null,
    ctpIcon,
    ctpLabel,
    artStars,
    artIcon: catalog?.artifact?.imageUrl,
    gaps,
    ready: gaps.length === 0,
    warn,
    title: !row ? `${name} · 미보유` : `${name} · ${tier ?? '티어 없음'} · ${ctpLabel} · 아티팩트 ${artStars}★${artExempt && catalog?.artifact ? '(개인 효과)' : ''}`,
  };
}

export type GapCount = { key: GapKey; label: string; icon: string; n: number };
export function countGaps(members: readonly BoardMember[], labels = gapLabels): GapCount[] {
  return gapKeys.map((key) => ({ key, label: labels[key], icon: analysisIcons[key], n: members.filter((member) => member.gaps.includes(key)).length }));
}

export type TypeCount = TypeIcon & { n: number; total: number };
export function countTypes(members: readonly BoardMember[], tierOkOnly = false): TypeCount[] {
  return combatTypeIcons.map((type) => {
    const list = members.filter((member) => member.type.type === type.type);
    return { ...type, total: list.length, n: tierOkOnly ? list.filter((member) => !member.gaps.includes('t4')).length : list.length };
  });
}

export type CtpStatusRow = { id: string; name: string; icon: string; need: number; have: number; gap: number };
/** Equipped vs. needed per CTP, one entry per character. */
export function ctpStatus(needs: ReadonlyMap<string, { needId: string; member: BoardMember }>): CtpStatusRow[] {
  const byId = new Map<string, CtpStatusRow>();
  for (const { needId, member } of needs.values()) {
    const definition = ctpDefinitions.find((item) => item.id === needId);
    if (!definition) continue;
    const entry = byId.get(needId) ?? { id: needId, name: definition.koreanName, icon: getCtpIconSrc(needId), need: 0, have: 0, gap: 0 };
    entry.need += 1;
    if (member.ctpId === needId) entry.have += 1;
    entry.gap = entry.need - entry.have;
    byId.set(needId, entry);
  }
  return [...byId.values()].sort((a, b) => b.need - a.need || b.gap - a.gap || a.name.localeCompare(b.name, 'ko'));
}

function sortByTier(a: BoardMember, b: BoardMember) {
  return (tierRank[a.tier ?? ''] ?? 9) - (tierRank[b.tier ?? ''] ?? 9) || a.name.localeCompare(b.name, 'ko');
}

/* ABX · ABL --------------------------------------------------------------- */

export type AllianceRound = {
  round: number;
  dayName: string;
  today: boolean;
  battle: boolean;
  conditions: AllianceBattleIcon[];
  cancels: AllianceBattleIcon[];
  members: Array<BoardMember | null>;
  okCount: number;
};

export type AllianceBoard = {
  content: ScheduleContent;
  todayRound: number;
  battleRounds: number;
  readyFull: number;
  /** Rounds with 3 · 2 · 1 · 0 ready members. */
  readyDist: number[];
  gaps: GapCount[];
  roster: BoardMember[];
  /** Runners at the tier their role needs: dealers T4, buffers T3 or 초월. */
  rosterTierOk: number;
  types: TypeCount[];
  lagging: BoardMember[];
  rounds: AllianceRound[];
  ctp: CtpStatusRow[];
};

function rotationCondition(round: number, content: ScheduleContent) {
  return allianceBattleRotation.find((item) => item.round === round)?.conditions.find((condition) => condition.content === content);
}

export function buildAllianceBoard(
  content: ScheduleContent,
  entities: ContentEntity[],
  rows: readonly AnalysisRow[],
  teamKind: TeamKind = 'tagPlay',
  today = getKstDateKey(),
): AllianceBoard {
  const rowById = new Map(rows.map((row) => [row.id, row]));
  const view = allianceEntitiesToView(content, entities, buildRotationSheetCalendar(today));
  const roster = new Map<string, BoardMember>();
  const needs = new Map<string, { needId: string; member: BoardMember }>();

  const rounds = view.calendar.map((day): AllianceRound => {
    const condition: AllianceBattleCondition | undefined = (content === 'ABX' ? day.abx : day.abl) ?? rotationCondition(day.round, content);
    const team = view.teamsByKey[allianceTeamKey(content, day.round, teamKind)] ?? [];
    const members = condition ? [0, 1, 2].map((index) => {
      const slot = team[index];
      if (!slot?.id) return null;
      const id = allianceCatalogId(slot.id);
      const role = getSlotRole(content, day.round, teamKind, index, view.roleOverrides, slot);
      const member = boardMember(id, rowById.get(id), { name: slot.name, imageUrl: slot.portraitUrl }, role);
      // A character fielded in both roles is counted by the dealer requirement.
      if (!roster.has(id) || role === 'dealer') roster.set(id, member);
      const assigned = parseCtpName(slot.ctp);
      if (assigned && !needs.has(id)) needs.set(id, { needId: assigned.ctpId, member });
      return member;
    }) : [];
    return {
      round: day.round,
      dayName: day.dayName,
      today: day.isToday,
      battle: Boolean(condition),
      conditions: condition ? getRestrictionIcons(condition) : [],
      cancels: condition ? getCancelEffectIcons(condition) : [],
      members,
      okCount: members.filter((member) => member?.ready).length,
    };
  });

  const battles = rounds.filter((round) => round.battle);
  const members = [...roster.values()];
  return {
    content,
    todayRound: getAllianceBattleRoundForDate(today).round,
    battleRounds: battles.length,
    readyFull: battles.filter((round) => round.okCount === 3).length,
    readyDist: [3, 2, 1, 0].map((count) => battles.filter((round) => round.okCount === count).length),
    gaps: countGaps(members, allianceGapLabels),
    roster: members,
    rosterTierOk: members.filter((member) => !member.gaps.includes('t4')).length,
    types: countTypes(members, true),
    lagging: members.filter((member) => member.owned && member.gaps.includes('t4')).sort(sortByTier),
    rounds,
    ctp: ctpStatus(needs),
  };
}

/* World Boss -------------------------------------------------------------- */

export type WorldBossBossRow = {
  id: string;
  name: string;
  mode: WorldBoss['mode'];
  portraitUrl: string;
  stage: number | null;
  maxStage: number;
  unlockStages: number[];
  unlocked: number;
  unlockTotal: number;
  next: { stage: number; name: string; portraitUrl: string } | null;
};

export type WorldBossRun = {
  bossId: string;
  bossName: string;
  portraitUrl: string;
  stage: number;
  members: Array<BoardMember | null>;
  okCount: number;
};

export type WorldBossBoard = {
  bosses: WorldBossBossRow[];
  tried: number;
  unlocked: number;
  unlockTotal: number;
  runs: WorldBossRun[];
  readyRuns: number;
  gaps: GapCount[];
  ctp: CtpStatusRow[];
};

export const worldBossRunCount = 5;

function stageBounds(range: string) {
  const match = /^\s*(\d+)(?:\s*-\s*(\d+))?\s*$/.exec(range);
  return match ? { start: Number(match[1]), end: Number(match[2] ?? match[1]) } : null;
}

function savedStage(value?: string) {
  return value && /^\d+$/.test(value.trim()) ? Number(value) : null;
}

/** An unlock counts once its five-floor range is cleared (unlock keyed 10 → floors 15–19). */
function unlockClearedAt(stage: number) {
  return stage + 10;
}

export function buildWorldBossBoard(rows: readonly AnalysisRow[], source: WorldBossSourceData, tierBundle: TierListAnalysisBundle): WorldBossBoard {
  const rowById = new Map(rows.map((row) => [row.id, row]));
  const recommended = recommendedCtpMap(tierBundle, ['pve', 'support']);
  const bosses = worldBosses.map((boss): WorldBossBossRow => {
    const stage = savedStage(source.progress[boss.id]?.currentStage);
    const maxStage = Math.max(...boss.stages.map((rule) => stageBounds(rule.range)?.end ?? 0), 1);
    const unlockStages = boss.unlocks.map((unlock) => unlock.stage);
    const unlocked = stage === null ? 0 : boss.unlocks.filter((unlock) => stage >= unlockClearedAt(unlock.stage)).length;
    const next = boss.unlocks.find((unlock) => stage === null || stage < unlockClearedAt(unlock.stage));
    return {
      id: boss.id,
      name: boss.name,
      mode: boss.mode,
      portraitUrl: boss.portraitUrl,
      stage,
      maxStage,
      unlockStages,
      unlocked,
      unlockTotal: boss.unlocks.length,
      next: next ? { stage: unlockClearedAt(next.stage), name: next.character, portraitUrl: next.portraitUrl } : null,
    };
  });

  const needs = new Map<string, { needId: string; member: BoardMember }>();
  const roster = new Map<string, BoardMember>();
  const runs = bosses
    .filter((boss) => boss.stage !== null)
    .sort((a, b) => (b.stage ?? 0) - (a.stage ?? 0))
    .slice(0, worldBossRunCount)
    .map((row): WorldBossRun => {
      const boss = worldBosses.find((item) => item.id === row.id)!;
      const rule = findWorldBossStage(boss.stages, row.stage ?? undefined);
      const team = rule ? source.stageTeams[`${boss.id}:${rule.range}`]?.[0] : undefined;
      const members = [0, 1, 2].map((index) => {
        const pick = team?.members[index];
        if (!pick) return null;
        const member = boardMember(pick.characterId, rowById.get(pick.characterId), { name: pick.characterName, imageUrl: pick.uniformImageUrl ?? pick.characterImageUrl });
        roster.set(member.id, member);
        const needId = recommended.get(member.id);
        if (needId && !needs.has(member.id)) needs.set(member.id, { needId, member });
        return member;
      });
      return { bossId: boss.id, bossName: boss.name, portraitUrl: boss.portraitUrl, stage: row.stage ?? 0, members, okCount: members.filter((member) => member?.ready).length };
    });

  return {
    bosses,
    tried: bosses.filter((boss) => boss.stage !== null).length,
    unlocked: bosses.reduce((sum, boss) => sum + boss.unlocked, 0),
    unlockTotal: bosses.reduce((sum, boss) => sum + boss.unlockTotal, 0),
    runs,
    readyRuns: runs.filter((run) => run.okCount === 3).length,
    gaps: countGaps([...roster.values()]),
    ctp: ctpStatus(needs),
  };
}

export type WorldBossStageRow = {
  range: string;
  start: number;
  end: number;
  restrictions: Array<{ label: string; src: string }>;
  pool: number;
  unlock: { name: string; portraitUrl: string } | null;
  state: 'passed' | 'current' | 'ahead';
};

/** Owned T4 characters with at least one owned uniform that meets each stage's restrictions. */
export function buildWorldBossStages(bossId: string, rows: readonly AnalysisRow[], stage: number | null): WorldBossStageRow[] {
  const boss = worldBosses.find((item) => item.id === bossId);
  if (!boss) return [];
  const t4 = rows.filter((row) => row.build.tier === 'T4');
  const current = findWorldBossStage(boss.stages, stage ?? undefined);
  return boss.stages.flatMap((rule) => {
    const bounds = stageBounds(rule.range);
    if (!bounds) return [];
    const pool = t4.filter((row) => row.character.uniforms.some((uniform) => {
      const owned = uniform.baseCharacter || row.uniforms.some((entry) => entry.name === uniform.name && entry.owned === true);
      return owned && uniformMatchesWorldBossStage(row.character, uniform, rule);
    })).length;
    const unlock = getWorldBossStageUnlocks(boss.unlocks, rule.range)[0];
    const state: WorldBossStageRow['state'] = stage === null ? 'ahead' : rule === current ? 'current' : bounds.end < stage ? 'passed' : 'ahead';
    return [{
      range: rule.range,
      start: bounds.start,
      end: bounds.end,
      restrictions: rule.restrictions.map((restriction) => ({ label: getMffAttributeIcon(restriction.label)?.label ?? restriction.label, src: restriction.iconUrl })),
      pool,
      unlock: unlock ? { name: unlock.character, portraitUrl: unlock.portraitUrl } : null,
      state,
    }];
  });
}

/* PVP --------------------------------------------------------------------- */

export type PvpBoardMode = 'tlb' | 'owb' | 'tba';

export type PvpGroup = {
  key: string;
  label: string;
  scope?: string;
  icon?: string;
  slots: Array<BoardMember | null>;
  okCount: number;
  filled: number;
};

export type PvpBench = BoardMember & { rank: string };

export type PvpBoard = {
  mode: PvpBoardMode;
  leader: boolean;
  roster: BoardMember[];
  readyN: number;
  gaps: GapCount[];
  types: TypeCount[];
  groups: PvpGroup[];
  ctp: CtpStatusRow[];
  bench: PvpBench[];
  topLabel: string;
};

function pvpMemberId(member: PvpDeckMember) {
  return pvpMemberCharacterId(member) ?? member.catalogId ?? member.id;
}

function recommendedCtpMap(tierBundle: TierListAnalysisBundle, modes: TierListMode[]) {
  const map = new Map<string, string>();
  for (const mode of modes) {
    for (const entry of tierBundle[mode].entries) {
      if (!map.has(entry.characterId) && entry.recommendedCtpId && entry.recommendedCtpId !== 'ultimate-obelisk') map.set(entry.characterId, entry.recommendedCtpId);
    }
  }
  return map;
}

type PvpSlotGroup = { key: string; label: string; slots: readonly PvpDeckSlot[]; extra?: Partial<PvpGroup> };

/** The saved deck slots of one PVP content, in board order (Timeline main + BEST, Otherworld tiers + filled BEST, Team Battle Lineup + BEST). */
export function pvpSlotGroups(mode: PvpBoardMode, store: PvpDeckOverrideStore): PvpSlotGroup[] {
  const groups: PvpSlotGroup[] = [];
  if (mode === 'tlb') {
    const deck = pvpDecks.find((item) => item.content === 'Timeline Battle');
    const overrides = store['Timeline Battle'] ?? {};
    const main = deck ? getPvpDeckRows(deck, overrides).flatMap((row) => row.members) : [];
    groups.push({ key: 'main', label: '편성', slots: main }, { key: 'best', label: 'BEST', slots: getTimelineBestSlots(overrides) });
  } else if (mode === 'owb') {
    const deck = pvpDecks.find((item) => item.content === 'Otherworld');
    const overrides = store.Otherworld ?? {};
    const deckRows = deck ? getPvpDeckRows(deck, overrides) : [];
    const bestRows = getOtherworldBestRows(deckRows, overrides);
    [1, 0].forEach((index) => {
      const row = deckRows[index];
      if (!row) return;
      const label = otherworldDeckGroupLabels[index];
      const icon = pvpTierIconUrl(index === 0 ? 'bronze' : 'vibranium');
      const best = bestRows[index].members;
      const hasBest = best.some((slot) => slot.member);
      groups.push({ key: row.rowKey, label, slots: row.members, extra: hasBest ? { icon, scope: 'Lineup' } : { icon } });
      if (hasBest) groups.push({ key: `best-${row.rowKey}`, label, slots: best, extra: { icon, scope: 'BEST' } });
    });
  } else {
    const deck = pvpDecks.find((item) => item.content === 'Team Battle Arena');
    const overrides = store['Team Battle Arena'] ?? {};
    const base = deck ? getPvpDeckRows(deck, overrides) : [];
    const lineup = getTeamBattleRows(base);
    const best = getTeamBattleBestRows(base, overrides);
    lineup.forEach((row, index) => {
      groups.push({ key: `lineup-${index}`, label: `${index + 1}팀`, slots: row.members, extra: { scope: 'Lineup' } });
      if (best[index]) groups.push({ key: `best-${index}`, label: `${index + 1}팀`, slots: best[index].members, extra: { scope: 'BEST' } });
    });
  }
  return groups;
}

/** Character ids placed in any saved deck slot of one PVP content. */
export function pvpRunnerIds(mode: PvpBoardMode, store: PvpDeckOverrideStore): Set<string> {
  return new Set(pvpSlotGroups(mode, store).flatMap((group) => group.slots.flatMap((slot) => (slot.member ? [pvpMemberId(slot.member)] : []))));
}

export function buildPvpBoard(mode: PvpBoardMode, rows: readonly AnalysisRow[], store: PvpDeckOverrideStore, tierBundle: TierListAnalysisBundle): PvpBoard {
  const rowById = new Map(rows.map((row) => [row.id, row]));
  const roster = new Map<string, BoardMember>();
  const groups: PvpGroup[] = pvpSlotGroups(mode, store).map(({ key, label, slots, extra }) => {
    const members = slots.map((slot) => {
      if (!slot.member) return null;
      const id = pvpMemberId(slot.member);
      const member = boardMember(id, rowById.get(id), { name: slot.member.name, imageUrl: slot.member.uniformImageUrl || slot.member.portraitUrl });
      if (!roster.has(id)) roster.set(id, member);
      return member;
    });
    return { key, label, ...extra, slots: members, okCount: members.filter((member) => member?.ready).length, filled: members.filter(Boolean).length };
  });

  const members = [...roster.values()];
  const recommended = recommendedCtpMap(tierBundle, ['pvp']);
  const needs = new Map<string, { needId: string; member: BoardMember }>();
  for (const member of members) {
    const needId = recommended.get(member.id);
    if (needId) needs.set(member.id, { needId, member });
  }
  const bench = tierBundle.pvp.entries
    .filter((entry: TierCharacterEval) => (entry.rankTone === 'meta' || entry.rankTone === 's') && entry.owned && !roster.has(entry.characterId))
    .sort((a, b) => a.rankPriority - b.rankPriority || b.readinessScore - a.readinessScore)
    .slice(0, 8)
    .map((entry) => ({ ...boardMember(entry.characterId, rowById.get(entry.characterId), { name: entry.name }), rank: entry.rankTone === 'meta' ? 'META' : 'S' }));

  return {
    mode,
    leader: mode !== 'owb',
    roster: members,
    readyN: members.filter((member) => member.ready).length,
    gaps: countGaps(members),
    types: countTypes(members),
    groups,
    ctp: ctpStatus(needs),
    bench,
    topLabel: topTierLabel(tierBundle.pvp.ranks),
  };
}

/* Tier ------------------------------------------------------------------- */

export type CoreCheckKey = 't4' | 'ctp' | 'art' | 'uru' | 'mythic';
export const coreChecks: Array<{ key: CoreCheckKey; label: string; icon?: string }> = [
  { key: 't4', label: 'T4', icon: analysisIcons.t4 },
  { key: 'ctp', label: '권장 CTP', icon: analysisIcons.ctp },
  { key: 'art', label: '아티팩트 3~6★', icon: analysisIcons.art },
  { key: 'uru', label: '우루 20개', icon: analysisIcons.uru },
  { key: 'mythic', label: '신화 유니폼' },
];

const topTierLabel = (ranks: TierListAnalysisBundle[TierListMode]['ranks']) => ranks.find((rank) => rank.tone === 'meta')?.shortLabel === 'SS' ? 'SS' : 'META';

export type CoreCard = {
  id: string;
  name: string;
  imageUrl: string;
  rank: 'META' | 'S';
  tier: string;
  owned: boolean;
  checks: Record<CoreCheckKey, boolean>;
  done: boolean;
};

export type TierBoard = {
  mode: TierListMode;
  /** Name of the top tier: SS in PVP, META elsewhere. Cards keep the META key. */
  topLabel: string;
  ranks: Array<{ key: string; label: string; title: string; tone: string; counts: number[]; total: number }>;
  meta: { done: number; total: number };
  s: { done: number; total: number };
  funnel: Array<{ key: 'own' | CoreCheckKey; label: string; icon?: string; n: number }>;
  cards: CoreCard[];
};

function coreChecksFor(entry: TierCharacterEval, row: AnalysisRow | undefined): Record<CoreCheckKey, boolean> {
  if (!row) return { t4: false, ctp: false, art: false, uru: false, mythic: false };
  const rec = entry.recommendedCtpId;
  const ctp = rec === 'ultimate-obelisk' ? row.gear.kind === 'ctp' || row.gear.kind === 'obelisk' : row.gear.kind === 'ctp' && row.gear.ctpId === rec;
  const mythic = row.uniforms.length === 0 || row.appearance.rank === 'mythic' || row.uniforms.some((uniform) => uniform.owned === true && uniform.rank === 'mythic');
  return { t4: row.build.tier === 'T4', ctp, art: (row.build.artifactStars ?? 0) >= 3, uru: row.uru.equipped >= 20, mythic };
}

export function buildTierBoard(mode: TierListMode, tierBundle: TierListAnalysisBundle, rows: readonly AnalysisRow[]): TierBoard {
  const rowById = new Map(rows.map((row) => [row.id, row]));
  const analysis = tierBundle[mode];
  const core = analysis.entries.filter((entry) => entry.rankTone === 'meta' || entry.rankTone === 's');
  const cards = core.map((entry): CoreCard => {
    const row = rowById.get(entry.characterId);
    const checks = coreChecksFor(entry, row);
    return {
      id: entry.characterId,
      name: entry.name,
      imageUrl: entry.imageUrl,
      rank: entry.rankTone === 'meta' ? 'META' : 'S',
      tier: entry.currentTier ?? (row ? '티어 없음' : '미보유'),
      owned: Boolean(row),
      checks,
      done: Object.values(checks).every(Boolean),
    };
  }).sort((a, b) => Number(a.done) - Number(b.done) || (a.rank === b.rank ? 0 : a.rank === 'META' ? -1 : 1) || Number(b.owned) - Number(a.owned) || a.name.localeCompare(b.name, 'ko'));

  let stage = cards.filter((card) => card.owned);
  const funnel: TierBoard['funnel'] = [{ key: 'own', label: '보유', n: stage.length }];
  for (const check of coreChecks) {
    stage = stage.filter((card) => card.checks[check.key]);
    funnel.push({ key: check.key, label: check.label, icon: check.icon, n: stage.length });
  }
  const tally = (rank: CoreCard['rank']) => ({ done: cards.filter((card) => card.rank === rank && card.done).length, total: cards.filter((card) => card.rank === rank).length });
  return {
    mode,
    topLabel: topTierLabel(analysis.ranks),
    ranks: analysis.ranks.filter((rank) => rank.total > 0).map((rank) => ({
      key: rank.rankKey,
      label: rank.title.length <= 10 ? rank.title : rank.shortLabel,
      title: rank.title,
      tone: rank.tone,
      counts: [rank.t4Count, rank.t3TransCount, rank.t2t1Count, rank.unownedCount],
      total: rank.total,
    })),
    meta: tally('META'),
    s: tally('S'),
    funnel,
    cards,
  };
}

/* Overview --------------------------------------------------------------- */

export type GrowthCounts = { counts: number[]; total: number };
export type OverviewGrowth = {
  total: GrowthCounts;
  types: Array<TypeIcon & GrowthCounts>;
  pools: Array<{ group: string; items: Array<{ key: string; label: string; icon?: string } & GrowthCounts> }>;
};

function growthIndex(row: AnalysisRow | undefined) {
  if (!row) return 3;
  const tier = row.build.tier;
  return tier === 'T4' ? 0 : tier === 'T3' || tier === '초월' ? 1 : 2;
}

function catalogTag(character: CatalogCharacter, prefix: string) {
  return character.tags.find((tag) => tag.startsWith(prefix))?.slice(prefix.length) ?? '';
}

export function buildOverviewGrowth(rows: readonly AnalysisRow[], catalog: readonly CatalogCharacter[] = catalogCharacters): OverviewGrowth {
  const rowById = new Map(rows.map((row) => [row.id, row]));
  const tally = (list: readonly CatalogCharacter[]): GrowthCounts => {
    const counts = [0, 0, 0, 0];
    for (const character of list) counts[growthIndex(rowById.get(character.id))] += 1;
    return { counts, total: list.length };
  };
  const side = (character: CatalogCharacter) => rowById.get(character.id)?.side ?? character.side;
  const gender = (character: CatalogCharacter) => rowById.get(character.id)?.gender || catalogTag(character, 'Gender:');
  const species = (character: CatalogCharacter) => rowById.get(character.id)?.species || catalogTag(character, 'Species:');
  const tile = (group: 'side' | 'gender' | 'species', key: string, pick: (character: CatalogCharacter) => string) => {
    const icon = getMffAttributeIcon(key, group);
    return { key, label: icon?.label ?? key, icon: icon?.src, ...tally(catalog.filter((character) => pick(character) === key)) };
  };
  return {
    total: tally(catalog),
    types: combatTypeIcons.map((type) => ({ ...type, ...tally(catalog.filter((character) => character.type === type.type)) })),
    pools: [
      { group: '진영', items: ['Hero', 'Villain'].map((key) => tile('side', key, side)) },
      { group: '성별', items: ['Male', 'Female'].map((key) => tile('gender', key, gender)) },
      { group: '종족', items: ['Human', 'Alien', 'Mutant', 'Inhuman'].map((key) => tile('species', key, species)) },
    ],
  };
}

/* Gear ------------------------------------------------------------------- */

export type CtpRoleRow = { id: string; name: string; icon: string; counts: Record<CtpGrade, number>; total: number };
export type CtpRoleGroup = { role: CtpRole; label: string; total: number; rows: CtpRoleRow[] };

export const ctpColumns: CtpRole[][] = [['PVE', 'SEMI PVE'], ['Support', 'WASTE'], ['PVP', 'SEMI PVP']];
const ctpRoleLabels: Record<CtpRole, string> = { PVE: 'PVE', 'SEMI PVE': 'SEMI PVE', Support: 'Support', PVP: 'PVP', 'SEMI PVP': 'SEMI PVP', WASTE: '기타' };

export type GearBoard = {
  equippedCtp: number;
  equippedBrilliant: number;
  artifactOwners: number;
  artifact6: number;
  t4: number;
  uru20: number;
  type6: number;
  ctpTotal: number;
  ctpGrades: Record<CtpGrade, number>;
  ctpColumns: CtpRoleGroup[][];
  artifacts: Array<{ stars: number; label: string; n: number; thumbs: Array<{ name: string; imageUrl: string }> }>;
  uruBins: Array<{ label: string; n: number }>;
  odin: Array<{ key: string; name: string; icon?: string; n: number }>;
  normalUru: Array<{ key: string; name: string; icon: string; n: number }>;
  typeStages: Array<TypeIcon & { cells: number[]; total: number }>;
  stageSums: number[];
};

export function buildGearBoard(rows: readonly AnalysisRow[], inventory: unknown): GearBoard {
  const entries = combineCtpInventories(normalizeCtpInventory(inventory), equippedCtpCounts(rows.map((row) => ({ ctp: row.gear.kind === 'ctp' ? row.gear.raw : undefined }))));
  const ctpGrades: Record<CtpGrade, number> = { normal: 0, mighty: 0, brilliant: 0 };
  const groupFor = (role: CtpRole): CtpRoleGroup => {
    const list = ctpDefinitions.filter((definition) => definition.role === role).map((definition) => {
      const entry = entries.find((item) => item.ctpId === definition.id) ?? { normal: 0, mighty: 0, brilliant: 0 };
      const counts = { normal: entry.normal, mighty: entry.mighty, brilliant: entry.brilliant };
      return { id: definition.id, name: definition.koreanName, icon: getCtpIconSrc(definition.id), counts, total: counts.normal + counts.mighty + counts.brilliant };
    }).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'ko'));
    return { role, label: ctpRoleLabels[role], total: list.reduce((sum, item) => sum + item.total, 0), rows: list };
  };
  for (const entry of entries) {
    ctpGrades.normal += entry.normal;
    ctpGrades.mighty += entry.mighty;
    ctpGrades.brilliant += entry.brilliant;
  }

  const t4Rows = rows.filter((row) => row.build.tier === 'T4');
  const artifacts = [6, 5, 4, 3, 0].map((stars) => {
    const list = rows.filter((row) => (stars === 0 ? (row.build.artifactStars ?? 0) < 3 : row.build.artifactStars === stars) && row.character.artifact);
    return {
      stars,
      label: stars === 0 ? '미보유·3★ 미만' : `${stars}★`,
      n: list.length,
      thumbs: list.slice(0, 3).map((row) => ({ name: row.character.artifact?.name ?? row.character.name, imageUrl: row.character.artifact?.imageUrl ?? row.imageUrl })),
    };
  });
  const bins: Array<[string, number, number]> = [['0', 0, 0], ['1–5', 1, 5], ['6–10', 6, 10], ['11–15', 11, 15], ['16–19', 16, 19], ['20', 20, 20]];
  const slotCounts = new Map<string, number>();
  for (const row of t4Rows) for (const slot of row.uru.slots) if (slot && slot !== 'none') slotCounts.set(slot, (slotCounts.get(slot) ?? 0) + 1);

  const typeStages = combatTypeIcons.map((type) => {
    const list = t4Rows.filter((row) => row.type === type.type);
    const cells = Array.from({ length: 7 }, (_, stage) => list.filter((row) => (row.build.typeEnhancement ?? 0) === stage).length);
    return { ...type, cells, total: list.length };
  });

  return {
    equippedCtp: rows.filter((row) => row.gear.kind === 'ctp').length,
    equippedBrilliant: rows.filter((row) => row.gear.kind === 'ctp' && row.gear.grade === 'brilliant').length,
    artifactOwners: rows.filter((row) => (row.build.artifactStars ?? 0) > 0).length,
    artifact6: rows.filter((row) => row.build.artifactStars === 6).length,
    t4: t4Rows.length,
    uru20: t4Rows.filter((row) => row.uru.equipped >= 20).length,
    type6: t4Rows.filter((row) => row.build.typeEnhancement === 6).length,
    ctpTotal: ctpGrades.normal + ctpGrades.mighty + ctpGrades.brilliant,
    ctpGrades,
    ctpColumns: ctpColumns.map((roles) => roles.map(groupFor)),
    artifacts,
    uruBins: bins.map(([label, min, max]) => ({ label, n: t4Rows.filter((row) => row.uru.equipped >= min && row.uru.equipped <= max).length })),
    odin: odinBlessingOptions.filter((option) => option.value !== 'none').map((option) => ({ key: option.value, name: option.label, icon: option.iconSrc, n: slotCounts.get(`odin:${option.value}`) ?? 0 }))
      .filter((item) => item.n > 0).sort((a, b) => b.n - a.n),
    normalUru: normalUruOptions.map((option) => ({ key: option.value, name: option.label, icon: option.iconSrc, n: slotCounts.get(`normal:${option.value}`) ?? 0 }))
      .filter((item) => item.n > 0).sort((a, b) => b.n - a.n),
    typeStages,
    stageSums: Array.from({ length: 7 }, (_, stage) => typeStages.reduce((sum, row) => sum + row.cells[stage], 0)),
  };
}

/* Score records ---------------------------------------------------------- */

export type RecordKind = 'ABX' | 'ABL' | 'Infinity Challenge';
export const infinityRounds = allianceBattleRotation
  .filter((round) => round.conditions.some((condition) => condition.content === 'Infinity Challenge'))
  .map((round) => round.round);

export type RecordRound = {
  round: number;
  date: string;
  dayName: string;
  kind: RecordKind;
  score: number | null;
  last: number | null;
  team: string[];
  conditions: AllianceBattleIcon[];
  conditionKey: string;
};

export type RecordsBoard = {
  todayRound: number;
  cycleStart: string;
  rounds: Record<RecordKind, RecordRound[]>;
  weeks: Array<{ week: number; total: number; last: number; played: number; days: Array<{ round: number; parts: Record<RecordKind, number> }> }>;
};

function addDays(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

const weekdayNames = ['일', '월', '화', '수', '목', '금', '토'];
const weekdayOf = (date: string) => weekdayNames[new Date(`${date}T00:00:00Z`).getUTCDay()];

function recordCondition(round: number, kind: RecordKind) {
  if (kind === 'Infinity Challenge') return undefined;
  return rotationCondition(round, kind);
}

export function buildRecordsBoard(scoreRows: readonly SavedScoreRow[], today = getKstDateKey()): RecordsBoard {
  const todayRound = getAllianceBattleRoundForDate(today).round;
  const cycleStart = addDays(today, -(todayRound - 1));
  const byDate = new Map(scoreRows.map((row) => [row.date, row]));
  const read = (date: string, kind: RecordKind) => {
    const value = byDate.get(date)?.scores[kind];
    return value !== undefined && value !== null && value > 0 ? value : null;
  };
  const roundsFor = (kind: RecordKind): RecordRound[] => allianceBattleRotation
    .filter((round) => (kind === 'Infinity Challenge') === infinityRounds.includes(round.round))
    .map(({ round }) => {
      const date = addDays(cycleStart, round - 1);
      const lastDate = addDays(date, -28);
      const condition = recordCondition(round, kind);
      const team = byDate.get(date)?.combos[kind]?.length ? byDate.get(date)!.combos[kind] : byDate.get(lastDate)?.combos[kind] ?? [];
      return {
        round,
        date,
        dayName: weekdayOf(date),
        kind,
        score: read(date, kind),
        last: read(lastDate, kind),
        team,
        conditions: condition ? getRestrictionIcons(condition) : [],
        conditionKey: condition ? [...condition.restrictions].sort().join('+') : `inf-${round}`,
      };
    });
  const rounds: RecordsBoard['rounds'] = { ABX: roundsFor('ABX'), ABL: roundsFor('ABL'), 'Infinity Challenge': roundsFor('Infinity Challenge') };
  const weeks = [0, 1, 2, 3].map((week) => {
    const days = Array.from({ length: 7 }, (_, index) => {
      const round = week * 7 + index + 1;
      const date = addDays(cycleStart, round - 1);
      return { round, date, parts: { ABX: read(date, 'ABX') ?? 0, ABL: read(date, 'ABL') ?? 0, 'Infinity Challenge': read(date, 'Infinity Challenge') ?? 0 } };
    });
    const sum = (date: (day: { date: string }) => string) => days.reduce((total, day) => total + (['ABX', 'ABL', 'Infinity Challenge'] as const)
      .reduce((part, kind) => part + (read(date(day), kind) ?? 0), 0), 0);
    return {
      week: week + 1,
      total: sum((day) => day.date),
      last: sum((day) => addDays(day.date, -28)),
      played: days.filter((day) => day.round <= todayRound).length,
      days: days.map(({ round, parts }) => ({ round, parts })),
    };
  });
  return { todayRound, cycleStart, rounds, weeks };
}

export type ComboRank = {
  key: string;
  rounds: number[];
  bestRound: number | null;
  score: number | null;
  team: string[];
  conditions: AllianceBattleIcon[];
  upcoming: boolean;
};

/** Rounds that share a condition use one team, so they rank as one combo with the best score. */
export function rankCombos(rounds: readonly RecordRound[], todayRound: number): ComboRank[] {
  const byKey = new Map<string, RecordRound[]>();
  for (const round of rounds) byKey.set(round.conditionKey, [...(byKey.get(round.conditionKey) ?? []), round]);
  const combos = [...byKey.entries()].map(([key, list]): ComboRank => {
    const best = list.filter((round) => round.score !== null).sort((a, b) => b.score! - a.score!)[0];
    return {
      key,
      rounds: list.map((round) => round.round),
      bestRound: best?.round ?? null,
      score: best?.score ?? null,
      team: (best ?? list.find((round) => round.team.length))?.team ?? [],
      conditions: list[0].conditions,
      upcoming: !best && list.every((round) => round.round > todayRound),
    };
  });
  return combos.sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || a.rounds[0] - b.rounds[0]);
}

export function characterPortrait(id: string) {
  const catalog = catalogById.get(id);
  return { id, name: catalog?.name ?? id, imageUrl: catalog?.imageUrl ?? '/icon.svg', type: typeIconOf(catalog?.type ?? 'Unknown') };
}
