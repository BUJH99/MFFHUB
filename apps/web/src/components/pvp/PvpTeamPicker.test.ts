import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildCatalogCharacterOptions } from '@/lib/catalogCharacterPicker';
import { deckMemberFromSelection } from '@/lib/pvpDeck';
import { textContent } from '@/test/reactTree';
import { PvpTeamPicker, type PvpPickerScope } from './PvpTeamPicker';

// The component's own handlers run against in-memory hooks. Browser QA owns layout and dragging;
// useModalDialog and SwapList have their own tests.
const hooks = vi.hoisted(() => ({ cells: [] as unknown[], index: 0 }));
vi.mock('react', async (original) => ({
  ...await original<typeof import('react')>(),
  useMemo: (factory: () => unknown) => factory(),
  useRef: (initial: unknown) => {
    const index = hooks.index++;
    return hooks.cells[index] ??= { current: initial };
  },
  useState: (initial: unknown) => {
    const index = hooks.index++;
    if (!(index in hooks.cells)) hooks.cells[index] = typeof initial === 'function' ? initial() : initial;
    return [hooks.cells[index], (next: unknown) => { hooks.cells[index] = typeof next === 'function' ? next(hooks.cells[index]) : next; }];
  },
}));
vi.mock('@/lib/useModalDialog', () => ({ useModalDialog: () => ({ current: null }) }));
vi.mock('@/components/ui/MffImage', () => ({ default: () => null }));
vi.mock('@/components/ui/SwapList', async (original) => ({
  ...await original<typeof import('@/components/ui/SwapList')>(),
  SwapList: ({ ids, children }: { ids: string[]; children: (order: string[]) => unknown }) => children(ids),
  useSwapItem: () => ({ nodeProps: {}, handleProps: {} }),
}));

type Element = ReactElement<Record<string, unknown>>;
/** Every element of the tree with function and memo components rendered in place. */
function renderedTree(node: unknown): Element[] {
  if (Array.isArray(node)) return node.flatMap(renderedTree);
  if (!node || typeof node !== 'object' || !('props' in node)) return [];
  const element = node as Element;
  const type = element.type as unknown as { type?: unknown } | ((props: unknown) => unknown);
  const component = typeof type === 'function' ? type : typeof type?.type === 'function' ? type.type : null;
  return [element, ...renderedTree(component ? component(element.props) : element.props.children)];
}

const options = buildCatalogCharacterOptions({
  catalogCharacters: ['고르', '로키', '슈리', '타노스', '헬라'].map((name, index) => ({
    id: `character-${index}`, name, imageUrl: `/test/${index}.webp`, type: 'Combat', side: 'Hero',
    tags: [], sourceStatus: 'manual', uniforms: [{ name: '기본' }, { name: '새 유니폼' }],
  })),
});
const byName = (name: string) => options.find((option) => option.displayName === name)!;
const [gorr, loki, shuri, thanos, hela] = ['고르', '로키', '슈리', '타노스', '헬라'].map(byName);
const member = (option: typeof gorr, uniform = 0) => deckMemberFromSelection(option, option.uniforms[uniform]);
const slots = (key: string, members: (ReturnType<typeof member> | null)[]) => members.map((entry, slotIndex) => ({ slotKey: `${key}:${slotIndex}`, slotIndex, member: entry }));
const boardScopes = (restrictedIds = new Set([hela.catalogCharacter.id])): PvpPickerScope[] => [
  { key: 'lineup', label: 'Lineup', unique: 'board', restrictedIds, teams: [
    { key: 't1', label: '1팀', slots: slots('L0', [member(gorr), null, member(loki)]) },
    { key: 't2', label: '2팀', slots: slots('L1', [member(thanos), null, null]) },
  ] },
  { key: 'best', label: 'BEST', unique: 'board', restrictedIds, teams: [{ key: 't1', label: '1팀', slots: slots('B0', [null, null, null]) }] },
];

function openPicker(props: Partial<Parameters<typeof PvpTeamPicker>[0]> = {}) {
  hooks.cells = [];
  const onSave = vi.fn(() => true);
  const onClose = vi.fn();
  let tree: Element[] = [];
  const render = () => {
    hooks.index = 0;
    tree = renderedTree(PvpTeamPicker({ title: 'Team Battle Arena', scopes: boardScopes(), initialScope: 'lineup', initialTeam: 't1', initialSlotKey: 'L0:0', options, owned: new Set([shuri.key]), leader: true, onSave, onClose, ...props }));
  };
  const fire = (element: Element, handler = 'onClick', event?: unknown) => { (element.props[handler] as (event?: unknown) => void)(event); render(); };
  const button = (name: string) => {
    const element = tree.find((entry) => entry.type === 'button' && (entry.props['aria-label'] ?? textContent(entry)) === name);
    if (!element) throw new Error(`Missing button: ${name}`);
    return element;
  };
  render();
  return {
    onSave, onClose, fire, button,
    press: (...names: string[]) => names.forEach((name) => fire(button(name))),
    characters: () => tree.filter((entry) => entry.type === 'button' && entry.props['data-character-id']).map((entry) => String(entry.props['aria-label'])),
    slots: () => [1, 2, 3].map((place) => String(tree.find((entry) => entry.type === 'button' && String(entry.props['aria-label']).startsWith(`${place}번 `))!.props['aria-label']).slice(3)),
    swap: (from: string, to: string) => { (tree.find((entry) => typeof entry.props.onSwap === 'function')!.props.onSwap as (a: string, b: string) => void)(from, to); render(); },
    search: () => tree.find((entry) => entry.type === 'input')!,
    alert: () => tree.find((entry) => entry.props.role === 'alert'),
  };
}

beforeEach(() => vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) }));
afterEach(() => vi.unstubAllGlobals());

describe('PvP team picker', () => {
  it('hides restricted characters and marks who already plays where', () => {
    const picker = openPicker();
    expect(picker.characters().sort()).toEqual(['고르 · 1번 편성됨', '로키 · 3번 편성됨', '슈리', '타노스 · 2팀과 맞교환']);
    expect(picker.button('저장').props.disabled).toBe(true);
  });

  it('flags a saved member that has become restricted instead of dropping it', () => {
    const picker = openPicker({ scopes: boardScopes(new Set([gorr.catalogCharacter.id])) });
    expect(picker.slots()[0]).toBe('고르 · 제한 캐릭터');
  });

  it('places the first uniform a banned side allows and blocks the others', () => {
    const [villain] = buildCatalogCharacterOptions({ catalogCharacters: [{ id: 'turned', name: '매그니토', imageUrl: '/m.webp', type: 'Blast', side: 'Villain', tags: [], sourceStatus: 'manual',
      uniforms: [{ name: '빌런 유니폼', side: 'Villain' }, { name: '영웅 유니폼', side: 'Hero' }] }] });
    const picker = openPicker({ options: [...options, villain], scopes: boardScopes(new Set(['trait:side:villain'])), initialSlotKey: 'L0:1' });
    picker.press('매그니토');
    expect(picker.slots()[1]).toBe('매그니토');
    expect(picker.button('빌런 유니폼 · 제한').props.disabled).toBe(true);
    picker.press('저장');
    expect(picker.onSave).toHaveBeenCalledExactlyOnceWith({ 'L0:1': member(villain, 1) });
  });

  it('keeps 5% heroes selectable and marks them', () => {
    const picker = openPicker({ scopes: boardScopes(new Set()).map((scope) => ({ ...scope, debuffedIds: new Set([gorr.catalogCharacter.id, hela.catalogCharacter.id]) })) });
    expect(picker.slots()[0]).toBe('고르 · 5% 디버프');
    picker.press('2번 빈 슬롯', '헬라 · 5% 디버프', '저장');
    expect(picker.onSave).toHaveBeenCalledExactlyOnceWith({ 'L0:1': member(hela) });
  });

  it('refuses a character that would overspend the team, and a trade that overspends the other one', () => {
    const costs: Record<string, number> = { [gorr.catalogCharacter.id]: 45, [loki.catalogCharacter.id]: 35, [shuri.catalogCharacter.id]: 25, [thanos.catalogCharacter.id]: 20 };
    const cost = { valueFor: (entry: ReturnType<typeof member> | null) => entry ? costs[entry.catalogId!] : undefined, forCharacter: (id: string) => costs[id], set: vi.fn() };
    const picker = openPicker({ cost });
    picker.press('2번 빈 슬롯');
    expect(picker.button('슈리 · 코스트 25 · 초과').props['aria-disabled']).toBe(true);
    picker.press('슈리 · 코스트 25 · 초과');
    expect(textContent(picker.alert())).toBe('Lineup 1팀 코스트 초과 · 105/100');
    expect(picker.slots()[1]).toBe('빈 슬롯');
    // 45 + 20 + 35 is exactly the limit.
    picker.press('타노스 · 2팀과 맞교환 · 코스트 20');
    expect(picker.slots()).toEqual(['고르', '타노스', '로키']);
    expect(picker.button('저장').props.disabled).toBe(false);
    // Correcting a cost afterwards can still break the limit, so saving waits.
    costs[thanos.catalogCharacter.id] = 30;
    picker.press('1번 고르');
    expect(picker.button('저장').props.disabled).toBe(true);
    expect(textContent(picker.alert())).toBe('Lineup 1팀 코스트 초과 · 110/100');
  });

  it('keeps placements in a draft and saves only the changed slots once', () => {
    const picker = openPicker();
    picker.press('2번 빈 슬롯', '슈리');
    expect(picker.onSave).not.toHaveBeenCalled();
    picker.press('저장');
    expect(picker.onSave).toHaveBeenCalledExactlyOnceWith({ 'L0:1': member(shuri) });
    expect(picker.onClose).toHaveBeenCalledOnce();
  });

  it('trades places with a character on another team of the same board', () => {
    const picker = openPicker();
    picker.press('타노스 · 2팀과 맞교환');
    expect(picker.slots()).toEqual(['타노스', '빈 슬롯', '로키']);
    picker.press('저장');
    expect(picker.onSave).toHaveBeenCalledExactlyOnceWith({ 'L0:0': member(thanos), 'L1:0': member(gorr) });
  });

  it('takes a placed character out, by its tile or its slot, as an explicit empty slot', () => {
    const picker = openPicker();
    picker.press('로키 · 3번 편성됨', '고르 빼기');
    expect(picker.slots()).toEqual(['빈 슬롯', '빈 슬롯', '빈 슬롯']);
    picker.press('저장');
    expect(picker.onSave).toHaveBeenCalledExactlyOnceWith({ 'L0:0': null, 'L0:2': null });
  });

  it('has nothing to save once a swap is undone', () => {
    const picker = openPicker();
    picker.swap('L0:0', 'L0:2');
    expect(picker.slots()).toEqual(['로키', '빈 슬롯', '고르']);
    expect(picker.button('저장').props.disabled).toBe(false);
    picker.swap('L0:0', 'L0:2');
    expect(picker.slots()).toEqual(['고르', '빈 슬롯', '로키']);
    expect(picker.button('저장').props.disabled).toBe(true);
  });

  it('changes only the uniform of the shown member', () => {
    const picker = openPicker();
    picker.press('새 유니폼', '저장');
    expect(picker.onSave).toHaveBeenCalledExactlyOnceWith({ 'L0:0': member(gorr, 1) });
  });

  it('switches to BEST, where Lineup placements do not block characters, and saves both together', () => {
    const picker = openPicker();
    picker.press('슈리', 'BEST');
    expect(picker.characters()).toContain('타노스');
    picker.press('타노스', '저장');
    expect(picker.onSave).toHaveBeenCalledExactlyOnceWith({ 'L0:0': member(shuri), 'B0:0': member(thanos) });
  });

  it('lets separate teams of one mode field the same character', () => {
    const picker = openPicker({ scopes: boardScopes().map((scope) => ({ ...scope, unique: 'team' as const })) });
    expect(picker.characters()).toContain('타노스');
  });

  it('narrows by ownership and search, and places the first result on Enter', () => {
    const picker = openPicker({ initialSlotKey: 'L0:1' });
    picker.press('보유만');
    expect(picker.characters()).toEqual(['슈리']);
    picker.press('보유만');
    picker.fire(picker.search(), 'onChange', { target: { value: '타노스' } });
    const enter = (isComposing: boolean) => ({ key: 'Enter', preventDefault: () => undefined, nativeEvent: { isComposing } });
    picker.fire(picker.search(), 'onKeyDown', enter(true));
    expect(picker.slots()[1]).toBe('빈 슬롯');
    picker.fire(picker.search(), 'onKeyDown', enter(false));
    expect(picker.slots()[1]).toBe('타노스');
    expect(picker.search().props.value).toBe('');
  });

  it('keeps the draft open when saving fails', () => {
    const onSave = vi.fn(() => false);
    const picker = openPicker({ onSave });
    picker.press('슈리', '저장');
    expect(picker.onClose).not.toHaveBeenCalled();
    expect(textContent(picker.alert())).toContain('저장 실패');
    expect(picker.slots()[0]).toBe('슈리');
  });
});
