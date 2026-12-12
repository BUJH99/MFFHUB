
import { elementTree, textContent } from "../test/reactTree";
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import * as React from 'react';
import ts from 'typescript';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openModalDialog } from '../lib/useModalDialog';
import type { WorldBoss, WorldBossStageRule } from '@mff-data-hub/data';
import type { WorldBossPickerCharacter, WorldBossTeamPicker } from './WorldBossTeamPicker';
import * as teamHelpers from '../lib/worldBossTeams';
import { getWorldBossRestrictionLabel } from '../lib/worldBossView';
import { normalizeCatalogPickerKey } from '../lib/catalogCharacterPicker';
import { teamEffectGroups } from '../lib/worldBossTeamEffects';
import * as attributeIcons from '../lib/mffAttributeIcons';
import * as imageFallback from '../lib/imageFallback';

afterEach(() => vi.unstubAllGlobals());
const source = readFileSync(new URL('./WorldBossTeamPicker.tsx', import.meta.url), 'utf8');
const output = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
}).outputText;
const nodeRequire = createRequire(import.meta.url);
const styleNames = Object.fromEntries([...source.matchAll(/styles\.(\w+)/g)].map((match) => [match[1], match[1]]));
type PickerProps = Parameters<typeof WorldBossTeamPicker>[0];
type Element = React.ReactElement<Record<string, unknown>>;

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
      id: `hero-${index}`, name: `테스트영웅 ${String(index + 1).padStart(3, '0')}`,
      imageUrl: `/test/hero-${index}.webp`, type: combatTypes[index % combatTypes.length],
      side: 'Hero', tags: ['Gender:Male', 'Species:Human', 'lead-support-data', 'artifact-data'], uniforms, sourceStatus: 'manual',
    },
    uniforms,
  };
});

// Run the component's actual handlers against in-memory hooks and DOM refs.
// Browser QA owns layout, native focus trapping, and deferred scheduling; this
// harness never opens a browser or reads/writes the user's saved teams.
function interactivePicker(characterOptions = options, initiallyCompact = false, current?: teamHelpers.WorldBossStagePick[]) {
  const states: unknown[] = [];
  const refs: Array<{ current: unknown }> = [];
  const effectDependencies: unknown[][] = [];
  const cleanups: Array<(() => void) | undefined> = [];
  const pendingEffects: Array<() => void> = [];
  const submitted: teamHelpers.WorldBossStagePick[][] = [];
  let stateIndex = 0;
  let refIndex = 0;
  let effectIndex = 0;
  let closeCalls = 0;
  let showCalls = 0;
  let dialogCloseCalls = 0;
  const mediaListeners = new Set<() => void>();
  const media = {
    matches: initiallyCompact,
    addEventListener: (_event: string, listener: () => void) => mediaListeners.add(listener),
    removeEventListener: (_event: string, listener: () => void) => mediaListeners.delete(listener),
  };
  const focused: string[] = [];
  class MemoryElement {
    isConnected = true;
    constructor(readonly id: string) {}
    focus() { focused.push(this.id); }
  }
  const previousFocus = new MemoryElement('open-picker');
  const search = new MemoryElement('search');
  const dialog = {
    open: false,
    showModal() { this.open = true; showCalls += 1; },
    close() { this.open = false; dialogCloseCalls += 1; },
    querySelector: () => search,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  };
  const memoryDocument = { activeElement: previousFocus, body: { style: { overflow: '' } }, getElementById: (id: string) => new MemoryElement(id) };
  // The picker delegates its native-dialog lifecycle to the shared helper; run it against this memory DOM.
  vi.stubGlobal('document', memoryDocument);
  vi.stubGlobal('HTMLElement', MemoryElement);
  const exports: Record<string, unknown> = {};
  const memoryReact = {
    ...React,
    useState: (initialValue: unknown) => {
      const index = stateIndex++;
      if (!(index in states)) states[index] = typeof initialValue === 'function' ? initialValue() : initialValue;
      return [states[index], (next: unknown) => {
        states[index] = typeof next === 'function' ? next(states[index]) : next;
      }];
    },
    useRef: (initialValue: unknown) => {
      const index = refIndex++;
      refs[index] ??= { current: initialValue };
      return refs[index];
    },
    useMemo: (factory: () => unknown) => factory(),
    useDeferredValue: (value: unknown) => value,
    useEffect: (effect: () => void | (() => void), dependencies: unknown[]) => {
      const index = effectIndex++;
      const previous = effectDependencies[index];
      if (!previous || dependencies.some((value, dependencyIndex) => !Object.is(value, previous[dependencyIndex]))) {
        effectDependencies[index] = [...dependencies];
        pendingEffects.push(() => {
          cleanups[index]?.();
          cleanups[index] = effect() || undefined;
        });
      }
    },
  };
  runInNewContext(output, {
    exports,
    HTMLElement: MemoryElement,
    window: { matchMedia: () => media },
    document: memoryDocument,
    require: (request: string) => {
      if (request === 'react') return memoryReact;
      if (request === '@/components/ui/MffImage') return () => null;
      if (request === '@/lib/useModalDialog') {
        return { useModalDialog: (options: Parameters<typeof openModalDialog>[1]) => {
          const ref = memoryReact.useRef(null) as { current: HTMLDialogElement | null };
          memoryReact.useEffect(() => (ref.current ? openModalDialog(ref.current, options) : undefined), []);
          return ref;
        } };
      }
      if (request === '@/components/ui/RosterPickerPortrait') return { RosterPickerPortrait: () => null };
      if (request === '@/lib/worldBossTeams') return teamHelpers;
      if (request === '@/lib/worldBossView') return { getWorldBossRestrictionLabel };
      if (request === '@/lib/mffAttributeIcons') return attributeIcons;
      if (request === '@/lib/imageFallback') return imageFallback;
      if (request === '@/lib/catalogCharacterPicker') return { normalizeCatalogPickerKey };
      if (request === '@/lib/worldBossTeamEffects') return { teamEffectGroups };
      if (request === '@/components/ui/EffectIcons') {
        const none = () => null;
        return { EffectChip: none, SkillCondition: none, SkillEffects: none, TargetTag: none, TriggerTag: none, skillKinds: ['leader', 'passive', 'uniform'], uniformSkills: () => ({ leader: [], passive: [], uniform: [] }) };
      }
      if (request.endsWith('.module.css')) return styleNames;
      return nodeRequire(request);
    },
  });
  const Component = exports.WorldBossTeamPicker as (props: PickerProps) => React.ReactElement;
  const props: PickerProps = {
    boss, stage, options: characterOptions, restrictions: '제한 없음', unlocks: null, teamLabel: 'Team 1',
    onClose: () => { closeCalls += 1; },
    onSave: (members: teamHelpers.WorldBossStagePick[]) => submitted.push(members.map((member) => ({ ...member }))),
    ...(current ? { initialMembers: current, initialSlot: 0 } : {}),
  };
  let tree: React.ReactElement;
  const render = () => {
    for (let pass = 0; pass < 10; pass += 1) {
      stateIndex = 0; refIndex = 0; effectIndex = 0;
      tree = Component(props);
      for (const element of elementTree(tree)) {
        const reference = element.props.ref as { current: unknown } | undefined;
        if (!reference) continue;
        if (element.type === 'dialog') reference.current = dialog;
        if (element.type === 'input' && element.props.type !== 'radio') reference.current = search;
        if (element.type === 'h3') reference.current = new MemoryElement(String(element.props.id));
      }
      if (!pendingEffects.length) return;
      pendingEffects.splice(0).forEach((effect) => effect());
    }
    throw new Error('Picker effects did not settle.');
  };
  const elements = () => elementTree(tree);
  const find = (predicate: (element: Element) => boolean) => {
    const element = elements().find(predicate);
    if (!element) throw new Error('Expected picker element was not rendered.');
    return element;
  };
  const testId = (id: string) => find((element) => element.props['data-testid'] === id);
  const invoke = (element: Element, handlerName = 'onClick', event?: unknown) => {
    const handler = element.props[handlerName];
    if (typeof handler !== 'function') throw new Error(`Missing ${handlerName} handler.`);
    handler(event);
    render();
  };
  const characters = () => elements().filter((element) => element.props['data-testid'] === 'world-boss-picker-character');
  const character = (index: number) => find((element) => element.props['data-testid'] === 'world-boss-picker-character' && element.key === options[index].key);
  const slots = () => elements().filter((element) => String(element.props.className ?? '').split(' ').includes('slotButton'));
  const slot = (number: number) => find((element) => String(element.props.className ?? '').split(' ').includes('slotButton') && String(element.props['aria-label']).startsWith(`Slot ${number} ·`));
  const slotItem = (number: number) => find((element) => element.type === 'li' && element.key === String(number - 1));
  const order = () => [1, 2, 3].map((number) => String(slot(number).props['aria-label']).split(' · ')[1]);
  render();

  return {
    submitted, focused, elements, find, invoke, testId, characters, character, slots, slot, slotItem, order,
    browse: (index: number) => invoke(character(index)),
    chooseUniform: (index: number) => invoke(elements().filter((element) => element.type === 'input' && element.props.type === 'radio')[index], 'onChange'),
    add: () => invoke(testId('world-boss-picker-add-member')),
    submit: () => invoke(testId('world-boss-set-confirm')),
    count: () => textContent(testId('world-boss-set-selection-count')).replace(/\s+/g, ''),
    search: (value: string) => invoke(find((element) => element.type === 'input' && element.props['aria-label'] === '월드보스 세트 캐릭터 검색'), 'onChange', { target: { value } }),
    more: () => invoke(find((element) => element.type === 'button' && element.props.className === 'more')),
    remove: (number: number) => invoke(find((element) => element.type === 'button' && String(element.props['aria-label']).startsWith(`${number}번 `) && String(element.props['aria-label']).endsWith(' 빼기'))),
    swap: (number: number) => invoke(find((element) => element.type === 'button' && String(element.props['aria-label']).startsWith(`${number}번 `) && String(element.props['aria-label']).endsWith(' 슬롯 교체'))),
    resize: (compact: boolean) => { media.matches = compact; mediaListeners.forEach((listener) => listener()); render(); },
    unmount: () => cleanups.forEach((cleanup) => cleanup?.()),
    modalState: () => ({ open: dialog.open, showCalls, dialogCloseCalls, closeCalls }),
  };
}

const dragEvent = () => ({ preventDefault: () => undefined, dataTransfer: { effectAllowed: '', dropEffect: '', setData: () => undefined } });
const fill = (picker: ReturnType<typeof interactivePicker>, ...indexes: number[]) => indexes.forEach((index) => { picker.browse(index); picker.add(); });

describe('WorldBossTeamPicker explicit selection flow with actual handlers', () => {
  it('browses characters and fills a slot only through the explicit slot action', () => {
    const picker = interactivePicker();
    expect(picker.count()).toBe('0/3');
    expect([1, 2, 3].map((number) => picker.slot(number).props['aria-pressed'])).toEqual([true, false, false]);
    expect(picker.testId('world-boss-set-confirm').props.disabled).toBe(true);
    picker.browse(0);
    expect(picker.character(0).props['aria-pressed']).toBe(true);
    expect(picker.character(0).props['data-added']).toBe(false);
    picker.chooseUniform(1);
    expect(picker.count()).toBe('0/3');
    expect(picker.submitted).toHaveLength(0);
    picker.add();
    expect(picker.count()).toBe('1/3');
    expect(picker.character(0).props['data-added']).toBe(true);
    expect(picker.character(0).props.disabled).toBe(true);
    expect(picker.slot(1).props.title).toContain('대체 유니폼');
    expect(picker.slot(2).props['aria-pressed']).toBe(true);
    expect(picker.elements().some((element) => element.props.type === 'radio')).toBe(false);
    expect(picker.focused.at(-1)).toBe('search');
  });

  it('shows slot 2 above the leader slot 1 and slot 3 below', () => {
    const picker = interactivePicker();
    expect(picker.slots().map((element) => String(element.props['aria-label']).split(' · ')[0])).toEqual(['Slot 2', 'Slot 1', 'Slot 3']);
  });

  it('rejects duplicates even when a stale add handler runs again, then saves in slot order', () => {
    const picker = interactivePicker();
    picker.browse(0);
    const duplicateAdd = picker.testId('world-boss-picker-add-member');
    picker.invoke(duplicateAdd);
    picker.invoke(duplicateAdd);
    expect(picker.count()).toBe('1/3');
    fill(picker, 1, 2);
    expect(picker.count()).toBe('3/3');
    expect(picker.character(0).props.disabled).toBe(true);
    expect(picker.character(1).props.disabled).toBe(true);
    picker.submit();
    expect(picker.submitted[0].map((member) => member.characterId)).toEqual(['hero-0', 'hero-1', 'hero-2']);
  });

  it('saves only a complete new team and keeps chosen names and images', () => {
    const picker = interactivePicker();
    picker.submit();
    picker.browse(0); picker.chooseUniform(1); picker.add();
    picker.browse(1); picker.add();
    picker.submit();
    expect(picker.submitted).toHaveLength(0);
    picker.browse(2); picker.chooseUniform(1); picker.add();
    expect(picker.testId('world-boss-set-confirm').props.disabled).toBe(false);
    picker.submit();
    expect(picker.submitted[0].map(({ characterId, characterName, uniformName, uniformImageUrl }) => ({ characterId, characterName, uniformName, uniformImageUrl }))).toEqual([
      { characterId: 'hero-0', characterName: '테스트영웅 001', uniformName: '대체 유니폼', uniformImageUrl: '/test/hero-0-alternate.webp' },
      { characterId: 'hero-1', characterName: '테스트영웅 002', uniformName: '기본 유니폼', uniformImageUrl: '/test/hero-1-base.webp' },
      { characterId: 'hero-2', characterName: '테스트영웅 003', uniformName: '대체 유니폼', uniformImageUrl: '/test/hero-2-alternate.webp' },
    ]);
  });

  it('removes a member, frees the character and points the editor at the emptied slot', () => {
    const picker = interactivePicker();
    fill(picker, 0, 1);
    picker.remove(1);
    expect(picker.count()).toBe('1/3');
    expect(picker.slot(1).props['aria-pressed']).toBe(true);
    expect(picker.character(0).props.disabled).toBe(false);
    expect(picker.character(1).props.disabled).toBe(true);
    picker.browse(0); picker.add();
    expect(picker.count()).toBe('2/3');
    expect(picker.submitted).toHaveLength(0);
  });
});

describe('WorldBossTeamPicker slot swapping', () => {
  it('swaps two slots with the swap button, so the new slot 1 leads', () => {
    const picker = interactivePicker();
    fill(picker, 0, 1, 2);
    expect(picker.order()).toEqual(['테스트영웅 001', '테스트영웅 002', '테스트영웅 003']);
    picker.swap(2);
    expect(picker.find((element) => element.props.role === 'status' && textContent(element).includes('바꿀 슬롯 선택'))).toBeTruthy();
    picker.invoke(picker.find((element) => String(element.props['aria-label']).startsWith('2번과 1번')));
    expect(picker.order()).toEqual(['테스트영웅 002', '테스트영웅 001', '테스트영웅 003']);
    picker.submit();
    expect(picker.submitted[0].map((member) => member.characterId)).toEqual(['hero-1', 'hero-0', 'hero-2']);
  });

  it('cancels a pending swap from the same button', () => {
    const picker = interactivePicker();
    fill(picker, 0, 1);
    picker.swap(1);
    picker.invoke(picker.find((element) => element.props['aria-label'] === '슬롯 교체 취소'));
    expect(picker.elements().some((element) => textContent(element).includes('바꿀 슬롯 선택'))).toBe(false);
    expect(picker.order()).toEqual(['테스트영웅 001', '테스트영웅 002', '빈 슬롯']);
  });

  it('drags a member onto another slot or into an empty one', () => {
    const picker = interactivePicker();
    fill(picker, 0, 1);
    picker.invoke(picker.slotItem(2), 'onDragStart', dragEvent());
    expect(picker.slotItem(2).props['data-state']).toBe('dragging');
    picker.invoke(picker.slotItem(1), 'onDragOver', dragEvent());
    expect(picker.slotItem(1).props['data-state']).toBe('over');
    picker.invoke(picker.slotItem(1), 'onDrop', dragEvent());
    expect(picker.order()).toEqual(['테스트영웅 002', '테스트영웅 001', '빈 슬롯']);
    picker.invoke(picker.slotItem(1), 'onDragStart', dragEvent());
    picker.invoke(picker.slotItem(3), 'onDragOver', dragEvent());
    picker.invoke(picker.slotItem(3), 'onDrop', dragEvent());
    expect(picker.order()).toEqual(['빈 슬롯', '테스트영웅 001', '테스트영웅 002']);
    expect(picker.slotItem(1).props.draggable).toBe(false);
  });
});

describe('WorldBossTeamPicker editing a saved team', () => {
  const current: teamHelpers.WorldBossStagePick = {
    id: 'saved-slot', characterId: 'hero-0', characterName: '테스트영웅 001',
    characterImageUrl: '/test/hero-0.webp', uniformName: '기본 유니폼', uniformImageUrl: '/test/hero-0-base.webp',
  };
  const applyButton = (picker: ReturnType<typeof interactivePicker>) => picker.testId('world-boss-picker-add-member');

  it('opens on the saved member and applies a new uniform only after confirmation', () => {
    const picker = interactivePicker(options, false, [current]);
    expect(picker.slot(1).props['aria-pressed']).toBe(true);
    expect(textContent(picker.find((element) => element.props.id === 'world-boss-info-heading'))).toBe('테스트영웅 001');
    expect(applyButton(picker).props.disabled).toBe(true);
    picker.chooseUniform(1);
    expect(applyButton(picker).props.disabled).toBe(false);
    picker.add();
    picker.submit();
    expect(picker.submitted).toEqual([[{
      id: 'saved-slot', characterId: 'hero-0', characterName: '테스트영웅 001', characterImageUrl: '/test/hero-0.webp',
      uniformName: '대체 유니폼', uniformImageUrl: '/test/hero-0-alternate.webp',
    }]]);
  });

  it('discards the draft on cancel', () => {
    const picker = interactivePicker(options, true, [current]);
    picker.browse(1);
    picker.chooseUniform(0);
    expect(applyButton(picker).props.disabled).toBe(false);
    picker.add();
    picker.invoke(picker.find((element) => element.type === 'button' && textContent(element) === '취소'));
    expect(picker.modalState().closeCalls).toBe(1);
    expect(picker.submitted).toHaveLength(0);
  });
});

describe('WorldBossTeamPicker browsing and accessible dialog contract', () => {
  it('pages the eligible catalog in batches of 48, searches past the first page and filters by type', () => {
    const picker = interactivePicker();
    expect(picker.characters()).toHaveLength(48);
    picker.more();
    expect(picker.characters()).toHaveLength(96);
    picker.more();
    expect(picker.characters()).toHaveLength(100);
    picker.search('테스트영웅 100');
    expect(picker.characters()).toHaveLength(1);
    expect(picker.characters()[0].key).toBe('hero-99');
    picker.search('');
    picker.invoke(picker.find((element) => element.type === 'button' && String(element.props['aria-label']).startsWith('컴뱃 ')));
    expect(picker.characters()).toHaveLength(25);
    expect(picker.characters().every((element) => String(element.key).match(/hero-(\d+)/)![1] as unknown as number % 4 === 0)).toBe(true);
    picker.search('찾을 수 없는 이름');
    expect(picker.characters()).toHaveLength(0);
    expect(textContent(picker.find((element) => element.props.className === 'emptySearch'))).toContain('검색 결과 없음');
  });

  it('shows trait icons and uniform choices for the browsed character without changing the draft', () => {
    const picker = interactivePicker();
    picker.browse(0);
    const traits = picker.find((element) => element.props.id === 'world-boss-info-content');
    expect(elementTree(traits).map((element) => element.props.alt)).toEqual(expect.arrayContaining(['컴뱃', '영웅', '남성', '인간']));
    expect(textContent(picker.find((element) => element.type === 'aside'))).not.toContain('lead-support-data');
    expect(textContent(picker.find((element) => element.props.id === 'world-boss-info-heading'))).toBe('테스트영웅 001');
    expect(picker.count()).toBe('0/3');
    picker.browse(1);
    expect(textContent(picker.find((element) => element.props.id === 'world-boss-info-heading'))).toBe('테스트영웅 002');
    expect(picker.elements().filter((element) => element.type === 'input' && element.props.type === 'radio').map((element) => element.props.checked)).toEqual([true, false]);
  });

  it('uses a native modal, focuses search, delegates cancel, and restores the opener on unmount', () => {
    const picker = interactivePicker();
    expect(picker.modalState()).toMatchObject({ open: true, showCalls: 1, closeCalls: 0 });
    expect(picker.focused).toEqual(['search']);
    const dialog = picker.testId('world-boss-picker');
    expect(dialog.type).toBe('dialog');
    expect(dialog.props).toMatchObject({ 'aria-labelledby': 'world-boss-set-picker-title' });
    expect(textContent(picker.find((element) => element.props.id === 'world-boss-set-picker-title'))).toBe(boss.name);
    expect(textContent(dialog)).toContain('구간');
    expect(textContent(dialog)).toContain('팀 편집 · Team 1');
    expect(textContent(picker.find((element) => element.props.id === 'world-boss-catalog-heading'))).toBe('1번 슬롯');
    let prevented = false;
    picker.invoke(dialog, 'onCancel', { preventDefault: () => { prevented = true; } });
    expect(prevented).toBe(true);
    expect(picker.modalState().closeCalls).toBe(1);
    expect(picker.submitted).toHaveLength(0);
    picker.unmount();
    expect(picker.modalState()).toMatchObject({ open: false, dialogCloseCalls: 1 });
    expect(picker.focused.at(-1)).toBe('open-picker');
    expect(interactivePicker().count()).toBe('0/3');
  });

  it('ignores a stale native close event while the dialog has already reopened', () => {
    const picker = interactivePicker();
    picker.invoke(picker.testId('world-boss-picker'), 'onClose', { currentTarget: { open: true } });
    expect(picker.modalState().closeCalls).toBe(0);
    picker.invoke(picker.testId('world-boss-picker'), 'onClose', { currentTarget: { open: false } });
    expect(picker.modalState().closeCalls).toBe(1);
  });

  it('makes the covered compact panes inert and moves focus to the detail until it closes', () => {
    const picker = interactivePicker(options, true);
    const catalog = () => picker.find((element) => element.props.className === 'catalog');
    expect(catalog().props.inert).toBe(false);
    picker.browse(0);
    expect(catalog().props.inert).toBe(true);
    expect(picker.find((element) => element.props.className === 'team').props.inert).toBe(true);
    expect(picker.focused.at(-1)).toBe('world-boss-info-heading');
    picker.resize(false);
    expect(catalog().props.inert).toBe(false);
    picker.resize(true);
    expect(catalog().props.inert).toBe(true);
    picker.invoke(picker.find((element) => element.props['aria-label'] === '유니폼 선택 닫기'));
    expect(catalog().props.inert).toBe(false);
    expect(picker.focused.at(-1)).toBe('search');
    expect(picker.count()).toBe('0/3');
  });
});
