import type { CatalogCharacterPickerOption } from './catalogCharacterPicker';
import type { PvpDeckMember, PvpDeckSlot } from './pvpDeckState';
import { findPvpMemberOption } from './pvpSelection';

/** Team Battle Arena: every hero has a cost and one team may spend 100. The game publishes no cost list,
    so the account enters the number its own formation screen shows; it is kept per hero, not per uniform. */
export const teamBattleCostLimit = 100;
export type TeamBattleCosts = Record<string, number>;
export type TeamBattleCostSum = { total: number; /** Members whose cost is not entered yet. */ missing: number; over: boolean };
export type TeamBattleCostOf = (member: PvpDeckMember | null) => number | undefined;

export function normalizeTeamBattleCosts(value: unknown): TeamBattleCosts {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).flatMap(([id, cost]) => {
    const number = Math.trunc(Number(cost));
    return number > 0 ? [[id, Math.min(teamBattleCostLimit, number)]] : [];
  }));
}

export const teamBattleCostKey = (member: PvpDeckMember, options: readonly CatalogCharacterPickerOption[]) =>
  findPvpMemberOption(options, member)?.catalogCharacter.id ?? member.catalogId ?? member.id;

/** Text that is not a positive number clears the entry. */
export const setTeamBattleCost = (costs: TeamBattleCosts, id: string, text: string): TeamBattleCosts =>
  normalizeTeamBattleCosts({ ...costs, [id]: text.replace(/\D/g, '') });

export function sumTeamBattleCost(members: readonly (PvpDeckMember | null)[], costOf: TeamBattleCostOf): TeamBattleCostSum {
  const costs = members.filter(Boolean).map(costOf);
  const total = costs.reduce<number>((sum, cost) => sum + (cost ?? 0), 0);
  return { total, missing: costs.filter((cost) => cost === undefined).length, over: total > teamBattleCostLimit };
}

/** `75/100`, or `50+/100` while a cost is still missing. */
export const formatTeamBattleCost = ({ total, missing }: TeamBattleCostSum) => `${total}${missing ? '+' : ''}/${teamBattleCostLimit}`;

/** The first team a change pushes over the limit. A team that was already over may still get cheaper. */
export function findTeamBattleCostOverflow<T extends { slots: readonly PvpDeckSlot[] }>(teams: readonly T[], before: Readonly<Record<string, PvpDeckMember | null>>, changes: Readonly<Record<string, PvpDeckMember | null>>, costOf: TeamBattleCostOf) {
  for (const team of teams) {
    const membersIn = (state: Readonly<Record<string, PvpDeckMember | null>>) => team.slots.map(({ slotKey, member }) => slotKey in state ? state[slotKey] : member);
    const next = sumTeamBattleCost(membersIn({ ...before, ...changes }), costOf);
    if (next.over && next.total > sumTeamBattleCost(membersIn(before), costOf).total) return { team, sum: next };
  }
  return undefined;
}
