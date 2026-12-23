'use client';

import { useEffect, useState } from 'react';
import { subscribeScopedAccountData } from './accountStorage';
import type { CatalogCharacterPickerOption } from './catalogCharacterPicker';
import { isMyCharacterOwned, myCharacterStorageKey, readStoredMyBuilds } from './myCharacterBuild';

/** Keys of the picker options owned in My Characters. */
export function useOwnedPvpOptions(options: readonly CatalogCharacterPickerOption[]): ReadonlySet<string> {
  const [owned, setOwned] = useState<ReadonlySet<string>>(() => new Set());
  useEffect(() => {
    const refresh = () => {
      const builds = readStoredMyBuilds();
      setOwned(new Set(options.filter(({ catalogCharacter }) => isMyCharacterOwned(catalogCharacter, builds[catalogCharacter.id])).map(({ key }) => key)));
    };
    return subscribeScopedAccountData([myCharacterStorageKey], refresh, refresh);
  }, [options]);
  return owned;
}
