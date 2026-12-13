import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildCatalogCharacterOptions } from '@/lib/catalogCharacterPicker';
import { deckMemberFromSelection } from '@/lib/pvpDeck';
import { elementTree, textContent } from '@/test/reactTree';
import { PvpTeamPicker, type PvpPickerScope } from './PvpTeamPicker';

const hooks = vi.hoisted(() => ({ index: 0, state: [] as unknown[] }));
vi.mock('react', async (importOriginal) => ({
  ...await importOriginal<typeof import('react')>(),
  useState: (initial: unknown) => {
    const index = hooks.index++;
    if (!(index in hooks.state)) hooks.state[index] = typeof initial === 'function' ? initial() : initial;
    return [hooks.state[index], (next: unknown) => {
      hooks.state[index] = typeof next === 'function' ? (next as (value: unknown) => unknown)(hooks.state[index]) : next;
    }];
  },
  useRef: (initial: unknown) => ({ current: initial }),
  useEffect: () => {},
  useMemo: (factory: () => unknown) => factory(),
  useDeferredValue: (value: unknown) => value,
}));

const options = buildCatalogCharacterOptions({
  catalogCharacters: ['고르', '로키', '슈리', '타노스', '헬라'].map((name, index) => ({
    id: `character-${index}`, name, imageUrl: `/test/${index}.webp`, type: 'Combat', side: 'Hero',
    tags: [], sourceStatus: 'manual', uniforms: [{ name: '기본' }, { name: '새 유니폼' }],
  })),
});
const [gorr, loki, shuri, thanos, hela] = options;
const member = (option: typeof gorr, uniform = 0) => deckMemberFromSelection(option, option.uniforms[uniform]);
const restrictedIds = new Set([hela.catalogCharacter.id]);
const slots = (key: string, members: (ReturnType<typeof member> | null)[]) => members.map((entry, slotIndex) => ({ slotKey: `${key}:${slotIndex}`, slotIndex, member: entry }));
const scopes: PvpPickerScope[] = [
  { key: 'lineup', label: 'Lineup', unique: 'board', restrictedIds, teams: [
    { key: 't1', label: 'Team 1', short: 'T1', slots: slots('L0', [member(gorr), null, member(loki)]) },
    { key: 't2', label: 'Team 2', short: 'T2', slots: slots('L1', [member(thanos), null, null]) },
  ] },
  { key: 'best', label: 'BEST', unique: 'board', restrictedIds, teams: [
    { key: 't1', label: 'Team 1', short: 'T1', slots: slots('B0', [null, null, null]) },
  ] },
];

type Element = ReactElement<Record<string, unknown>>;
function setup(initialSlotKey = 'L0:0') {
  const onSave = vi.fn();
  const onClose = vi.fn();
  const render = () => {
    hooks.index = 0;
    return elementTree(PvpTeamPicker({ mode: 'Team Battle Arena', scopes, initialScope: 'lineup', initialTeam: 't1', initialSlotKey,
      options, restrictions: [], leader: true, onSave, onClose }));
  };
  const find = (match: (element: Element) => boolean) => render().find(match);
  const label = (element: Element) => String(element.props['aria-label'] ?? textContent(element));
  const button = (name: string) => {
    const element = find((entry) => entry.type === 'button' && label(entry) === name);
    if (!element) throw new Error(`Missing button: ${name}`);
    return element;
  };
  const click = (name: string) => (button(name).props.onClick as () => void)();
  const has = (name: string) => Boolean(find((entry) => entry.type === 'button' && label(entry) === name));
  const applyButton = () => render().find((entry) => entry.type === 'button' && !entry.props['aria-label']
    && /(슬롯 (교체|배치)|편성됨|^(맞교환|가져오기) · |^제한 캐릭터 · )/.test(textContent(entry)))!;
  return { onSave, onClose, button, click, has, applyButton };
}

beforeEach(() => { hooks.state = []; });

describe('PvP team picker', () => {
  it('hides restricted characters, blocks a teammate, and marks a character on another team', () => {
    const { button, has } = setup();
    expect(has('헬라')).toBe(false);
    expect(button('로키 · 3번 편성됨').props.disabled).toBe(true);
    expect(button('타노스 · Team 2 편성 중').props.disabled).toBe(false);
    expect(button('저장').props.disabled).toBe(true);
  });

  it('keeps placements in a draft and saves only the changed slots once', () => {
    const { click, button, applyButton, onSave, onClose } = setup();
    click('Slot 2 · 빈 슬롯');
    click('슈리');
    expect(textContent(applyButton())).toBe('2번 슬롯 배치');
    (applyButton().props.onClick as () => void)();
    expect(onSave).not.toHaveBeenCalled();
    expect(textContent(button('저장'))).toBe('저장');
    click('저장');
    expect(onSave).toHaveBeenCalledExactlyOnceWith({ 'L0:1': member(shuri) });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('trades places with a character on another team of the same board', () => {
    const { click, applyButton, onSave } = setup();
    click('타노스 · Team 2 편성 중');
    expect(textContent(applyButton())).toBe('맞교환 · Team 2');
    (applyButton().props.onClick as () => void)();
    click('저장');
    expect(onSave).toHaveBeenCalledExactlyOnceWith({ 'L0:0': member(thanos), 'L1:0': member(gorr) });
  });

  it('swaps two slots of a team and reverts every change', () => {
    const { click, button, onSave } = setup();
    click('1번 고르 슬롯 교체');
    click('1번과 3번 로키 교체');
    expect(button('저장').props.disabled).toBe(false);
    click('변경 되돌리기');
    expect(button('저장').props.disabled).toBe(true);
    click('1번 고르 슬롯 교체');
    click('1번과 3번 로키 교체');
    click('저장');
    expect(onSave).toHaveBeenCalledExactlyOnceWith({ 'L0:0': member(loki), 'L0:2': member(gorr) });
  });

  it('switches to BEST where Lineup placements do not block characters', () => {
    const { click, button } = setup();
    click('BEST');
    expect(button('고르').props.disabled).toBe(false);
    expect(button('Slot 1 · 빈 슬롯').props['aria-pressed']).toBe(true);
  });
});
