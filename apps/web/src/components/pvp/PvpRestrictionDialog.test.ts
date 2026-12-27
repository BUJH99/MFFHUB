import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildCatalogCharacterOptions } from '@/lib/catalogCharacterPicker';
import type { PvpRestrictionCharacter } from '@/lib/pvpRestrictions';
import { elementTree, textContent } from '@/test/reactTree';
import { PvpRestrictionDialog } from './PvpRestrictionDialog';

const hooks = vi.hoisted(() => ({ cells: [] as unknown[], index: 0 }));
vi.mock('react', async (original) => ({
  ...await original<typeof import('react')>(),
  useState: (initial: unknown) => {
    const index = hooks.index++;
    if (!(index in hooks.cells)) hooks.cells[index] = typeof initial === 'function' ? initial() : initial;
    return [hooks.cells[index], (next: unknown) => { hooks.cells[index] = next; }];
  },
}));
vi.mock('@/lib/useModalDialog', () => ({ useModalDialog: () => ({ current: null }) }));

const options = buildCatalogCharacterOptions({
  catalogCharacters: ['고르', '로키', '슈리'].map((name, index) => ({
    id: `character-${index}`, name, imageUrl: `/test/${index}.webp`, type: 'Combat', side: 'Hero', tags: [], sourceStatus: 'manual', uniforms: [{ name: '기본' }],
  })),
});
const loki = options.find((option) => option.displayName === '로키')!;
const restriction: PvpRestrictionCharacter = { id: 'ban-loki', name: '로키', kind: 'custom-banned', catalogId: loki.catalogCharacter.id } as PvpRestrictionCharacter;

function open(props: Partial<Parameters<typeof PvpRestrictionDialog>[0]> = {}) {
  const calls = { onAdd: vi.fn(), onRemove: vi.fn(), onClear: vi.fn(), onClose: vi.fn() };
  const render = () => { hooks.index = 0; return elementTree(PvpRestrictionDialog({ options, restrictions: [restriction], ...calls, ...props })); };
  const button = (name: string) => render().find((entry) => entry.type === 'button' && (entry.props['aria-label'] ?? textContent(entry)) === name)!;
  return {
    ...calls, render, button,
    press: (name: string) => (button(name).props.onClick as () => void)(),
    input: () => render().find((entry) => entry.type === 'input')!,
    shown: () => render().filter((entry) => entry.type === 'button' && entry.props['aria-pressed'] !== undefined).map((entry) => entry.props['aria-label']),
  };
}

beforeEach(() => { hooks.cells = []; });

describe('PvP restriction dialog', () => {
  it('adds on the first press and lifts on the next', () => {
    const dialog = open();
    expect(dialog.button('로키').props['aria-pressed']).toBe(true);
    expect(dialog.button('슈리').props['aria-pressed']).toBe(false);
    dialog.press('슈리');
    expect(dialog.onAdd).toHaveBeenCalledExactlyOnceWith(options.find((option) => option.displayName === '슈리'));
    dialog.press('로키');
    expect(dialog.onRemove).toHaveBeenCalledExactlyOnceWith('ban-loki');
  });

  it('adds the first search result on Enter and clears the search for the next one', () => {
    const dialog = open();
    const enter = (isComposing: boolean) => (dialog.input().props.onKeyDown as (event: unknown) => void)({ key: 'Enter', preventDefault: () => undefined, nativeEvent: { isComposing } });
    enter(false);
    expect(dialog.onAdd).not.toHaveBeenCalled();
    (dialog.input().props.onChange as (event: unknown) => void)({ target: { value: '고르' } });
    expect(dialog.shown()).toEqual(['고르']);
    enter(true);
    expect(dialog.onAdd).not.toHaveBeenCalled();
    enter(false);
    expect(dialog.onAdd).toHaveBeenCalledOnce();
    expect(dialog.input().props.value).toBe('');
  });

  it('lifts everything at once, only while something is restricted', () => {
    const dialog = open();
    dialog.press('모두 해제');
    expect(dialog.onClear).toHaveBeenCalledOnce();
    expect(open({ restrictions: [] }).button('모두 해제').props.disabled).toBe(true);
  });

  it('bans whole traits only where the mode allows it', () => {
    expect(open().render().some((entry) => textContent(entry) === '속성')).toBe(false);
    hooks.cells = [];
    const onAddTrait = vi.fn();
    const dialog = open({ onAddTrait, restrictions: [restriction, { id: 'trait:side:villain', name: '슈퍼빌런', kind: 'custom-banned', note: '진영' }] });
    // A banned trait never marks a character tile, so pressing the tile cannot lift the trait.
    expect(dialog.button('슈리').props['aria-pressed']).toBe(false);
    dialog.press('속성1');
    expect(dialog.render().filter((entry) => entry.props.role === 'group').map((entry) => entry.props['aria-label'])).toEqual(['타입', '종족', '성별', '진영', '능력']);
    expect(dialog.button('슈퍼빌런').props['aria-pressed']).toBe(true);
    dialog.press('슈퍼빌런');
    expect(dialog.onRemove).toHaveBeenCalledExactlyOnceWith('trait:side:villain');
    dialog.press('마법');
    expect(onAddTrait).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ group: 'ability', key: 'Magic' }));
    expect(dialog.onAdd).not.toHaveBeenCalled();
  });

  it('names Otherworld heroes as debuffed, not banned', () => {
    const title = (dialog: ReturnType<typeof open>) => textContent(dialog.render().find((entry) => entry.type === 'h2'));
    expect(title(open())).toBe('제한 캐릭터');
    hooks.cells = [];
    const dialog = open({ debuff: true });
    expect(title(dialog)).toContain('5% 디버프 캐릭터');
    expect(textContent(dialog.button('로키'))).toContain('5%');
  });

  it('reports a rejected save', () => {
    const dialog = open({ onAdd: () => { throw new Error('storage full'); } });
    dialog.press('슈리');
    expect(textContent(dialog.render().find((entry) => entry.props.role === 'alert'))).toContain('저장 실패');
  });
});
