import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildCatalogCharacterOptions } from '@/lib/catalogCharacterPicker';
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
const [gorr] = options;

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
  };
}

beforeEach(() => { hooks.state = []; });

describe('PvP restriction picker', () => {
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
