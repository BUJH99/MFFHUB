import type { CatalogCharacterPickerOption } from './catalogCharacterPicker';
import { isPvpMemberOption } from './pvpSelection';
import { resolvePvpDeckMember, type PvpDeckOverrides, type PvpDeckSlot } from './pvpDeckState';
import { normalizePvpScore } from './pvpScoreInput';
import { normalizePvpTier, type PvpTierId } from './pvpTiers';

export type TeamBattleRow = { rowKey: string; members: readonly PvpDeckSlot[] };
export const teamBattleRowKeys = Array.from({ length: 5 }, (_, index) => `Team Battle Arena-row-${index}`);
export const teamBattlePreferenceKey = 'mff-data-hub:team-battle-workspace:v1';
export type TeamBattlePreferences = {
  order: string[];
  bestOrder: string[];
  selectedTeam: string;
  strongestTeam: string;
  tier: PvpTierId;
  score: number | null;
  names: Record<string, string>;
  bestNames: Record<string, string>;
};

function normalizeOrder(value: unknown): string[] {
  const order = Array.isArray(value) ? [...new Set(value.filter((key): key is string => typeof key === 'string' && teamBattleRowKeys.includes(key)))] : [];
  return [...order, ...teamBattleRowKeys.filter((key) => !order.includes(key))];
}

function normalizeNames(value: Record<string, string> | undefined): Record<string, string> {
  const names: Record<string, string> = {};
  if (value && typeof value === 'object') {
    for (const key of teamBattleRowKeys) {
      const name = value[key];
      if (typeof name === 'string' && name.trim()) names[key] = name.trim().slice(0, 20);
    }
  }
  return names;
}

export function normalizeTeamBattlePreferences(value: unknown): TeamBattlePreferences {
  const raw = value && typeof value === 'object' ? value as Partial<TeamBattlePreferences> : {};
  return {
    order: normalizeOrder(raw.order),
    bestOrder: normalizeOrder(raw.bestOrder ?? raw.order),
    selectedTeam: teamBattleRowKeys.includes(raw.selectedTeam ?? '') ? raw.selectedTeam! : teamBattleRowKeys[0],
    strongestTeam: teamBattleRowKeys.includes(raw.strongestTeam ?? '') ? raw.strongestTeam! : teamBattleRowKeys[0],
    tier: normalizePvpTier(raw.tier),
    score: normalizePvpScore(raw.score),
    names: normalizeNames(raw.names),
    bestNames: normalizeNames(raw.bestNames ?? raw.names),
  };
}

/** Reorder stable team identities, never the persisted character slot keys. */
export function moveTeamBattleRow(order: readonly string[], sourceKey: string, targetKey: string): string[] {
  const source = order.indexOf(sourceKey);
  const target = order.indexOf(targetKey);
  if (source < 0 || target < 0 || source === target) return [...order];
  const next = [...order];
  next.splice(source, 1);
  next.splice(target, 0, sourceKey);
  return next;
}

export function getTeamBattleRows(rows: readonly TeamBattleRow[]): TeamBattleRow[] {
  return teamBattleRowKeys.map((rowKey, teamIndex) => ({
    rowKey,
    members: Array.from({ length: 3 }, (_, slotIndex) => rows.find((row) => row.rowKey === rowKey)?.members[slotIndex]
      ?? { slotKey: `Team Battle Arena:${teamIndex}:${slotIndex}`, slotIndex, member: null }),
  }));
}

export function getTeamBattleBestRows(rows: readonly TeamBattleRow[], overrides: PvpDeckOverrides): TeamBattleRow[] {
  return getTeamBattleRows(rows).map((row, teamIndex) => ({
    ...row,
    members: row.members.map((slot) => {
      const slotKey = `Team Battle Arena:best:${teamIndex}:${slot.slotIndex}`;
      return { ...slot, slotKey, member: resolvePvpDeckMember(overrides, slotKey, slot.member) };
    }),
  }));
}

/** Snapshot the shared legacy lineup before the first save or reset can change it. */
export function snapshotTeamBattleBest(rows: readonly TeamBattleRow[], overrides: PvpDeckOverrides): PvpDeckOverrides {
  const slots = getTeamBattleBestRows(rows, overrides).flatMap((row) => row.members);
  return { ...overrides, ...Object.fromEntries(slots.map(({ slotKey, member }) => [slotKey, member])) };
}

export function isTeamBattleOptionUsed(option: CatalogCharacterPickerOption, slots: readonly PvpDeckSlot[], currentSlotKey: string): boolean {
  return slots.some((slot) => slot.slotKey !== currentSlotKey && isPvpMemberOption(slot.member, option));
}
