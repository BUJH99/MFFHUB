import { cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { CatalogCharacter, CatalogUniform } from '@mff-data-hub/data';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { elementTree, textContent } from '../test/reactTree';
import { useCharacterRotations } from '../lib/useCharacterRotations';
import type { CharacterRotationEntry } from '../lib/characterRotations';
import { RotationFlow, SkillRotationPanel } from './SkillRotationPanel';

vi.mock('../lib/useCharacterRotations', () => ({ useCharacterRotations: vi.fn() }));
vi.mock('react', async (importOriginal) => ({
  ...await importOriginal<typeof import('react')>(),
  useRef: (initial: unknown) => ({ current: initial }),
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
  baseCharacter: false, normalRotation: '1c 2dc 1', enhancedRotation: 'T3 2',
  timingNotes: '첫 번째 메모\n두 번째 메모', updatedAt: '2026-10-17T00:30:00.000Z',
};

function createEditor(overrides: Partial<Editor> = {}): Editor {
  return {
    entry: undefined, draft: { normalRotation: '', enhancedRotation: '', timingNotes: '' },
    editing: false, dirty: false, ready: true, error: '', status: '',
    startEditing: vi.fn(), updateDraft: vi.fn(), save: vi.fn(() => true), cancel: vi.fn(),
    ...overrides,
  };
}

// Expand the real stateless fields and flow; the persistence hook is a boundary mock.
// Native focus and responsive layout are covered by the browser QA pass.
function expand(node: ReactNode): ReactNode {
  if (Array.isArray(node)) return node.map(expand);
  if (!isValidElement<Record<string, unknown>>(node)) return node;
  if (typeof node.type === 'function') return expand((node.type as (props: Record<string, unknown>) => ReactNode)(node.props));
  return cloneElement(node, {}, expand(node.props.children as ReactNode));
}

function panel(editor: Editor, props: Partial<Parameters<typeof SkillRotationPanel>[0]> = {}) {
  vi.mocked(useCharacterRotations).mockReturnValue(editor);
  const tree = expand(SkillRotationPanel({ character, uniform, active: true, ...props }));
  const find = (predicate: (element: Element) => boolean) => {
    const result = elementTree(tree).find(predicate);
    if (!result) throw new Error('Expected skill rotation control was not rendered.');
    return result;
  };
  return {
    tree,
    text: () => textContent(tree),
    controls: () => elementTree(tree).filter((element) => element.type === 'input' || element.type === 'textarea'),
    find,
    click: (label: string) => {
      const button = find((element) => element.type === 'button' && textContent(element).includes(label));
      (button.props.onClick as () => void)();
    },
    change: (id: string, value: string) => {
      const control = find((element) => element.props.id === id);
      (control.props.onChange as (event: { currentTarget: { value: string } }) => void)({ currentTarget: { value } });
    },
    submit: () => {
      const preventDefault = vi.fn();
      (find((element) => element.type === 'form').props.onSubmit as (event: { preventDefault: () => void }) => void)({ preventDefault });
      expect(preventDefault).toHaveBeenCalledOnce();
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('requestAnimationFrame', vi.fn((callback: FrameRequestCallback) => { callback(0); return 1; }));
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('SkillRotationPanel editor wiring', () => {
  it('begins empty without inserting example rotations and opens the editor only on request', () => {
    const editor = createEditor();
    const view = panel(editor);
    expect(view.text()).toContain('아직 저장한 로테이션이 없습니다.');
    expect(view.text()).toContain(uniform.name);
    expect(view.controls()).toEqual([]);
    expect(view.text()).not.toContain('3c');
    expect(elementTree(view.tree).filter((element) => element.type === 'ol')).toEqual([]);
    expect(editor.startEditing).not.toHaveBeenCalled();
    view.click('로테이션 작성');
    expect(editor.startEditing).toHaveBeenCalledOnce();
    expect(editor.save).not.toHaveBeenCalled();
  });

  it('renders controlled fields with separate patch callbacks and explicit save/cancel actions', () => {
    const editor = createEditor({ editing: true, dirty: true, draft: saved });
    const view = panel(editor);
    const controls = view.controls();
    expect(controls.map((control) => control.props.value)).toEqual([saved.normalRotation, saved.enhancedRotation, saved.timingNotes]);
    expect(controls.map((control) => control.props.maxLength)).toEqual([200, 200, 2000]);
    expect(view.text()).toContain('저장하지 않은 변경사항');
    view.change('rotation-normal', '2c 1');
    view.change('rotation-enhanced', 'T4 2dc');
    view.change('rotation-notes', '새 메모\n다음 줄');
    expect(editor.updateDraft).toHaveBeenNthCalledWith(1, { normalRotation: '2c 1' });
    expect(editor.updateDraft).toHaveBeenNthCalledWith(2, { enhancedRotation: 'T4 2dc' });
    expect(editor.updateDraft).toHaveBeenNthCalledWith(3, { timingNotes: '새 메모\n다음 줄' });
    expect(editor.save).not.toHaveBeenCalled();
    expect(view.find((element) => element.type === 'button' && textContent(element).includes('취소')).props.type).toBe('button');
    expect(view.find((element) => element.type === 'button' && textContent(element).includes('로테이션 저장')).props.type).toBe('submit');
    view.submit();
    expect(editor.save).toHaveBeenCalledOnce();
    view.click('취소');
    expect(editor.cancel).toHaveBeenCalledOnce();
    expect(editor.save).toHaveBeenCalledOnce();
  });

  it('keeps editing values blank when placeholders are shown', () => {
    const view = panel(createEditor({ editing: true }));
    expect(view.controls().map((control) => control.props.value)).toEqual(['', '', '']);
    expect(view.controls().every((control) => Boolean(control.props.placeholder))).toBe(true);
    expect(elementTree(view.tree).filter((element) => element.type === 'ol')).toEqual([]);
    expect(view.text()).toContain('스킬 순서 미입력');
  });

  it('shows the actual saved values, a Korea time stamp and an explicit edit action', () => {
    const editor = createEditor({ entry: saved, draft: saved, status: '저장 완료' });
    const view = panel(editor);
    expect(view.controls()).toEqual([]);
    expect(view.text()).toContain(saved.normalRotation);
    expect(view.text()).toContain(saved.enhancedRotation);
    expect(view.text()).toContain(saved.timingNotes);
    expect(view.text()).toContain('저장됨');
    expect(view.text()).toContain('09:30');
    expect(view.text()).toContain('저장 완료');
    view.click('편집');
    expect(editor.startEditing).toHaveBeenCalledOnce();
    expect(editor.save).not.toHaveBeenCalled();
  });

  it.each([false, true])('keeps storage errors visible and preserves the draft when editing=%s', (editing) => {
    const message = '테스트 저장 오류: 입력 내용은 유지됩니다.';
    const editor = createEditor({ error: message, editing, dirty: editing, draft: { normalRotation: '2dc 1', enhancedRotation: '', timingNotes: '보존할 메모' }, save: vi.fn(() => false) });
    const view = panel(editor);
    expect(textContent(view.find((element) => element.props.role === 'alert'))).toBe(message);
    if (editing) {
      view.submit();
      expect(editor.save).toHaveBeenCalledOnce();
      expect(view.controls().map((control) => control.props.value)).toEqual(['2dc 1', '', '보존할 메모']);
      expect(view.text()).not.toContain('저장 완료');
    }
  });

  it('passes the current character and appearance to the editor and names base forms explicitly', () => {
    panel(createEditor());
    expect(useCharacterRotations).toHaveBeenLastCalledWith(character.id, uniform);
    const base = { name: '원본 외형 이름', portraitId: 'base-portrait', baseCharacter: true };
    const baseView = panel(createEditor(), { uniform: base });
    expect(useCharacterRotations).toHaveBeenLastCalledWith(character.id, base);
    expect(baseView.text()).toContain('기본 외형');
    expect(baseView.text()).not.toContain(uniform.name);
    const nextCharacter = { ...character, id: 'second-character', name: '다른 테스트 캐릭터' };
    panel(createEditor(), { character: nextCharacter });
    expect(useCharacterRotations).toHaveBeenLastCalledWith(nextCharacter.id, uniform);
  });

  it('hides an inactive panel and exposes no edit action until storage is ready', () => {
    const hidden = panel(createEditor({ editing: true }), { active: false });
    expect(hidden.find((element) => element.props['data-testid'] === 'skill-rotation-panel').props.hidden).toBe(true);
    const loading = panel(createEditor({ ready: false }));
    expect(loading.text()).toContain('저장한 로테이션을 불러오는 중입니다.');
    expect(loading.controls()).toEqual([]);
    expect(elementTree(loading.tree).filter((element) => element.type === 'button')).toEqual([]);
  });
});

describe('RotationFlow faithful display', () => {
  it('shows repeated steps with distinct positions and preserves suffix case', () => {
    const tree = RotationFlow({ value: '1c 1DC t4' });
    expect(tree.type).toBe('ol');
    expect(elementTree(tree).filter((element) => element.type === 'li')).toHaveLength(3);
    expect(elementTree(tree).filter((element) => element.props['aria-label']).map((element) => element.props['aria-label'])).toEqual([
      '스킬 순서: 1c 1DC t4', '1번째: 1c', '2번째: 1DC', '3번째: t4',
    ]);
  });

  it('renders unsupported or long sequences as the original text without invented steps or HTML', () => {
    for (const value of ['<script>custom timing</script>', Array.from({ length: 25 }, () => '1c').join(' ')]) {
      const tree = RotationFlow({ value });
      expect(tree.type).toBe('p');
      expect(textContent(tree)).toBe(value);
      expect(elementTree(tree).filter((element) => element.type === 'li')).toEqual([]);
      expect(renderToStaticMarkup(tree)).not.toContain('<script>');
    }
  });
});
