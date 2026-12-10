import type { User } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { isLocalAdmin } from './localAdmin';

export type AccountRole = 'admin' | 'user';

export type AppProfile = {
  userId: string;
  loginId: string;
  nickname: string;
  role: AccountRole;
  avatarUrl: string | null;
  createdAt: string | null;
  updatedAt: string | null;
};

type ProfileRow = {
  user_id?: string | null;
  login_id?: string | null;
  nickname?: string | null;
  role?: string | null;
  avatar_url?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
};

const authEmailDomain = (process.env.NEXT_PUBLIC_AUTH_EMAIL_DOMAIN ?? 'mffdatahub.com')
  .replace(/^@/, '')
  .toLowerCase();
const loginIdPattern = /^[a-z0-9][a-z0-9_-]{2,31}$/;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@.]+$/;
const profileColumns = 'user_id, login_id, nickname, role, avatar_url, created_at, updated_at';
export const authCompletionPath = '/auth/complete';

function normalizeRole(role: unknown): AccountRole {
  return role === 'admin' ? 'admin' : 'user';
}

export function normalizeLoginId(loginId: string) {
  return loginId.trim().toLowerCase();
}

export function validateLoginId(loginId: string) {
  const normalized = normalizeLoginId(loginId);
  if (!loginIdPattern.test(normalized)) {
    return '아이디는 영문/숫자로 시작하고 3~32자 영문, 숫자, _, - 만 사용 가능';
  }
  return null;
}

export function validatePassword(password: string) {
  if (password.length < 6) return '비밀번호 6자 이상 필요';
  return null;
}

export function normalizeAuthEmail(email: string) {
  return email.trim().toLowerCase();
}

export function validateContactEmail(email: string) {
  const normalized = normalizeAuthEmail(email);
  if (normalized.length > 254 || !emailPattern.test(normalized) || normalized.split('@')[1] === authEmailDomain) {
    return '받을 수 있는 이메일 주소 입력 필요';
  }
  return null;
}

export function signInEmail(identifier: string) {
  const normalized = normalizeAuthEmail(identifier);
  if (normalized.includes('@')) return normalized.length <= 254 && emailPattern.test(normalized) ? normalized : null;
  return validateLoginId(normalized) ? null : loginIdToAuthEmail(normalized);
}

export function validateSignupCode(code: string) {
  return /^[a-f0-9]{32}$/i.test(code.trim()) ? null : '관리자가 발급한 초대 코드 입력 필요';
}

export function formatAuthError(error: unknown) {
  const { code, message = String(error) } = (typeof error === 'object' && error !== null ? error : {}) as {code?: string; message?: string};
  if (code === 'invalid_credentials' || message.includes('Invalid login credentials')) return '아이디·이메일과 비밀번호 확인 필요';
  if (code === 'email_not_confirmed') return '받은 이메일의 가입 확인 링크 먼저 열기';
  if (code === 'over_email_send_rate_limit') return '메일 전송 한도에 도달 완료 · 잠시 후 다시 시도';
  if (message.includes('User already registered')) return '이미 사용 중인 아이디';
  if (message.includes('Password should be at least')) return '비밀번호 6자 이상 필요';
  return message;
}

export function loginIdToAuthEmail(loginId: string) {
  return `${normalizeLoginId(loginId)}@${authEmailDomain}`;
}

export async function createSignupInvite(email: string) {
  const validation = validateContactEmail(email);
  if (validation) throw new Error(validation);
  if (isLocalAdmin()) return (await import('./localAdminProfiles')).createLocalSignupInvite(normalizeAuthEmail(email));
  if (!supabase) throw new Error('로그인 서버에 연결 불가');
  const { data, error } = await supabase.rpc('create_signup_invite', { p_email: normalizeAuthEmail(email) });
  if (error) throw error;
  if (!data || typeof data.email !== 'string' || typeof data.code !== 'string' || typeof data.expiresAt !== 'string') {
    throw new Error('초대 코드 확인 불가');
  }
  return { email: data.email as string, code: data.code as string, expiresAt: data.expiresAt as string };
}

export function createProfileFallback(user: User): AppProfile {
  const loginId = normalizeLoginId(String(user.user_metadata?.login_id ?? user.email?.split('@')[0] ?? 'agent'));
  const nickname = String(user.user_metadata?.nickname ?? loginId);

  return {
    userId: user.id,
    loginId,
    nickname,
    role: 'user',
    avatarUrl: null,
    createdAt: null,
    updatedAt: null,
  };
}

function normalizeProfileRow(row: ProfileRow): AppProfile {
  return {
    userId: row.user_id ?? '',
    loginId: row.login_id ?? '',
    nickname: row.nickname ?? row.login_id ?? 'Agent',
    role: normalizeRole(row.role),
    avatarUrl: row.avatar_url ?? null,
    createdAt: row.created_at ?? null,
    updatedAt: row.updated_at ?? null,
  };
}

export async function readAppProfile(userId: string, client = supabase) {
  if (!client) return null;

  const { data, error } = await client
    .from('app_profiles')
    .select(profileColumns)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw error;
  return data ? normalizeProfileRow(data as ProfileRow) : null;
}

export async function ensureAppProfile(user: User) {
  const existing = await readAppProfile(user.id);
  if (existing) return existing;
  if (!supabase) return createProfileFallback(user);

  const fallback = createProfileFallback(user);
  const { data, error } = await supabase
    .from('app_profiles')
    .insert({
      user_id: fallback.userId,
      login_id: fallback.loginId,
      nickname: fallback.nickname,
      role: 'user',
    })
    .select(profileColumns)
    .single();

  if (error) throw error;
  return normalizeProfileRow(data as ProfileRow);
}

export async function listAppProfiles() {
  if (isLocalAdmin()) return (await import('./localAdminProfiles')).listLocalProfiles();
  if (!supabase) throw new Error('Supabase is not configured.');

  const { data, error } = await supabase
    .from('app_profiles')
    .select(profileColumns)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data ?? []).map((row) => normalizeProfileRow(row as ProfileRow));
}

export async function updateAppProfileRole(userId: string, role: AccountRole) {
  if (isLocalAdmin()) return (await import('./localAdminProfiles')).updateLocalProfileRole(userId, role);
  if (!supabase) throw new Error('Supabase is not configured.');

  const { data, error } = await supabase
    .from('app_profiles')
    .update({ role, updated_at: new Date().toISOString() })
    .eq('user_id', userId)
    .select(profileColumns)
    .single();

  if (error) throw error;
  return normalizeProfileRow(data as ProfileRow);
}

export async function updateAppProfile(userId: string, nickname: string) {
  if (!supabase) throw new Error('Supabase is not configured.');

  const { data, error } = await supabase
    .from('app_profiles')
    .update({ nickname: nickname.trim(), updated_at: new Date().toISOString() })
    .eq('user_id', userId)
    .select(profileColumns)
    .single();

  if (error) throw error;
  return normalizeProfileRow(data as ProfileRow);
}
