'use client';

import { accountStorage, accountSessionStorage, isAccountStorageEvent } from '@/lib/accountStorage';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getCharacterRotation,
  isRotationDraftChanged,
  normalizeRotationDraft,
  readCharacterRotations,
  rotationDraft,
  rotationKey,
  rotationStorageKey,
  saveCharacterRotation,
  type CharacterRotationStore,
  type RotationDraft,
} from './characterRotations';

export const rotationDraftStorageKey = 'mff-data-hub:character-rotation-drafts:v1';
type RotationAppearance = Parameters<typeof rotationKey>[1];
type PendingDrafts = Record<string, RotationDraft>;
type Feedback = { error: string; status: string };

function parsePendingDrafts(raw: string | null): PendingDrafts {
  if (raw === null) return {};
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid draft storage.');
  return Object.fromEntries(Object.entries(parsed).filter(([key, value]) => key && value && typeof value === 'object' && !Array.isArray(value))
    .map(([key, value]) => [key, normalizeRotationDraft(value)]));
}

/** Saved rotations and unfinished edits have separate transports and lifecycles. */
export function useCharacterRotations(characterId: string, uniform: RotationAppearance) {
  const appearance = useMemo(() => ({ name: uniform.name, portraitId: uniform.portraitId, baseCharacter: uniform.baseCharacter }), [uniform.name, uniform.portraitId, uniform.baseCharacter]);
  const key = rotationKey(characterId, appearance);
  const [store, setStore] = useState<CharacterRotationStore>({});
  const [pending, setPending] = useState<PendingDrafts>({});
  const [ready, setReady] = useState(false);
  const [readError, setReadError] = useState('');
  const [sessionError, setSessionError] = useState('');
  const [feedback, setFeedback] = useState<Record<string, Feedback>>({});
  const storeRef = useRef(store);
  const pendingRef = useRef(pending);
  const readyRef = useRef(false);

  useEffect(() => {
    const refreshSaved = () => {
      try {
        // The shared reader tolerates unavailable storage; detect denied access here
        // so the editor can explain why it cannot show a previously saved entry.
        accountStorage.getItem(rotationStorageKey);
        const next = readCharacterRotations();
        storeRef.current = next;
        setStore(next);
        setReadError('');
      } catch {
        setReadError('저장된 로테이션을 불러오지 못했습니다. 브라우저 저장 권한을 확인해주세요.');
      }
    };
    refreshSaved();
    try {
      const restored = parsePendingDrafts(accountSessionStorage.getItem(rotationDraftStorageKey));
      pendingRef.current = restored;
      setPending(restored);
      setSessionError('');
    } catch {
      setSessionError('임시 입력을 불러오지 못했습니다. 새로 입력한 내용은 현재 화면에서 유지됩니다.');
    }
    readyRef.current = true;
    setReady(true);
    const onStorage = (event: StorageEvent) => {
      if (isAccountStorageEvent(event, rotationStorageKey)) refreshSaved();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('mff-data-hub:personal-data-hydrated', refreshSaved);
    return () => {
      readyRef.current = false;
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('mff-data-hub:personal-data-hydrated', refreshSaved);
    };
  }, []);

  const commitPending = useCallback((next: PendingDrafts) => {
    // Update memory first: a denied/quota-limited session store must not lose typing.
    pendingRef.current = next;
    setPending(next);
    try {
      if (Object.keys(next).length) accountSessionStorage.setItem(rotationDraftStorageKey, JSON.stringify(next));
      else accountSessionStorage.removeItem(rotationDraftStorageKey);
      setSessionError('');
    } catch {
      setSessionError('임시 저장을 사용할 수 없습니다. 입력은 현재 화면에 유지되지만 새로고침하면 사라질 수 있습니다.');
    }
  }, []);

  const startEditing = useCallback(() => {
    if (!readyRef.current) return;
    if (!Object.prototype.hasOwnProperty.call(pendingRef.current, key)) {
      commitPending({ ...pendingRef.current, [key]: rotationDraft(getCharacterRotation(storeRef.current, characterId, appearance)) });
    }
    setFeedback((current) => ({ ...current, [key]: { error: '', status: '' } }));
  }, [appearance, characterId, commitPending, key]);

  const updateDraft = useCallback((patch: Partial<RotationDraft>) => {
    if (!readyRef.current) return;
    const current = pendingRef.current[key] ?? rotationDraft(getCharacterRotation(storeRef.current, characterId, appearance));
    commitPending({ ...pendingRef.current, [key]: normalizeRotationDraft({ ...current, ...patch }) });
    setFeedback((previous) => ({ ...previous, [key]: { error: '', status: '' } }));
  }, [appearance, characterId, commitPending, key]);

  const save = useCallback(() => {
    if (!readyRef.current || !Object.prototype.hasOwnProperty.call(pendingRef.current, key)) return false;
    try {
      const next = saveCharacterRotation(characterId, appearance, pendingRef.current[key]);
      storeRef.current = next;
      setStore(next);
      setReadError('');
      const remaining = { ...pendingRef.current };
      delete remaining[key];
      commitPending(remaining);
      setFeedback((current) => ({ ...current, [key]: { error: '', status: '저장 완료' } }));
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : '로테이션을 저장하지 못했습니다. 입력한 내용은 유지됩니다.';
      setFeedback((current) => ({ ...current, [key]: { error: message, status: '저장되지 않음' } }));
      return false;
    }
  }, [appearance, characterId, commitPending, key]);

  const cancel = useCallback(() => {
    if (!readyRef.current) return;
    const remaining = { ...pendingRef.current };
    delete remaining[key];
    commitPending(remaining);
    setFeedback((current) => ({ ...current, [key]: { error: '', status: '' } }));
  }, [commitPending, key]);

  const entry = getCharacterRotation(store, characterId, appearance);
  const editing = Object.prototype.hasOwnProperty.call(pending, key);
  const draft = editing ? pending[key] : rotationDraft(entry);
  const dirty = editing && isRotationDraftChanged(draft, entry);
  const error = [feedback[key]?.error, readError, sessionError].filter(Boolean).join(' ');
  const status = !ready ? '불러오는 중' : feedback[key]?.status || (editing ? dirty ? '저장 전 변경 사항' : '편집 중' : entry ? '저장된 기록' : '아직 등록된 기록이 없습니다');

  return { entry, draft, editing, dirty, ready, error, status, startEditing, updateDraft, save, cancel };
}
