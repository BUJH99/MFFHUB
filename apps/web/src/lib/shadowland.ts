import {
  getShadowlandCondition, shadowland, type ShadowlandEffect, type ShadowlandModeId,
} from '@mff-data-hub/data/shadowland';
import type { AttributeFilterKey } from './mffAttributeIcons';
import { isRecord } from './valueGuards';

export const shadowlandStorageKey = 'mff-data-hub:shadowland:v1';

const { heroesPerFloor, randomFromFloor, resetUtc } = shadowland.rules;
export const shadowlandTeamSize = heroesPerFloor;
/** Floors below this have a fixed lineup and clear themselves; from here on a random one of their stages is drawn. */
export const shadowlandRandomFloor = randomFromFloor;
const lastFixedFloor = randomFromFloor - 1;
const maxFloor = 9999;
const keptSeasons = 4;

export const shadowlandModes = shadowland.modes;
const modeNames = new Map(shadowlandModes.map((mode) => [mode.id, mode.name]));
export const shadowlandModeName = (mode: ShadowlandModeId) => modeNames.get(mode) ?? mode;

// ---------------------------------------------------------------- stages

/** A boss in one mode (and its reflecting version) is one stage, whichever floors it belongs to. */
export type ShadowlandStageInfo = {
  key: string;
  mode: ShadowlandModeId;
  /** Absent on the 기타 stage, which stands for the stages nobody has listed yet. */
  boss?: { characterId: string; portraitId: string };
  /** False when the stage's rules are unread; an empty `effects` alone means it has none. */
  known: boolean;
  effects: readonly ShadowlandEffect[];
};

const stages = new Map<string, ShadowlandStageInfo>();
const stageKeysByFloor = shadowland.floors.map((entry) => entry.stages.map((stage) => {
  const key = `${entry.mode}:${stage.characterId}${stage.reflect ? ':reflect' : ''}`;
  if (!stages.has(key)) {
    const condition = getShadowlandCondition(stage, entry.mode);
    stages.set(key, { key, mode: entry.mode, boss: { characterId: stage.characterId, portraitId: stage.portraitId }, known: Boolean(condition), effects: condition?.effects ?? [] });
  }
  return key;
}));
shadowland.floors.forEach((entry, index) => {
  if (entry.complete) return;
  const key = `${entry.mode}:?`;
  stages.set(key, { key, mode: entry.mode, known: false, effects: [] });
  stageKeysByFloor[index].push(key);
});
/** 기타 comes last in every mode. */
const stageList = [...stages.values()].sort((a, b) => Number(!a.boss) - Number(!b.boss));

export const shadowlandStage = (key?: string) => key === undefined ? undefined : stages.get(key);
export const isFixedShadowlandFloor = (floor: number) => floor < randomFromFloor;
export const shadowlandModeStages = (mode: ShadowlandModeId) => stageList.filter((stage) => stage.mode === mode);
export const shadowlandFloorStages = (floor: number) => (stageKeysByFloor[floor - 1] ?? []).map((key) => stages.get(key)!);

// ---------------------------------------------------------------- season

/** `teams` holds one team, or two in 엔트리. */
export type ShadowlandEntry = { stage?: string; teams: string[][] };
export type ShadowlandSeason = { /** Highest cleared floor; floors 1–35 count from the start. */ cleared: number; floors: Record<number, ShadowlandEntry> };
export type ShadowlandStore = { /** Best floor the player typed in, 0 when never. */ best: number; seasons: Record<string, ShadowlandSeason> };

export const emptyShadowlandSeason = (): ShadowlandSeason => ({ cleared: lastFixedFloor, floors: {} });
export const emptyShadowlandStore = (): ShadowlandStore => ({ best: 0, seasons: {} });

const day = 24 * 3_600_000;
/** Heroes come back every Friday 10:00 KST. */
export function shadowlandSeasonAt(now: number) {
  const shifted = new Date(now - resetUtc.hour * 3_600_000);
  const start = Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate() - (shifted.getUTCDay() - resetUtc.weekday + 7) % 7);
  return { key: new Date(start).toISOString().slice(0, 10), endsAt: start + 7 * day + resetUtc.hour * 3_600_000 };
}

export const currentShadowlandFloor = (season: ShadowlandSeason) => season.cleared + 1;

export function shadowlandFloorMode(floor: number, entry: ShadowlandEntry): ShadowlandModeId | undefined {
  return isFixedShadowlandFloor(floor) ? shadowland.floors[floor - 1]?.mode : shadowlandStage(entry.stage)?.mode;
}

/** Fits the teams to the mode: 엔트리 has two, any other mode one. */
function fitTeams(teams: string[][], mode?: ShadowlandModeId) {
  return mode === 'entry'
    ? [0, 1].map((index) => (teams[index] ?? []).slice(0, heroesPerFloor))
    : [teams.flat().slice(0, heroesPerFloor)];
}

/** A floor with a single possible stage is already picked. */
export function shadowlandEntry(season: ShadowlandSeason, floor: number): ShadowlandEntry {
  const saved = season.floors[floor];
  const options = isFixedShadowlandFloor(floor) ? shadowlandFloorStages(floor) : [];
  const entry = { stage: saved?.stage ?? (options.length === 1 ? options[0].key : undefined), teams: saved?.teams ?? [] };
  return { ...entry, teams: fitTeams(entry.teams, shadowlandFloorMode(floor, entry)) };
}

export const shadowlandEntryHeroes = (entry: ShadowlandEntry) => entry.teams.flat();
export const isShadowlandEntryFull = (entry: ShadowlandEntry) => entry.teams.every((team) => team.length >= heroesPerFloor);

/** Hero id → the floor that used it. Every hero enters once a season. */
export function usedShadowlandHeroes(season: ShadowlandSeason): ReadonlyMap<string, number> {
  return new Map(Object.entries(season.floors).flatMap(([floor, entry]) => shadowlandEntryHeroes(entry).map((id) => [id, Number(floor)] as const)));
}

function withEntry(season: ShadowlandSeason, floor: number, entry: ShadowlandEntry): ShadowlandSeason {
  const floors = { ...season.floors };
  if (entry.stage || shadowlandEntryHeroes(entry).length) floors[floor] = entry;
  else delete floors[floor];
  return { ...season, floors };
}

export function pickShadowlandStage(season: ShadowlandSeason, floor: number, stage: string): ShadowlandSeason {
  const entry = { ...shadowlandEntry(season, floor), stage };
  return withEntry(season, floor, { stage, teams: fitTeams(entry.teams, shadowlandFloorMode(floor, entry)) });
}

/** The asked team, or the other one once it is full. */
export function openShadowlandTeam(entry: ShadowlandEntry, wanted: number) {
  const open = entry.teams.map((team) => team.length < heroesPerFloor);
  return open[wanted] ? wanted : Math.max(0, open.indexOf(true));
}

/** Takes the hero out when it is on this floor; a hero spent on another floor or a full team changes nothing. */
export function toggleShadowlandHero(season: ShadowlandSeason, floor: number, id: string, wantedTeam = 0): ShadowlandSeason {
  const entry = shadowlandEntry(season, floor);
  const used = usedShadowlandHeroes(season).get(id);
  if (used === floor) return withEntry(season, floor, { ...entry, teams: entry.teams.map((team) => team.filter((hero) => hero !== id)) });
  if (used !== undefined || isShadowlandEntryFull(entry)) return season;
  const target = openShadowlandTeam(entry, wantedTeam);
  return withEntry(season, floor, { ...entry, teams: entry.teams.map((team, index) => index === target ? [...team, id] : team) });
}

export function emptyShadowlandTeams(season: ShadowlandSeason, floor: number): ShadowlandSeason {
  const entry = shadowlandEntry(season, floor);
  return withEntry(season, floor, { ...entry, teams: entry.teams.map(() => []) });
}

/** The current floor counts as cleared once its stage and at least one hero are written. */
export function canClearShadowlandFloor(season: ShadowlandSeason) {
  const entry = shadowlandEntry(season, currentShadowlandFloor(season));
  return Boolean(entry.stage) && shadowlandEntryHeroes(entry).length > 0;
}
export const clearShadowlandFloor = (season: ShadowlandSeason): ShadowlandSeason =>
  canClearShadowlandFloor(season) ? { ...season, cleared: currentShadowlandFloor(season) } : season;

/** The last cleared floor becomes the one in progress again; what was written past it goes away. */
export function reopenShadowlandFloor(season: ShadowlandSeason): ShadowlandSeason {
  if (season.cleared <= lastFixedFloor) return season;
  return { cleared: season.cleared - 1, floors: Object.fromEntries(Object.entries(season.floors).filter(([floor]) => Number(floor) <= season.cleared)) };
}

export const shadowlandSeason = (store: ShadowlandStore, key: string) => store.seasons[key] ?? emptyShadowlandSeason();
export const setShadowlandSeason = (store: ShadowlandStore, key: string, season: ShadowlandSeason): ShadowlandStore =>
  ({ ...store, seasons: { ...store.seasons, [key]: season } });

/** Highest floor written this season, 0 when the season is untouched. */
export function reachedShadowlandFloor(season: ShadowlandSeason) {
  if (season.cleared > lastFixedFloor) return season.cleared;
  return Math.max(0, ...Object.entries(season.floors).filter(([floor, entry]) => Number(floor) <= lastFixedFloor && shadowlandEntryHeroes(entry).length).map(([floor]) => Number(floor)));
}

/** First-clear rewards are paid once per floor, so every floor up to here is claimed. */
export function bestShadowlandFloor(store: ShadowlandStore) {
  return Math.max(store.best, ...Object.values(store.seasons).map(({ cleared }) => cleared > lastFixedFloor ? cleared : 0));
}

// ---------------------------------------------------------------- saved value

const isFloor = (value: unknown, from = 1): value is number => Number.isInteger(value) && (value as number) >= from && (value as number) <= maxFloor;

function normalizeSeason(value: unknown): ShadowlandSeason {
  if (!isRecord(value)) return emptyShadowlandSeason();
  const cleared = isFloor(value.cleared, lastFixedFloor) ? value.cleared : lastFixedFloor;
  const taken = new Set<string>();
  const floors: ShadowlandSeason['floors'] = {};
  for (const [key, entry] of isRecord(value.floors) ? Object.entries(value.floors) : []) {
    const floor = Number(key);
    if (!isFloor(floor) || floor > cleared + 1 || !isRecord(entry)) continue;
    const stage = shadowlandStage(typeof entry.stage === 'string' ? entry.stage : undefined);
    const fits = stage && (!isFixedShadowlandFloor(floor) || shadowlandFloorStages(floor).includes(stage));
    const teams = (Array.isArray(entry.teams) ? entry.teams : []).map((team) => (Array.isArray(team) ? team : []).filter((id): id is string => {
      if (typeof id !== 'string' || !id || taken.has(id)) return false;
      taken.add(id);
      return true;
    }));
    const next: ShadowlandEntry = { ...(fits ? { stage: stage.key } : {}), teams };
    next.teams = fitTeams(teams, shadowlandFloorMode(floor, next));
    if (next.stage || shadowlandEntryHeroes(next).length) floors[floor] = next;
  }
  return { cleared, floors };
}

export function normalizeShadowlandStore(value: unknown): ShadowlandStore {
  if (!isRecord(value)) return emptyShadowlandStore();
  const seasons = (isRecord(value.seasons) ? Object.entries(value.seasons) : []).filter(([key]) => /^\d{4}-\d{2}-\d{2}$/.test(key))
    .sort(([a], [b]) => b.localeCompare(a)).map(([key, season]) => [key, normalizeSeason(season)] as const);
  const store = { best: isFloor(value.best) ? value.best : 0, seasons: Object.fromEntries(seasons) };
  // A dropped season still counts toward the best record.
  return { best: seasons.length > keptSeasons ? bestShadowlandFloor(store) : store.best, seasons: Object.fromEntries(seasons.slice(0, keptSeasons)) };
}

export function parseShadowlandStore(raw: string | null): ShadowlandStore {
  try { return normalizeShadowlandStore(JSON.parse(raw ?? 'null')); }
  catch { return emptyShadowlandStore(); }
}

// ---------------------------------------------------------------- conditions

const traitNames: Record<string, string> = {
  Hero: '영웅', Villain: '슈퍼 빌런', Female: '여성', Mutant: '뮤턴트', Flame: '화염', Speed: '스피드', Blast: '블래스트', Combat: '컴뱃', Universal: '유니버셜', Poison: '독', Energy: '에너지',
};
export const shadowlandTraitName = (effect: ShadowlandEffect) => effect.trait ? `${traitNames[effect.trait] ?? effect.trait}${effect.except ? ' 외' : ''}` : '';

export function shadowlandEffectLabel(effect: ShadowlandEffect) {
  const trait = shadowlandTraitName(effect);
  if (effect.effect === 'advantage') return `${trait} 유리`;
  if (effect.effect === 'reflect') return `적 · ${trait ? `${trait} ` : ''}피해 반사`;
  if (effect.effect === 'dodge') return effect.when === 'jar' ? '항아리 파괴 → 적 회피 감소' : '적 회피율 높음';
  return effect.when === 'dodge' ? '적 회피 → 피해 면역' : `${trait} 속성 공격 무효`;
}

export const shadowlandAdvantages = (stage?: ShadowlandStageInfo) => (stage?.effects ?? []).filter((effect) => effect.effect === 'advantage');

type HeroAttributes = Record<AttributeFilterKey, ReadonlySet<string>>;
/** A trait counts when any uniform has it, as in the character DB; "all but X" also takes a hero whose other uniform is not X. */
export function heroHasShadowlandAdvantage(attributes: HeroAttributes, effects: readonly ShadowlandEffect[]) {
  return effects.every(({ trait = '', except }) => {
    const groups = Object.values(attributes).filter((values) => values.has(trait.toLowerCase()));
    return except ? groups.every((values) => values.size > 1) : groups.length > 0;
  });
}
