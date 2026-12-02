
import { elementTree, textContent } from "../test/reactTree";
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import * as React from 'react';
import ts from 'typescript';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isDialogBackdropClick, openModalDialog } from '../lib/useModalDialog';

const source = readFileSync(new URL('./AuthButton.tsx', import.meta.url), 'utf8');
const parsedSource = ts.createSourceFile('AuthButton.tsx', source, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TSX);
const helperNames = ['ModalShell', 'Field', 'AuthTabs', 'AuthSubmitButton', 'AccountSwitchPanel', 'AuthButton'] as const;
type HelperName = typeof helperNames[number];
type Element = React.ReactElement<Record<string, unknown>>;
type Effect = () => void | (() => void);
const functionSources = helperNames.map((name) => {
  const node = parsedSource.statements.find((item): item is ts.FunctionDeclaration => ts.isFunctionDeclaration(item) && item.name?.text === name);
  if (!node) throw new Error(`Missing auth helper ${name}.`);
  const text = node.getText();
  return text.startsWith('export ') ? text : `export ${text}`;
});
const draftDeclaration = parsedSource.statements.find((node) => ts.isVariableStatement(node)
  && node.declarationList.declarations.some((declaration) => ts.isIdentifier(declaration.name) && declaration.name.text === 'emptyDraft'));
if (!draftDeclaration) throw new Error('Missing initial authentication draft.');
const compiledHelpers = ts.transpileModule([draftDeclaration.getText(), ...functionSources].join('\n'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
}).outputText;
const styleNames = Object.fromEntries([...source.matchAll(/styles\.(\w+)/g)].map((match) => [match[1], match[1]]));
const iconNames = source.match(/import\s*\{([^}]+)\}\s*from 'lucide-react'/)?.[1].split(',').map((name) => name.trim()) ?? [];
const nodeRequire = createRequire(import.meta.url);
let nextId = 0;
afterEach(() => vi.unstubAllGlobals());

// Execute the actual UI functions with isolated hooks. No SDK, credentials, network,
// authentication effect, or form submission is loaded or executed by these tests.
function mountHelper(name: HelperName, initialProps: Record<string, unknown>, options: {
  states?: unknown[];
  effects?: boolean;
  configured?: boolean;
  previousOverflow?: string;
  connectedAccount?: { loginId: string; nickname: string };
} = {}) {
  const states = [...(options.states ?? [])];
  const refs: Array<{ current: unknown }> = [];
  const ids: string[] = [];
  const effectDependencies: unknown[][] = [];
  const cleanups: Array<(() => void) | undefined> = [];
  const pendingEffects: Array<{ index: number; effect: Effect }> = [];
  let stateIndex = 0;
  let refIndex = 0;
  let idIndex = 0;
  let effectIndex = 0;
  class MemoryElement {
    focus = vi.fn();
    isConnected = true;
    tabIndex = 0;
    disabled = false;
    getClientRects = () => [{}];
    matches = (selector: string) => selector === ':disabled' && this.disabled;
  }
  const createControl = (options: { tabIndex?: number; disabled?: boolean; visible?: boolean } = {}) => {
    const control = new MemoryElement();
    control.tabIndex = options.tabIndex ?? 0;
    control.disabled = options.disabled ?? false;
    control.getClientRects = () => options.visible === false ? [] : [{}];
    return control;
  };
  const tabCandidates: MemoryElement[] = [];
  const previousFocus = new MemoryElement();
  const heading = new MemoryElement();
  const document = { activeElement: previousFocus, body: { style: { overflow: options.previousOverflow ?? 'scroll' } } };
  const dialog = {
    open: false,
    showModal: vi.fn(() => { dialog.open = true; }),
    close: vi.fn(() => { dialog.open = false; }),
    querySelector: vi.fn(() => heading),
    querySelectorAll: vi.fn(() => tabCandidates),
    getBoundingClientRect: () => ({ left: 100, top: 100, right: 500, bottom: 600 }),
    listeners: new Map<string, (event: unknown) => void>(),
    addEventListener: (type: string, listener: (event: unknown) => void) => { dialog.listeners.set(type, listener); },
    removeEventListener: (type: string) => { dialog.listeners.delete(type); },
  };
  // ModalShell delegates to the shared lifecycle; run the real implementation against this memory DOM.
  vi.stubGlobal('document', document);
  vi.stubGlobal('HTMLElement', MemoryElement);
  const forbiddenAuthCall = vi.fn(() => { throw new Error('Authentication calls are forbidden in UI-only tests.'); });
  const exports: Record<string, unknown> = {};
  const context: { useRef: (initial: unknown) => { current: unknown }; useEffect: (effect: Effect, dependencies: unknown[]) => void } & Record<string, unknown> = {
    exports,
    require: nodeRequire,
    styles: styleNames,
    Image: () => null,
    ...Object.fromEntries(iconNames.map((icon) => [icon, () => null])),
    document,
    HTMLElement: MemoryElement,
    createPortal: (child: React.ReactNode) => child,
    isDialogBackdropClick,
    useModalDialog: (modalOptions: Parameters<typeof openModalDialog>[1]) => {
      const ref = context.useRef(null) as { current: HTMLDialogElement | null };
      context.useEffect(() => (ref.current ? openModalDialog(ref.current, modalOptions) : undefined), []);
      return ref;
    },
    hasSupabaseConfig: options.configured !== false,
    getConnectedAccount: () => options.connectedAccount ?? null,
    supabase: { auth: Object.fromEntries(['getSession', 'onAuthStateChange', 'signInWithPassword', 'signUp', 'updateUser', 'signOut'].map((method) => [method, forbiddenAuthCall])) },
    useState: (initial: unknown) => {
      const index = stateIndex++;
      if (!(index in states)) states[index] = typeof initial === 'function' ? initial() : initial;
      return [states[index], (next: unknown) => { states[index] = typeof next === 'function' ? next(states[index]) : next; }];
    },
    useRef: (initial: unknown) => { const index = refIndex++; refs[index] ??= { current: initial }; return refs[index]; },
    useId: () => { const index = idIndex++; ids[index] ??= `auth-test-${++nextId}`; return ids[index]; },
    useCallback: (callback: unknown) => callback,
    useEffect: (effect: Effect, dependencies: unknown[]) => {
      const index = effectIndex++;
      if (!options.effects) return;
      const previous = effectDependencies[index];
      if (!previous || dependencies.some((value, position) => !Object.is(value, previous[position]))) {
        effectDependencies[index] = [...dependencies];
        pendingEffects.push({ index, effect });
      }
    },
  };
  runInNewContext(compiledHelpers, context);
  const helpers = exports as Record<HelperName, (props: Record<string, unknown>) => React.ReactNode>;
  let props = initialProps;
  let tree: React.ReactNode;
  const render = (nextProps = props) => {
    props = nextProps;
    stateIndex = 0; refIndex = 0; idIndex = 0; effectIndex = 0;
    tree = helpers[name](props);
    for (const element of elementTree(tree)) {
      if (element.type === 'dialog' && element.props.ref) (element.props.ref as { current: unknown }).current = dialog;
    }
    pendingEffects.splice(0).forEach(({ index, effect }) => { cleanups[index]?.(); cleanups[index] = effect() || undefined; });
  };
  const elements = () => elementTree(tree);
  const find = (predicate: (element: Element) => boolean) => {
    const result = elements().find(predicate);
    if (!result) throw new Error(`Expected ${name} UI element was not rendered.`);
    return result;
  };
  const invoke = (element: Element, handlerName: string, event?: unknown) => {
    const handler = element.props[handlerName];
    if (typeof handler !== 'function') throw new Error(`Missing ${handlerName} handler.`);
    handler(event);
    render();
  };
  render();
  return {
    helpers, elements, find, invoke, render, document, dialog, heading, previousFocus, forbiddenAuthCall, createControl,
    keydown: (event: { key: string; shiftKey: boolean; preventDefault: () => void }) => { dialog.listeners.get('keydown')?.(event); },
    setTabCandidates: (controls: MemoryElement[]) => { tabCandidates.splice(0, tabCandidates.length, ...controls); },
    unmount: () => cleanups.forEach((cleanup) => cleanup?.()),
  };
}

function authScreen(options: { mode?: 'login' | 'signup' | 'profile'; signedIn?: boolean; busy?: boolean; status?: string; configured?: boolean; open?: boolean } = {}) {
  const profile = options.signedIn ? { userId: 'test-user', loginId: 'test-agent', nickname: '테스트 요원', role: 'user' } : null;
  return mountHelper('AuthButton', {}, {
    configured: options.configured,
    states: [options.signedIn ? { user: { id: 'test-user' } } : null, profile, options.open ?? true, options.mode ?? 'login',
      { loginId: '', password: '', nickname: '', newPassword: '', signupCode: '' }, options.busy ?? false, options.status ?? '준비됨'],
  });
}

describe('quiet authentication field and submit controls', () => {
  it('associates each label with a stable unique input ID and retains controlled input behavior', () => {
    const onChange = vi.fn();
    const field = mountHelper('Field', { label: '아이디', icon: null, value: 'test-agent', autoComplete: 'username', placeholder: '아이디 입력', onChange });
    const input = field.find((element) => element.type === 'input');
    expect(field.find((element) => element.type === 'label').props.htmlFor).toBe(input.props.id);
    expect(input.props).toMatchObject({ type: 'text', value: 'test-agent', autoComplete: 'username', placeholder: '아이디 입력' });
    expect(field.elements().some((element) => element.props.className === 'revealButton')).toBe(false);
    field.invoke(input, 'onChange', { currentTarget: { value: 'new-agent' } });
    expect(onChange).toHaveBeenCalledWith('new-agent');
    expect(field.find((element) => element.type === 'input').props.id).toBe(input.props.id);
    const other = mountHelper('Field', { label: '닉네임', icon: null, value: '', onChange: vi.fn() });
    expect(other.find((element) => element.type === 'input').props.id).not.toBe(input.props.id);
  });

  it('starts passwords hidden, toggles visibility with accessible controls, and leaves the value unchanged', () => {
    const onChange = vi.fn();
    const field = mountHelper('Field', { label: '비밀번호', type: 'password', icon: null, value: 'ui-only-value', autoComplete: 'current-password', onChange });
    const input = () => field.find((element) => element.type === 'input');
    const toggle = () => field.find((element) => element.props.className === 'revealButton');
    expect(input().props.type).toBe('password');
    expect(toggle().props).toMatchObject({ type: 'button', 'aria-label': '비밀번호 보기', 'aria-pressed': false, 'aria-controls': input().props.id });
    field.invoke(toggle(), 'onClick');
    expect(input().props).toMatchObject({ type: 'text', value: 'ui-only-value', autoComplete: 'current-password' });
    expect(toggle().props).toMatchObject({ 'aria-label': '비밀번호 숨기기', 'aria-pressed': true });
    field.invoke(toggle(), 'onClick');
    expect(input().props.type).toBe('password');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('keeps the invitation code concealed when allowReveal is false', () => {
    const field = mountHelper('Field', { label: '회원가입 코드', type: 'password', allowReveal: false, icon: null, value: '', autoComplete: 'one-time-code', onChange: vi.fn() });
    expect(field.find((element) => element.type === 'input').props).toMatchObject({ type: 'password', autoComplete: 'one-time-code' });
    expect(field.elements().filter((element) => element.type === 'button')).toHaveLength(0);
  });

  it.each([false, true])('exposes the busy=%s submit state without allowing a duplicate submission', (busy) => {
    const submit = mountHelper('AuthSubmitButton', { busy, icon: null, children: '로그인' });
    const button = submit.find((element) => element.type === 'button');
    expect(button.props).toMatchObject({ type: 'submit', disabled: busy, 'aria-busy': busy });
    expect(textContent(button)).toBe(busy ? '처리 중…' : '로그인');
  });
});

describe('quiet authentication tabs and form rendering without authentication', () => {
  it('links tabs to panels with the selected tab as the only tab stop and locks both while busy', () => {
    const onChange = vi.fn();
    const tabs = mountHelper('AuthTabs', { id: 'account', mode: 'login', busy: false, onChange });
    expect(tabs.find((element) => element.props.role === 'tablist').props['aria-label']).toBe('계정 접속 방식');
    const buttons = tabs.elements().filter((element) => element.props.role === 'tab');
    expect(buttons.map(textContent)).toEqual(['로그인', '회원가입']);
    expect(buttons[0].props).toMatchObject({ id: 'account-login-tab', 'aria-selected': true, 'aria-controls': 'account-login-panel', tabIndex: 0, disabled: false });
    expect(buttons[1].props).toMatchObject({ id: 'account-signup-tab', 'aria-selected': false, 'aria-controls': 'account-signup-panel', tabIndex: -1, disabled: false });
    tabs.invoke(buttons[1], 'onClick');
    expect(onChange).toHaveBeenCalledWith('signup');
    tabs.render({ id: 'account', mode: 'signup', busy: true, onChange });
    expect(tabs.elements().filter((element) => element.props.role === 'tab').every((element) => element.props.disabled)).toBe(true);
    expect(tabs.find((element) => element.props.id === 'account-signup-tab').props.tabIndex).toBe(0);
  });

  it.each([
    ['login', 'ArrowRight', 'signup'], ['signup', 'ArrowLeft', 'login'], ['signup', 'Home', 'login'], ['login', 'End', 'signup'],
  ] as const)('moves keyboard focus from %s via %s to %s', (mode, key, expected) => {
    const onChange = vi.fn();
    const focus = vi.fn();
    const querySelector = vi.fn(() => ({ focus }));
    const preventDefault = vi.fn();
    const tabs = mountHelper('AuthTabs', { id: 'account', mode, busy: false, onChange });
    tabs.invoke(tabs.find((element) => element.props.id === `account-${mode}-tab`), 'onKeyDown', { key, preventDefault, currentTarget: { parentElement: { querySelector } } });
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(onChange).toHaveBeenCalledWith(expected);
    expect(querySelector).toHaveBeenCalledWith(`[id="account-${expected}-tab"]`);
    expect(focus).toHaveBeenCalledOnce();
  });

  it('renders two login fields, switches to four signup fields, and keeps a hidden invitation code', () => {
    const screen = authScreen();
    const fields = () => screen.elements().filter((element) => element.type === screen.helpers.Field);
    expect(fields().map((element) => element.props.label)).toEqual(['아이디', '비밀번호']);
    expect(fields().map((element) => element.props.autoComplete)).toEqual(['username', 'current-password']);
    const initialForm = screen.find((element) => element.type === 'form');
    const tabs = screen.find((element) => element.type === screen.helpers.AuthTabs);
    expect(initialForm.props).toMatchObject({ role: 'tabpanel', id: `${tabs.props.id}-login-panel`, 'aria-labelledby': `${tabs.props.id}-login-tab`, 'aria-busy': false });
    expect(initialForm.key).toBe('login');
    expect(screen.elements().filter((element) => element.props.role === 'status')).toHaveLength(0);
    screen.invoke(tabs, 'onChange', 'signup');
    expect(fields().map((element) => element.props.label)).toEqual(['아이디', '비밀번호', '닉네임', '회원가입 코드']);
    expect(fields().map((element) => element.props.autoComplete)).toEqual(['username', 'new-password', 'nickname', 'one-time-code']);
    expect(fields()[3].props).toMatchObject({ type: 'password', allowReveal: false });
    expect(screen.find((element) => element.type === 'form').key).toBe('signup');
    expect(screen.find((element) => element.type === 'form').props).toMatchObject({ id: `${tabs.props.id}-signup-panel`, 'aria-labelledby': `${tabs.props.id}-signup-tab` });
    expect(screen.forbiddenAuthCall).not.toHaveBeenCalled();
  });

  it.each([
    ['로그인 완료', 'success'], ['아이디를 확인해주세요.', 'error'],
  ])('announces a meaningful %s status and hides it again when the draft changes', (status, kind) => {
    const screen = authScreen({ status });
    const message = screen.find((element) => element.props.role === 'status');
    expect(message.props).toMatchObject({ 'data-kind': kind, 'aria-live': 'polite', 'aria-atomic': 'true' });
    expect(textContent(message)).toBe(status);
    screen.invoke(screen.find((element) => element.type === screen.helpers.Field && element.props.label === '아이디'), 'onChange', 'test-agent');
    expect(screen.elements().filter((element) => element.props.role === 'status')).toHaveLength(0);
    expect(screen.find((element) => element.type === screen.helpers.Field && element.props.label === '아이디').props.value).toBe('test-agent');
    expect(screen.forbiddenAuthCall).not.toHaveBeenCalled();
  });

  it('retains the profile form and busy sign-out control without showing login tabs', () => {
    const screen = authScreen({ signedIn: true, mode: 'profile', busy: true });
    expect(screen.find((element) => element.type === screen.helpers.ModalShell).props.title).toBe('내 계정');
    expect(screen.elements().filter((element) => element.type === screen.helpers.Field).map((element) => element.props.label)).toEqual(['닉네임', '새 비밀번호']);
    expect(screen.elements().some((element) => element.type === screen.helpers.AuthTabs)).toBe(false);
    expect(screen.find((element) => element.props.className === 'signOutButton').props.disabled).toBe(true);
    expect(screen.find((element) => element.type === 'form').props['aria-busy']).toBe(true);
    expect(screen.forbiddenAuthCall).not.toHaveBeenCalled();
  });

  it('retains the configuration notice and suppresses unavailable forms without Supabase configuration', () => {
    const screen = authScreen({ configured: false });
    expect(textContent(screen.find((element) => element.props.role === 'status'))).toContain('Supabase 환경변수가 필요합니다.');
    expect(screen.elements().filter((element) => element.type === 'form')).toHaveLength(0);
    expect(screen.elements().some((element) => element.type === screen.helpers.AuthTabs)).toBe(false);
    expect(screen.forbiddenAuthCall).not.toHaveBeenCalled();
  });
});

describe('native authentication modal lifecycle', () => {
  it('opens modally, names its dialog, locks body scroll, and restores both scroll and previous focus on cleanup', () => {
    const modal = mountHelper('ModalShell', { title: '로그인', subtitle: '내 데이터를 이어서 관리하세요.', onClose: vi.fn(), children: null }, { effects: true, previousOverflow: 'auto' });
    const dialog = modal.find((element) => element.type === 'dialog');
    expect(dialog.props).toMatchObject({ 'aria-modal': 'true', 'data-testid': 'auth-dialog' });
    expect(textContent(modal.find((element) => element.props.id === dialog.props['aria-labelledby']))).toBe('로그인');
    expect(textContent(modal.find((element) => element.props.id === dialog.props['aria-describedby']))).toBe('내 데이터를 이어서 관리하세요.');
    expect(modal.dialog.showModal).toHaveBeenCalledOnce();
    expect(modal.dialog.open).toBe(true);
    expect(modal.document.body.style.overflow).toBe('hidden');
    expect(modal.heading.focus).toHaveBeenCalledWith({ preventScroll: true });
    modal.render();
    expect(modal.dialog.showModal).toHaveBeenCalledOnce();
    modal.unmount();
    expect(modal.dialog.close).toHaveBeenCalledOnce();
    expect(modal.dialog.open).toBe(false);
    expect(modal.document.body.style.overflow).toBe('auto');
    expect(modal.previousFocus.focus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it('closes on native Escape cancellation and the explicit close button', () => {
    const onClose = vi.fn();
    const modal = mountHelper('ModalShell', { title: '로그인', subtitle: '', onClose, children: null });
    const preventDefault = vi.fn();
    modal.invoke(modal.find((element) => element.type === 'dialog'), 'onCancel', { preventDefault });
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
    modal.invoke(modal.find((element) => element.props['aria-label'] === '계정 패널 닫기'), 'onClick');
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('closes only for a click outside the dialog bounds, not for inside content or dialog padding', () => {
    const onClose = vi.fn();
    const modal = mountHelper('ModalShell', { title: '로그인', subtitle: '', onClose, children: null });
    const dialog = modal.find((element) => element.type === 'dialog');
    modal.invoke(dialog, 'onClick', { target: {}, currentTarget: modal.dialog, clientX: 50, clientY: 50 });
    modal.invoke(dialog, 'onClick', { target: modal.dialog, currentTarget: modal.dialog, clientX: 300, clientY: 300 });
    expect(onClose).not.toHaveBeenCalled();
    modal.invoke(dialog, 'onClick', { target: modal.dialog, currentTarget: modal.dialog, clientX: 99, clientY: 300 });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('wraps forward Tab from the last eligible control to the first, excluding disabled, hidden, and negative-tabIndex candidates', () => {
    const modal = mountHelper('ModalShell', { title: '로그인', subtitle: '', onClose: vi.fn(), children: null }, { effects: true });
    const first = modal.createControl();
    const last = modal.createControl();
    // Explicit [tabindex] also matches disabled buttons; the runtime filter must exclude them.
    const excluded = [modal.createControl({ disabled: true }), modal.createControl({ tabIndex: -1 }), modal.createControl({ visible: false })];
    modal.setTabCandidates([...excluded, first, last, ...excluded]);
    modal.document.activeElement = last;
    const preventDefault = vi.fn();
    modal.keydown({ key: 'Tab', shiftKey: false, preventDefault });
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(first.focus).toHaveBeenCalledOnce();
    expect(last.focus).not.toHaveBeenCalled();
    expect(excluded.every((control) => control.focus.mock.calls.length === 0)).toBe(true);
  });

  it('wraps Shift+Tab from either the first control or the initially focused heading to the last eligible control', () => {
    const modal = mountHelper('ModalShell', { title: '로그인', subtitle: '', onClose: vi.fn(), children: null }, { effects: true });
    const first = modal.createControl();
    const last = modal.createControl();
    const disabled = modal.createControl({ disabled: true });
    modal.setTabCandidates([first, last, disabled]);
    for (const active of [first, modal.heading]) {
      modal.document.activeElement = active;
      const preventDefault = vi.fn();
      modal.keydown({ key: 'Tab', shiftKey: true, preventDefault });
      expect(preventDefault).toHaveBeenCalledOnce();
    }
    expect(last.focus).toHaveBeenCalledTimes(2);
    expect(first.focus).not.toHaveBeenCalled();
    expect(disabled.focus).not.toHaveBeenCalled();
  });

  it('leaves middle-control Tab, other keys, and an empty eligible control list to the native behavior', () => {
    const modal = mountHelper('ModalShell', { title: '로그인', subtitle: '', onClose: vi.fn(), children: null }, { effects: true });
    const first = modal.createControl();
    const middle = modal.createControl();
    const last = modal.createControl();
    modal.setTabCandidates([first, middle, last]);
    for (const { key, shiftKey, active } of [
      { key: 'Tab', shiftKey: false, active: middle },
      { key: 'Tab', shiftKey: true, active: middle },
      { key: 'Enter', shiftKey: false, active: last },
      { key: 'Escape', shiftKey: false, active: first },
    ]) {
      modal.document.activeElement = active;
      const preventDefault = vi.fn();
      modal.keydown({ key, shiftKey, preventDefault });
      expect(preventDefault).not.toHaveBeenCalled();
    }
    expect(modal.dialog.querySelectorAll).toHaveBeenCalledTimes(2);
    expect([first, middle, last].every((control) => control.focus.mock.calls.length === 0)).toBe(true);
    modal.setTabCandidates([]);
    const preventDefault = vi.fn();
    modal.keydown({ key: 'Tab', shiftKey: true, preventDefault });
    expect(preventDefault).not.toHaveBeenCalled();
  });
});

describe('account switch controls', () => {
  const session = { user: { id: 'active-user' } };

  it('offers an administrator one connection and hides the feature for a standalone standard user', () => {
    const admin = mountHelper('AccountSwitchPanel', { session, profile: { userId: 'active-user', role: 'admin' } });
    expect(admin.elements().some((element) => element.type === 'button' && textContent(element).includes('일반 계정 추가'))).toBe(true);
    const user = mountHelper('AccountSwitchPanel', { session, profile: { userId: 'active-user', role: 'user' } });
    expect(user.elements()).toHaveLength(0);
  });

  it('only offers the return switch while viewing the connected standard account', () => {
    const view = mountHelper('AccountSwitchPanel', { session, profile: { userId: 'active-user', role: 'user' } }, {
      connectedAccount: { loginId: 'admin', nickname: 'Admin' },
    });
    expect(view.find((element) => element.props['aria-label'] === 'admin 계정으로 전환').type).toBe('button');
    expect(view.elements().filter((element) => element.type === 'button')).toHaveLength(1);
  });
});

describe('preserved authentication and synchronization contracts', () => {
  const compact = (value: string) => value.replace(/\s+/g, '');
  const callArgument = (expression: string) => {
    let result: string | undefined;
    const visit = (node: ts.Node) => {
      if (ts.isCallExpression(node) && node.expression.getText() === expression) result = node.arguments[0]?.getText();
      ts.forEachChild(node, visit);
    };
    visit(parsedSource);
    if (!result) throw new Error(`Missing ${expression} payload.`);
    return compact(result);
  };

  it('preserves the existing password sign-in and username-to-email mapping', () => {
    expect(callArgument('supabase.auth.signInWithPassword')).toBe(compact('{ email: loginIdToAuthEmail(draft.loginId), password: draft.password, }'));
    expect(source).toContain('validateLoginId(draft.loginId)');
    expect(source).toContain('validatePassword(draft.password)');
    expect(source).toContain("setDraft((current) => ({ ...current, password: '' }))");
  });

  it('preserves signup metadata and validation without sending the invitation code to the auth provider', () => {
    expect(callArgument('supabase.auth.signUp')).toBe(compact('{ email: loginIdToAuthEmail(loginId), password: draft.password, options: { data: { login_id: loginId, nickname, }, }, }'));
    expect(source).toContain('const loginId = normalizeLoginId(draft.loginId)');
    expect(source).toContain('validateSignupCode(draft.signupCode)');
    expect(source.indexOf('validateSignupCode(draft.signupCode)')).toBeLessThan(source.indexOf('supabase.auth.signUp('));
    expect(callArgument('supabase.auth.signUp')).not.toContain('signupCode');
    expect(source).toContain("setDraft((current) => ({ ...current, password: '', signupCode: '' }))");
  });

  it('preserves profile updates, profile hydration, and auth listener cleanup', () => {
    expect(callArgument('supabase.auth.updateUser')).toBe(compact('{ data: { login_id: nextProfile.loginId, nickname: nextProfile.nickname, }, ...(password ? { password } : {}), }'));
    expect(source).toContain('await updateAppProfile(profile.userId, nickname)');
    expect(source).toContain('await ensureAppProfile(user)');
    expect(source).toContain('createProfileFallback(user)');
    expect(source).toContain('supabase.auth.getSession()');
    expect(source).toContain('supabase.auth.onAuthStateChange');
    expect(source).toContain('listener.subscription.unsubscribe()');
    expect(source).toContain('await supabase.auth.signOut()');
    expect(source).toContain('setDraft(emptyDraft)');
  });
});
