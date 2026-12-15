
import { elementTree, textContent } from "../test/reactTree";
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import * as React from 'react';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import * as inventoryHelpers from '../lib/ctpInventory';
import * as viewHelpers from '../lib/ctpInventoryView';

const source = readFileSync(new URL('./CtpInventoryPanel.tsx', import.meta.url), 'utf8');
const output = ts.transpileModule(`${source}\nexport { CountStepper as TestCountStepper };`, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
}).outputText;
const confirmOutput = ts.transpileModule(readFileSync(new URL('./ui/ConfirmDialog.tsx', import.meta.url), 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
}).outputText;
const storeOutput = ts.transpileModule(readFileSync(new URL('../lib/ctpInventoryStore.ts', import.meta.url), 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
}).outputText;
const nodeRequire = createRequire(import.meta.url);
const styles = Object.fromEntries([...source.matchAll(/styles\.(\w+)/g)].map((match) => [match[1], match[1]]));
const accountPageStyles = Object.fromEntries([...source.matchAll(/accountPage\.(\w+)/g)].map((match) => [match[1], match[1]]));
type HeaderMetric = { label: string; value: string | number; suffix?: string; testId?: string };
// Stand-in for the shared presentational header (covered by its own render suite):
// it keeps the caller's metric values and test ids reachable from this tree.
function TestHeader({ headingId, title, primary, secondary }: { headingId: string; title: string; primary: HeaderMetric; secondary: HeaderMetric[] }) {
  return React.createElement('header', { 'data-testid': 'account-section-header' },
    React.createElement('h1', { id: headingId }, title),
    ...[primary, ...secondary].map((metric) => React.createElement('div', { key: metric.label },
      React.createElement('span', null, metric.label),
      React.createElement('strong', { 'data-testid': metric.testId }, metric.value),
      metric.suffix ? React.createElement('span', null, metric.suffix) : null)));
}
const storageKey = 'mff-data-hub:ctp-inventory:v1';
const cookieKey = 'mff_ctp_inventory_v1';
type Element = React.ReactElement<Record<string, unknown>>;
type Effect = () => void | (() => void);
type Scope = { states: unknown[]; refs: Array<{ current: unknown }>; dependencies: unknown[][]; cleanups: Array<(() => void) | undefined>; stateIndex: number; refIndex: number; effectIndex: number };
function sampleInventory() {
  return inventoryHelpers.createDefaultCtpInventory().map((entry) => {
    if (entry.ctpId === 'rage') return { ...entry, normal: 8, mighty: 3, brilliant: 1 };
    if (entry.ctpId === 'insight') return { ...entry, normal: 7, mighty: 2, brilliant: 1 };
    if (entry.ctpId === 'greed') return { ...entry, normal: 5, mighty: 1 };
    return entry;
  });
}
type MemoryOptions = {
  stored?: string | null;
  cookie?: string;
  hydrate?: boolean;
  localReadFailure?: boolean;
  localWriteFailure?: boolean;
  cookieReadFailure?: boolean;
  cookieWriteFailure?: boolean;
  fallbackWriteFailure?: boolean;
};

// Execute the actual panel, hook and nested stepper with memory-only storage.
// The small renderer keeps hook scopes separate when the active cell changes;
// browser QA remains responsible for native layout and dialog focus trapping.
function interactiveInventory(options: MemoryOptions = {}) {
  const scopes = new Map<string, Scope>();
  let currentScope: Scope;
  let seenScopes = new Set<string>();
  const pendingEffects: Array<() => void> = [];
  let autoFlush = options.hydrate !== false;
  const local = new Map<string, string>();
  const fallback = new Map<string, string>();
  if (options.stored != null) local.set(storageKey, options.stored);
  local.set('unrelated-key', 'preserve-me');
  let cookie = options.cookie ?? '';
  const writes: Array<{ key: string; value: string }> = [];
  const cookieWrites: string[] = [];
  const listeners = new Map<string, Set<(event?: unknown) => void>>();
  const focused: string[] = [];
  const selected: string[] = [];
  let showCalls = 0;
  let closeCalls = 0;
  const controls = new Map<string, { focus: () => void; select: () => void }>();
  const control = (id: string) => {
    if (!controls.has(id)) controls.set(id, { focus: () => focused.push(id), select: () => selected.push(id) });
    return controls.get(id)!;
  };
  const dialog = { open: false, showModal() { this.open = true; showCalls += 1; }, close() { this.open = false; closeCalls += 1; } };
  const inScope = <T,>(key: string, render: () => T): T => {
    if (!scopes.has(key)) scopes.set(key, { states: [], refs: [], dependencies: [], cleanups: [], stateIndex: 0, refIndex: 0, effectIndex: 0 });
    const previous = currentScope;
    currentScope = scopes.get(key)!;
    currentScope.stateIndex = 0; currentScope.refIndex = 0; currentScope.effectIndex = 0;
    seenScopes.add(key);
    try { return render(); } finally { currentScope = previous; }
  };
  const memoryReact = {
    ...React,
    useState: (initial: unknown) => {
      const scope = currentScope;
      const index = scope.stateIndex++;
      if (!(index in scope.states)) scope.states[index] = typeof initial === 'function' ? initial() : initial;
      return [scope.states[index], (next: unknown) => {
        scope.states[index] = typeof next === 'function' ? next(scope.states[index]) : next;
      }];
    },
    useRef: (initial: unknown) => {
      const scope = currentScope;
      const index = scope.refIndex++;
      scope.refs[index] ??= { current: initial };
      return scope.refs[index];
    },
    useMemo: (factory: () => unknown) => factory(),
    useCallback: (callback: unknown) => callback,
    useEffect: (effect: Effect, dependencies: unknown[]) => {
      const scope = currentScope;
      const index = scope.effectIndex++;
      const previous = scope.dependencies[index];
      if (!previous || dependencies.some((value, dependencyIndex) => !Object.is(value, previous[dependencyIndex]))) {
        scope.dependencies[index] = [...dependencies];
        pendingEffects.push(() => { scope.cleanups[index]?.(); scope.cleanups[index] = effect() || undefined; });
      }
    },
  };
  // Run the real shared confirmation dialog in the same memory renderer; its native
  // lifecycle is reduced to open/close on the dialog double.
  const confirmExports: Record<string, unknown> = {};
  runInNewContext(confirmOutput, {
    exports: confirmExports,
    require: (request: string) => {
      if (request === 'react') return memoryReact;
      if (request === '@/lib/useModalDialog') {
        return { useModalDialog: () => {
          const ref = memoryReact.useRef(null) as { current: typeof dialog | null };
          memoryReact.useEffect(() => {
            const target = ref.current;
            if (!target) return undefined;
            target.showModal();
            return () => { if (target.open) target.close(); };
          }, []);
          return ref;
        } };
      }
      return nodeRequire(request);
    },
  });
  const TestConfirmDialog = confirmExports.ConfirmDialog as (props: Record<string, unknown>) => React.ReactElement;
  const exports: Record<string, unknown> = {};
  const panelContext: Record<string, unknown> = {
    exports,
    window: {
      localStorage: {
        getItem: (key: string) => { if (options.localReadFailure) throw new Error('local read blocked'); return local.get(key) ?? null; },
        setItem: (key: string, value: string) => { if (options.localWriteFailure) throw new Error('local write blocked'); local.set(key, value); writes.push({ key, value }); },
      },
      addEventListener: (name: string, listener: (event?: unknown) => void) => {
        if (!listeners.has(name)) listeners.set(name, new Set());
        listeners.get(name)!.add(listener);
      },
      removeEventListener: (name: string, listener: (event?: unknown) => void) => listeners.get(name)?.delete(listener),
    },
    document: {
      get cookie() { if (options.cookieReadFailure) throw new Error('cookie read blocked'); return cookie; },
      set cookie(value: string) {
        if (options.cookieWriteFailure) throw new Error('cookie write blocked');
        cookieWrites.push(value);
        const pair = value.split(';')[0];
        const name = pair.split('=')[0];
        cookie = [...cookie.split('; ').filter((part) => part && !part.startsWith(`${name}=`)), pair].join('; ');
      },
    },
    require: (request: string) => {
      if (request === 'react') return memoryReact;
      if (request === '@/lib/ctpInventoryStore') {
        const storeExports: Record<string, unknown> = {};
        const panelRequire = panelContext.require as (inner: string) => unknown;
        runInNewContext(storeOutput, {
          exports: storeExports, window: panelContext.window, document: panelContext.document,
          require: (inner: string) => (inner === './accountStorage' ? panelRequire('@/lib/accountStorage') : inner === './ctpInventory' ? inventoryHelpers : nodeRequire(inner)),
        });
        return storeExports;
      }
      if (request === '@/lib/accountStorage') return {
        accountStorage: {
          getItem: (key: string) => { if (fallback.has(key)) return fallback.get(key); if (options.localReadFailure) throw new Error('local read blocked'); return local.get(key) ?? null; },
          setItem: (key: string, value: string) => { if (options.localWriteFailure) throw new Error('local write blocked'); local.set(key, value); writes.push({ key, value }); },
        },
        getAccountScope: () => ({ userId: null, generation: 0 }),
        getScopedTransportKey: (key: string) => key,
        hasScopedAccountValue: () => false,
        isAccountValueRemoved: () => false,
        isAccountStorageEvent: (event: { key: string | null }, key: string) => event.key === key || event.key === null,
        writeAccountFallbackValue: (key: string, value: string) => { if (options.fallbackWriteFailure) return false; fallback.set(key, value); return true; },
      };
      if (request === '@/components/ui/MffImage') return () => null;
      if (request === '@/components/ui/ConfirmDialog') return { ConfirmDialog: TestConfirmDialog };
      if (request === '@/lib/ctpInventory') return inventoryHelpers;
      if (request === '@/lib/ctpInventoryView') return viewHelpers;
      if (request === '@mff-data-hub/data') return { thanosvibsItemIconUrl: (name: string) => `/test/${name}.png` };
      if (request === './AccountSectionHeader') return { AccountSectionHeader: TestHeader };
      if (request === './AccountPage.module.css') return accountPageStyles;
      if (request.endsWith('.module.css')) return styles;
      return nodeRequire(request);
    },
  };
  runInNewContext(output, panelContext);
  const Panel = exports.CtpInventoryPanel as () => React.ReactElement;
  const Stepper = exports.TestCountStepper as (props: Record<string, unknown>) => React.ReactElement;
  const expand = (node: unknown): React.ReactNode => {
    if (Array.isArray(node)) return node.map(expand);
    if (!React.isValidElement<Record<string, unknown>>(node)) return node as React.ReactNode;
    if (node.type === Stepper) return inScope(`stepper:${String(node.props.label)}`, () => expand(Stepper(node.props)));
    if (node.type === TestConfirmDialog) return inScope('confirm-dialog', () => expand(TestConfirmDialog(node.props)));
    if (node.type === TestHeader) return expand(TestHeader(node.props as unknown as Parameters<typeof TestHeader>[0]));
    return React.cloneElement(node, {}, expand(node.props.children));
  };
  let tree: React.ReactNode;
  const render = () => {
    for (let pass = 0; pass < 10; pass += 1) {
      seenScopes = new Set();
      tree = inScope('panel', () => expand(Panel()));
      for (const [key, scope] of scopes) {
        if (!seenScopes.has(key)) { scope.cleanups.forEach((cleanup) => cleanup?.()); scopes.delete(key); }
      }
      for (const element of elementTree(tree)) {
        const reference = element.props.ref as { current: unknown } | undefined;
        if (!reference) continue;
        if (element.type === 'dialog') reference.current = dialog;
        else if (element.type === 'input') reference.current = control(element.props.type === 'search' ? 'search' : String(element.props['aria-label']));
        else if (element.type === 'button') reference.current = control('reset-button');
      }
      if (!autoFlush || !pendingEffects.length) return;
      pendingEffects.splice(0).forEach((effect) => effect());
    }
    throw new Error('CTP inventory effects did not settle.');
  };
  const elements = () => elementTree(tree);
  const find = (predicate: (element: Element) => boolean) => {
    const element = elements().find(predicate);
    if (!element) throw new Error('Expected inventory element was not rendered.');
    return element;
  };
  const invoke = (element: Element, name = 'onClick', event?: unknown) => {
    const handler = element.props[name];
    if (typeof handler !== 'function') throw new Error(`Missing ${name} handler.`);
    handler(event);
    render();
  };
  const testId = (id: string) => find((element) => element.props['data-testid'] === id);
  const input = () => find((element) => element.type === 'input' && element.props.type === 'number');
  const rows = () => elements().filter((element) => element.type === 'li' && element.props['data-ctp-id']);
  const activeRow = () => find((element) => element.type === 'li' && element.props['data-active'] === true);
  const row = (ctpId: string, grade: inventoryHelpers.CtpGrade) => {
    const column = find((element) => element.props['data-grade'] === grade);
    const match = elementTree(column).find((element) => element.type === 'li' && element.props['data-ctp-id'] === ctpId);
    if (!match) throw new Error(`Missing ${ctpId}/${grade} row.`);
    return match;
  };
  const buttonWithText = (text: string) => find((element) => element.type === 'button' && textContent(element) === text);
  render();

  return {
    writes, cookieWrites, focused, selected, elements, find, invoke, testId, input, rows, activeRow, row,
    hydrate: () => { autoFlush = true; render(); },
    activate: (ctpId: string, grade: inventoryHelpers.CtpGrade) => {
      const target = row(ctpId, grade);
      if (!target.props['data-active']) invoke(elementTree(target).find((element) => element.props.className === 'rowButton')!);
    },
    change: (value: string) => invoke(input(), 'onChange', { target: { value } }),
    step: (direction: '증가' | '감소') => invoke(find((element) => element.type === 'button' && element.props['aria-label'] === `${input().props['aria-label']} ${direction}`)),
    search: (value: string) => { control('search').focus(); invoke(find((element) => element.type === 'input' && element.props.type === 'search'), 'onChange', { target: { value } }); },
    filter: (id: string) => { control(`filter:${id}`).focus(); invoke(find((element) => element.type === 'button' && element.key === id && 'aria-pressed' in element.props)); },
    overallTotal: () => Number(textContent(testId('ctp-overall-total'))),
    roleTotals: () => ['pve', 'semi-pve', 'pvp', 'semi-pvp', 'support', 'other'].map((role) => Number(textContent(testId(`ctp-role-total-${role}`)))),
    gradeTotals: () => ['normal', 'mighty', 'brilliant'].map((grade) => Number(textContent(testId(`ctp-total-${grade}`)))),
    subtotal: (grade: string, group: string) => Number(textContent(testId(`ctp-subtotal-${grade}-${group}`))),
    openReset: () => invoke(find((element) => element.props.className === 'resetButton')),
    cancelReset: () => invoke(buttonWithText('취소')),
    confirmReset: () => invoke(buttonWithText('전체 수량 초기화')),
    dialogState: () => ({ open: dialog.open, showCalls, closeCalls }),
    stored: () => local.get(storageKey) ? JSON.parse(local.get(storageKey)!) as inventoryHelpers.CtpInventoryEntry[] : null,
    cookieStored: () => {
      const pair = cookie.split('; ').find((part) => part.startsWith(`${cookieKey}=`));
      return pair ? JSON.parse(decodeURIComponent(pair.slice(cookieKey.length + 1))) as inventoryHelpers.CtpInventoryEntry[] : null;
    },
    setStored: (inventory: inventoryHelpers.CtpInventoryEntry[]) => local.set(storageKey, JSON.stringify(inventory)),
    emit: (name: string, event?: unknown) => { listeners.get(name)?.forEach((listener) => listener(event)); render(); },
    unrelated: () => local.get('unrelated-key'),
    unmount: () => scopes.forEach((scope) => scope.cleanups.forEach((cleanup) => cleanup?.())),
    listenerCount: () => [...listeners.values()].reduce((sum, set) => sum + set.size, 0),
  };
}

describe('CTP inventory chapter rendering and editing with actual handlers', () => {
  it('renders three grades with the same six chapters and fifteen rows, starting with real zero defaults', () => {
    const panel = interactiveInventory();
    expect(panel.find((element) => element.props.id === 'ctp-inventory-title').props.children).toBe('CTP');
    expect(source).toContain('icon="ctp"');
    expect(textContent(panel.testId('account-section-header'))).toContain('전체 보유');
    const reset = panel.find((element) => element.props.className === 'resetButton');
    expect(reset.props['aria-label']).toBe('수량 일괄 초기화');
    expect(textContent(reset)).toBe('');
    expect(panel.elements().filter((element) => element.props['data-grade']).map((element) => element.props['data-grade'])).toEqual(['normal', 'mighty', 'brilliant']);
    expect(panel.rows()).toHaveLength(45);
    expect(panel.elements().filter((element) => element.type === 'h3' && String(element.props.id).startsWith('ctp-group-'))).toHaveLength(18);
    for (const grade of ['normal', 'mighty', 'brilliant']) {
      expect(panel.elements().filter((element) => element.type === 'h3' && String(element.props.id).startsWith(`ctp-group-${grade}-`)).map(textContent)).toEqual(['PVE', 'SEMI PVE', 'PVP', 'SEMI PVP', 'Support', '기타']);
    }
    expect(panel.gradeTotals()).toEqual([0, 0, 0]);
    expect(panel.overallTotal()).toBe(0);
    expect(panel.roleTotals()).toEqual([0, 0, 0, 0, 0, 0]);
    expect(panel.elements().filter((element) => element.type === 'input' && element.props.type === 'number')).toHaveLength(1);
    expect(panel.input().props).toMatchObject({ 'aria-label': 'Rage 일반 수량', value: 0, disabled: false });
    expect(panel.elements().filter((element) => element.props.className === 'rowButton')).toHaveLength(44);
    expect(panel.elements().filter((element) => element.props['data-active'] === true)).toHaveLength(1);
    expect(textContent(panel.testId('ctp-inventory'))).not.toContain('예시 데이터');
    expect(panel.writes).toHaveLength(0);
    expect(panel.cookieWrites).toHaveLength(0);
  });

  it('summarizes the saved inventory across all grades in the overall total and six role totals', () => {
    const panel = interactiveInventory({ stored: JSON.stringify(sampleInventory()) });
    expect(panel.overallTotal()).toBe(28);
    expect(panel.roleTotals()).toEqual([12, 0, 6, 0, 10, 0]);
    expect(panel.roleTotals().reduce((sum, total) => sum + total, 0)).toBe(panel.overallTotal());
    expect(panel.writes).toHaveLength(0);
    expect(panel.cookieWrites).toHaveLength(0);
  });

  it('keeps semi-PVE and semi-PVP quantities separate from their main role totals without changing the inventory total', () => {
    const inventory = sampleInventory().map((entry) => {
      if (entry.ctpId === 'judgement') return { ...entry, normal: 2, mighty: 1, brilliant: 1 };
      if (entry.ctpId === 'authority') return { ...entry, normal: 3, mighty: 2, brilliant: 1 };
      if (entry.ctpId === 'transcendence') return { ...entry, normal: 4, mighty: 1, brilliant: 1 };
      return entry;
    });
    const panel = interactiveInventory({ stored: JSON.stringify(inventory) });
    expect(panel.overallTotal()).toBe(44);
    expect(panel.roleTotals()).toEqual([12, 4, 6, 6, 10, 6]);
    expect(panel.roleTotals().reduce((sum, total) => sum + total, 0)).toBe(panel.overallTotal());
    expect(panel.stored()).toEqual(inventory);
    expect(panel.writes).toHaveLength(0);
    expect(panel.cookieWrites).toHaveLength(0);
  });

  it('updates the overall total and only the affected role total when quantities in any grade are edited', () => {
    const panel = interactiveInventory({ stored: JSON.stringify(sampleInventory()) });
    panel.activate('greed', 'mighty');
    panel.step('증가');
    expect(panel.overallTotal()).toBe(29);
    expect(panel.roleTotals()).toEqual([12, 0, 7, 0, 10, 0]);
    panel.activate('rage', 'brilliant');
    panel.change('2');
    expect(panel.overallTotal()).toBe(30);
    expect(panel.roleTotals()).toEqual([13, 0, 7, 0, 10, 0]);
    panel.activate('insight', 'normal');
    panel.change('9');
    expect(panel.overallTotal()).toBe(32);
    expect(panel.roleTotals()).toEqual([13, 0, 7, 0, 12, 0]);
    panel.activate('patience', 'mighty');
    panel.change('4');
    expect(panel.overallTotal()).toBe(36);
    expect(panel.roleTotals()).toEqual([13, 0, 7, 0, 12, 4]);
    panel.activate('judgement', 'normal');
    panel.change('3');
    expect(panel.overallTotal()).toBe(39);
    expect(panel.roleTotals()).toEqual([13, 3, 7, 0, 12, 4]);
    panel.activate('authority', 'brilliant');
    panel.change('2');
    expect(panel.overallTotal()).toBe(41);
    expect(panel.roleTotals()).toEqual([13, 3, 7, 2, 12, 4]);
  });

  it('protects existing saved values from edits and writes before hydration is ready', () => {
    const panel = interactiveInventory({ stored: JSON.stringify(sampleInventory()), hydrate: false });
    expect(panel.input().props.disabled).toBe(true);
    expect(panel.find((element) => element.props.className === 'resetButton').props.disabled).toBe(true);
    expect(panel.elements().filter((element) => element.props.className === 'rowButton').every((element) => element.props.disabled === true)).toBe(true);
    panel.change('99');
    expect(panel.writes).toHaveLength(0);
    expect(panel.cookieWrites).toHaveLength(0);
    panel.hydrate();
    expect(panel.gradeTotals()).toEqual([20, 6, 2]);
    expect(panel.input().props.value).toBe(8);
    expect(panel.stored()).toEqual(sampleInventory());
    expect(panel.writes).toHaveLength(0);
  });

  it('edits only the chosen CTP and grade and persists the existing v1 storage shape', () => {
    const initial = sampleInventory();
    const panel = interactiveInventory({ stored: JSON.stringify(initial) });
    panel.activate('greed', 'mighty');
    expect(panel.input().props).toMatchObject({ 'aria-label': 'Greed 강력 수량', value: 1 });
    expect(panel.focused.at(-1)).toBe('Greed 강력 수량');
    expect(panel.selected.at(-1)).toBe('Greed 강력 수량');
    panel.step('증가');
    expect(panel.gradeTotals()).toEqual([20, 7, 2]);
    expect(panel.subtotal('mighty', 'pvp')).toBe(2);
    panel.change('4');
    const expected = initial.map((entry) => entry.ctpId === 'greed' ? { ...entry, mighty: 4 } : entry);
    expect(panel.stored()).toEqual(expected);
    expect(panel.cookieStored()).toEqual(expected);
    expect(panel.writes.every((write) => write.key === storageKey)).toBe(true);
    expect(panel.stored()).toHaveLength(15);
    expect(Object.keys(panel.stored()![0]).sort()).toEqual(['brilliant', 'ctpId', 'mighty', 'normal']);
    expect(panel.unrelated()).toBe('preserve-me');
  });

  it('keeps quantities nonnegative and integer-valued and handles direct empty or invalid input safely', () => {
    const panel = interactiveInventory();
    expect(panel.find((element) => element.props['aria-label'] === 'Rage 일반 수량 감소').props.disabled).toBe(true);
    panel.step('증가'); panel.step('감소');
    expect(panel.input().props.value).toBe(0);
    panel.change('-5');
    expect(panel.input().props.value).toBe(0);
    panel.change('2.6');
    expect(panel.input().props.value).toBe(3);
    panel.change('invalid');
    expect(panel.input().props.value).toBe(3);
    panel.change('');
    expect(panel.input().props.value).toBe(0);
  });

  it('filters all three columns together while retaining full-inventory grade totals and matched-row subtotals', () => {
    const panel = interactiveInventory({ stored: JSON.stringify(sampleInventory()) });
    panel.search('분노');
    expect(panel.rows()).toHaveLength(3);
    expect(panel.gradeTotals()).toEqual([20, 6, 2]);
    expect(panel.overallTotal()).toBe(28);
    expect(panel.roleTotals()).toEqual([12, 0, 6, 0, 10, 0]);
    expect(['normal', 'mighty', 'brilliant'].map((grade) => panel.subtotal(grade, 'pve'))).toEqual([8, 3, 1]);
    expect(textContent(panel.find((element) => element.props.className === 'resultStatus'))).toContain('검색 결과 1종');
    panel.filter('pvp');
    expect(panel.rows()).toHaveLength(0);
    expect(panel.elements().filter((element) => element.props.className === 'empty')).toHaveLength(3);
    expect(panel.overallTotal()).toBe(28);
    expect(panel.roleTotals()).toEqual([12, 0, 6, 0, 10, 0]);
    panel.invoke(panel.find((element) => element.type === 'button' && textContent(element) === '검색 및 필터 초기화'));
    expect(panel.rows()).toHaveLength(45);
    expect(panel.find((element) => element.key === 'all' && 'aria-pressed' in element.props).props['aria-pressed']).toBe(true);
    expect(panel.gradeTotals()).toEqual([20, 6, 2]);
    expect(panel.overallTotal()).toBe(28);
    expect(panel.roleTotals()).toEqual([12, 0, 6, 0, 10, 0]);
    expect(panel.writes).toHaveLength(0);
  });

  it.each([
    ['심판', 'pve', 'semi-pve', 'judgement'],
    ['권능', 'pvp', 'semi-pvp', 'authority'],
  ] as const)('keeps the %s search within its own semi-role filter without changing saved data or header totals', (query, mainRole, semiRole, ctpId) => {
    const inventory = sampleInventory().map((entry) => {
      if (entry.ctpId === 'judgement') return { ...entry, normal: 2 };
      if (entry.ctpId === 'authority') return { ...entry, mighty: 3 };
      return entry;
    });
    const panel = interactiveInventory({ stored: JSON.stringify(inventory) });
    panel.search(query);
    panel.filter(mainRole);
    expect(panel.rows()).toHaveLength(0);
    expect(panel.overallTotal()).toBe(33);
    expect(panel.roleTotals()).toEqual([12, 2, 6, 3, 10, 0]);
    panel.filter(semiRole);
    expect(panel.rows()).toHaveLength(3);
    expect(panel.rows().every((row) => row.props['data-ctp-id'] === ctpId)).toBe(true);
    expect(panel.overallTotal()).toBe(33);
    expect(panel.roleTotals()).toEqual([12, 2, 6, 3, 10, 0]);
    expect(panel.stored()).toEqual(inventory);
    expect(panel.writes).toHaveLength(0);
    expect(panel.cookieWrites).toHaveLength(0);
  });

  it('does not steal focus when a previously active cell reappears after search or filtering', () => {
    const panel = interactiveInventory();
    panel.activate('insight', 'mighty');
    expect(panel.focused.at(-1)).toBe('Insight 강력 수량');
    panel.search('분노');
    panel.search('');
    expect(panel.focused.at(-1)).toBe('search');
    panel.filter('pve'); panel.filter('all');
    expect(panel.focused.at(-1)).toBe('filter:all');
    panel.activate('rage', 'brilliant');
    expect(panel.focused.at(-1)).toBe('Rage 찬란 수량');
  });

  it('requires confirmation before resetting every grade, including CTPs hidden by filters', () => {
    const initial = sampleInventory();
    const panel = interactiveInventory({ stored: JSON.stringify(initial) });
    panel.filter('pve'); panel.search('분노');
    panel.openReset();
    expect(panel.dialogState()).toMatchObject({ open: true, showCalls: 1 });
    expect(panel.writes).toHaveLength(0);
    expect(panel.stored()).toEqual(initial);
    panel.cancelReset();
    expect(panel.dialogState().open).toBe(false);
    expect(panel.focused.at(-1)).toBe('reset-button');
    expect(panel.stored()).toEqual(initial);
    expect(panel.overallTotal()).toBe(28);
    expect(panel.roleTotals()).toEqual([12, 0, 6, 0, 10, 0]);
    panel.openReset();
    panel.confirmReset();
    expect(panel.dialogState().open).toBe(false);
    expect(panel.stored()).toEqual(inventoryHelpers.createDefaultCtpInventory());
    expect(panel.cookieStored()).toEqual(inventoryHelpers.createDefaultCtpInventory());
    expect(panel.gradeTotals()).toEqual([0, 0, 0]);
    expect(panel.overallTotal()).toBe(0);
    expect(panel.roleTotals()).toEqual([0, 0, 0, 0, 0, 0]);
    expect(panel.unrelated()).toBe('preserve-me');
  });

  it('supports native reset cancellation through the shared confirmation dialog', () => {
    const panel = interactiveInventory({ stored: JSON.stringify(sampleInventory()) });
    panel.openReset();
    const dialog = panel.find((element) => element.type === 'dialog');
    expect(dialog.props).toMatchObject({ 'aria-labelledby': 'ctp-reset-title', 'aria-describedby': 'ctp-reset-description' });
    expect(textContent(panel.find((element) => element.props.id === 'ctp-reset-description'))).toContain('되돌릴 수 없음');
    expect(panel.find((element) => element.type === 'button' && textContent(element) === '취소').props.autoFocus).toBe(true);
    let prevented = false;
    panel.invoke(dialog, 'onCancel', { preventDefault: () => { prevented = true; } });
    expect(prevented).toBe(true);
    expect(panel.dialogState().open).toBe(false);
    expect(panel.focused.at(-1)).toBe('reset-button');
    expect(panel.writes).toHaveLength(0);
  });
});

describe('CTP inventory persistence and hydration safeguards', () => {
  const cookie = `${cookieKey}=${encodeURIComponent(JSON.stringify(sampleInventory()))}`;

  it.each([
    { stored: null, cookie },
    { stored: '{invalid', cookie },
    { stored: '{"not":"an array"}', cookie },
    { cookie, localReadFailure: true },
  ])('hydrates the existing cookie fallback when local inventory is absent or unreadable', (options) => {
    const panel = interactiveInventory(options);
    expect(panel.gradeTotals()).toEqual([20, 6, 2]);
    expect(panel.input().props.value).toBe(8);
    expect(panel.writes).toHaveLength(0);
    expect(panel.cookieWrites).toHaveLength(0);
  });

  it('gives a valid local inventory precedence over an older fallback cookie', () => {
    const panel = interactiveInventory({ stored: JSON.stringify(inventoryHelpers.createDefaultCtpInventory()), cookie });
    expect(panel.gradeTotals()).toEqual([0, 0, 0]);
    expect(panel.writes).toHaveLength(0);
  });

  it('retains local saves when cookies are rejected and retains cookie saves when local storage is rejected', () => {
    const localOnly = interactiveInventory({ cookieReadFailure: true, cookieWriteFailure: true });
    localOnly.change('6');
    expect(localOnly.stored()?.find((entry) => entry.ctpId === 'rage')?.normal).toBe(6);
    expect(localOnly.elements().some((element) => element.props.role === 'alert')).toBe(false);
    const cookieOnly = interactiveInventory({ localReadFailure: true, localWriteFailure: true });
    cookieOnly.change('7');
    expect(cookieOnly.cookieStored()?.find((entry) => entry.ctpId === 'rage')?.normal).toBe(7);
    expect(cookieOnly.elements().some((element) => element.props.role === 'alert')).toBe(false);
  });

  it('retains a quota-rejected edit in the scoped draft transport even with an older readable inventory', () => {
    const initial = sampleInventory();
    const panel = interactiveInventory({ stored: JSON.stringify(initial), localWriteFailure: true });
    panel.change('9');
    expect(panel.input().props.value).toBe(9);
    expect(panel.stored()).toEqual(initial);
    expect(panel.writes).toHaveLength(0);
    expect(panel.cookieStored()).toEqual(initial.map((entry) => entry.ctpId === 'rage' ? { ...entry, normal: 9 } : entry));
    expect(panel.elements().some((element) => element.props.role === 'alert')).toBe(false);
    expect(panel.unrelated()).toBe('preserve-me');
  });

  it('recovers from malformed cookie values and reports unsaved changes when both storage paths reject writes', () => {
    const panel = interactiveInventory({ cookie: `${cookieKey}=%broken`, localWriteFailure: true, cookieWriteFailure: true, fallbackWriteFailure: true });
    expect(panel.gradeTotals()).toEqual([0, 0, 0]);
    panel.change('4');
    expect(panel.input().props.value).toBe(4);
    expect(textContent(panel.find((element) => element.props.role === 'alert'))).toContain('수량 저장 실패');
    expect(panel.stored()).toBeNull();
  });

  it('rereads only relevant storage events and hydrations, then edits the latest inventory without dropping other CTPs', () => {
    const panel = interactiveInventory();
    panel.setStored(sampleInventory());
    panel.emit('storage', { key: 'unrelated-key' });
    expect(panel.gradeTotals()).toEqual([0, 0, 0]);
    panel.emit('storage', { key: storageKey });
    expect(panel.gradeTotals()).toEqual([20, 6, 2]);
    expect(panel.writes).toHaveLength(0);
    panel.change('9');
    expect(panel.stored()?.find((entry) => entry.ctpId === 'insight')).toMatchObject({ normal: 7, mighty: 2, brilliant: 1 });
    panel.setStored(inventoryHelpers.createDefaultCtpInventory());
    panel.emit('mff-data-hub:personal-data-hydrated');
    expect(panel.gradeTotals()).toEqual([0, 0, 0]);
    panel.setStored(sampleInventory());
    panel.emit('storage', { key: null });
    expect(panel.gradeTotals()).toEqual([20, 6, 2]);
    expect(panel.listenerCount()).toBe(2);
    panel.unmount();
    expect(panel.listenerCount()).toBe(0);
  });
});
