import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BoardPost } from '../../lib/boardPosts';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { elementTree, textContent } from '../../test/reactTree';
import { BoardSection } from './BoardSection';

const hooks = vi.hoisted(() => ({ values: [] as unknown[], index: 0, effectRun: false, effects: [] as Array<() => void>, posts: [] as BoardPost[], writes: 0 }));
vi.mock('react', async (importOriginal) => ({
  ...await importOriginal<typeof import('react')>(),
  useState: (initial: unknown) => { const index = hooks.index++; if (!(index in hooks.values)) hooks.values[index] = typeof initial === 'function' ? initial() : initial; return [hooks.values[index], (next: unknown) => { hooks.values[index] = typeof next === 'function' ? next(hooks.values[index]) : next; }]; },
  useMemo: (factory: () => unknown) => factory(),
  useEffect: (effect: () => void) => { if (!hooks.effectRun) { hooks.effects.push(effect); hooks.effectRun = true; } },
}));
vi.mock('@/lib/supabase', () => ({ hasSupabaseConfig: false, supabase: null }));
vi.mock('@/lib/auth', () => ({ readAppProfile: vi.fn() }));
vi.mock('@/lib/boardPosts', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../lib/boardPosts')>(),
  readLocalPosts: () => [...hooks.posts],
  writeLocalPosts: (posts: BoardPost[]) => { hooks.posts = [...posts]; hooks.writes++; },
  createLocalId: () => 'created-post',
}));

type Element = ReactElement<Record<string, unknown>>;
async function board() {
  let tree: ReactElement;
  const render = () => { hooks.index = 0; tree = BoardSection(); };
  const find = (predicate: (element: Element) => boolean) => { const result = elementTree(tree).find(predicate); if (!result) throw new Error('Board control was not rendered.'); return result; };
  render(); hooks.effects.forEach((effect) => effect()); await Promise.resolve(); render();
  return {
    text: () => textContent(tree),
    reader: () => textContent(find((element) => element.props['data-testid'] === 'board-post-reader')),
    click: (label: string) => { (find((element) => element.type === 'button' && (textContent(element).includes(label) || element.props['aria-label'] === label)).props.onClick as () => void)(); render(); },
    changeSearch: (value: string) => { (find((element) => element.props['aria-label'] === '게시글 검색').props.onChange as (event: { currentTarget: { value: string } }) => void)({ currentTarget: { value } }); render(); },
    confirm: async () => { (find((element) => element.type === ConfirmDialog).props.onConfirm as () => void)(); await Promise.resolve(); render(); },
    compose: async (title: string, body: string) => {
      const composer = () => find((element) => typeof element.type === 'function' && 'onBody' in element.props);
      (composer().props.onTitle as (value: string) => void)(title); (composer().props.onBody as (value: string) => void)(body); render();
      (composer().props.onSubmit as () => void)(); await Promise.resolve(); render();
    },
  };
}

beforeEach(() => {
  hooks.values = []; hooks.index = 0; hooks.effectRun = false; hooks.effects = []; hooks.writes = 0;
  hooks.posts = [
    { id: 'first', userId: 'local-user', authorNickname: '작성자', category: 'strategy', title: '플레이 기록', body: '조합의 세부 조건', isPinned: false, createdAt: '2026-10-17T01:00:00Z', updatedAt: '2026-10-17T01:00:00Z' },
    { id: 'pinned', userId: 'local-user', authorNickname: '알림', category: 'notice', title: '고정 안내', body: '게시판 안내 내용', isPinned: true, createdAt: '2026-10-16T01:00:00Z', updatedAt: '2026-10-16T01:00:00Z' },
  ];
});

describe('board reading and writing interactions', () => {
  it('reads pinned posts first, filters by body text and waits for deletion confirmation', async () => {
    const view = await board();
    expect(view.reader()).toContain('고정 안내');
    view.changeSearch('세부 조건');
    expect(view.reader()).toContain('플레이 기록');
    expect(view.text()).not.toContain('고정 안내');
    view.click('플레이 기록 삭제');
    expect(hooks.writes).toBe(0);
    await view.confirm();
    expect(hooks.posts.map((post) => post.id)).toEqual(['pinned']);
    expect(hooks.writes).toBe(1);
  });

  it('creates through the existing local writer and returns to the readable list', async () => {
    const view = await board();
    view.click('글쓰기');
    await view.compose('  새 공략  ', '  새 조합 조건  ');
    expect(hooks.posts.find((post) => post.id === 'created-post')).toMatchObject({ title: '새 공략', body: '새 조합 조건', userId: 'local-user', category: 'general' });
    expect(hooks.writes).toBe(1);
    expect(view.text()).toContain('등록 완료');
    expect(view.reader()).toContain('새 공략');
    expect(view.reader()).toContain('새 조합 조건');
    expect(view.reader()).not.toContain('고정 안내');
  });
});
