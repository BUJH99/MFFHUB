import type { Session } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryStorage } from '../test/memoryStorage';
import type { AppProfile } from './auth';
import { isPersonalStorageKey } from './accountStorage';
import { clearAccountConnection, connectAccount, getConnectedAccount, reconcileAccountConnection, switchConnectedAccount } from './accountSwitch';

const sdk = vi.hoisted(() => ({
  getSession: vi.fn(), setSession: vi.fn(), signIn: vi.fn(), refresh: vi.fn(), signOut: vi.fn(), stopRefresh: vi.fn(), readProfile: vi.fn(),
}));
const mockClient = vi.hoisted(() => ({ auth: { getSession: sdk.getSession, setSession: sdk.setSession } }));
vi.mock('./supabase', () => ({
  supabase: mockClient,
  createIsolatedSessionClient: () => ({ auth: {
    signInWithPassword: sdk.signIn, refreshSession: sdk.refresh, signOut: sdk.signOut, stopAutoRefresh: sdk.stopRefresh,
  } }),
}));
vi.mock('./auth', () => ({ signInEmail: (id: string) => id.includes('@') ? id : `${id}@example.com`, readAppProfile: sdk.readProfile }));

const makeProfile = (userId: string, role: AppProfile['role']) => ({ userId, loginId: userId, nickname: userId, role });
const admin = makeProfile('admin', 'admin');
const user = makeProfile('user', 'user');

function makeSession(userId: string, sessionId: string, version = 1): Session {
  const claims = Buffer.from(JSON.stringify({ session_id: sessionId, version })).toString('base64url');
  return {
    access_token: `header.${claims}.signature`, refresh_token: `${sessionId}-${version}`,
    expires_in: 3600, token_type: 'bearer',
    user: { id: userId, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '' },
  };
}

const adminSession = makeSession('admin', 'admin-session');
const userSession = makeSession('user', 'user-session');
const response = (session: Session | null) => ({ data: { session }, error: null });
let active: Session | null;

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal('window', { sessionStorage: createMemoryStorage() });
  active = adminSession;
  sdk.getSession.mockImplementation(async () => response(active));
  sdk.signIn.mockResolvedValue(response(userSession));
  sdk.signOut.mockResolvedValue({ error: null });
  sdk.stopRefresh.mockResolvedValue(undefined);
  sdk.readProfile.mockImplementation(async (id: string) => id === admin.userId ? admin : user);
});
afterEach(() => vi.unstubAllGlobals());

describe('administrator account switching', () => {
  it('checks the real role before accepting credentials and only allows one standard account', async () => {
    active = userSession;
    await expect(connectAccount(userSession, 'other', 'ignored')).rejects.toThrow('관리자만');
    expect(sdk.signIn).not.toHaveBeenCalled();

    active = adminSession;
    sdk.signIn.mockResolvedValueOnce(response(adminSession));
    await expect(connectAccount(adminSession, 'admin', 'ignored')).rejects.toThrow('일반 계정만');
    expect(sdk.signOut).toHaveBeenCalledWith({ scope: 'local' });

    await connectAccount(adminSession, 'user', 'known-password');
    expect(sdk.signIn).toHaveBeenLastCalledWith({ email: 'user@example.com', password: 'known-password' });
    expect(sdk.setSession).not.toHaveBeenCalled();
    expect(getConnectedAccount(adminSession, admin)).toEqual(user);
    expect(window.sessionStorage.length).toBe(1);
    expect(isPersonalStorageKey(window.sessionStorage.key(0)!)).toBe(false);
    await expect(connectAccount(adminSession, 'other', 'ignored')).rejects.toThrow('일반 계정 1개');
    expect(sdk.signIn).toHaveBeenCalledTimes(2);
  });

  it('refreshes the other account, publishes its return connection, and switches back without another login', async () => {
    await connectAccount(adminSession, 'user', 'known-password');
    const refreshedUser = makeSession('user', 'user-session', 2);
    const refreshedAdmin = makeSession('admin', 'admin-session', 2);
    sdk.refresh.mockResolvedValueOnce(response(refreshedUser)).mockResolvedValueOnce(response(refreshedAdmin));
    sdk.setSession.mockImplementationOnce(async () => {
      reconcileAccountConnection(adminSession);
      active = refreshedUser;
      reconcileAccountConnection(active);
      expect(getConnectedAccount(active, user)).toEqual(admin);
      return response(active);
    }).mockImplementationOnce(async () => {
      active = refreshedAdmin;
      reconcileAccountConnection(active);
      return response(active);
    });

    await switchConnectedAccount(adminSession);
    await switchConnectedAccount(refreshedUser);
    expect(sdk.refresh).toHaveBeenNthCalledWith(1, { refresh_token: 'user-session-1' });
    expect(sdk.refresh).toHaveBeenNthCalledWith(2, { refresh_token: 'admin-session-1' });
    expect(sdk.setSession).toHaveBeenCalledWith({ access_token: refreshedUser.access_token, refresh_token: refreshedUser.refresh_token });
    expect(getConnectedAccount(refreshedAdmin, admin)).toEqual(user);
    expect(sdk.signIn).toHaveBeenCalledTimes(1);
  });

  it('keeps a rotated token after a failed switch and drops an expired connection without replacing the active session', async () => {
    await connectAccount(adminSession, 'user', 'known-password');
    sdk.refresh.mockResolvedValueOnce(response(makeSession('user', 'user-session', 2)));
    sdk.setSession.mockResolvedValue({ data: { session: null }, error: new Error('Network request failed') });
    await expect(switchConnectedAccount(adminSession)).rejects.toThrow('Network request failed');
    expect(getConnectedAccount(adminSession, admin)).toEqual(user);
    sdk.refresh.mockResolvedValueOnce({ data: { session: null }, error: { code: 'refresh_token_not_found' } });
    await expect(switchConnectedAccount(adminSession)).rejects.toThrow('만료');
    expect(sdk.refresh).toHaveBeenLastCalledWith({ refresh_token: 'user-session-2' });
    expect(sdk.setSession).toHaveBeenCalledTimes(1);
    expect(getConnectedAccount(adminSession, admin)).toBeNull();
  });

  it('checks the parked role at switch time and clears connections after an unrelated sign-in or logout', async () => {
    await connectAccount(adminSession, 'user', 'known-password');
    sdk.refresh.mockResolvedValue(response(userSession));
    sdk.readProfile.mockResolvedValueOnce(admin).mockResolvedValueOnce({ ...user, role: 'admin' });
    await expect(switchConnectedAccount(adminSession)).rejects.toThrow('권한이 변경됨');
    expect(sdk.setSession).not.toHaveBeenCalled();

    await connectAccount(adminSession, 'user', 'known-password');
    const anotherLogin = makeSession('admin', 'new-session');
    expect(getConnectedAccount(anotherLogin, admin)).toBeNull();
    reconcileAccountConnection(anotherLogin);
    expect(getConnectedAccount(adminSession, admin)).toBeNull();

    await connectAccount(adminSession, 'user', 'known-password');
    reconcileAccountConnection(null);
    expect(getConnectedAccount(adminSession, admin)).toBeNull();
    clearAccountConnection();
  });
});
