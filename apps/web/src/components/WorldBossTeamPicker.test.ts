import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorldBoss, WorldBossStageRule } from '@mff-data-hub/data';
import { textContent } from '../test/reactTree';
import type { WorldBossStagePick } from '../lib/worldBossTeams';
import { WorldBossTeamPicker, type WorldBossPickerCharacter } from './WorldBossTeamPicker';

// The component's own handlers run against in-memory hooks. Browser QA owns layout and dragging;
// useModalDialog and SwapList have their own tests.
const hooks = vi.hoisted(() => ({ cells: [] as unknown[], index: 0, modal: undefined as unknown }));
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
vi.mock('@/lib/useModalDialog', () => ({ useModalDialog: (options: unknown) => { hooks.modal = options; return { current: null }; } }));
vi.mock('@/components/ui/MffImage', () => ({ default: () => null }));
vi.mock('@/components/ui/SwapList', async (original) => ({
  ...await original<typeof import('./ui/SwapList')>(),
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

const stage: WorldBossStageRule = { range: '1-10', restrictions: [], candidateCount: 0, candidates: [] };
const boss: WorldBoss = { id: 'gorr', name: 'Gorr', mode: 'Legend', portraitUrl: '/test/gorr.webp', bannerUrl: '/test/banner.webp', stages: [stage], unlocks: [] };
const combatTypes = ['Combat', 'Blast', 'Speed', 'Universal'] as const;
const options: WorldBossPickerCharacter[] = Array.from({ length: 100 }, (_, index) => {
  const uniforms = [
    { name: '기본 유니폼', imageUrl: `/test/hero-${index}-base.webp` },
    { name: '대체 유니폼', imageUrl: `/test/hero-${index}-alternate.webp` },
  ];
  return {
    key: `hero-${index}`,
    character: {
      id: `hero-${index}`, name: `테스트영웅 ${String(index + 1).padStart(3, '0')}`, imageUrl: `/test/hero-${index}.webp`, type: combatTypes[index % 4],
      side: 'Hero', tags: ['Gender:Male', 'Species:Human'], uniforms, sourceStatus: 'manual',
    },
    uniforms,
  };
});
const saved = (index: number): WorldBossStagePick => ({
  id: `saved-${index}`, characterId: `hero-${index}`, characterName: options[index].character.name, characterImageUrl: `/test/hero-${index}.webp`,
  uniformName: '기본 유니폼', uniformImageUrl: `/test/hero-${index}-base.webp`,
});

function openPicker(props: Partial<Parameters<typeof WorldBossTeamPicker>[0]> = {}) {
  hooks.cells = [];
  const submitted: WorldBossStagePick[][] = [];
  const onClose = vi.fn();
  let tree: Element[] = [];
  const render = () => {
    hooks.index = 0;
    tree = renderedTree(WorldBossTeamPicker({ boss, stage, options, mine: new Map([3, 4].map((index) => [`hero-${index}`, options[index].uniforms])), restrictions: null, unlocks: null, teamLabel: '대표', onClose, onSave: (members) => submitted.push(members), ...props }));
  };
  const byLabel = (label: string) => {
    const element = tree.find((entry) => typeof entry.type === 'string' && entry.props['aria-label'] === label);
    if (!element) throw new Error(`No element labelled ${label}`);
    return element;
  };
  const byTestId = (id: string) => tree.filter((entry) => typeof entry.type === 'string' && entry.props['data-testid'] === id);
  const fire = (element: Element, handler = 'onClick', event?: unknown) => { (element.props[handler] as (event?: unknown) => void)(event); render(); };
  const characters = () => byTestId('world-boss-picker-character');
  const character = (index: number) => characters().find((entry) => entry.props['data-character-id'] === `hero-${index}`)!;
  const search = () => tree.find((entry) => entry.type === 'input')!;
  render();
  return {
    submitted, onClose, fire, byLabel, byTestId, characters, character, search,
    elements: () => tree,
    pick: (...indexes: number[]) => indexes.forEach((index) => fire(character(index))),
    type: (value: string) => fire(search(), 'onChange', { target: { value } }),
    slots: () => [1, 2, 3].map((place) => String(tree.find((entry) => entry.type === 'button' && String(entry.props['aria-label']).startsWith(`${place}번 `))!.props['aria-label']).slice(3)),
    confirm: () => byTestId('world-boss-set-confirm')[0],
    save: () => fire(byTestId('world-boss-set-confirm')[0]),
    uniforms: () => tree.filter((entry) => entry.type === 'button' && String(entry.props['aria-label']).endsWith(' 유니폼')),
    swapSlots: (from: string, to: string) => { (tree.find((entry) => typeof entry.props.onSwap === 'function')!.props.onSwap as (a: string, b: string) => void)(from, to); render(); },
  };
}

beforeEach(() => vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) }));
afterEach(() => vi.unstubAllGlobals());

describe('WorldBossTeamPicker filling a team', () => {
  it('fills the leader first and saves three members in slot order', () => {
    const picker = openPicker();
    expect(picker.confirm().props.disabled).toBe(true);
    expect(textContent(picker.confirm())).toBe('3명 더 선택');
    picker.save();
    expect(picker.submitted).toHaveLength(0);
    picker.pick(0, 1);
    expect(picker.slots()).toEqual(['테스트영웅 001', '테스트영웅 002', '빈 슬롯']);
    expect(textContent(picker.confirm())).toBe('1명 더 선택');
    picker.pick(2);
    expect(textContent(picker.confirm())).toBe('저장');
    picker.save();
    expect(picker.submitted[0].map((member) => member.characterId)).toEqual(['hero-0', 'hero-1', 'hero-2']);
  });

  it('takes a placed character out when it is pressed again, then refills the gap', () => {
    const picker = openPicker();
    picker.pick(0, 1, 0);
    expect(picker.slots()).toEqual(['빈 슬롯', '테스트영웅 002', '빈 슬롯']);
    expect(picker.character(0).props['aria-pressed']).toBe(false);
    picker.pick(5);
    expect(picker.slots()).toEqual(['테스트영웅 006', '테스트영웅 002', '빈 슬롯']);
  });

  it('replaces the member of the pressed slot', () => {
    const picker = openPicker();
    picker.pick(0, 1, 2);
    picker.fire(picker.byLabel('2번 테스트영웅 002'));
    picker.pick(7);
    expect(picker.slots()).toEqual(['테스트영웅 001', '테스트영웅 008', '테스트영웅 003']);
  });

  it('empties a slot with its own button and aims there next', () => {
    const picker = openPicker();
    picker.pick(0, 1, 2);
    picker.fire(picker.byLabel('테스트영웅 002 빼기'));
    expect(textContent(picker.confirm())).toBe('1명 더 선택');
    picker.pick(9);
    expect(picker.slots()).toEqual(['테스트영웅 001', '테스트영웅 010', '테스트영웅 003']);
  });

  it('lets the swapped-in first slot lead', () => {
    const picker = openPicker();
    picker.pick(0, 1, 2);
    picker.swapSlots('slot-1', 'slot-0');
    expect(picker.slots()).toEqual(['테스트영웅 002', '테스트영웅 001', '테스트영웅 003']);
    picker.save();
    expect(picker.submitted[0].map((member) => member.characterId)).toEqual(['hero-1', 'hero-0', 'hero-2']);
  });

  it('changes only the shown member’s uniform', () => {
    const picker = openPicker();
    picker.pick(0, 1, 2);
    picker.fire(picker.byLabel('1번 테스트영웅 001'));
    const other = picker.uniforms().find((entry) => !entry.props['aria-pressed'])!;
    picker.fire(other);
    picker.save();
    const [first, second] = picker.submitted[0];
    expect(first.uniformName).toBe(other.props['aria-label']);
    expect(first.uniformImageUrl).toBe(first.uniformName === '기본 유니폼' ? '/test/hero-0-base.webp' : '/test/hero-0-alternate.webp');
    expect(second.uniformName).not.toBe(first.uniformName);
  });
});

describe('WorldBossTeamPicker editing a saved team', () => {
  it('opens on the pressed member and keeps member ids', () => {
    const picker = openPicker({ initialMembers: [saved(0), saved(1), saved(2)], initialSlot: 1 });
    expect(textContent(picker.byTestId('world-boss-member-detail')[0])).toContain('테스트영웅 002');
    picker.fire(picker.byLabel('대체 유니폼'));
    picker.save();
    expect(picker.submitted[0]).toEqual([saved(0), { ...saved(1), uniformName: '대체 유니폼', uniformImageUrl: '/test/hero-1-alternate.webp' }, saved(2)]);
  });

  it('allows saving an older two-member team but not a smaller or gapped one', () => {
    const picker = openPicker({ initialMembers: [saved(0), saved(1)], initialSlot: 0 });
    expect(picker.confirm().props.disabled).toBe(false);
    picker.swapSlots('slot-1', 'slot-2');
    expect(picker.confirm().props.disabled).toBe(true);
    picker.swapSlots('slot-1', 'slot-2');
    picker.pick(0);
    expect(picker.confirm().props.disabled).toBe(true);
  });

  it('keeps a saved member that no longer fits the stage', () => {
    const picker = openPicker({ options: options.slice(1), initialMembers: [saved(0), saved(1), saved(2)], initialSlot: 0 });
    expect(picker.uniforms()).toHaveLength(0);
    picker.save();
    expect(picker.submitted[0]).toEqual([saved(0), saved(1), saved(2)]);
  });

  it('discards the draft on cancel', () => {
    const picker = openPicker({ initialMembers: [saved(0), saved(1), saved(2)] });
    picker.pick(0);
    picker.fire(picker.elements().find((entry) => entry.type === 'button' && textContent(entry) === '취소')!);
    expect(picker.onClose).toHaveBeenCalledOnce();
    expect(picker.submitted).toHaveLength(0);
  });
});

describe('WorldBossTeamPicker finding characters', () => {
  it('lists every candidate and narrows by type, ownership and search', () => {
    const picker = openPicker();
    expect(picker.characters()).toHaveLength(100);
    picker.fire(picker.byLabel('컴뱃'));
    expect(picker.characters()).toHaveLength(25);
    picker.fire(picker.elements().find((entry) => entry.props.role === 'switch')!);
    expect(picker.characters().map((entry) => entry.props['data-character-id'])).toEqual(['hero-4']);
    picker.type('없는 이름');
    expect(picker.characters()).toHaveLength(0);
    expect(textContent(picker.byTestId('world-boss-character-scroll')[0])).toContain('검색 결과 없음');
  });

  it('places the first result on Enter and clears the search', () => {
    const picker = openPicker();
    const enter = (isComposing: boolean) => ({ key: 'Enter', preventDefault: () => undefined, nativeEvent: { isComposing } });
    picker.fire(picker.search(), 'onKeyDown', enter(false));
    picker.type('테스트영웅 100');
    picker.fire(picker.search(), 'onKeyDown', enter(true));
    expect(picker.slots()[0]).toBe('빈 슬롯');
    picker.fire(picker.search(), 'onKeyDown', enter(false));
    expect(picker.slots()[0]).toBe('테스트영웅 100');
    expect(picker.search().props.value).toBe('');
  });

  it('shows the newest uniform that fits the stage and filters, the one a press puts on', () => {
    const uniforms = [
      { name: '예전 유니폼', imageUrl: '/test/old.webp', type: 'Blast' as const, release: 'Update 8.0 · January 1, 2022' },
      { name: '중간 유니폼', imageUrl: '/test/middle.webp', type: 'Speed' as const, release: 'Update 9.0 · January 1, 2023' },
      { name: '최신 유니폼', imageUrl: '/test/hero-0.webp', type: 'Combat' as const, release: 'Update 11.0 · January 1, 2025' },
    ];
    // The newest one is also the character's own portrait, but this stage does not let it in.
    const option = { ...options[0], character: { ...options[0].character, uniforms }, uniforms: uniforms.slice(0, 2) };
    const picker = openPicker({ options: [option, options[1]] });
    const portrait = () => renderedTree(picker.character(0)).find((entry) => 'data-fallback' in entry.props)!.props.src;
    expect(portrait()).toBe('/test/middle.webp');
    picker.fire(picker.byLabel('블래스트'));
    expect(portrait()).toBe('/test/old.webp');
    picker.pick(0);
    expect(picker.uniforms().find((entry) => entry.props['aria-pressed'])!.props['aria-label']).toBe('예전 유니폼');
  });

  it('keeps to the player\'s own uniforms while 나의 캐릭터 is on', () => {
    const base = options[0].uniforms[0];
    const picker = openPicker({ options: options.slice(0, 3), mine: new Map([['hero-0', [base]], ['hero-1', []]]) });
    picker.fire(picker.elements().find((entry) => entry.props.role === 'switch')!);
    expect(picker.characters().map((entry) => entry.props['data-character-id'])).toEqual(['hero-0']);
    picker.pick(0);
    expect(picker.uniforms().find((entry) => entry.props['aria-pressed'])!.props['aria-label']).toBe(base.name);
  });

  it('hides filters the stage has already decided', () => {
    const picker = openPicker({ options: options.filter((_, index) => index % 4 === 0) });
    const groups = picker.elements().filter((entry) => entry.type === 'span' && entry.props.role === 'group').map((entry) => entry.props['aria-label']);
    expect(groups).toEqual([]);
  });
});

describe('WorldBossTeamPicker dialog', () => {
  it('uses the shared modal lifecycle and names the boss and stage', () => {
    const picker = openPicker();
    expect(hooks.modal).toEqual({ initialFocus: '[data-initial-focus]' });
    const dialog = picker.byTestId('world-boss-picker')[0];
    expect(dialog.type).toBe('dialog');
    const title = picker.elements().find((entry) => entry.props.id === dialog.props['aria-labelledby'])!;
    expect(textContent(title)).toBe('고르 1–10층 팀 편집');
    expect(picker.search().props['data-initial-focus']).toBe('');
  });

  it('does not open a phone keyboard over the list', () => {
    vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
    const picker = openPicker();
    expect(picker.search().props['data-initial-focus']).toBeUndefined();
    expect(picker.byLabel('닫기').props['data-initial-focus']).toBe('');
  });

  it('delegates Escape and ignores a stale close event of a reopened dialog', () => {
    const picker = openPicker();
    const dialog = picker.byTestId('world-boss-picker')[0];
    const preventDefault = vi.fn();
    picker.fire(dialog, 'onCancel', { preventDefault });
    expect(preventDefault).toHaveBeenCalledOnce();
    picker.fire(dialog, 'onClose', { currentTarget: { open: true } });
    expect(picker.onClose).toHaveBeenCalledTimes(1);
    picker.fire(dialog, 'onClose', { currentTarget: { open: false } });
    expect(picker.onClose).toHaveBeenCalledTimes(2);
  });
});
