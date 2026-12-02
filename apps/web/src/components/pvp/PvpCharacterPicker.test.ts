import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildCatalogCharacterOptions } from '@/lib/catalogCharacterPicker';
import { deckMemberFromSelection } from '@/lib/pvpDeck';
import { isTeamBattleOptionUsed } from '@/lib/teamBattleDeck';
import { elementTree, textContent } from '@/test/reactTree';
import { PvpCharacterPicker } from './PvpCharacterPicker';

const hooks = vi.hoisted(() => ({ index: 0, state: [] as unknown[] }));
vi.mock('react', async (importOriginal) => ({
  ...await importOriginal<typeof import('react')>(),
  useState: (initial: unknown) => {
    const index = hooks.index++;
    if (!(index in hooks.state)) hooks.state[index] = typeof initial === 'function' ? initial() : initial;
    return [hooks.state[index], (next: unknown) => { hooks.state[index] = next; }];
  },
  useRef: (initial: unknown) => ({ current: initial }),
  useEffect: () => {},
  useMemo: (factory: () => unknown) => factory(),
  useDeferredValue: (value: unknown) => value,
}));

const options = buildCatalogCharacterOptions({
  catalogCharacters: ['고르', '로키', '슈리', '타노스'].map((name, index) => ({
    id: `character-${index}`, name, imageUrl: `/test/${index}.webp`, type: 'Combat', side: 'Hero',
    tags: [], sourceStatus: 'manual',
    uniforms: [{ name: '기본' }, { name: '새 유니폼' }],
  })),
});
const [gorr, loki, shuri, thanos] = options;
const slots = [
  { slotKey: 'team:0', slotIndex: 0, member: deckMemberFromSelection(gorr, gorr.uniforms[0]) },
  { slotKey: 'team:1', slotIndex: 1, member: null },
  { slotKey: 'team:2', slotIndex: 2, member: deckMemberFromSelection(loki, loki.uniforms[0]) },
];

function setup(props: Parameters<typeof PvpCharacterPicker>[0]) {
  const render = () => {
    hooks.index = 0;
    return elementTree(PvpCharacterPicker(props));
  };
  type Element = ReactElement<Record<string, unknown>>;
  const find = (match: (element: Element) => boolean) => {
    const element = render().find(match);
    if (!element) throw new Error('Expected picker control to be present.');
    return element;
  };
  return {
    button: (label: string) => find((element) => element.type === 'button' && (element.props['aria-label'] ?? textContent(element)) === label),
    uniform: (label: string) => find((element) => element.type === 'input' && element.props['aria-label'] === label),
  };
}

beforeEach(() => { hooks.state = []; });

describe('Common PvP character picker', () => {
  it('stages changes without saving and applies one uniform to the currently selected slot', () => {
    const onSave = vi.fn();
    const onClose = vi.fn();
    const { button, uniform } = setup({
      mode: 'deck', context: 'Team Battle Arena', options, slots, initialSlotKey: 'team:0',
      restrictedIds: new Set([shuri.catalogCharacter.id]),
      isUsed: (option, slotKey) => isTeamBattleOptionUsed(option, slots, slotKey),
      onSave, onClose,
    });
    expect(button('교체 적용').props.disabled).toBe(true);
    expect(button('로키 · 다른 슬롯에 편성됨').props.disabled).toBe(true);
    expect(button('슈리 · 제한 캐릭터').props.disabled).toBe(true);
    (uniform('고르 · 새 유니폼').props.onChange as () => void)();
    expect(button('교체 적용').props.disabled).toBe(false);
    (button('Slot 2 · 빈 슬롯').props.onClick as () => void)();
    expect(button('교체 적용').props.disabled).toBe(true);
    (button('타노스').props.onClick as () => void)();
    (uniform('타노스 · 새 유니폼').props.onChange as () => void)();
    expect(onSave).not.toHaveBeenCalled();
    (button('교체 적용').props.onClick as () => void)();
    expect(onSave).toHaveBeenCalledExactlyOnceWith('team:1', thanos, thanos.uniforms[1]);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('keeps Team Battle restriction selection staged until confirmed', () => {
    const onAdd = vi.fn(() => true);
    const onClose = vi.fn();
    const { button } = setup({
      mode: 'restriction', context: 'Team Battle Arena', confirmSelection: true,
      options, restrictedIds: new Set(), onAdd, onClose,
    });
    expect(button('제한 추가').props.disabled).toBe(true);
    (button('고르').props.onClick as () => void)();
    expect(onAdd).not.toHaveBeenCalled();
    (button('제한 추가').props.onClick as () => void)();
    expect(onAdd).toHaveBeenCalledExactlyOnceWith(gorr);
    expect(onClose).toHaveBeenCalledOnce();
  });
});
