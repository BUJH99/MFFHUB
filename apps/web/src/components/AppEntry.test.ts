import type { ReactElement, ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { elementTree, textContent } from '../test/reactTree';
import { AppEntry } from './AppEntry';
import { AuthButton } from './AuthButton';
import { SplashScreen } from '@/components/SplashScreen';

const hooks = vi.hoisted(() => ({
  values: [] as unknown[],
  index: 0,
  effects: [] as Array<() => void | (() => void)>,
  workspace: { current: null as null | { querySelector: (selector: string) => unknown } },
}));
const accountScope = vi.hoisted(() => ({ userId: null as string | null, generation: 0, ready: true, error: null as string | null }));
vi.mock('@/lib/personalDataScope', () => ({ usePersonalDataScope: () => accountScope, retryAccountSession: vi.fn() }));
const auth = vi.hoisted(() => ({
  getSession: vi.fn(), onAuthStateChange: vi.fn(), signInWithPassword: vi.fn(), signUp: vi.fn(), resetPasswordForEmail: vi.fn(),
  ensureAppProfile: vi.fn(), syncPersonalData: vi.fn(),
  appShell: vi.fn(() => null),
}));

vi.mock('react', async (importOriginal) => ({
  ...await importOriginal<typeof import('react')>(),
  useState: (initial: unknown) => {
    const index = hooks.index++;
    if (!(index in hooks.values)) hooks.values[index] = typeof initial === 'function' ? initial() : initial;
    return [hooks.values[index], (next: unknown) => {
      hooks.values[index] = typeof next === 'function' ? next(hooks.values[index]) : next;
    }];
  },
  useCallback: (callback: unknown) => callback,
  useRef: () => hooks.workspace,
  useId: () => 'auth-entry-test',
  useEffect: (effect: () => void | (() => void)) => { hooks.effects.push(effect); },
}));
vi.mock('react-dom', () => ({ createPortal: (children: ReactNode) => children }));
vi.mock('next/dynamic', () => ({ default: () => auth.appShell }));
vi.mock('next/image', () => ({ default: () => null }));
vi.mock('@/components/SplashScreen', () => ({ SplashScreen: () => null }));
vi.mock('@/lib/supabase', () => ({ hasSupabaseConfig: true, supabase: { auth } }));
vi.mock('@/lib/auth', async (importOriginal) => ({
  ...await importOriginal<typeof import('../lib/auth')>(),
  ensureAppProfile: auth.ensureAppProfile,
}));
vi.mock('@/lib/personalization', () => ({ syncPersonalData: auth.syncPersonalData }));

type Element = ReactElement<Record<string, unknown>>;
const session = { user: { id: 'entry-user', email: 'test_agent@mffdatahub.com', user_metadata: {} } } as Session;

function renderView(component: () => ReactNode) {
  let tree: ReactNode;
  const render = () => { hooks.index = 0; hooks.effects = []; tree = component(); };
  const elements = () => elementTree(tree);
  const find = (predicate: (element: Element) => boolean) => {
    const result = elements().find(predicate);
    if (!result) throw new Error('Expected entry control was not rendered.');
    return result;
  };
  const invoke = async (element: Element, handlerName: string, event?: unknown) => {
    await (element.props[handlerName] as (event: unknown) => unknown)(event);
    render();
  };
  render();
  return { render, elements, find, invoke };
}

beforeEach(() => {
  hooks.values = []; hooks.index = 0; hooks.effects = []; hooks.workspace.current = null;
  Object.assign(accountScope, { userId: null, generation: 0, ready: true, error: null });
  vi.clearAllMocks();
  vi.stubGlobal('document', { body: {} });
  vi.stubGlobal('window', { location: { origin: 'http://localhost:3700' } });
  auth.getSession.mockResolvedValue({ data: { session: null } });
  auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
  auth.ensureAppProfile.mockResolvedValue({ userId: 'entry-user', loginId: 'test_agent', nickname: '테스트 요원', role: 'user' });
  auth.signInWithPassword.mockResolvedValue({ data: { user: session.user, session }, error: null });
  auth.signUp.mockResolvedValue({ data: { user: session.user, session: null }, error: null });
  auth.resetPasswordForEmail.mockResolvedValue({ error: null });
  auth.syncPersonalData.mockResolvedValue(undefined);
});
afterEach(() => vi.unstubAllGlobals());

describe('splash entry flow', () => {
  it('waits for resolved identity and remounts workspace consumers when the account changes', async () => {
    accountScope.ready = false;
    const view = renderView(AppEntry);
    await view.invoke(view.find((element) => element.type === SplashScreen), 'onStart');
    expect(view.elements().some((element) => element.type === auth.appShell)).toBe(false);
    Object.assign(accountScope, { userId: 'alice', generation: 1, ready: true });
    view.render();
    expect(view.find((element) => element.type === auth.appShell).key).toBe('alice:1');
    Object.assign(accountScope, { userId: 'bob', generation: 2 });
    view.render();
    expect(view.find((element) => element.type === auth.appShell).key).toBe('bob:2');
  });
  it('shows the splash alone until start, then mounts the existing workspace', async () => {
    const view = renderView(AppEntry);
    expect(view.elements().some((element) => element.type === auth.appShell)).toBe(false);
    await view.invoke(view.find((element) => element.type === SplashScreen), 'onStart');
    expect(view.elements().some((element) => element.type === SplashScreen)).toBe(false);
    expect(view.elements().some((element) => element.type === auth.appShell)).toBe(true);
  });

  it('connects successful explicit authentication to entry and starts a fresh visit on the splash', async () => {
    const view = renderView(AppEntry);
    const splash = view.find((element) => element.type === SplashScreen);
    const action = splash.props.authAction as Element;
    expect(action.type).toBe(AuthButton);
    expect(action.props.variant).toBe('splash');
    await view.invoke(action, 'onSignedIn');
    expect(view.elements().some((element) => element.type === auth.appShell)).toBe(true);
    hooks.values = [];
    view.render();
    expect(view.elements().some((element) => element.type === SplashScreen)).toBe(true);
  });

  it('moves keyboard focus to the workspace once its deferred content appears and disconnects observation', async () => {
    const observe = vi.fn();
    const disconnect = vi.fn();
    let notify = () => {};
    vi.stubGlobal('MutationObserver', class {
      observe = observe;
      disconnect = disconnect;
      constructor(callback: () => void) { notify = callback; }
    });
    const querySelector = vi.fn<() => unknown>().mockReturnValue(null);
    const view = renderView(AppEntry);
    await view.invoke(view.find((element) => element.type === SplashScreen), 'onStart');
    hooks.workspace.current = { querySelector };
    const cleanup = hooks.effects[0]();
    expect(observe).toHaveBeenCalledWith(hooks.workspace.current, { childList: true, subtree: true });
    const main = { tabIndex: 0, focus: vi.fn() };
    querySelector.mockReturnValue(main);
    notify();
    expect(main.tabIndex).toBe(-1);
    expect(main.focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(disconnect).toHaveBeenCalledOnce();
    cleanup?.();
    expect(disconnect).toHaveBeenCalledTimes(2);
  });
});

describe('reused splash authentication', () => {
  function authView(onSignedIn: () => void) {
    const view = renderView(() => AuthButton({ variant: 'splash', onSignedIn }));
    return {
      ...view,
      open: () => view.invoke(view.find((element) => element.type === 'button'), 'onClick'),
      field: (label: string, value: string) => view.invoke(view.find((element) => element.props.label === label), 'onChange', value),
      submit: () => view.invoke(view.find((element) => element.type === 'form'), 'onSubmit', { preventDefault: vi.fn() }),
    };
  }

  it('keeps dismissal on the splash and enters only after successful login', async () => {
    const onSignedIn = vi.fn();
    const view = authView(onSignedIn);
    await view.open();
    await view.invoke(view.find((element) => typeof element.props.onClose === 'function'), 'onClose');
    expect(onSignedIn).not.toHaveBeenCalled();
    expect(view.elements().some((element) => element.type === 'form')).toBe(false);
    await view.open();
    await view.field('아이디 또는 이메일', 'test_agent');
    await view.field('비밀번호', 'test-password');
    await view.submit();
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: 'test_agent@mffdatahub.com', password: 'test-password' });
    expect(onSignedIn).toHaveBeenCalledOnce();
    expect(view.elements().some((element) => element.type === 'form')).toBe(false);
  });

  it('leaves failed login open without entering the workspace', async () => {
    auth.signInWithPassword.mockResolvedValue({ data: { user: null, session: null }, error: new Error('Invalid login credentials') });
    const onSignedIn = vi.fn();
    const view = authView(onSignedIn);
    await view.open();
    await view.field('아이디 또는 이메일', 'test@example.test');
    await view.field('비밀번호', 'test-password');
    await view.submit();
    expect(onSignedIn).not.toHaveBeenCalled();
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: 'test@example.test', password: 'test-password' });
    expect(textContent(view.find((element) => element.props.role === 'status'))).toContain('아이디·이메일과 비밀번호를 확인해 주세요.');
    expect(view.elements().some((element) => element.type === 'form')).toBe(true);
  });

  it('requests signup with the contact email and waits for email verification', async () => {
    const onSignedIn = vi.fn();
    const view = authView(onSignedIn);
    await view.open();
    await view.invoke(view.find((element) => element.props.mode === 'login'), 'onChange', 'signup');
    await view.field('이메일', 'Test@example.test');
    await view.field('프로필 아이디', 'test_agent');
    await view.field('비밀번호', 'test-password');
    await view.field('닉네임', '테스트 요원');
    const code = 'a'.repeat(32);
    await view.field('회원가입 코드', code);
    await view.submit();
    expect(auth.signUp).toHaveBeenCalledWith({
      email: 'test@example.test', password: 'test-password',
      options: { emailRedirectTo: 'http://localhost:3700/auth/complete', data: { login_id: 'test_agent', nickname: '테스트 요원', signup_invite: code } },
    });
    expect(onSignedIn).not.toHaveBeenCalled();
    expect(textContent(view.find((element) => element.props.role === 'status'))).toContain('가입 확인 링크');
  });

  it('requests recovery by email and leaves the login session alone', async () => {
    const onSignedIn = vi.fn();
    const view = authView(onSignedIn);
    await view.open();
    await view.invoke(view.find((element) => element.type === 'button' && textContent(element) === '비밀번호 찾기'), 'onClick');
    await view.field('가입 이메일', 'test@example.test');
    await view.submit();
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('test@example.test', { redirectTo: 'http://localhost:3700/auth/complete' });
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
    expect(onSignedIn).not.toHaveBeenCalled();
  });

  it('hydrates an existing session without automatic entry and preserves access to the profile', async () => {
    auth.getSession.mockResolvedValue({ data: { session } });
    const onSignedIn = vi.fn();
    const view = authView(onSignedIn);
    hooks.effects[0]();
    await Promise.resolve();
    await Promise.resolve();
    view.render();
    expect(onSignedIn).not.toHaveBeenCalled();
    expect(view.find((element) => element.type === 'button').props['data-signed-in']).toBe(true);
    await view.open();
    expect(view.find((element) => element.props.title === '내 계정')).toBeDefined();
    expect(onSignedIn).not.toHaveBeenCalled();
  });
});
