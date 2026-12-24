import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { catalogCharacters } from '@mff-data-hub/data';
import { isMyCharacterOwned, normalizeMyBuild, type MyCharacterBuild, type StoredMyCharacterBuild } from '../lib/myCharacterBuild';
import { elementTree, textContent } from '../test/reactTree';
import { MyCharactersLedger } from './MyCharactersLedger';

const hooks = vi.hoisted(() => ({ values: [] as unknown[], index: 0 }));
vi.mock('react', async (importOriginal) => ({
  ...await importOriginal<typeof import('react')>(),
  useState: (initial: unknown) => {
    const index = hooks.index++;
    if (!(index in hooks.values)) hooks.values[index] = typeof initial === 'function' ? initial() : initial;
    return [hooks.values[index], (next: unknown) => { hooks.values[index] = typeof next === 'function' ? next(hooks.values[index]) : next; }];
  },
  useRef: (initial: unknown) => {
    const index = hooks.index++;
    if (!(index in hooks.values)) hooks.values[index] = { current: initial };
    return hooks.values[index];
  },
  useMemo: (factory: () => unknown, deps: unknown[]) => {
    const index = hooks.index++;
    const saved = hooks.values[index] as { deps: unknown[]; value: unknown } | undefined;
    if (!saved || deps.some((dep, at) => dep !== saved.deps[at])) hooks.values[index] = { deps, value: factory() };
    return (hooks.values[index] as { value: unknown }).value;
  },
  useCallback: (callback: unknown) => callback,
  useDeferredValue: (value: unknown) => value,
  useEffect: () => undefined,
  useLayoutEffect: () => undefined,
}));

type Row = { character: { id: string }; build: MyCharacterBuild; owned: boolean; onOpen: (id: string, column: string, uniformKey?: string) => void };
type Editor = { open: { id: string; column: string; sheet: boolean }; owned: boolean; onChange: (patch: Partial<MyCharacterBuild>) => void; onClose: (refocus?: boolean) => void; onPrevious?: () => void; onNext?: () => void };

function ledger(phone = false) {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: phone }) });
  let stored: Record<string, StoredMyCharacterBuild> = {};
  let tree: ReactElement;
  const render = () => {
    hooks.index = 0;
    tree = MyCharactersLedger({
      builds: new Map(catalogCharacters.map((character) => [character.id, normalizeMyBuild(character, stored[character.id])])),
      owned: new Set(catalogCharacters.filter((character) => isMyCharacterOwned(character, stored[character.id])).map((character) => character.id)),
      revision: 1, saveState: 'saved', onRetrySave: () => undefined,
      onChange: (id, patch) => { const character = catalogCharacters.find((item) => item.id === id)!; stored = { ...stored, [id]: { ...normalizeMyBuild(character, stored[id]), owned: true, ...patch } }; },
      onCapture: () => { const before = stored; return () => { stored = before; }; },
    });
  };
  const elements = () => elementTree(tree);
  const act = (run: () => void) => { run(); render(); };
  render();
  return {
    rows: () => elements().filter((element) => 'uniformFit' in element.props).map((element) => element.props as unknown as Row),
    editor: () => elements().find((element) => 'onChange' in element.props && 'open' in element.props)?.props as unknown as Editor | undefined,
    press: (label: RegExp) => act(() => (elements().find((element) => element.type === 'button' && label.test(textContent(element)))!.props.onClick as () => void)()),
    text: () => textContent(tree),
    act,
  };
}

beforeEach(() => { hooks.values = []; hooks.index = 0; vi.unstubAllGlobals(); });

describe('my characters ledger', () => {
  it('lists every character with the owned ones first', () => {
    const rows = ledger().rows();
    expect(rows).toHaveLength(catalogCharacters.length);
    const firstMissing = rows.findIndex((row) => !row.owned);
    expect(firstMissing).toBeGreaterThan(0);
    expect(rows.slice(firstMissing).some((row) => row.owned)).toBe(false);
  });

  it('steps to the neighbouring character on the same field and closes', () => {
    const view = ledger();
    const ids = view.rows().map((row) => row.character.id);
    view.act(() => view.rows()[3].onOpen(ids[3], 'ctp'));
    for (const next of [4, 5]) {
      view.act(() => view.editor()!.onNext!());
      expect(view.editor()!.open).toMatchObject({ id: ids[next], column: 'ctp' });
    }
    view.act(() => view.editor()!.onPrevious!());
    expect(view.editor()!.open.id).toBe(ids[4]);
    view.act(() => view.editor()!.onClose());
    expect(view.editor()).toBeUndefined();
    view.act(() => view.rows()[0].onOpen(ids[0], 'growth'));
    expect(view.editor()!.onPrevious).toBeUndefined();
  });

  it('keeps an edited row in place while a gap filter is on, and restores it', () => {
    const view = ledger();
    view.press(/^오축\d/);
    const before = view.rows().map((row) => row.character.id);
    view.act(() => view.rows()[1].onOpen(before[1], 'uru'));
    view.act(() => view.editor()!.onChange({ uruSlots: ['odin:heal', ...Array(19).fill('none')] }));
    expect(view.rows().map((row) => row.character.id)).toEqual(before);
    expect(view.editor()!.open.id).toBe(before[1]);
    expect(view.rows()[1].build.uruSlots[0]).toBe('odin:heal');
    expect(view.text()).toContain('우루 변경 · 저장됨');
    view.press(/^되돌리기/);
    expect(view.rows()[1].build.uruSlots[0]).toBe('none');
  });

  it('turns the base uniform check into character ownership', () => {
    const view = ledger();
    const index = view.rows().findIndex((row) => !row.owned);
    const { id } = view.rows()[index].character;
    view.act(() => view.rows()[index].onOpen(id, 'uniform'));
    expect(view.editor()!.owned).toBe(false);
    view.act(() => view.editor()!.onChange({ owned: true }));
    expect(view.rows()[index]).toMatchObject({ character: { id }, owned: true });
    view.act(() => view.editor()!.onChange({ owned: false }));
    expect(view.rows()[index].owned).toBe(false);
    expect(view.text()).toContain('보유 해제 · 저장됨');
    view.act(() => view.editor()!.onChange({ level: 75 }));
    expect(view.rows()[index].owned).toBe(true);
  });

  it('opens the full sheet on phones whichever value is pressed', () => {
    const view = ledger(true);
    view.act(() => view.rows()[0].onOpen(view.rows()[0].character.id, 'growth'));
    expect(view.editor()!.open).toMatchObject({ column: 'all', sheet: true });
  });
});
