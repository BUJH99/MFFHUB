'use client';

import { useEffect, useSyncExternalStore } from 'react';
import type { Session } from '@supabase/supabase-js';
import { getAccountScope, isCurrentAccountScope, setAccountScope, type AccountScope } from './accountStorage';
import { reconcileAccountConnection } from './accountSwitch';
import { retryPersonalSync, startPersonalSync, stopPersonalSync, type PersonalRemoteRow, type PersonalSaveResult, type PersonalSyncTransport } from './personalization';
import { supabase } from './supabase';

export type PersonalDataScopeState = AccountScope & { ready: boolean; error: string | null };
const initialState: PersonalDataScopeState = { userId: null, generation: 0, ready: false, error: null };
let state = initialState;
let currentSession: Session | null = null;
let subscribers = 0;
let lifecycle = 0;
let stop: (() => void) | undefined;
let pendingGeneration: number | null = null;
let initializedGeneration: number | null = null;
let authEventCounter = 0;
let supportsCompactSave = true;
const listeners = new Set<() => void>();
export function getPersonalDataScope() { return state; }
export function subscribePersonalDataScope(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
function publish(next: PersonalDataScopeState) { state = next; for (const listener of listeners) listener(); }

/** Pin a request to its initiating identity, including while the SDK refreshes credentials. */
export async function getScopedAccessToken(owner = getAccountScope()) {
  if (!supabase || !owner.userId || !isCurrentAccountScope(owner)) throw new Error('Not authenticated');
  let session = currentSession;
  if (!session || session.user.id !== owner.userId) {
    const result = await supabase.auth.getSession();
    if (result.error) throw result.error;
    session = result.data.session;
  }
  if (!isCurrentAccountScope(owner) || !session || session.user.id !== owner.userId) throw new Error('Account changed');
  if (!session.expires_at || session.expires_at * 1000 <= Date.now() + 30_000) {
    const result = await supabase.auth.refreshSession();
    if (result.error) throw result.error;
    session = result.data.session;
  }
  if (!isCurrentAccountScope(owner) || !session || session.user.id !== owner.userId) throw new Error('Account changed');
  if (!session.expires_at || session.expires_at * 1000 <= Date.now()) throw new Error('Session expired');
  currentSession = session;
  return session.access_token;
}

function transportFor(owner: AccountScope): PersonalSyncTransport {
  return {
    async read(userId) {
      const token = await getScopedAccessToken(owner);
      if (!isCurrentAccountScope(owner) || userId !== owner.userId || !supabase) throw new Error('Account changed');
      const { data, error } = await supabase.from('user_content_settings').select('content_key,settings,version')
        .eq('user_id', userId).setHeader('Authorization', `Bearer ${token}`).abortSignal(AbortSignal.timeout(12_000));
      if (error) throw error;
      return (data ?? []) as PersonalRemoteRow[];
    },
    async save(request) {
      const token = await getScopedAccessToken(owner);
      if (!isCurrentAccountScope(owner) || !supabase) throw new Error('Account changed');
      const client = supabase;
      const payload = {
        p_content_key: request.contentKey, p_settings: request.settings,
        p_expected_version: request.expectedVersion, p_request_id: request.requestId,
      };
      const save = (name: string) => client.rpc(name, payload)
        .setHeader('Authorization', `Bearer ${token}`).abortSignal(AbortSignal.timeout(12_000));
      const useCompact = supportsCompactSave;
      let { data, error } = await save(useCompact ? 'user_settings_save_compact' : 'user_settings_save');
      if (useCompact && (error?.code === 'PGRST202' || error?.code === '42883')) {
        supportsCompactSave = false;
        if (!isCurrentAccountScope(owner)) throw new Error('Account changed');
        ({ data, error } = await save('user_settings_save'));
      }
      if (error) throw error;
      return (Array.isArray(data) ? data[0] : data) as PersonalSaveResult;
    },
  };
}

function acceptSession(session: Session | null, run: number) {
  if (run !== lifecycle) return;
  reconcileAccountConnection(session);
  currentSession = session;
  const previous = getAccountScope();
  const owner = setAccountScope(session?.user.id ?? null);
  if (previous.generation !== owner.generation) {
    stopPersonalSync();
    pendingGeneration = null;
    initializedGeneration = null;
  }
  if (!owner.userId) {
    startPersonalSync(transportFor(owner), owner);
    initializedGeneration = owner.generation;
    publish({ ...owner, ready: true, error: null });
    return;
  }
  if (initializedGeneration === owner.generation) {
    publish({ ...owner, ready: true, error: null });
    return;
  }
  if (pendingGeneration === owner.generation) return;
  pendingGeneration = owner.generation;
  publish({ ...owner, ready: false, error: null });
  // Supabase warns against awaiting SDK calls while its auth-state callback holds the lock.
  setTimeout(() => {
    if (run !== lifecycle || !isCurrentAccountScope(owner)) return;
    const controller = startPersonalSync(transportFor(owner), owner);
    void controller?.synchronize(true).finally(() => {
      if (run !== lifecycle || !isCurrentAccountScope(owner)) return;
      initializedGeneration = owner.generation;
      pendingGeneration = null;
      // On network failure the controller reports it; account-scoped local use remains available.
      publish({ ...owner, ready: true, error: null });
    });
  }, 0);
}

async function readInitialSession(run: number) {
  if (!supabase) { acceptSession(null, run); return; }
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const eventsAtStart = authEventCounter;
  try {
    const result = await Promise.race([
      supabase.auth.getSession(),
      new Promise<never>((_, reject) => { timeout = setTimeout(() => reject(new Error('session timeout')), 12_000); }),
    ]);
    if (run !== lifecycle || eventsAtStart !== authEventCounter) return;
    if (result.error) throw result.error;
    acceptSession(result.data.session, run);
  } catch {
    if (run === lifecycle && initializedGeneration === null && pendingGeneration === null) {
      publish({ ...getAccountScope(), ready: false, error: '로그인 상태를 확인하지 못했습니다. 연결을 확인한 뒤 다시 시도해주세요.' });
    }
  } finally { if (timeout) clearTimeout(timeout); }
}

export function retryAccountSession() { return readInitialSession(lifecycle); }
export function startAccountSession() {
  subscribers++;
  if (subscribers === 1) {
    const run = ++lifecycle;
    initializedGeneration = null;
    pendingGeneration = null;
    publish({ ...getAccountScope(), ready: false, error: null });
    const subscription = supabase?.auth.onAuthStateChange((event, session) => {
      authEventCounter++;
      acceptSession(session, run);
      if (event === 'TOKEN_REFRESHED') setTimeout(() => { if (run === lifecycle) void retryPersonalSync(); }, 0);
    });
    let retryTimer: number | undefined;
    const retry = () => {
      if (retryTimer !== undefined) return;
      retryTimer = window.setTimeout(() => { retryTimer = undefined; void retryPersonalSync(); }, 120);
    };
    const visible = () => { if (document.visibilityState === 'visible') retry(); };
    window.addEventListener('online', retry);
    window.addEventListener('focus', retry);
    document.addEventListener('visibilitychange', visible);
    void readInitialSession(run);
    stop = () => {
      lifecycle++;
      stopPersonalSync();
      subscription?.data.subscription.unsubscribe();
      window.removeEventListener('online', retry);
      window.removeEventListener('focus', retry);
      document.removeEventListener('visibilitychange', visible);
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
    };
  }
  return () => { subscribers--; if (!subscribers) { stop?.(); stop = undefined; } };
}

export function usePersonalDataScope() {
  const current = useSyncExternalStore(subscribePersonalDataScope, getPersonalDataScope, () => initialState);
  useEffect(startAccountSession, []);
  return current;
}
