'use client';

import { useCallback, useEffect, useState } from 'react';
import type { BrowserStore } from './browserStore';
import { subscribeAccountData } from './accountStorage';

/** Pass a module-level store so hydration runs once per editor, not per render. */
export function useStoredEditor<T>(store: BrowserStore<T>) {
  const [value, setValue] = useState(store.createDefault);
  useEffect(() => {
    const refresh = () => setValue(store.read());
    refresh();
    return subscribeAccountData([store.storageKey], refresh);
  }, [store]);

  const update = useCallback((updater: (current: T) => T) => {
    setValue((current) => {
      const next = store.normalize(updater(current));
      store.write(next);
      return next;
    });
  }, [store]);

  return [value, update] as const;
}
