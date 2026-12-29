'use client';

import { catalogCharacters } from '@mff-data-hub/data';
import { useEffect, useState } from 'react';
import { subscribeScopedAccountData } from './accountStorage';
import { isMyCharacterOwned, myCharacterStorageKey, normalizeMyBuild, readStoredMyBuilds } from './myCharacterBuild';
import { parseShadowlandStore, shadowlandStorageKey } from './shadowland';
import { useAccountDocument } from './useAccountDocument';

export const useShadowland = () => useAccountDocument(shadowlandStorageKey, parseShadowlandStore);

/** Catalog ids of the player's own characters that may enter: 티어-2 or higher. Stars are not recorded, so they go unchecked. */
export function useShadowlandRoster(): ReadonlySet<string> {
  const [roster, setRoster] = useState<ReadonlySet<string>>(() => new Set());
  useEffect(() => subscribeScopedAccountData([myCharacterStorageKey], () => {
    const builds = readStoredMyBuilds();
    setRoster(new Set(catalogCharacters.filter((character) => isMyCharacterOwned(character, builds[character.id])
      && normalizeMyBuild(character, builds[character.id]).tier !== 'T1').map(({ id }) => id)));
  }), []);
  return roster;
}
