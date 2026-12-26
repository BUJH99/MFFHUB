import type { PvpDeckMember, PvpDeckSlot } from './pvpDeckState';
import type { PvpRestrictionCharacter } from './pvpRestrictions';
import { isRecord } from './valueGuards';

export const zombieSurvivalStorageKey = 'mff-data-hub:zombie-survival:v1';

/** Zombie Enhancement in percent; defense and HP always grow together. Read from the in-game stage screens. */
export const zombieStages = ([
  [0, 0], [200, 120], [400, 480], [600, 1080], [800, 1920], [1000, 3000], [1200, 4400], [1600, 6190], [1800, 8360], [1980, 10940],
] as const).map(([attack, defense], index) => ({ stage: index + 1, attack, defense, hp: defense }));
export const zombieLastStage = zombieStages.length;
export const formatZombieBoost = (value: number) => `+${value.toLocaleString('ko-KR')}%`;

/** Two heroes fight, three replace the fallen. */
export const zombieSlotNames = ['출전 1', '출전 2', '예비 1', '예비 2', '예비 3'] as const;
export const zombieStarters = 2;
export const zombieSkills = [1, 2, 3, 4, 5, 6, 7] as const;

/** What one weekly attack changes. A ban or hazard applies from its stage upward. */
export type ZombieConditions = {
  lockedSkills: number[];
  bans: PvpRestrictionCharacter[];
  bansFrom: number;
  /** Empty when the week has none. */
  hazard: string;
  hazardFrom: number;
};
export type ZombieWeekRecord = { conditions?: ZombieConditions; /** Highest stage survived this week; 0 before the first. */ cleared: number };
export type ZombieTeam = (PvpDeckMember | null)[];
export type ZombieSurvivalStore = { teams: Record<number, ZombieTeam>; weeks: Record<string, ZombieWeekRecord> };

export const zombieBombHazard = '폭탄';
export const noZombieConditions: ZombieConditions = { lockedSkills: [], bans: [], bansFrom: 1, hazard: '', hazardFrom: 1 };
/** Weeks whose in-game conditions are known; a player's own entry wins. */
const knownWeeks: Record<string, ZombieConditions> = {
  '2026-12-27': { ...noZombieConditions, lockedSkills: [4], hazard: zombieBombHazard, hazardFrom: 6 },
};
const keptWeeks = 12;

const hour = 3_600_000;
const kstOffset = 9 * hour;
const week = 7 * 24 * hour;

/** A new attack starts every Sunday 00:00 KST, when the game counts the ranking. */
export function zombieWeekAt(now: number) {
  const kst = new Date(now + kstOffset);
  const start = Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate() - kst.getUTCDay());
  const dayKey = (time: number) => new Date(time).toISOString().slice(0, 10);
  return { key: dayKey(start), previousKey: dayKey(start - week), endsAt: start + week - kstOffset };
}

export function formatZombieRemaining(milliseconds: number) {
  const minutes = Math.max(0, Math.floor(milliseconds / 60_000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor(minutes / 60) % 24;
  return days ? `${days}일 ${hours}시간` : hours ? `${hours}시간 ${minutes % 60}분` : `${minutes}분`;
}

export const emptyZombieStore = (): ZombieSurvivalStore => ({ teams: {}, weeks: {} });

const isStage = (value: number) => Number.isInteger(value) && value >= 1 && value <= zombieLastStage;
const stageOr = (value: unknown, fallback: number) => typeof value === 'number' && isStage(value) ? value : fallback;
const text = (value: unknown) => typeof value === 'string' && value.trim() ? value : undefined;

function normalizeMember(value: unknown): PvpDeckMember | null {
  if (!isRecord(value)) return null;
  const id = text(value.id);
  const name = text(value.name);
  const portraitUrl = text(value.portraitUrl);
  if (!id || !name || !portraitUrl) return null;
  const catalogId = text(value.catalogId);
  const uniformName = text(value.uniformName);
  const uniformImageUrl = text(value.uniformImageUrl);
  return { id, name, portraitUrl, ...(catalogId ? { catalogId } : {}), ...(uniformName ? { uniformName } : {}), ...(uniformImageUrl ? { uniformImageUrl } : {}) };
}

function normalizeConditions(value: unknown): ZombieConditions | undefined {
  if (!isRecord(value)) return undefined;
  return {
    lockedSkills: Array.isArray(value.lockedSkills) ? zombieSkills.filter((skill) => (value.lockedSkills as unknown[]).includes(skill)) : [],
    bans: Array.isArray(value.bans) ? value.bans.filter((ban): ban is PvpRestrictionCharacter => isRecord(ban) && Boolean(text(ban.id) && text(ban.name))) : [],
    bansFrom: stageOr(value.bansFrom, 1),
    hazard: text(value.hazard)?.trim().slice(0, 20) ?? '',
    hazardFrom: stageOr(value.hazardFrom, 1),
  };
}

const stageEntries = <T>(value: unknown, read: (entry: unknown) => T | null): Record<number, T> => isRecord(value)
  ? Object.fromEntries(Object.entries(value).flatMap(([stage, entry]) => {
    const item = isStage(Number(stage)) ? read(entry) : null;
    return item === null ? [] : [[Number(stage), item]];
  })) : {};

export function normalizeZombieStore(value: unknown): ZombieSurvivalStore {
  if (!isRecord(value)) return emptyZombieStore();
  const teams = stageEntries(value.teams, (entry) => {
    const team = Array.isArray(entry) ? zombieSlotNames.map((_, index) => normalizeMember(entry[index])) : [];
    return team.some(Boolean) ? team : null;
  });
  const weeks = isRecord(value.weeks) ? Object.fromEntries(Object.entries(value.weeks)
    .filter(([key, entry]) => /^\d{4}-\d{2}-\d{2}$/.test(key) && isRecord(entry))
    .sort(([a], [b]) => b.localeCompare(a)).slice(0, keptWeeks)
    .map(([key, entry]) => {
      const { conditions, cleared } = entry as Record<string, unknown>;
      const own = normalizeConditions(conditions);
      return [key, { ...(own ? { conditions: own } : {}), cleared: stageOr(cleared, 0) }];
    })) : {};
  return { teams, weeks };
}

export function parseZombieStore(raw: string | null): ZombieSurvivalStore {
  try { return normalizeZombieStore(JSON.parse(raw ?? 'null')); }
  catch { return emptyZombieStore(); }
}

/** The player's entry, else the known one; undefined means nobody has filled the week in. */
export const zombieConditionsOf = (store: ZombieSurvivalStore, weekKey: string): ZombieConditions | undefined => store.weeks[weekKey]?.conditions ?? knownWeeks[weekKey];

/** Only what the stage actually faces. */
export function zombieStageConditions(conditions: ZombieConditions, stage: number) {
  const bans = stage >= conditions.bansFrom ? conditions.bans : [];
  return {
    lockedSkills: conditions.lockedSkills, bans, hazard: stage >= conditions.hazardFrom ? conditions.hazard : '',
    restrictedIds: new Set(bans.flatMap((ban) => ban.catalogId ? [ban.id, ban.catalogId] : [ban.id])) as ReadonlySet<string>,
  };
}

export function setZombieConditions(store: ZombieSurvivalStore, weekKey: string, patch: Partial<ZombieConditions>): ZombieSurvivalStore {
  const conditions = { ...(zombieConditionsOf(store, weekKey) ?? noZombieConditions), ...patch };
  return { ...store, weeks: { ...store.weeks, [weekKey]: { cleared: store.weeks[weekKey]?.cleared ?? 0, conditions } } };
}

export const setZombieCleared = (store: ZombieSurvivalStore, weekKey: string, cleared: number): ZombieSurvivalStore =>
  ({ ...store, weeks: { ...store.weeks, [weekKey]: { ...store.weeks[weekKey], cleared } } });

/** An empty team is dropped, so a stage either has members or is absent. */
export function setZombieTeam(store: ZombieSurvivalStore, stage: number, team: ZombieTeam | undefined): ZombieSurvivalStore {
  const teams = { ...store.teams };
  if (team?.some(Boolean)) teams[stage] = team;
  else delete teams[stage];
  return { ...store, teams };
}

const slotKey = (stage: number, index: number) => `zombie:${stage}:${index}`;
export const zombieTeamSlots = (store: ZombieSurvivalStore, stage: number): PvpDeckSlot[] =>
  zombieSlotNames.map((_, slotIndex) => ({ slotKey: slotKey(stage, slotIndex), slotIndex, member: store.teams[stage]?.[slotIndex] ?? null }));
export const applyZombieSlots = (store: ZombieSurvivalStore, stage: number, changes: Record<string, PvpDeckMember | null>) =>
  setZombieTeam(store, stage, zombieTeamSlots(store, stage).map((slot) => slot.slotKey in changes ? changes[slot.slotKey] : slot.member));

/** Stage whose team is the likeliest starting point: the closest one below, else the closest above. */
export function nearestZombieTeam(store: ZombieSurvivalStore, stage: number): number | undefined {
  const filled = Object.keys(store.teams).map(Number).filter((other) => other !== stage);
  const below = filled.filter((other) => other < stage);
  return below.length ? Math.max(...below) : filled.length ? Math.min(...filled) : undefined;
}
