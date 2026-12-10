import type { AccountRole, AppProfile } from './auth';
import { isLocalAdmin } from './localAdmin';

const profilesKey = 'mff-data-hub:local-admin:v1:profiles';
const createdAt = '2026-05-15T06:00:00.000Z';
export const localAdminProfile: AppProfile = { userId: 'local-admin', loginId: 'local-admin', nickname: '로컬 관리자', role: 'admin', avatarUrl: null, createdAt, updatedAt: createdAt };
export const localEditorProfile: AppProfile = { ...localAdminProfile, userId: 'local-editor', loginId: 'local-editor', nickname: '테스트 편집자', role: 'user' };
const localMember: AppProfile = { ...localAdminProfile, userId: 'local-member', loginId: 'local-member', nickname: '테스트 회원', role: 'user' };

export function listLocalProfiles(): AppProfile[] {
  if (!isLocalAdmin()) throw new Error('로컬 관리자 화면에서만 사용할 수 있습니다');
  const saved = window.localStorage.getItem(profilesKey);
  return saved ? JSON.parse(saved) as AppProfile[] : [localAdminProfile, localEditorProfile, localMember];
}

export function updateLocalProfileRole(userId: string, role: AccountRole) {
  const profiles = listLocalProfiles();
  const target = profiles.find((profile) => profile.userId === userId);
  if (!target || userId === localAdminProfile.userId) throw new Error('권한을 변경할 수 없는 계정입니다');
  const updated = { ...target, role, updatedAt: new Date().toISOString() };
  window.localStorage.setItem(profilesKey, JSON.stringify(profiles.map((profile) => profile.userId === userId ? updated : profile)));
  return updated;
}

export function createLocalSignupInvite(email: string) {
  if (!isLocalAdmin()) throw new Error('로컬 관리자 화면에서만 사용할 수 있습니다');
  return { email, code: crypto.randomUUID().replaceAll('-', ''), expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString() };
}
