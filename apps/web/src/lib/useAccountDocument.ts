'use client';

import { useCallback, useEffect, useState } from 'react';
import { accountStorage, subscribeScopedAccountData } from './accountStorage';

/** One JSON value of the signed-in account. `parse` must accept null and broken text; pass module-level functions. */
export function useAccountDocument<T>(storageKey: string, parse: (raw: string | null) => T) {
  const [store, setStore] = useState(() => parse(null));
  const [ready, setReady] = useState(false);

  useEffect(() => subscribeScopedAccountData([storageKey], () => {
    try { setStore(parse(accountStorage.getItem(storageKey))); }
    catch { setStore(parse(null)); }
    setReady(true);
  }), [storageKey, parse]);

  /** Applies to the latest saved value, so an edit from another tab stays. False when nothing was saved. */
  const update = useCallback((change: (current: T) => T) => {
    try {
      const next = change(parse(accountStorage.getItem(storageKey)));
      accountStorage.setItem(storageKey, JSON.stringify(next));
      setStore(next);
      return true;
    } catch { return false; }
  }, [storageKey, parse]);

  return { store, ready, update };
}
