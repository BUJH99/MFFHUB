
import { elementTree } from "../test/reactTree";
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import type { AccountSectionHeaderProps } from './AccountSectionHeader';
import * as accountStats from '../lib/worldBossAccountStats';

const source = readFileSync(new URL('./WorldBossAccountHeader.tsx', import.meta.url), 'utf8');
const output = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
}).outputText;
const nodeRequire = createRequire(import.meta.url);
const styleNames = Object.fromEntries([...source.matchAll(/styles\.(\w+)/g)].map((match) => [match[1], match[1]]));
type HeaderProps = {
  conquest: { total: number | null; recorded: number; bossCount: number };
  progressReady: boolean;
};
type RenderState = {
  stats?: accountStats.WorldBossAccountStats;
  draft?: accountStats.WorldBossAccountStats;
  ready?: boolean;
  editing?: boolean;
  error?: string;
  notice?: string;
};

// Isolate the component's real JSX and prop derivation without loading Next's
// CSS pipeline. Hooks receive a fixed render snapshot; browser QA owns effects
// and interaction. The shared presentational header has its own render suite.
function renderHeader(props: HeaderProps, state: RenderState = {}) {
  const states: unknown[] = [
    state.stats ?? accountStats.createEmptyWorldBossAccountStats(),
    state.draft ?? accountStats.createEmptyWorldBossAccountStats(),
    state.ready ?? false, state.editing ?? false, state.error ?? '', state.notice ?? '',
  ];
  let stateIndex = 0;
  let sharedProps: AccountSectionHeaderProps | undefined;
  const exports: Record<string, unknown> = {};
  const reactForSnapshot = {
    ...React,
    useState: () => [states[stateIndex++], () => undefined],
    useEffect: () => undefined,
    useRef: () => ({ current: null }),
  };
  const sharedHeader = (captured: AccountSectionHeaderProps) => {
    sharedProps = captured;
    return React.createElement('section', { 'data-layout': captured.layout },
      React.createElement(captured.headingLevel === 1 ? 'h1' : 'h2', { id: captured.headingId }, captured.title),
      captured.action,
      ...[captured.primary, ...captured.secondary].map((metric) => React.createElement('div', { key: metric.label },
        React.createElement('span', null, metric.label),
        React.createElement('strong', { 'data-testid': metric.testId }, metric.value),
        metric.detail ? React.createElement('small', null, metric.detail) : null,
      )),
    );
  };
  runInNewContext(output, {
    exports,
    require: (request: string) => {
      if (request === 'react') return reactForSnapshot;
      if (request === '@/lib/accountStorage') return { accountStorage: { getItem: () => null, setItem: () => undefined } };
      if (request === './AccountSectionHeader') return { AccountSectionHeader: sharedHeader };
      if (request === '@/lib/worldBossAccountStats') return accountStats;
      if (request.endsWith('.module.css')) return styleNames;
      return nodeRequire(request);
    },
  });
  const Component = exports.WorldBossAccountHeader as (componentProps: HeaderProps) => React.ReactElement;
  const html = renderToStaticMarkup(React.createElement(Component, props));
  if (!sharedProps) throw new Error('World Boss account header did not render its shared summary.');
  return { html, sharedProps };
}

const emptyConquest = { total: null, recorded: 0, bossCount: 11 };

// Execute the component's actual event handlers with in-memory hooks/storage.
// This does not touch a browser, remote service, or the user's localStorage.
function interactiveHeader(initial: accountStats.WorldBossAccountStats) {
  const stateValues: unknown[] = [];
  const references: Array<{ current: unknown }> = [];
  const effectDependencies: unknown[][] = [];
  const pendingEffects: Array<() => unknown> = [];
  const listeners = new Map<string, Set<() => void>>();
  const writes: Array<{ key: string; value: string }> = [];
  let stateIndex = 0;
  let refIndex = 0;
  let effectIndex = 0;
  let raw = JSON.stringify(initial);
  const SharedHeader = () => null;
  const exports: Record<string, unknown> = {};
  const memoryReact = {
    ...React,
    useState: (initialValue: unknown) => {
      const index = stateIndex++;
      if (!(index in stateValues)) stateValues[index] = typeof initialValue === 'function' ? initialValue() : initialValue;
      return [stateValues[index], (next: unknown) => {
        stateValues[index] = typeof next === 'function' ? next(stateValues[index]) : next;
      }];
    },
    useRef: (initialValue: unknown) => {
      const index = refIndex++;
      references[index] ??= { current: initialValue };
      return references[index];
    },
    useEffect: (effect: () => unknown, dependencies: unknown[]) => {
      const index = effectIndex++;
      const previous = effectDependencies[index];
      if (!previous || dependencies.some((value, dependencyIndex) => !Object.is(value, previous[dependencyIndex]))) {
        effectDependencies[index] = [...dependencies];
        pendingEffects.push(effect);
      }
    },
  };
  runInNewContext(output, {
    exports,
    window: {
      localStorage: {
        getItem: () => raw,
        setItem: (key: string, value: string) => { writes.push({ key, value }); raw = value; },
      },
      addEventListener: (name: string, listener: () => void) => {
        if (!listeners.has(name)) listeners.set(name, new Set());
        listeners.get(name)!.add(listener);
      },
      removeEventListener: (name: string, listener: () => void) => listeners.get(name)?.delete(listener),
    },
    require: (request: string) => {
      if (request === 'react') return memoryReact;
      if (request === '@/lib/accountStorage') return { accountStorage: {
        getItem: () => raw,
        setItem: (key: string, value: string) => { writes.push({ key, value }); raw = value; },
      } };
      if (request === './AccountSectionHeader') return { AccountSectionHeader: SharedHeader };
      if (request === '@/lib/worldBossAccountStats') return accountStats;
      if (request.endsWith('.module.css')) return styleNames;
      return nodeRequire(request);
    },
  });
  const Component = exports.WorldBossAccountHeader as (props: HeaderProps) => React.ReactElement;
  let tree: React.ReactElement;
  const render = () => {
    do {
      stateIndex = 0; refIndex = 0; effectIndex = 0;
      tree = Component({ conquest: emptyConquest, progressReady: true });
      if (!pendingEffects.length) break;
      pendingEffects.splice(0).forEach((effect) => effect());
    } while (true);
  };
  const find = (predicate: (element: React.ReactElement<Record<string, unknown>>) => boolean) => {
    const element = elementTree(tree).find(predicate);
    if (!element) throw new Error('Expected test component element was not rendered.');
    return element;
  };
  const runHandler = (element: React.ReactElement<Record<string, unknown>>, name: string, event?: unknown) => {
    const handler = element.props[name];
    if (typeof handler !== 'function') throw new Error(`Missing ${name} handler.`);
    handler(event);
    render();
  };
  const summary = () => find((element) => element.type === SharedHeader).props as unknown as AccountSectionHeaderProps;
  render();

  return {
    writes,
    summary,
    open: () => runHandler(summary().action as React.ReactElement<Record<string, unknown>>, 'onClick'),
    change: (index: number, value: string) => runHandler(elementTree(tree).filter((element) => element.type === 'input')[index], 'onChange', { target: { value } }),
    submit: () => runHandler(find((element) => element.type === 'form'), 'onSubmit', { preventDefault: () => undefined }),
    cancel: () => runHandler(find((element) => element.type === 'button' && element.props.children === '취소'), 'onClick'),
    updateFromElsewhere: (next: accountStats.WorldBossAccountStats, hydrate = true) => {
      raw = JSON.stringify(next);
      if (hydrate) listeners.get('mff-data-hub:personal-data-hydrated')?.forEach((listener) => listener());
      render();
    },
    stored: () => JSON.parse(raw) as accountStats.WorldBossAccountStats,
    draft: () => elementTree(tree).filter((element) => element.type === 'input').map((element) => element.props.value),
    error: () => find((element) => element.props.role === 'alert').props.children,
  };
}

describe('WorldBossAccountHeader render contract', () => {
  it('starts with unknown metrics and no mock values before either data source is hydrated', () => {
    const { html, sharedProps } = renderHeader({ conquest: { total: 1480, recorded: 5, bossCount: 11 }, progressReady: false });
    expect(sharedProps).toMatchObject({ title: 'World Boss', headingId: 'world-boss-heading', headingLevel: 1, icon: 'worldboss', layout: 'balanced' });
    expect(sharedProps.primary.value).toBe('—');
    expect(sharedProps.secondary.map((metric) => metric.value)).toEqual(['—', '—']);
    expect(html).toContain('data-testid="world-boss-account-summary"');
    expect(html).not.toContain('>999<');
    expect(html).not.toContain('>1,480<');
    expect(html).not.toContain('>24,650<');
    expect(html).toContain('disabled="" aria-expanded="false" aria-controls="world-boss-account-editor"');
    expect(html).not.toContain('<form');
  });

  it.each([
    [{ total: 0, recorded: 1, bossCount: 11 }, '0'],
    [{ total: 1480, recorded: 6, bossCount: 11 }, '1,480'],
    [emptyConquest, '—'],
    [{ total: null, recorded: 0, bossCount: 0 }, '—'],
  ] as const)('renders a hydrated conquest summary without replacing zero or unknown with defaults', (conquest, expectedValue) => {
    const { html, sharedProps } = renderHeader({ conquest, progressReady: true });
    expect(sharedProps.secondary[0]).toMatchObject({ label: '정복 레벨 총합', value: expectedValue });
    expect(html).toContain(`<strong data-testid="world-boss-conquest-total">${expectedValue}</strong>`);
    expect(sharedProps.primary.value).toBe('—');
    expect(sharedProps.secondary[1].value).toBe('—');
  });

  it('keeps progress loading separate from the readiness of manually entered account values', () => {
    const { html, sharedProps } = renderHeader({ conquest: { total: 1480, recorded: 6, bossCount: 11 }, progressReady: false }, {
      ready: true, stats: { raidLevel: '1200', valor: '24650' },
    });
    expect(sharedProps.primary.value).toBe('1,200');
    expect(sharedProps.secondary[0].value).toBe('—');
    expect(sharedProps.secondary[1].value).toBe('24,650');
    expect(html).not.toContain('disabled=""');
  });

  it('retains explicitly saved zero for both manually entered values', () => {
    const { html, sharedProps } = renderHeader({ conquest: emptyConquest, progressReady: true }, { ready: true, stats: { raidLevel: '0', valor: '0' } });
    expect(sharedProps.primary).toMatchObject({ label: '레이드 레벨', value: '0' });
    expect(sharedProps.secondary[1]).toMatchObject({ label: '투지', value: '0' });
    expect(html).toContain('<strong data-testid="world-boss-raid-level">0</strong>');
    expect(html).toContain('<strong data-testid="world-boss-valor">0</strong>');
  });

  it('shows saved blanks as unknown after hydration instead of supplying a default stat', () => {
    const { html, sharedProps } = renderHeader({ conquest: emptyConquest, progressReady: true }, { ready: true });
    expect(sharedProps.primary.value).toBe('—');
    expect(sharedProps.secondary[1].value).toBe('—');
    expect(html).not.toContain('disabled=""');
    expect(html).toContain('aria-expanded="false" aria-controls="world-boss-account-editor"');
  });

  it('renders the active editor with its own draft, labeled numeric inputs and connected toggle', () => {
    const { html } = renderHeader({ conquest: emptyConquest, progressReady: true }, {
      ready: true, editing: true, stats: { raidLevel: '42', valor: '100' }, draft: { raidLevel: '8', valor: '9' },
    });
    expect(html).toContain('aria-expanded="true" aria-controls="world-boss-account-editor"');
    expect(html).toContain('<form id="world-boss-account-editor"');
    expect(html).toContain('aria-label="월드보스 계정 수치 편집"');
    expect(html.match(/inputMode="numeric"/g)).toHaveLength(2);
    expect(html).toMatch(/<input[^>]*value="8"/);
    expect(html).toMatch(/<input[^>]*value="9"/);
    expect(html).toContain('<strong data-testid="world-boss-raid-level">42</strong>');
    expect(html).toContain('<button type="button">취소</button>');
    expect(html).toContain('<button type="submit"');
    expect(html).not.toContain('role="alert"');
  });

  it('exposes validation errors and successful save notices through accessible message roles', () => {
    const { html } = renderHeader({ conquest: emptyConquest, progressReady: true }, {
      ready: true, editing: true, error: '입력 오류', notice: '저장 완료',
    });
    expect(html).toContain('role="alert">입력 오류</p>');
    expect(html).toContain('role="status">저장 완료</span>');
  });
});

describe('WorldBossAccountHeader hydration and editing safety', () => {
  const saveSource = source.slice(source.indexOf('const saveStats ='), source.indexOf('\n  return ('));
  const hydrationSource = source.slice(source.indexOf('useEffect(() => {'), source.indexOf('const closeEditor ='));

  it('hydrates without automatically writing blank defaults over existing stored values', () => {
    expect(source).toContain('useState(createEmptyWorldBossAccountStats)');
    expect(hydrationSource).toContain('parseWorldBossAccountStats(accountStorage.getItem(worldBossAccountStatsStorageKey))');
    expect(hydrationSource).toContain('setReady(true)');
    expect(hydrationSource).not.toContain('accountStorage.setItem');
    expect(source.match(/accountStorage\.setItem\(/g)).toHaveLength(1);
    expect(source.indexOf('accountStorage.setItem')).toBeGreaterThan(source.indexOf('const saveStats ='));
    expect(source).toContain("window.addEventListener('mff-data-hub:personal-data-hydrated', hydrate)");
    expect(source).toContain("window.removeEventListener('mff-data-hub:personal-data-hydrated', hydrate)");
  });

  it('sanitizes both fields and rejects invalid nonblank drafts before attempting a save', () => {
    expect(saveSource).toContain('sanitizeWorldBossAccountValue(draft.raidLevel)');
    expect(saveSource).toContain('sanitizeWorldBossAccountValue(draft.valor)');
    expect(saveSource).toContain("draft.raidLevel.trim() !== '' && next.raidLevel === ''");
    expect(saveSource).toContain("draft.valor.trim() !== '' && next.valor === ''");
    expect(saveSource.indexOf('return;')).toBeLessThan(saveSource.indexOf('accountStorage.setItem'));
    expect(saveSource).toContain('event.preventDefault()');
    expect(saveSource).toContain('입력 가능한 최대 값은 999,999,999');
  });

  it('updates displayed values and closes the editor only after local storage succeeds', () => {
    const writeIndex = saveSource.indexOf('accountStorage.setItem(worldBossAccountStatsStorageKey, JSON.stringify(next))');
    const updateIndex = saveSource.indexOf('setStats(next)');
    expect(writeIndex).toBeGreaterThan(-1);
    expect(updateIndex).toBeGreaterThan(writeIndex);
    expect(saveSource.indexOf('setNotice(')).toBeGreaterThan(updateIndex);
    expect(saveSource.indexOf('closeEditor()')).toBeGreaterThan(updateIndex);
    const failureSource = saveSource.slice(saveSource.indexOf('catch'));
    expect(failureSource).toContain('setError(');
    expect(failureSource).toContain('브라우저에 저장하지 못했습니다.');
    expect(failureSource).not.toContain('setStats(');
    expect(failureSource).not.toContain('closeEditor()');
  });

  it('opens with a fresh copy of saved stats and clears stale messages', () => {
    const actionSource = source.slice(source.indexOf('action={'), source.indexOf('{editing ? ('));
    expect(actionSource).toContain('if (editing) { closeEditor(); return; }');
    expect(actionSource).toContain('setDraft({ ...stats })');
    expect(actionSource).toContain('editBaseline.current = { ...stats }');
    expect(actionSource).toContain("setError('')");
    expect(actionSource).toContain("setNotice('')");
    expect(actionSource.indexOf('setDraft({ ...stats })')).toBeLessThan(actionSource.indexOf('setEditing(true)'));
  });

  it('checks the latest stored values against the editing baseline before allowing a write', () => {
    const conflictStart = saveSource.indexOf('const latest = parseWorldBossAccountStats');
    const writeIndex = saveSource.indexOf('accountStorage.setItem');
    const conflictSource = saveSource.slice(conflictStart, writeIndex);
    expect(conflictStart).toBeGreaterThan(-1);
    expect(conflictSource).toContain('latest.raidLevel !== editBaseline.current.raidLevel');
    expect(conflictSource).toContain('latest.valor !== editBaseline.current.valor');
    expect(conflictSource).toContain('setStats(latest)');
    expect(conflictSource).toContain('다른 곳에서 수치가 변경되었습니다.');
    expect(conflictSource).toContain('return;');
  });

  it('supports cancel and Escape without saving and restores focus to the edit toggle', () => {
    const closeSource = source.slice(source.indexOf('const closeEditor ='), source.indexOf('const saveStats ='));
    expect(closeSource).toContain('setEditing(false)');
    expect(closeSource).toContain("setError('')");
    expect(closeSource).toContain('editButton.current?.focus()');
    expect(closeSource).not.toContain('setStats');
    expect(closeSource).not.toContain('localStorage');
    expect(source).toContain('if (editing) firstInput.current?.focus()');
    expect(source).toContain("event.key === 'Escape'");
    expect(source).toContain('event.preventDefault(); closeEditor();');
    expect(source).toContain('type="button" onClick={closeEditor}>취소');
  });
});

describe('WorldBossAccountHeader stale draft protection with actual handlers', () => {
  it('rejects a stale draft after hydration, then saves correctly after cancel and reopening', () => {
    const header = interactiveHeader({ raidLevel: '42', valor: '100' });
    expect(header.writes).toHaveLength(0);
    header.open();
    header.change(0, '43');
    header.updateFromElsewhere({ raidLevel: '50', valor: '200' });
    expect(header.draft()).toEqual(['43', '100']);
    header.submit();
    expect(header.writes).toHaveLength(0);
    expect(header.stored()).toEqual({ raidLevel: '50', valor: '200' });
    expect(header.summary().primary.value).toBe('50');
    expect(header.summary().secondary[1].value).toBe('200');
    expect(header.error()).toContain('다른 곳에서 수치가 변경되었습니다.');

    header.cancel();
    header.open();
    expect(header.draft()).toEqual(['50', '200']);
    header.change(0, '51');
    header.submit();
    expect(header.writes).toEqual([{ key: accountStats.worldBossAccountStatsStorageKey, value: JSON.stringify({ raidLevel: '51', valor: '200' }) }]);
    expect(header.summary().primary.value).toBe('51');
    expect(header.draft()).toEqual([]);
  });

  it('detects an external storage update even when a hydration event has not reached the component', () => {
    const header = interactiveHeader({ raidLevel: '42', valor: '100' });
    header.open();
    header.change(1, '101');
    header.updateFromElsewhere({ raidLevel: '42', valor: '300' }, false);
    header.submit();
    expect(header.writes).toHaveLength(0);
    expect(header.stored()).toEqual({ raidLevel: '42', valor: '300' });
    expect(header.summary().secondary[1].value).toBe('300');
    expect(header.error()).toContain('다른 곳에서 수치가 변경되었습니다.');
  });
});
