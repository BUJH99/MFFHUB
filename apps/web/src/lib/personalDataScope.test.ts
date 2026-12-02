import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryStorage } from '../test/memoryStorage';
import { getAccountScope, setAccountScope } from './accountStorage';
import { getPersonalDataScope, getScopedAccessToken, startAccountSession } from './personalDataScope';

const sdk = vi.hoisted(() => ({
  getSession: vi.fn(), refreshSession: vi.fn(), unsubscribe: vi.fn(), headers: vi.fn(), read: vi.fn(),
  callback: null as null | ((event: AuthChangeEvent, session: Session | null) => void),
}));
vi.mock('./supabase', () => {
  const query = {
    select: () => query,
    eq: () => query,
    setHeader: (name: string, value: string) => { sdk.headers(name, value); return query; },
    abortSignal: () => sdk.read(),
  };
  return { supabase: {
    auth: { getSession: sdk.getSession, refreshSession: sdk.refreshSession,
      onAuthStateChange: (callback: typeof sdk.callback) => { sdk.callback = callback; return { data: { subscription: { unsubscribe: sdk.unsubscribe } } }; } },
    from: () => query,
    rpc: () => query,
  } };
});
const session = (id: string, expiresAt = Math.floor(Date.now() / 1000) + 3600): Session => ({
  access_token: `test-${id}-token`, refresh_token: `test-${id}-refresh`, expires_in: 3600, expires_at: expiresAt,
  token_type: 'bearer', user: { id, app_metadata: {}, user_metadata: {}, aud: 'authenticated', created_at: '' },
});
let release: (() => void) | undefined;
beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  sdk.callback = null;
  sdk.getSession.mockResolvedValue({ data: { session: session('alice') }, error: null });
  sdk.refreshSession.mockResolvedValue({ data: { session: session('alice') }, error: null });
  sdk.read.mockResolvedValue({ data: [], error: null });
  const events = new EventTarget();
  vi.stubGlobal('window', { localStorage: createMemoryStorage(), sessionStorage: createMemoryStorage(),
    addEventListener: events.addEventListener.bind(events), removeEventListener: events.removeEventListener.bind(events), dispatchEvent: events.dispatchEvent.bind(events) });
  const documentEvents = new EventTarget();
  vi.stubGlobal('document', { visibilityState: 'visible', addEventListener: documentEvents.addEventListener.bind(documentEvents), removeEventListener: documentEvents.removeEventListener.bind(documentEvents) });
  vi.stubGlobal('navigator', { onLine: true });
  setAccountScope(null);
});
afterEach(() => { release?.(); release = undefined; setAccountScope(null); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('personal account session boundary', () => {
  it('resolves the identity before enabling consumers and pins requests to that identity token', async () => {
    release = startAccountSession();
    expect(getPersonalDataScope().ready).toBe(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(getPersonalDataScope()).toMatchObject({ userId: 'alice', ready: true, error: null });
    expect(sdk.headers).toHaveBeenCalledWith('Authorization', 'Bearer test-alice-token');
    expect(await getScopedAccessToken(getAccountScope())).toBe('test-alice-token');
  });

  it('defers SDK work outside the auth callback and changes scope before the next account is mounted', async () => {
    release = startAccountSession();
    await vi.advanceTimersByTimeAsync(0);
    const count = sdk.read.mock.calls.length;
    const previous = getAccountScope();
    sdk.callback!('SIGNED_IN', session('bob'));
    expect(getAccountScope().userId).toBe('bob');
    expect(getAccountScope().generation).toBeGreaterThan(previous.generation);
    expect(getPersonalDataScope().ready).toBe(false);
    expect(sdk.read).toHaveBeenCalledTimes(count);
    await vi.advanceTimersByTimeAsync(0);
    expect(getPersonalDataScope()).toMatchObject({ userId: 'bob', ready: true });
    expect(sdk.headers).toHaveBeenLastCalledWith('Authorization', 'Bearer test-bob-token');
  });

  it('ignores a stale initial session response after a newer auth event', async () => {
    let finish!: (value: unknown) => void;
    sdk.getSession.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    release = startAccountSession();
    sdk.callback!('SIGNED_IN', session('bob'));
    await vi.advanceTimersByTimeAsync(0);
    finish({ data: { session: session('alice') }, error: null });
    await vi.advanceTimersByTimeAsync(0);
    expect(getPersonalDataScope()).toMatchObject({ userId: 'bob', ready: true });
    expect(getAccountScope().userId).toBe('bob');
  });

  it('rejects a refresh result belonging to an account that was switched away', async () => {
    release = startAccountSession();
    await vi.advanceTimersByTimeAsync(0);
    const alice = getAccountScope();
    sdk.callback!('TOKEN_REFRESHED', session('alice', Math.floor(Date.now() / 1000) - 1));
    let finish!: (value: unknown) => void;
    sdk.refreshSession.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    const token = getScopedAccessToken(alice);
    const rejected = expect(token).rejects.toThrow('Account changed');
    sdk.callback!('SIGNED_IN', session('bob'));
    finish({ data: { session: session('alice') }, error: null });
    await rejected;
    await vi.advanceTimersByTimeAsync(0);
    expect(await getScopedAccessToken()).toBe('test-bob-token');
  });

  it('returns to a separate guest scope on signout and cleans up the session subscription', async () => {
    release = startAccountSession();
    await vi.advanceTimersByTimeAsync(0);
    const previous = getAccountScope();
    sdk.callback!('SIGNED_OUT', null);
    expect(getPersonalDataScope()).toMatchObject({ userId: null, ready: true });
    await expect(getScopedAccessToken(previous)).rejects.toThrow();
    release(); release = undefined;
    expect(sdk.unsubscribe).toHaveBeenCalledOnce();
  });
});
