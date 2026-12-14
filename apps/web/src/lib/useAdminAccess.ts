'use client';

import { useEffect, useState } from 'react';
import { ensureAppProfile } from './auth';
import { isLocalAdmin } from './localAdmin';
import { supabase } from './supabase';

export type AdminAccess = 'checking' | 'admin' | 'signed-out' | 'denied' | 'unavailable' | 'error';

/** Loopback hosts run the local Sync Studio server, so developer tools stay open there. */
export function isLoopbackHost() {
  return typeof window !== 'undefined' && ['127.0.0.1', 'localhost', '[::1]'].includes(window.location.hostname);
}

export const adminAccessMessages: Record<Exclude<AdminAccess, 'checking' | 'admin'>, string> = {
  'signed-out': '관리자 계정 로그인 후 사용 가능',
  denied: '현재 계정은 관리자 권한 없음',
  unavailable: '계정 서버 설정 없음 · 관리자 확인 불가',
  error: '관리자 권한 확인 실패 · 새로고침 후 다시 시도',
};

/** Tracks whether the signed-in account has the global admin role, following sign-in changes. */
export function useAdminAccess(): AdminAccess {
  const [access, setAccess] = useState<AdminAccess>('checking');
  useEffect(() => {
    if (isLocalAdmin()) { setAccess('admin'); return undefined; }
    if (!supabase) { setAccess('unavailable'); return undefined; }
    const authClient = supabase;
    let active = true;
    const refresh = async () => {
      try {
        const { data, error } = await authClient.auth.getSession();
        if (error) throw error;
        if (!active) return;
        if (!data.session?.user) { setAccess('signed-out'); return; }
        const profile = await ensureAppProfile(data.session.user);
        if (active) setAccess(profile.role === 'admin' ? 'admin' : 'denied');
      } catch {
        if (active) setAccess('error');
      }
    };
    void refresh();
    const { data: listener } = authClient.auth.onAuthStateChange(() => {
      setTimeout(() => { if (active) void refresh(); }, 0);
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, []);
  return access;
}
