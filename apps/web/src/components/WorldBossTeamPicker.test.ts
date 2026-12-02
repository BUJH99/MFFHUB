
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
import { catalogTeamEffects } from '../lib/characterCatalog';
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
function interactivePicker(characterOptions = options, initiallyCompact = false, current?: teamHelpers.WorldBossStagePick) {
  const states: unknown[] = [];
  const refs: Array<{ current: unknown }> = [];
  const effectDependencies: unknown[][] = [];
  const cleanups: Array<(() => void) | undefined> = [];
  const pendingEffects: Array<() => void> = [];
  const submitted: teamHelpers.WorldBossStagePick[][] = [];
  const replacements: Omit<teamHelpers.WorldBossStagePick, 'id'>[] = [];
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
      if (request === '@/lib/characterCatalog') return { catalogTeamEffects };
      if (request.endsWith('.module.css')) return styleNames;
      return nodeRequire(request);
    },
  });
  const Component = exports.WorldBossTeamPicker as (props: PickerProps) => React.ReactElement;
  const props: PickerProps = {
    boss, stage, options: characterOptions, restrictions: '제한 없음', unlocks: '—',
    onClose: () => { closeCalls += 1; },
    ...(current
      ? { replacement: {
        members: [current],
        initialSlot: 0,
        onApply: (_slot: number, member: Omit<teamHelpers.WorldBossStagePick, 'id'>) => replacements.push(member),
      } }
      : { onSubmit: (members: teamHelpers.WorldBossStagePick[]) => submitted.push(members.map((member) => ({ ...member }))) }),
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
  const slots = () => elements().filter((element) => element.props.className === 'slotButton');
  render();

  return {
    submitted, replacements, focused, elements, find, invoke, testId, characters, character, slots,
    browse: (index: number) => invoke(character(index)),
    chooseUniform: (index: number) => invoke(elements().filter((element) => element.type === 'input' && element.props.type === 'radio')[index], 'onChange'),
    add: () => invoke(testId('world-boss-picker-add-member')),
    submit: () => invoke(testId('world-boss-set-confirm')),
    count: () => textContent(testId('world-boss-set-selection-count')).replace(/\s+/g, ''),
    search: (value: string) => invoke(find((element) => element.type === 'input' && element.props['aria-label'] === '월드보스 세트 캐릭터 검색'), 'onChange', { target: { value } }),
    more: () => invoke(find((element) => element.type === 'button' && element.props.className === 'more')),
    clear: () => invoke(find((element) => element.type === 'button' && textContent(element) === 'Clear')),
    remove: (slot: number) => invoke(find((element) => element.type === 'button' && String(element.props['aria-label']).startsWith(`${slot}번 `))),
    resize: (compact: boolean) => { media.matches = compact; mediaListeners.forEach((listener) => listener()); render(); },
    unmount: () => cleanups.forEach((cleanup) => cleanup?.()),
    modalState: () => ({ open: dialog.open, showCalls, dialogCloseCalls, closeCalls }),
  };
}

describe('WorldBossTeamPicker explicit selection flow with actual handlers', () => {
  it('browses characters and selects a uniform without adding anything until the explicit add action', () => {
    const picker = interactivePicker();
    expect(picker.count()).toBe('0/3');
    expect(picker.slots().map((slot) => slot.props['aria-pressed'])).toEqual([false, false, false]);
    expect(picker.testId('world-boss-set-confirm').props.disabled).toBe(true);
    picker.browse(0);
    expect(picker.slots()[0].props['aria-pressed']).toBe(true);
    expect(picker.character(0).props['aria-pressed']).toBe(true);
    expect(picker.character(0).props['data-added']).toBe(false);
    expect(picker.count()).toBe('0/3');
    picker.chooseUniform(1);
    expect(picker.count()).toBe('0/3');
    expect(picker.submitted).toHaveLength(0);
    picker.add();
    expect(picker.count()).toBe('1/3');
    expect(picker.character(0).props['data-added']).toBe(true);
    expect(picker.character(0).props.disabled).toBe(true);
    expect(picker.elements().some((element) => element.props.type === 'radio')).toBe(false);
    expect(picker.slots()[0].props.title).toContain('대체 유니폼');
    expect(picker.focused.at(-1)).toBe('search');
  });

  it('rejects duplicate and fourth members even when a stale add handler is invoked again', () => {
    const picker = interactivePicker();
    picker.browse(0);
    const duplicateAdd = picker.testId('world-boss-picker-add-member');
    picker.invoke(duplicateAdd);
    picker.invoke(duplicateAdd);
    expect(picker.count()).toBe('1/3');
    picker.browse(3);
    const fourthAdd = picker.testId('world-boss-picker-add-member');
    picker.browse(1); picker.add();
    picker.browse(2); picker.add();
    picker.invoke(fourthAdd);
    expect(picker.count()).toBe('3/3');
    expect(picker.characters().every((element) => element.props.disabled === true)).toBe(true);
    picker.submit();
    expect(picker.submitted[0].map((member) => member.characterId)).toEqual(['hero-0', 'hero-1', 'hero-2']);
  });

  it('submits only a complete three-character team and retains chosen names and images', () => {
    const picker = interactivePicker();
    picker.submit();
    picker.browse(0); picker.chooseUniform(1); picker.add();
    picker.browse(1); picker.add();
    picker.submit();
    expect(picker.submitted).toHaveLength(0);
    picker.browse(2); picker.chooseUniform(1); picker.add();
    expect(picker.testId('world-boss-set-confirm').props.disabled).toBe(false);
    picker.submit();
    expect(picker.submitted).toHaveLength(1);
    expect(picker.submitted[0]).toHaveLength(3);
    expect(picker.submitted[0].map(({ characterId, characterName, uniformName, uniformImageUrl }) => ({ characterId, characterName, uniformName, uniformImageUrl }))).toEqual([
      { characterId: 'hero-0', characterName: '테스트영웅 001', uniformName: '대체 유니폼', uniformImageUrl: '/test/hero-0-alternate.webp' },
      { characterId: 'hero-1', characterName: '테스트영웅 002', uniformName: '기본 유니폼', uniformImageUrl: '/test/hero-1-base.webp' },
      { characterId: 'hero-2', characterName: '테스트영웅 003', uniformName: '대체 유니폼', uniformImageUrl: '/test/hero-2-alternate.webp' },
    ]);
  });

  it('removes and clears draft members without saving, then allows the removed character again', () => {
    const picker = interactivePicker();
    picker.browse(0); picker.add();
    picker.browse(1); picker.add();
    picker.remove(1);
    expect(picker.count()).toBe('1/3');
    expect(picker.character(0).props.disabled).toBe(false);
    expect(picker.character(1).props.disabled).toBe(true);
    picker.browse(0); picker.add();
    expect(picker.count()).toBe('2/3');
    picker.clear();
    expect(picker.count()).toBe('0/3');
    expect(picker.characters().every((element) => !element.props.disabled)).toBe(true);
    expect(picker.submitted).toHaveLength(0);
    expect(picker.testId('world-boss-set-confirm').props.disabled).toBe(true);
  });
});

describe('WorldBossTeamPicker saved-slot replacement', () => {
  const current: teamHelpers.WorldBossStagePick = {
    id: 'saved-slot', characterId: 'hero-0', characterName: '테스트영웅 001',
    characterImageUrl: '/test/hero-0.webp', uniformName: '기본 유니폼', uniformImageUrl: '/test/hero-0-base.webp',
  };
  const applyButton = (picker: ReturnType<typeof interactivePicker>) =>
    picker.find((element) => element.type === 'button' && textContent(element) === '교체 적용');

  it('indicates the current member and applies a new uniform only after confirmation', () => {
    const picker = interactivePicker(options, false, current);
    expect(picker.slots().map((slot) => slot.props['aria-pressed'])).toEqual([true, false, false]);
    const inspector = picker.find((element) => element.type === 'aside');
    expect(textContent(inspector)).toContain('현재 캐릭터테스트영웅 001');
    picker.browse(0);
    expect(applyButton(picker).props.disabled).toBe(true);
    picker.chooseUniform(1);
    expect(applyButton(picker).props.disabled).toBe(false);
    expect(picker.replacements).toHaveLength(0);
    picker.invoke(applyButton(picker));
    expect(picker.replacements).toEqual([{
      characterId: 'hero-0', characterName: '테스트영웅 001', characterImageUrl: '/test/hero-0.webp',
      uniformName: '대체 유니폼', uniformImageUrl: '/test/hero-0-alternate.webp',
    }]);
  });

  it('waits for an explicit uniform choice on a new character and discards the draft on cancel', () => {
    const picker = interactivePicker(options, true, current);
    picker.browse(1);
    expect(applyButton(picker).props.disabled).toBe(true);
    picker.chooseUniform(0);
    expect(applyButton(picker).props.disabled).toBe(false);
    picker.invoke(picker.find((element) => element.type === 'button' && textContent(element) === '취소'));
    expect(picker.modalState().closeCalls).toBe(1);
    expect(picker.replacements).toHaveLength(0);
  });
});

describe('WorldBossTeamPicker browsing and accessible dialog contract', () => {
  it('pages the full eligible catalog in batches of 48 and searches past the first page', () => {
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
    expect(picker.characters()).toHaveLength(48);
    picker.search('찾을 수 없는 이름');
    expect(picker.characters()).toHaveLength(0);
    expect(textContent(picker.find((element) => element.props.className === 'emptySearch'))).toContain('검색 결과가 없습니다');
  });

  it('shows character information below the uniform choices without changing the draft', () => {
    const picker = interactivePicker();
    picker.browse(0);
    const details = elementTree(picker.testId('world-boss-uniform-scroll'));
    const uniformIndex = details.findIndex((element) => element.type === 'fieldset');
    const panel = picker.find((element) => element.props.id === 'world-boss-info-content');
    expect(uniformIndex).toBeGreaterThanOrEqual(0);
    expect(details.indexOf(panel)).toBeGreaterThan(uniformIndex);
    expect(panel.props['aria-labelledby']).toBe('world-boss-info-heading');
    expect(textContent(panel)).toContain('테스트영웅 001');
    expect(elementTree(panel).map((element) => element.props.alt)).toEqual(expect.arrayContaining(['컴뱃', '영웅']));
    expect(textContent(panel)).toContain('남성');
    expect(textContent(panel)).toContain('인간');
    expect(textContent(panel)).not.toContain('lead-support-data');
    expect(textContent(panel)).not.toContain('artifact-data');
    expect(picker.count()).toBe('0/3');
    picker.browse(1);
    expect(textContent(picker.find((element) => element.props.id === 'world-boss-info-content'))).toContain('테스트영웅 002');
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
    expect(textContent(dialog)).toContain('난이도');
    expect(textContent(picker.find((element) => element.props.id === 'world-boss-catalog-heading'))).toBe('캐릭터 선택');
    expect(textContent(dialog)).not.toContain('팀에 추가할 캐릭터를 검색하고 유니폼을 선택하세요.');
    let prevented = false;
    picker.invoke(dialog, 'onCancel', { preventDefault: () => { prevented = true; } });
    expect(prevented).toBe(true);
    expect(picker.modalState().closeCalls).toBe(1);
    expect(picker.submitted).toHaveLength(0);
    picker.unmount();
    expect(picker.modalState()).toMatchObject({ open: false, dialogCloseCalls: 1 });
    expect(picker.focused.at(-1)).toBe('open-picker');
    const reopened = interactivePicker();
    expect(reopened.count()).toBe('0/3');
    expect(reopened.slots().every((slot) => slot.props['aria-pressed'] === false)).toBe(true);
  });

  it('ignores a stale native close event while the dialog has already reopened', () => {
    const picker = interactivePicker();
    picker.invoke(picker.testId('world-boss-picker'), 'onClose', { currentTarget: { open: true } });
    expect(picker.modalState().closeCalls).toBe(0);
    picker.invoke(picker.testId('world-boss-picker'), 'onClose', { currentTarget: { open: false } });
    expect(picker.modalState().closeCalls).toBe(1);
    expect(picker.submitted).toHaveLength(0);
  });

  it('makes the covered compact catalog inert and moves focus to the inspector until it closes', () => {
    const picker = interactivePicker(options, true);
    const catalog = () => picker.find((element) => element.props.className === 'catalog');
    expect(catalog().props.inert).toBe(false);
    picker.browse(0);
    expect(catalog().props.inert).toBe(true);
    expect(picker.focused.at(-1)).toBe('world-boss-uniforms-heading');
    picker.resize(false);
    expect(catalog().props.inert).toBe(false);
    picker.resize(true);
    expect(catalog().props.inert).toBe(true);
    expect(picker.focused.at(-1)).toBe('world-boss-uniforms-heading');
    picker.invoke(picker.find((element) => element.props['aria-label'] === '유니폼 선택 닫기'));
    expect(catalog().props.inert).toBe(false);
    expect(picker.focused.at(-1)).toBe('search');
    expect(picker.count()).toBe('0/3');
  });
});
