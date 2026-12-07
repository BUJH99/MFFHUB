import type { Session } from '@supabase/supabase-js';
import { readAppProfile, signInEmail, type AppProfile } from './auth';
import { createIsolatedSessionClient, supabase } from './supabase';

type SwitchProfile = Pick<AppProfile, 'userId' | 'loginId' | 'nickname' | 'role'>;
type SavedAccount = {
  profile: SwitchProfile;
  refresh_token: string;
};
type AccountConnection = { activeSessionId: string; alternate: SavedAccount };

const storageKey = 'mff-data-hub-auth-account-switch-v1';
const expiredSessionCodes = new Set(['refresh_token_not_found', 'refresh_token_already_used', 'session_not_found', 'session_expired', 'user_not_found', 'user_banned']);
let changing = false;
let previousSessionDuringSwitch: string | null = null;

function sessionId(session: Session | null) {
  try {
    // Bind the connection across token refreshes. Supabase still verifies every session and role.
    const encoded = session?.access_token.split('.')[1];
    if (!encoded) return null;
    const claims = JSON.parse(atob(encoded.replace(/-/g, '+').replace(/_/g, '/')));
    return typeof claims.session_id === 'string' && claims.session_id ? claims.session_id : null;
  } catch {
    return null;
  }
}

function readConnection(): AccountConnection | null {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(storageKey) ?? 'null');
    const alternate = saved?.alternate;
    const profile = alternate?.profile;
    if (typeof saved?.activeSessionId !== 'string' || typeof alternate?.refresh_token !== 'string' || typeof profile?.userId !== 'string' ||
        typeof profile?.loginId !== 'string' || typeof profile?.nickname !== 'string' ||
        (profile.role !== 'admin' && profile.role !== 'user')) return null;
    return saved;
  } catch {
    return null;
  }
}

function writeConnection(connection: AccountConnection) {
  try {
    window.sessionStorage.setItem(storageKey, JSON.stringify(connection));
  } catch {
    throw new Error('이 브라우저 탭에서 계정 연결 저장 불가');
  }
}

export function clearAccountConnection() {
  try { window.sessionStorage.removeItem(storageKey); } catch { /* Storage may be unavailable. */ }
}

export function reconcileAccountConnection(session: Session | null) {
  const saved = readConnection();
  if (!saved) return;
  const activeId = sessionId(session);
  if (!activeId || (saved.activeSessionId !== activeId && previousSessionDuringSwitch !== activeId)) {
    clearAccountConnection();
  }
}

function connectionFor(session: Session, profile: SwitchProfile) {
  const saved = readConnection();
  if (session.user.id !== profile.userId || !saved || saved.activeSessionId !== sessionId(session) ||
      saved.alternate.profile.userId === profile.userId || saved.alternate.profile.role === profile.role) return null;
  return saved;
}

export function getConnectedAccount(session: Session, profile: SwitchProfile) {
  return connectionFor(session, profile)?.alternate.profile ?? null;
}

function saveAccount(session: Session, profile: SwitchProfile): SavedAccount {
  const { userId, loginId, nickname, role } = profile;
  return { profile: { userId, loginId, nickname, role }, refresh_token: session.refresh_token };
}

async function sameSession(expected: Session) {
  if (!supabase) throw new Error('로그인 서버에 연결 불가');
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  const id = sessionId(expected);
  if (!id || data.session?.user.id !== expected.user.id || sessionId(data.session) !== id) {
    throw new Error('로그인 상태가 변경됨 · 다시 시도');
  }
  return { session: data.session, id, client: supabase };
}

async function changeConnection(action: () => Promise<void>) {
  if (changing) throw new Error('계정 처리 중 · 잠시 뒤 다시 시도');
  changing = true;
  try { await action(); } finally { changing = false; }
}

export function connectAccount(expected: Session, identifier: string, password: string) {
  return changeConnection(async () => {
    const { session, id, client } = await sameSession(expected);
    const admin = await readAppProfile(session.user.id, client);
    if (admin?.role !== 'admin') throw new Error('관리자만 계정 연결 가능');
    if (connectionFor(session, admin)) throw new Error('연결할 수 있는 일반 계정은 하나입니다.');

    const isolated = createIsolatedSessionClient();
    const email = signInEmail(identifier);
    if (!email) throw new Error('아이디 또는 이메일 확인 필요');
    let signedIn = false;
    let stored = false;
    try {
      const { data, error } = await isolated.auth.signInWithPassword({ email, password });
      if (error) throw error;
      const alternate = data.session;
      if (!alternate || !sessionId(alternate)) throw new Error('연결할 계정의 로그인 상태 확인 실패');
      signedIn = true;
      const profile = await readAppProfile(alternate.user.id, isolated);
      if (profile?.role !== 'user' || profile.userId === admin.userId) throw new Error('일반 계정만 연결 가능');
      await sameSession(expected);
      writeConnection({ activeSessionId: id, alternate: saveAccount(alternate, profile) });
      stored = true;
    } finally {
      if (signedIn && !stored) await isolated.auth.signOut({ scope: 'local' }).catch(() => undefined);
      await isolated.auth.stopAutoRefresh();
    }
  });
}

export function switchConnectedAccount(expected: Session) {
  return changeConnection(async () => {
    const { session, id, client } = await sameSession(expected);
    const active = await readAppProfile(session.user.id, client);
    const saved = active && connectionFor(session, active);
    if (!active || !saved) throw new Error('이 탭에서 전환할 계정 확인 실패');

    const isolated = createIsolatedSessionClient();
    try {
      // Refresh in isolation so expired or revoked credentials cannot sign out the active account.
      const { data, error } = await isolated.auth.refreshSession({ refresh_token: saved.alternate.refresh_token });
      if (error?.code && expiredSessionCodes.has(error.code)) {
        clearAccountConnection();
        throw new Error('연결된 계정의 로그인 만료됨 · 해당 계정으로 다시 로그인 필요');
      }
      if (error) throw error;
      const target = data.session;
      const targetId = sessionId(target);
      if (!target || !targetId || target.user.id !== saved.alternate.profile.userId) {
        clearAccountConnection();
        throw new Error('연결된 계정 확인 불가 · 계정 다시 연결 필요');
      }

      // Keep the rotated refresh token even if checking the profile or applying the switch fails.
      await sameSession(expected);
      const refreshed = { activeSessionId: id, alternate: saveAccount(target, saved.alternate.profile) };
      writeConnection(refreshed);
      const targetProfile = await readAppProfile(target.user.id, isolated);
      if (targetProfile?.role !== saved.alternate.profile.role) {
        clearAccountConnection();
        throw new Error('연결된 계정의 권한이 변경됨 · 계정 다시 연결 필요');
      }

      const current = await sameSession(expected);
      previousSessionDuringSwitch = id;
      try {
        // Publish the return account before the SDK emits SIGNED_IN and the workspace remounts.
        writeConnection({ activeSessionId: targetId, alternate: saveAccount(current.session, active) });
        const result = await client.auth.setSession({ access_token: target.access_token, refresh_token: target.refresh_token });
        if (result.error) throw result.error;
        if (sessionId(result.data.session) !== targetId) throw new Error('계정 전환 완료 실패');
      } catch (error) {
        if (readConnection()?.activeSessionId === targetId) writeConnection(refreshed);
        throw error;
      } finally {
        previousSessionDuringSwitch = null;
      }
    } finally {
      await isolated.auth.stopAutoRefresh();
    }
  });
}
