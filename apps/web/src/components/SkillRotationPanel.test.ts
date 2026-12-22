import { cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { CatalogCharacter, CatalogUniform } from '@mff-data-hub/data';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { elementTree, textContent } from '../test/reactTree';
import { useCharacterRotations } from '../lib/useCharacterRotations';
import type { CharacterRotationEntry } from '../lib/characterRotations';
import { SkillRotationPanel } from './SkillRotationPanel';

const hooks = vi.hoisted(() => ({ values: [] as unknown[], cursor: 0, dnd: {} as Record<string, unknown> }));

vi.mock('../lib/useCharacterRotations', () => ({ useCharacterRotations: vi.fn() }));
vi.mock('react', async (importOriginal) => ({
  ...await importOriginal<typeof import('react')>(),
  useRef: (initial: unknown) => ({ current: initial }),
  // Function components are expanded by hand below, so state lives in call order across re-renders.
  useState: (initial: unknown) => {
    const index = hooks.cursor++;
    if (!(index in hooks.values)) hooks.values[index] = typeof initial === 'function' ? (initial as () => unknown)() : initial;
    return [hooks.values[index], (next: unknown) => {
      hooks.values[index] = typeof next === 'function' ? (next as (value: unknown) => unknown)(hooks.values[index]) : next;
    }];
  },
}));
vi.mock('@dnd-kit/core', () => ({
  DndContext: (props: Record<string, unknown>) => { hooks.dnd = props; return props.children; },
  DragOverlay: () => null,
  MouseSensor: class {},
  TouchSensor: class {},
  pointerWithin: () => [],
  useSensor: () => ({}),
  useSensors: () => [],
  useDraggable: () => ({ setNodeRef: () => undefined, attributes: {}, listeners: {}, isDragging: false }),
  useDroppable: () => ({ setNodeRef: () => undefined, isOver: false }),
}));

type Editor = ReturnType<typeof useCharacterRotations>;
type Element = ReactElement<Record<string, unknown>>;
const uniform: CatalogUniform = { name: '테스트 외형 A', portraitId: 'test-appearance-a' };
const character: CatalogCharacter = {
  id: 'test-character', name: '테스트 캐릭터', imageUrl: '/test.webp',
  type: 'Speed', side: 'Hero', tags: [], sourceStatus: 'synced', uniforms: [uniform],
};
const saved: CharacterRotationEntry = {
  characterId: character.id, uniformName: uniform.name, portraitId: uniform.portraitId,
  baseCharacter: false, normalRotation: '1c 2dc 1', enhancedRotation: '6 2',
  timingNotes: '첫 번째 메모\n5번 뒤 바로 T4', updatedAt: '2026-10-17T00:30:00.000Z',
};
const blank = { normalRotation: '', enhancedRotation: '', timingNotes: '' };

function createEditor(overrides: Partial<Editor> = {}): Editor {
  return {
    entry: undefined, draft: blank, editing: false, dirty: false, ready: true, error: '', status: '',
    startEditing: vi.fn(), updateDraft: vi.fn(), save: vi.fn(() => true), cancel: vi.fn(),
    ...overrides,
  };
}

// Expand the real stateless pieces; persistence and drag sensors are boundary mocks.
// Pointer dragging, focus and responsive layout are covered by the browser QA pass.
function expand(node: ReactNode): ReactNode {
  if (Array.isArray(node)) return node.map(expand);
  if (!isValidElement<Record<string, unknown>>(node)) return node;
  if (typeof node.type === 'function') return expand((node.type as (props: Record<string, unknown>) => ReactNode)(node.props));
  return cloneElement(node, {}, expand(node.props.children as ReactNode));
}

function panel(editor: Editor, props: Partial<Parameters<typeof SkillRotationPanel>[0]> = {}) {
  vi.mocked(useCharacterRotations).mockReturnValue(editor);
  hooks.cursor = 0;
  const tree = expand(SkillRotationPanel({ character, uniform, active: true, ...props }));
  const all = () => elementTree(tree);
  const find = (predicate: (element: Element) => boolean) => {
    const result = all().find(predicate);
    if (!result) throw new Error('Expected skill rotation control was not rendered.');
    return result;
  };
  const labelled = (label: string) => find((element) => typeof element.props['aria-label'] === 'string' && (element.props['aria-label'] as string).startsWith(label));
  return {
    tree, all, find, labelled,
    text: () => textContent(tree),
    controls: () => all().filter((element) => element.type === 'input' || element.type === 'textarea'),
    items: (label: string) => elementTree(labelled(label)).filter((element) => element.type === 'li'),
    click: (label: string) => (find((element) => element.type === 'button' && textContent(element).includes(label)).props.onClick as () => void)(),
    press: (label: string) => (labelled(label).props.onClick as () => void)(),
    submit: () => {
      const preventDefault = vi.fn();
      (find((element) => element.type === 'form').props.onSubmit as (event: { preventDefault: () => void }) => void)({ preventDefault });
      expect(preventDefault).toHaveBeenCalledOnce();
    },
  };
}

const drop = (item: unknown, target: unknown) => (hooks.dnd.onDragEnd as (event: unknown) => void)({
  active: { data: { current: item } }, over: target ? { data: { current: target } } : null,
});

beforeEach(() => {
  vi.clearAllMocks();
  hooks.values = [];
  hooks.dnd = {};
  vi.stubGlobal('requestAnimationFrame', vi.fn((callback: FrameRequestCallback) => { callback(0); return 1; }));
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('SkillRotationPanel read view', () => {
  it('begins empty without example rotations and opens the editor only on request', () => {
    const editor = createEditor();
    const view = panel(editor);
    expect(view.text()).toContain('아직 저장한 로테이션 없음');
    expect(view.text()).toContain(uniform.name);
    expect(view.controls()).toEqual([]);
    expect(view.all().filter((element) => element.type === 'ol')).toEqual([]);
    view.click('로테이션 작성');
    expect(editor.startEditing).toHaveBeenCalledOnce();
    expect(editor.save).not.toHaveBeenCalled();
  });

  it('draws saved rotations as keycap tracks with links, 6 → T3, enhanced changes and note keycaps', () => {
    const editor = createEditor({ entry: saved, draft: saved, status: '저장 완료' });
    const view = panel(editor);
    expect(view.controls()).toEqual([]);
    expect(view.items('일반 순서')).toHaveLength(3);
    expect(view.items('강화 순서')).toHaveLength(2);
    expect(view.labelled('1번째 1번').props['aria-label']).toBe('1번째 1번 · 다음 연결 캔슬');
    expect(view.labelled('2번째 2번').props['aria-label']).toBe('2번째 2번 · 다음 연결 딜레이 캔슬');
    expect(view.labelled('1번째 T3(6번)').props['aria-label']).toBe('1번째 T3(6번) · 다음 연결 이어서 · 일반 대비 변경');
    expect(view.text()).toContain('3스텝');
    expect(view.text()).toContain('딜레이 캔슬 1');
    expect(view.text()).toContain('일반 대비 2칸 변경');
    expect(view.text()).toContain('6번 = T3');
    expect(view.text()).toContain('첫 번째 메모');
    expect(view.all().filter((element) => element.props['data-size'] === 'chip').map(textContent)).toEqual(['5', 'T4']);
    expect(view.text()).toContain('저장 완료 · ');
    expect(view.text()).toContain('09:30');
    view.click('편집');
    expect(editor.startEditing).toHaveBeenCalledOnce();
    expect(editor.save).not.toHaveBeenCalled();
  });

  it('shows unsupported older text as written without inventing steps or HTML', () => {
    const value = '<script>custom timing</script>';
    const entry = { ...saved, normalRotation: value, enhancedRotation: '' };
    const view = panel(createEditor({ entry, draft: entry }));
    expect(view.all().filter((element) => element.type === 'li')).toEqual([]);
    expect(view.text()).toContain(value);
    expect(view.text()).toContain('강화 로테이션 없음');
    expect(renderToStaticMarkup(view.tree as ReactElement)).not.toContain('<script>');
  });
});

describe('SkillRotationPanel builder', () => {
  const editing = (draft: Editor['draft'] = saved) => createEditor({ editing: true, entry: saved, draft });

  it('adds skills and links with buttons and edits gaps and keycaps in place', () => {
    const editor = editing();
    const view = panel(editor);
    expect(view.controls().map((control) => control.props.id)).toEqual(['rotation-notes']);
    view.press('T4(7번) 추가');
    view.press('딜레이 캔슬 · 마지막');
    view.press('1번째 뒤 연결 캔슬');
    view.press('2번째 2번 삭제');
    view.click('비우기');
    expect(vi.mocked(editor.updateDraft).mock.calls.map(([patch]) => patch)).toEqual([
      { normalRotation: '1c 2dc 1 T4' }, { normalRotation: '1c 2dc 1dc' }, { normalRotation: '1dc 2dc 1' },
      { normalRotation: '1c 1' }, { normalRotation: '' },
    ]);
    expect(editor.save).not.toHaveBeenCalled();
  });

  it('applies drops from the palette, between skills and for links', () => {
    const editor = editing();
    panel(editor);
    drop({ kind: 'skill', skill: 'T3' }, { zone: 'tile', index: 0 });
    drop({ kind: 'skill', skill: '5' }, { zone: 'gap', index: 0 });
    drop({ kind: 'step', index: 0 }, { zone: 'end', index: 3 });
    drop({ kind: 'link', link: 'c' }, { zone: 'gap', index: 2 });
    drop({ kind: 'skill', skill: '4' }, null);
    expect(vi.mocked(editor.updateDraft).mock.calls.map(([patch]) => patch)).toEqual([
      { normalRotation: 'T3 1c 2dc 1' }, { normalRotation: '1c 5 2dc 1' }, { normalRotation: '2dc 1 1c' }, { normalRotation: '1c 2dc 1c' },
    ]);
  });

  it('moves and deletes a focused keycap from the keyboard', () => {
    const editor = editing();
    const view = panel(editor);
    const key = (label: string, value: string) => (view.labelled(label).props.onKeyDown as (event: { key: string; preventDefault: () => void }) => void)({ key: value, preventDefault: vi.fn() });
    key('2번째 2번 · 끌어서', 'ArrowLeft');
    key('2번째 2번 · 끌어서', 'ArrowRight');
    key('1번째 1번 · 끌어서', 'Delete');
    expect(vi.mocked(editor.updateDraft).mock.calls.map(([patch]) => patch)).toEqual([
      { normalRotation: '2dc 1c 1' }, { normalRotation: '1c 1 2dc' }, { normalRotation: '2dc 1' },
    ]);
  });

  it('switches lanes, edits notes and keeps save and cancel explicit', () => {
    const editor = editing();
    let view = panel(editor);
    expect(view.text()).toContain('편집 중');
    const tab = (label: string) => view.find((element) => element.props['data-lane-tab'] === true && textContent(element).includes(label));
    expect(tab('일반 로테이션').props['aria-pressed']).toBe(true);
    view.click('강화 로테이션');
    view = panel(editor);
    expect(tab('강화 로테이션').props['aria-pressed']).toBe(true);
    expect(view.text()).toContain('강화 로테이션 배치');
    view.press('1번 추가');
    (view.find((element) => element.props.id === 'rotation-notes').props.onChange as (event: { currentTarget: { value: string } }) => void)({ currentTarget: { value: '새 메모' } });
    expect(vi.mocked(editor.updateDraft).mock.calls.map(([patch]) => patch)).toEqual([{ enhancedRotation: 'T3 2 1' }, { timingNotes: '새 메모' }]);
    expect(view.find((element) => element.type === 'button' && textContent(element).includes('취소')).props.type).toBe('button');
    expect(view.find((element) => element.type === 'button' && textContent(element).includes('로테이션 저장')).props.type).toBe('submit');
    view.submit();
    expect(editor.save).toHaveBeenCalledOnce();
    view.click('취소');
    expect(editor.cancel).toHaveBeenCalledOnce();
  });

  it('protects older free text until the user clears it', () => {
    const editor = editing({ ...saved, normalRotation: '3 후 대기' });
    const view = panel(editor);
    expect(view.text()).toContain('직접 입력한 기존 형식');
    expect(view.text()).toContain('3 후 대기');
    expect(view.all().filter((element) => typeof element.props['aria-label'] === 'string' && (element.props['aria-label'] as string).endsWith('끌어서 원하는 칸에 배치'))).toEqual([]);
    view.click('지우고 새로 배치');
    expect(editor.updateDraft).toHaveBeenCalledWith({ normalRotation: '' });
  });

  it('disables links on an empty lane and skills at the step limit', () => {
    const empty = panel(editing(blank));
    expect(empty.labelled('캔슬 · 마지막').props.disabled).toBe(true);
    expect(empty.labelled('1번 추가').props.disabled).toBe(false);
    expect(empty.text()).toContain('첫 스킬');
    const full = panel(editing({ ...blank, normalRotation: Array.from({ length: 24 }, () => '1').join(' ') }));
    expect(full.labelled('1번 추가').props.disabled).toBe(true);
  });
});

describe('SkillRotationPanel states', () => {
  it.each([false, true])('keeps storage errors visible and preserves the draft when editing=%s', (editing) => {
    const message = '테스트 저장 오류: 입력 내용은 유지됩니다.';
    const draft = { normalRotation: '2dc 1', enhancedRotation: '', timingNotes: '보존할 메모' };
    const editor = createEditor({ error: message, editing, entry: saved, dirty: editing, draft, save: vi.fn(() => false) });
    const view = panel(editor);
    expect(textContent(view.find((element) => element.props.role === 'alert'))).toBe(message);
    if (editing) {
      view.submit();
      expect(editor.save).toHaveBeenCalledOnce();
      expect(view.controls().map((control) => control.props.value)).toEqual(['보존할 메모']);
      expect(view.text()).toContain('저장하지 않은 변경사항');
    }
  });

  it('passes the current character and appearance to the editor and names base forms explicitly', () => {
    panel(createEditor());
    expect(useCharacterRotations).toHaveBeenLastCalledWith(character.id, uniform);
    const base = { name: '원본 외형 이름', portraitId: 'base-portrait', baseCharacter: true };
    const baseView = panel(createEditor(), { uniform: base });
    expect(useCharacterRotations).toHaveBeenLastCalledWith(character.id, base);
    expect(baseView.text()).toContain('원본 외형 이름 · 기본');
    expect(baseView.text()).not.toContain(uniform.name);
  });

  it('hides an inactive panel and exposes no edit action until storage is ready', () => {
    const hidden = panel(createEditor({ editing: true }), { active: false });
    expect(hidden.find((element) => element.props['data-testid'] === 'skill-rotation-panel').props.hidden).toBe(true);
    const loading = panel(createEditor({ ready: false }));
    expect(loading.text()).toContain('저장한 로테이션 불러오는 중');
    expect(loading.controls()).toEqual([]);
    expect(loading.all().filter((element) => element.type === 'button')).toEqual([]);
  });
});
