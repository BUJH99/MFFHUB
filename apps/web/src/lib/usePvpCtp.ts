'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { accountStorage, getAccountScope, isCurrentAccountScope, subscribeScopedAccountData } from './accountStorage';
import type { CatalogCharacterPickerOption } from './catalogCharacterPicker';
import { myCharacterStorageKey, readStoredMyBuilds, type StoredMyCharacterBuild } from './myCharacterBuild';
import { getPersonalDataScope, subscribePersonalDataScope } from './personalDataScope';
import { ctpForCharacter, pvpMemberCharacterId, withCharacterCtp } from './pvpCtp';
import type { PvpDeckMember } from './pvpDeckState';

export type PvpCtpControl = {
  /** False until this account's personal data is in; changes wait until then. */
  ready: boolean;
  /** `card:slotKey` of the open picker; one picker per page. */
  openKey: string | null;
  valueFor: (member: PvpDeckMember | null) => string | null;
  toggle: (key: string) => void;
  close: () => void;
  set: (member: PvpDeckMember, ctp: string) => boolean;
};

/** CTP badges on PvP decks read and write the My Characters build, so every deck shows the same CTP. */
export function usePvpCtp(options: readonly CatalogCharacterPickerOption[]): PvpCtpControl {
  const [builds, setBuilds] = useState<Record<string, StoredMyCharacterBuild>>({});
  const [ready, setReady] = useState(false);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const scopeRef = useRef(getAccountScope());

  useEffect(() => {
    const refresh = () => {
      setBuilds(readStoredMyBuilds());
      setReady(getPersonalDataScope().ready);
    };
    const unsubscribeData = subscribeScopedAccountData([myCharacterStorageKey], () => {
      scopeRef.current = getAccountScope();
      setOpenKey(null);
      refresh();
    }, refresh);
    const unsubscribeScope = subscribePersonalDataScope(refresh);
    return () => { unsubscribeData(); unsubscribeScope(); };
  }, []);

  const valueFor = useCallback((member: PvpDeckMember | null) => {
    const id = pvpMemberCharacterId(member, options);
    return id ? ctpForCharacter(builds, id) : null;
  }, [builds, options]);

  const set = useCallback((member: PvpDeckMember, ctp: string) => {
    const id = pvpMemberCharacterId(member, options);
    if (!id || !getPersonalDataScope().ready || !isCurrentAccountScope(scopeRef.current)) return false;
    try {
      const next = withCharacterCtp(readStoredMyBuilds(), id, ctp);
      accountStorage.setItem(myCharacterStorageKey, JSON.stringify(next));
      setBuilds(next);
      return true;
    } catch {
      return false;
    }
  }, [options]);

  const toggle = useCallback((key: string) => setOpenKey((current) => current === key ? null : key), []);
  const close = useCallback(() => setOpenKey(null), []);
  return { ready, openKey, valueFor, toggle, close, set };
}
