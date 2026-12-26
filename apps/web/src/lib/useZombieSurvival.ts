'use client';

import { useCallback, useEffect, useState } from 'react';
import { accountStorage, subscribeScopedAccountData } from './accountStorage';
import { emptyZombieStore, parseZombieStore, zombieSurvivalStorageKey, type ZombieSurvivalStore } from './zombieSurvival';

export function useZombieSurvival() {
  const [store, setStore] = useState(emptyZombieStore);
  const [ready, setReady] = useState(false);

  useEffect(() => subscribeScopedAccountData([zombieSurvivalStorageKey], () => {
    try { setStore(parseZombieStore(accountStorage.getItem(zombieSurvivalStorageKey))); }
    catch { setStore(emptyZombieStore()); }
    setReady(true);
  }), []);

  /** Applies to the latest saved value, so an edit from another tab stays. False when nothing was saved. */
  const update = useCallback((change: (current: ZombieSurvivalStore) => ZombieSurvivalStore) => {
    try {
      const next = change(parseZombieStore(accountStorage.getItem(zombieSurvivalStorageKey)));
      accountStorage.setItem(zombieSurvivalStorageKey, JSON.stringify(next));
      setStore(next);
      return true;
    } catch { return false; }
  }, []);

  return { store, ready, update };
}
