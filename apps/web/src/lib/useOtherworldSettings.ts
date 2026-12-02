'use client';

import { accountStorage, isAccountStorageEvent } from '@/lib/accountStorage';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createEmptyOtherworldSettings,
  otherworldSettingsStorageKey,
  otherworldSettingsUpdatedEvent,
  parseOtherworldSettings,
  type OtherworldSettings,
} from './otherworldSettings';

export function useOtherworldSettings() {
  const [settings, setSettings] = useState(createEmptyOtherworldSettings);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState('');
  const settingsRef = useRef(settings);
  const unsavedRef = useRef(false);

  useEffect(() => {
    const hydrate = () => {
      try {
        const next = parseOtherworldSettings(accountStorage.getItem(otherworldSettingsStorageKey));
        settingsRef.current = next;
        unsavedRef.current = false;
        setSettings((previous) => previous.score === next.score && previous.league === next.league ? previous : next);
        setStorageError('');
      } catch {
        setStorageError('브라우저 저장소를 사용할 수 없습니다. 변경 사항은 이 화면에서만 유지됩니다.');
      }
      setReady(true);
    };
    const onStorage = (event: StorageEvent) => {
      if (isAccountStorageEvent(event, otherworldSettingsStorageKey)) hydrate();
    };
    hydrate();
    window.addEventListener('storage', onStorage);
    window.addEventListener(otherworldSettingsUpdatedEvent, hydrate);
    window.addEventListener('mff-data-hub:personal-data-hydrated', hydrate);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(otherworldSettingsUpdatedEvent, hydrate);
      window.removeEventListener('mff-data-hub:personal-data-hydrated', hydrate);
    };
  }, []);

  const updateSettings = useCallback((patch: Partial<OtherworldSettings>) => {
    try {
      const stored = parseOtherworldSettings(accountStorage.getItem(otherworldSettingsStorageKey));
      const latest = unsavedRef.current ? settingsRef.current : stored;
      const next = { ...latest, ...patch };
      if (unsavedRef.current || stored.score !== next.score || stored.league !== next.league) {
        accountStorage.setItem(otherworldSettingsStorageKey, JSON.stringify(next));
      }
      settingsRef.current = next;
      unsavedRef.current = false;
      setSettings(next);
      setStorageError('');
      window.dispatchEvent(new Event(otherworldSettingsUpdatedEvent));
      return true;
    } catch {
      const next = { ...settingsRef.current, ...patch };
      settingsRef.current = next;
      unsavedRef.current = true;
      setSettings(next);
      setStorageError('브라우저에 저장하지 못했습니다. 변경 사항은 이 화면에서만 유지됩니다.');
      return false;
    }
  }, []);

  return { settings, ready, storageError, updateSettings };
}
