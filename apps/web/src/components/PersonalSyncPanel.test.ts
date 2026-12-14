import type { ReactElement, ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { elementTree, textContent } from '../test/reactTree';
import { PersonalSyncPanel } from './PersonalSyncPanel';
import type { PersonalSyncState } from '../lib/personalization';

const mock = vi.hoisted(() => ({
  values: [] as unknown[], index: 0,
  state: { phase: 'ready', userId: 'alice', pendingCount: 0, conflicts: [], message: '동기화됨', lastSyncedAt: null } as PersonalSyncState,
  preview: vi.fn(), importGuest: vi.fn(), resolve: vi.fn(), retry: vi.fn(),
}));
vi.mock('react', async (importOriginal) => ({
  ...await importOriginal<typeof import('react')>(), useId: () => 'sync-panel',
  useSyncExternalStore: () => mock.state,
  useState: (initial: unknown) => {
    const index = mock.index++;
    if (!(index in mock.values)) mock.values[index] = typeof initial === 'function' ? initial() : initial;
    return [mock.values[index], (next: unknown) => { mock.values[index] = typeof next === 'function' ? next(mock.values[index]) : next; }];
  },
}));
vi.mock('@/lib/personalization', () => ({ getPersonalSyncState: () => mock.state, subscribePersonalSync: () => () => {},
  previewGuestImport: mock.preview, importGuestData: mock.importGuest, resolvePersonalSyncConflict: mock.resolve, retryPersonalSync: mock.retry }));
type Element = ReactElement<Record<string, unknown>>;
function panel() {
  let tree: ReactNode;
  const render = () => { mock.index = 0; tree = PersonalSyncPanel(); };
  const find = (predicate: (element: Element) => boolean) => { const found = elementTree(tree).find(predicate); if (!found) throw new Error('Control not rendered'); return found; };
  const invoke = async (element: Element, handler: string, event?: unknown) => { await (element.props[handler] as (event: unknown) => unknown)(event); await Promise.resolve(); render(); };
  render();
  return { render, find, invoke, text: () => textContent(tree), button: (label: string) => find((element) => element.type === 'button' && textContent(element).trim() === label) };
}
beforeEach(() => {
  vi.clearAllMocks(); mock.values = []; mock.index = 0;
  mock.state = { phase: 'ready', userId: 'alice', pendingCount: 0, conflicts: [], message: '동기화됨', lastSyncedAt: null };
  mock.preview.mockReturnValue([{ storageKey: 'cards', label: '카드', raw: '[]', hasAccountValue: false }, { storageKey: 'swords', label: 'X-소드', raw: '[]', hasAccountValue: true }]);
  mock.importGuest.mockResolvedValue(1); mock.resolve.mockResolvedValue(undefined); mock.retry.mockResolvedValue(undefined);
});

describe('personal data status and explicit recovery controls', () => {
  it('requires preview, item selection, and an explicit import without overwriting existing account values by default', async () => {
    const view = panel();
    expect(mock.importGuest).not.toHaveBeenCalled();
    await view.invoke(view.button('항목 확인'), 'onClick');
    expect(view.text()).toContain('현재 계정에 값 있음');
    await view.invoke(view.button('1개 항목 가져오기'), 'onClick');
    expect(mock.importGuest).toHaveBeenCalledWith(['cards'], false);
    expect(view.text()).toContain('1개 항목을 현재 계정으로 가져오기 완료');
  });

  it('shows both conflicting values and sends the user’s chosen resolution only when clicked', async () => {
    mock.state = { ...mock.state, phase: 'conflict', conflicts: [{ storageKey: 'cards', label: '카드', local: '[1]', server: '[2]', serverVersion: 3 }] };
    const view = panel();
    expect(view.text()).toContain('이 브라우저의 값');
    expect(view.text()).toContain('서버의 값 · 버전 3');
    expect(mock.resolve).not.toHaveBeenCalled();
    await view.invoke(view.button('서버 값 사용'), 'onClick');
    expect(mock.resolve).toHaveBeenCalledWith('cards', 'server', 3, '[1]');
    await view.invoke(view.button('내 값으로 저장'), 'onClick');
    expect(mock.resolve).toHaveBeenLastCalledWith('cards', 'local', 3, '[1]');
  });

  it('shows the recompare request when the displayed local snapshot was changed in another tab', async () => {
    mock.state = { ...mock.state, phase: 'conflict', conflicts: [{ storageKey: 'cards', label: '카드', local: null, server: '[2]', serverVersion: 3 }] };
    const message = '비교 중 이 브라우저의 값다시 변경됨 · 갱신된 내용을 확인하고 선택 필요';
    mock.resolve.mockRejectedValueOnce(new Error(message));
    const view = panel();

    await view.invoke(view.button('서버 값 사용'), 'onClick');

    expect(mock.resolve).toHaveBeenCalledWith('cards', 'server', 3, null);
    expect(view.text()).toContain(message);
  });

  it('reports failures as an automatic retry without a manual button and keeps guest mode from importing itself', () => {
    mock.state = { ...mock.state, phase: 'error', message: '서버 연결 실패' };
    const view = panel();
    expect(view.text()).toContain('서버 연결 실패 · 잠시 후 자동 재시도');
    expect(() => view.button('다시 확인')).toThrow();
    mock.state = { ...mock.state, phase: 'guest', userId: null };
    view.render();
    expect(view.text()).toContain('자동으로 가져오지 않음');
    expect(() => view.button('항목 확인')).toThrow();
  });
});
