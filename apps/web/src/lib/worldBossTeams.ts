
import { isRecord } from "./valueGuards";
export const WORLD_BOSS_TEAM_SIZE = 3;

export type WorldBossStagePick = {
  id: string;
  characterId: string;
  characterName: string;
  characterImageUrl: string;
  uniformName: string;
  uniformImageUrl?: string;
};

export type WorldBossStageTeam = {
  id: string;
  members: WorldBossStagePick[];
  migratedFromLegacy?: boolean;
};

export type WorldBossStageTeamStore = Record<string, WorldBossStageTeam[]>;

function readRequiredString(value: unknown) {
  return typeof value === 'string' && value.trim() ? value : undefined;
}

function normalizeStagePick(value: unknown): WorldBossStagePick | undefined {
  if (!isRecord(value)) return undefined;

  const id = readRequiredString(value.id);
  const characterId = readRequiredString(value.characterId);
  const characterName = readRequiredString(value.characterName);
  const characterImageUrl = readRequiredString(value.characterImageUrl);
  const uniformName = readRequiredString(value.uniformName);
  const uniformImageUrl = readRequiredString(value.uniformImageUrl);

  if (!id || !characterId || !characterName || !characterImageUrl || !uniformName) return undefined;

  return {
    id,
    characterId,
    characterName,
    characterImageUrl,
    uniformName,
    ...(uniformImageUrl ? { uniformImageUrl } : {}),
  };
}

function normalizeTeam(value: unknown): WorldBossStageTeam | undefined {
  if (!isRecord(value) || !Array.isArray(value.members)) return undefined;

  const id = readRequiredString(value.id);
  const members = value.members
    .map(normalizeStagePick)
    .filter((member): member is WorldBossStagePick => Boolean(member))
    .slice(0, WORLD_BOSS_TEAM_SIZE);

  if (!id || members.length === 0) return undefined;

  return {
    id,
    members,
    ...(value.migratedFromLegacy === true ? { migratedFromLegacy: true } : {}),
  };
}

export function normalizeWorldBossStageTeamStore(value: unknown): WorldBossStageTeamStore {
  if (!isRecord(value)) return {};

  return Object.fromEntries(
    Object.entries(value).flatMap(([stageKey, teams]) => {
      if (!Array.isArray(teams)) return [];
      const normalizedTeams = teams
        .map(normalizeTeam)
        .filter((team): team is WorldBossStageTeam => Boolean(team));
      return normalizedTeams.length ? [[stageKey, normalizedTeams]] : [];
    }),
  );
}

export function migrateLegacyWorldBossStagePicks(value: unknown): WorldBossStageTeamStore {
  if (!isRecord(value)) return {};

  return Object.fromEntries(
    Object.entries(value).flatMap(([stageKey, picks]) => {
      if (!Array.isArray(picks)) return [];
      const normalizedPicks = picks
        .map(normalizeStagePick)
        .filter((pick): pick is WorldBossStagePick => Boolean(pick));
      if (!normalizedPicks.length) return [];

      const teams: WorldBossStageTeam[] = [];
      for (let index = 0; index < normalizedPicks.length; index += WORLD_BOSS_TEAM_SIZE) {
        const members = normalizedPicks.slice(index, index + WORLD_BOSS_TEAM_SIZE);
        teams.push({
          id: `legacy:${stageKey}:${Math.floor(index / WORLD_BOSS_TEAM_SIZE) + 1}`,
          members,
          migratedFromLegacy: true,
        });
      }

      return [[stageKey, teams]];
    }),
  );
}

export function hasWorldBossStageTeams(store: WorldBossStageTeamStore) {
  return Object.values(store).some((teams) => teams.length > 0);
}

export function createWorldBossStageTeam(id: string, members: WorldBossStagePick[]): WorldBossStageTeam {
  if (members.length !== WORLD_BOSS_TEAM_SIZE) {
    throw new Error(`World Boss teams require exactly ${WORLD_BOSS_TEAM_SIZE} characters.`);
  }

  if (new Set(members.map((member) => member.characterId)).size !== WORLD_BOSS_TEAM_SIZE) {
    throw new Error('World Boss teams cannot contain the same character more than once.');
  }

  return { id, members: [...members] };
}

export function replaceWorldBossStageTeamMember(
  store: WorldBossStageTeamStore,
  stageKey: string,
  teamId: string,
  slot: number,
  expected: WorldBossStagePick | undefined,
  replacement: Omit<WorldBossStagePick, 'id'>,
): WorldBossStageTeamStore {
  const teams = store[stageKey];
  const team = teams?.find((entry) => entry.id === teamId);
  const member = team?.members[slot];
  if (!team || slot < 0 || slot >= WORLD_BOSS_TEAM_SIZE || slot > team.members.length
    || member?.id !== expected?.id || member?.characterId !== expected?.characterId
    || member?.uniformName !== expected?.uniformName || member?.uniformImageUrl !== expected?.uniformImageUrl
    || team.members.some((entry, index) => index !== slot && entry.characterId === replacement.characterId)) return store;
  const members = [...team.members];
  members[slot] = { id: member?.id ?? `${team.id}:slot:${slot + 1}`, ...replacement };

  return {
    ...store,
    [stageKey]: teams.map((entry) => entry === team ? {
      ...team,
      members,
    } : entry),
  };
}

const samePick = (a: WorldBossStagePick | undefined, b: WorldBossStagePick | undefined) =>
  a?.id === b?.id && a?.characterId === b?.characterId && a?.uniformName === b?.uniformName && a?.uniformImageUrl === b?.uniformImageUrl;

/** Save a whole edited team (order = slot, slot 1 leads). Ignores a stale edit whose team changed meanwhile. */
export function updateWorldBossStageTeamMembers(
  store: WorldBossStageTeamStore,
  stageKey: string,
  teamId: string,
  expected: readonly WorldBossStagePick[],
  members: readonly WorldBossStagePick[],
): WorldBossStageTeamStore {
  const teams = store[stageKey];
  const team = teams?.find((entry) => entry.id === teamId);
  if (!team || team.members.length !== expected.length || team.members.some((member, index) => !samePick(member, expected[index]))) return store;
  if (!members.length || members.length > WORLD_BOSS_TEAM_SIZE
    || new Set(members.map((member) => member.characterId)).size !== members.length) return store;
  return {
    ...store,
    [stageKey]: teams.map((entry) => entry === team ? { ...team, members: [...members] } : entry),
  };
}

/** Trade two saved teams of one stage; the first team is the one the board shows. */
export function swapWorldBossStageTeams(store: WorldBossStageTeamStore, stageKey: string, fromId: string, toId: string): WorldBossStageTeamStore {
  const teams = store[stageKey] ?? [];
  const from = teams.findIndex((team) => team.id === fromId);
  const to = teams.findIndex((team) => team.id === toId);
  if (from < 0 || to < 0 || from === to) return store;
  const next = [...teams];
  [next[from], next[to]] = [next[to], next[from]];
  return { ...store, [stageKey]: next };
}

/** Put a just-deleted team back where it was; does nothing when it is already there. */
export function restoreWorldBossStageTeam(store: WorldBossStageTeamStore, stageKey: string, team: WorldBossStageTeam, index: number): WorldBossStageTeamStore {
  const teams = store[stageKey] ?? [];
  if (teams.some((entry) => entry.id === team.id)) return store;
  return { ...store, [stageKey]: [...teams.slice(0, index), team, ...teams.slice(index)] };
}
