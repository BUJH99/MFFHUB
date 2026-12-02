'use client';

import { accountStorage, subscribeAccountData } from '@/lib/accountStorage';

import { useCallback, useEffect, useState } from 'react';
import { parsePvpDeckOverrideStore, pvpDeckStorageKey, pvpDeckUpdatedEvent, type PvpDeckMember, type PvpDeckOverrides, type PvpDeckOverrideStore } from './pvpDeckState';
import type { PvpScoreContent } from './scoreDisplay';

function readStore(): PvpDeckOverrideStore {
  if (typeof window === 'undefined') return {};
  try { return parsePvpDeckOverrideStore(accountStorage.getItem(pvpDeckStorageKey)); }
  catch { return {}; }
}

export function usePvpDeckOverrides(content: PvpScoreContent) {
  const [store, setStore] = useState<PvpDeckOverrideStore>({});
  useEffect(() => {
    const sync = () => setStore(readStore());
    sync();
    const stop = subscribeAccountData([pvpDeckStorageKey], sync);
    window.addEventListener(pvpDeckUpdatedEvent, sync);
    return () => {
      stop();
      window.removeEventListener(pvpDeckUpdatedEvent, sync);
    };
  }, []);

  const updateOverrides = useCallback((update: (current: PvpDeckOverrides) => PvpDeckOverrides) => {
    // Read at commit time so another mode/tab's latest changes are not overwritten.
    const next = readStore();
    next[content] = update(next[content] ?? {});
    accountStorage.setItem(pvpDeckStorageKey, JSON.stringify(next));
    window.dispatchEvent(new Event(pvpDeckUpdatedEvent));
  }, [content]);
  const setOverride = useCallback((slotKey: string, member: PvpDeckMember | null) => {
    updateOverrides((current) => ({ ...current, [slotKey]: member }));
  }, [updateOverrides]);
  return { overrides: store[content] ?? {}, setOverride, updateOverrides };
}
