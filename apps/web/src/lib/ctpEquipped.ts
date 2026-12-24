import { catalogCharacters } from '@mff-data-hub/data';
import { equippedCtpCounts, type CtpInventoryEntry } from './ctpInventory';
import { isMyCharacterOwned, normalizeMyBuild, readStoredMyBuilds, type StoredMyCharacterBuild } from './myCharacterBuild';

/** CTPs worn by owned characters, resolved exactly as the My Characters page shows them. Obelisks are not CTPs. */
export function countEquippedCtps(stored: Record<string, StoredMyCharacterBuild>): CtpInventoryEntry[] {
  return equippedCtpCounts(catalogCharacters.filter((character) => isMyCharacterOwned(character, stored[character.id]))
    .map((character) => normalizeMyBuild(character, stored[character.id])));
}

export const readEquippedCtps = () => countEquippedCtps(readStoredMyBuilds());
