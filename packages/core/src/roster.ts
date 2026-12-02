import type { Character, UserCharacter } from '@mff-data-hub/types';

export type RosterLookup = ReadonlyMap<string, UserCharacter>;

export const createRosterLookup = (roster: UserCharacter[]): RosterLookup => new Map(roster.map((item) => [item.characterId, item]));

function resolveRosterLookup(rosterOrLookup: UserCharacter[] | RosterLookup) {
  return Array.isArray(rosterOrLookup) ? createRosterLookup(rosterOrLookup) : rosterOrLookup;
}

export function getRosterItem(character: Character, rosterOrLookup: UserCharacter[] | RosterLookup) {
  return resolveRosterLookup(rosterOrLookup).get(character.id);
}

export function getCurrentUniform(character: Character, rosterOrLookup: UserCharacter[] | RosterLookup) {
  const item = getRosterItem(character, rosterOrLookup);
  return character.uniforms.find((uniform) => uniform.id === item?.uniformId) ?? character.uniforms[0];
}

export function rosterCoverage(characters: Character[], roster: UserCharacter[]) {
  let owned = 0;
  let t4 = 0;
  let insight = 0;
  let mythicUniform = 0;

  for (const item of roster) {
    if (item.ctp === 'Insight') insight += 1;
    if (!item.owned) continue;
    owned += 1;
    if (String(item.tier).includes('T4')) t4 += 1;
    if (item.uniformRank === 'Mythic') mythicUniform += 1;
  }

  return { owned, total: characters.length, t4, insight, mythicUniform, coverage: characters.length ? Math.round((owned / characters.length) * 100) : 0 };
}
