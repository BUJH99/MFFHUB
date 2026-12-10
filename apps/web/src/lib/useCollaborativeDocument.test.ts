import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ContentChange, ContentCommandResult, ContentDocumentId, ContentSeedEntity, ContentSnapshot } from './collaborationTypes';
import { accountStorage, setAccountScope } from './accountStorage';
import { collaborationJournalKeys } from './collaborationJournal';
import { createMemoryStorage } from '../test/memoryStorage';

type HookSlot = {
  kind: 'state' | 'ref' | 'memo' | 'effect';
  value?: unknown;
  dependencies?: readonly unknown[];
  cleanup?: () => void;
};
type HookContext = { slots: HookSlot[]; cursor: number; effects: Array<() => void>; mounted: boolean; dirty: boolean };
const mocks = vi.hoisted(() => ({
  current: null as HookContext | null,
  read: vi.fn<(documentId: string, mode: 'published' | 'draft') => Promise<ContentSnapshot>>(),
  command: vi.fn<(documentId: string, operation: string, payload: Record<string, unknown>, requestId?: string) => Promise<ContentCommandResult>>(),
}));

// Execute the real hook in a deterministic hook runtime. Effects, dependency changes,
// unmount cleanup and asynchronous state updates remain separate from transport replies.
vi.mock('react', async (importOriginal) => {
  const current = () => {
    if (!mocks.current) throw new Error('Hook called outside its test renderer');
    return mocks.current;
  };
  const same = (before?: readonly unknown[], after?: readonly unknown[]) => Boolean(before && after
    && before.length === after.length && before.every((value, index) => Object.is(value, after[index])));
  const memo = (factory: () => unknown, dependencies?: readonly unknown[]) => {
    const context = current();
    const index = context.cursor++;
    const previous = context.slots[index];
    if (!previous || !same(previous.dependencies, dependencies)) context.slots[index] = { kind: 'memo', dependencies, value: factory() };
    return context.slots[index].value;
  };
  return {
    ...await importOriginal<typeof import('react')>(),
    useState: (initial: unknown) => {
      const context = current();
      const index = context.cursor++;
      const slot = context.slots[index] ??= { kind: 'state', value: typeof initial === 'function' ? initial() : initial };
      return [slot.value, (next: unknown) => {
        if (!context.mounted) return;
        const value = typeof next === 'function' ? next(slot.value) : next;
        if (!Object.is(slot.value, value)) { slot.value = value; context.dirty = true; }
      }];
    },
    useRef: (initial: unknown) => {
      const context = current();
      const index = context.cursor++;
      return (context.slots[index] ??= { kind: 'ref', value: { current: initial } }).value;
    },
    useMemo: memo,
    useCallback: (callback: unknown, dependencies?: readonly unknown[]) => memo(() => callback, dependencies),
    useEffect: (effect: () => void | (() => void), dependencies?: readonly unknown[]) => {
      const context = current();
      const index = context.cursor++;
      const previous = context.slots[index];
      if (previous && same(previous.dependencies, dependencies)) return;
      const slot: HookSlot = { kind: 'effect', dependencies };
      context.slots[index] = slot;
      context.effects.push(() => { previous?.cleanup?.(); slot.cleanup = effect() || undefined; });
    },
  };
});
vi.mock('./supabase', () => ({ supabase: null }));
vi.mock('./personalDataScope', () => ({ getScopedAccessToken: vi.fn() }));
vi.mock('./collaboration', async (importOriginal) => ({
  ...await importOriginal<typeof import('./collaboration')>(),
  readContent: mocks.read,
  commandContent: mocks.command,
}));

import { useCollaborativeDocument } from './useCollaborativeDocument';

const firstDocument: ContentDocumentId = 'tier-pve';
const secondDocument: ContentDocumentId = 'tier-pvp';
const seed = (): ContentSeedEntity[] => [];
const draftKey = (id = firstDocument) => collaborationJournalKeys(id).draftKey;
const commandKey = (id = firstDocument) => collaborationJournalKeys(id).commandKey;
const edit = (title: string, version = 1): ContentChange => ({ id: 'entry', expectedVersion: version, payload: { title } });
const remote = new Map<ContentDocumentId, ContentSnapshot>();
function snapshot(id: ContentDocumentId, title = 'base', version = 1): ContentSnapshot {
  return {
    document: { id, kind: 'tier', title: id, mode: id === firstDocument ? 'pve' : 'pvp', visibility: 'public', draftRevision: version, publishedReleaseId: `${id}-release` },
    role: 'publisher',
    entities: [{ id: 'entry', payload: { title }, version, deleted: false }],
    release: { id: `${id}-release`, version: 1, summary: 'Initial publication', createdAt: '2026-01-01T00:00:00Z' },
  };
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

function WorkspaceProbe({ documentId, observe }: { documentId: ContentDocumentId; observe: (value: ReturnType<typeof useCollaborativeDocument>) => void }) {
  observe(useCollaborativeDocument(documentId, seed));
  return null;
}

class HookRenderer {
  context: HookContext = { slots: [], cursor: 0, effects: [], mounted: true, dirty: false };
  value!: ReturnType<typeof useCollaborativeDocument>;
  constructor(private documentId: ContentDocumentId, private sessionStorage = window.sessionStorage) { renderers.push(this); this.render(); }
  render() {
    if (!this.context.mounted) return;
    this.context.cursor = 0;
    this.context.dirty = false;
    const previousSessionStorage = window.sessionStorage;
    Object.assign(window, { sessionStorage: this.sessionStorage });
    mocks.current = this.context;
    try {
      WorkspaceProbe({ documentId: this.documentId, observe: (value) => { this.value = value; } });
      mocks.current = null;
      const effects = this.context.effects.splice(0);
      for (const effect of effects) effect();
    } finally { mocks.current = null; Object.assign(window, { sessionStorage: previousSessionStorage }); }
  }
  setDocument(documentId: ContentDocumentId) { this.documentId = documentId; this.render(); }
  unmount() {
    if (!this.context.mounted) return;
    this.context.mounted = false;
    for (const slot of this.context.slots) slot.cleanup?.();
  }
}
let renderers: HookRenderer[] = [];
async function settle() {
  // Bound microtask draining so missing renders or an effect loop fail the test.
  for (let turn = 0; turn < 20; turn++) {
    await Promise.resolve();
    for (const renderer of renderers) if (renderer.context.mounted && renderer.context.dirty) renderer.render();
  }
  expect(renderers.some((renderer) => renderer.context.mounted && renderer.context.dirty)).toBe(false);
}
async function openDraft(renderer = new HookRenderer(firstDocument)) {
  await settle();
  renderer.value.setMode('draft');
  await settle();
  expect(renderer.value.mode).toBe('draft');
  expect(renderer.value.loading).toBe(false);
  return renderer;
}
async function stage(renderer: HookRenderer, title: string, version = 1) {
  renderer.value.stageChanges([edit(title, version)]);
  await settle();
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.read.mockReset(); mocks.command.mockReset();
  mocks.current = null;
  const browserEvents = new EventTarget();
  const documentEvents = new EventTarget();
  vi.stubGlobal('window', {
    localStorage: createMemoryStorage(), sessionStorage: createMemoryStorage(),
    location: { hash: '', pathname: '/', search: '' }, history: { replaceState: vi.fn() },
    addEventListener: browserEvents.addEventListener.bind(browserEvents), removeEventListener: browserEvents.removeEventListener.bind(browserEvents),
    dispatchEvent: browserEvents.dispatchEvent.bind(browserEvents), setInterval: vi.fn(() => 1), clearInterval: vi.fn(),
  });
  vi.stubGlobal('document', { visibilityState: 'visible', addEventListener: documentEvents.addEventListener.bind(documentEvents), removeEventListener: documentEvents.removeEventListener.bind(documentEvents) });
  setAccountScope('review-user');
  remote.clear();
  remote.set(firstDocument, snapshot(firstDocument));
  remote.set(secondDocument, snapshot(secondDocument));
  mocks.read.mockImplementation(async (id) => structuredClone(remote.get(id as ContentDocumentId)!));
  mocks.command.mockResolvedValue({ status: 'ok', documentRevision: 2 });
});
afterEach(() => {
  for (const renderer of renderers) renderer.unmount();
  renderers = [];
  setAccountScope(null);
  vi.unstubAllGlobals();
});

describe('collaborative document lifecycle and uncertain requests', () => {
  it('keeps personal alliance editing available after a failed public read', async () => {
    mocks.read.mockRejectedValue(new TypeError('Failed to fetch'));
    const renderer = new HookRenderer('alliance-abl');
    await settle();
    expect(renderer.value.status).toContain('기본 추천 사용 중');
    expect(renderer.value.error).toBe('');
    renderer.value.setMode('personal');
    await settle();
    expect(renderer.value).toMatchObject({ mode: 'personal', error: '', offline: true, isReadOnly: false, canEdit: false });
  });

  it('does not let an unmounted save acknowledgement remove a newer instance’s saved draft', async () => {
    const old = await openDraft();
    await stage(old, 'committed');
    const response = deferred<ContentCommandResult>();
    mocks.command.mockImplementationOnce(() => response.promise);
    const oldSaving = old.value.saveDraft();
    await settle();
    remote.set(firstDocument, snapshot(firstDocument, 'committed', 2));
    old.unmount();

    const current = await openDraft();
    await current.value.saveDraft();
    await settle();
    await stage(current, 'new instance draft', 2);
    const savedDraft = accountStorage.getItem(draftKey());
    expect(savedDraft).toContain('new instance draft');

    response.resolve({ status: 'ok', documentRevision: 2 });
    await oldSaving;
    await settle();

    expect(accountStorage.getItem(draftKey())).toBe(savedDraft);
    expect(current.value.dirty).toBe(true);
    expect(current.value.entities[0].payload.title).toBe('new instance draft');
  });

  it('ignores an old save reply after the same hook switches A to B and back to A', async () => {
    const view = await openDraft();
    await stage(view, 'committed');
    const response = deferred<ContentCommandResult>();
    mocks.command.mockImplementationOnce(() => response.promise);
    const oldSaving = view.value.saveDraft();
    await settle();
    remote.set(firstDocument, snapshot(firstDocument, 'committed', 2));
    view.setDocument(secondDocument);
    await settle();
    view.setDocument(firstDocument);
    await openDraft(view);
    await view.value.saveDraft();
    await settle();
    await stage(view, 'new visit draft', 2);
    const savedDraft = accountStorage.getItem(draftKey());

    response.resolve({ status: 'ok', documentRevision: 2 });
    await oldSaving;
    await settle();

    expect(accountStorage.getItem(draftKey())).toBe(savedDraft);
    expect(view.value.entities[0].payload.title).toBe('new visit draft');
    expect(view.value.dirty).toBe(true);
  });

  it('keeps unknown saves locked until their original request ID is replayed, then permits an intentional revert', async () => {
    const view = await openDraft();
    await stage(view, 'committed');
    mocks.command.mockImplementationOnce(async () => {
      remote.set(firstDocument, snapshot(firstDocument, 'committed', 2));
      throw new TypeError('Failed to fetch after the server committed');
    });
    expect(await view.value.saveDraft()).toBe(false);
    await settle();
    const originalRequest = mocks.command.mock.calls[0];
    const savedDraft = accountStorage.getItem(draftKey());
    expect(view.value.requiresSaveRetry).toBe(true);

    await stage(view, 'base');

    expect(view.value.dirty).toBe(true);
    expect(view.value.entities[0].payload.title).toBe('committed');
    expect(accountStorage.getItem(draftKey())).toBe(savedDraft);
    expect(JSON.parse(savedDraft!).pendingSave.requestId).toBe(originalRequest[3]);
    expect(await view.value.saveDraft()).toBe(true);
    await settle();
    expect(mocks.command.mock.calls[1]).toEqual(originalRequest);
    expect(view.value.requiresSaveRetry).toBe(false);
    expect(view.value.dirty).toBe(false);

    await stage(view, 'base', 2);

    expect(view.value.dirty).toBe(true);
    expect(view.value.pendingChanges).toEqual([edit('base', 2)]);
  });

  it('restores an unknown publication request after remount and retries with the same payload and ID', async () => {
    const old = await openDraft();
    mocks.command.mockRejectedValueOnce(new TypeError('Failed to fetch after publication'));
    await expect(old.value.publish('Reviewed recommendations')).rejects.toThrow('Failed to fetch');
    await settle();
    const originalRequest = mocks.command.mock.calls[0];
    expect(JSON.parse(accountStorage.getItem(commandKey())!)).toMatchObject({ requestId: originalRequest[3], operation: 'publish', payload: originalRequest[2] });
    old.unmount();

    const current = await openDraft();
    await current.value.publish('Reviewed recommendations');
    await settle();

    expect(mocks.command.mock.calls[1]).toEqual(originalRequest);
    expect(accountStorage.getItem(commandKey())).toBeNull();
  });

  it('clears a definitively rejected save operation so a validation error does not lock further editing', async () => {
    const view = await openDraft();
    await stage(view, 'invalid');
    mocks.command.mockRejectedValueOnce({ code: '22023', message: 'invalid content payload' });

    expect(await view.value.saveDraft()).toBe(false);
    await settle();

    expect(view.value.requiresSaveRetry).toBe(false);
    expect(view.value.dirty).toBe(true);
    expect(JSON.parse(accountStorage.getItem(draftKey())!).pendingSave ?? null).toBeNull();
    await stage(view, 'base');
    expect(view.value.dirty).toBe(false);
    expect(accountStorage.getItem(draftKey())).toBeNull();
  });

  it('does not send a save whose retry journal cannot be stored and releases the operation lock', async () => {
    const view = await openDraft();
    await stage(view, 'new draft');
    const writes = vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => { throw new Error('QuotaExceededError'); });

    expect(await view.value.saveDraft()).toBe(false);
    await settle();

    expect(mocks.command).not.toHaveBeenCalled();
    expect(view.value.saving).toBe(false);
    expect(view.value.dirty).toBe(true);
    expect(view.value.error).toBeTruthy();
    writes.mockRestore();
    expect(await view.value.saveDraft()).toBe(true);
    await settle();
    expect(mocks.command).toHaveBeenCalledOnce();
  });

  it('does not publish when its command journal cannot be stored and permits retry after storage recovers', async () => {
    const view = await openDraft();
    const writes = vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => { throw new Error('QuotaExceededError'); });

    await expect(view.value.publish('Reviewed recommendations')).rejects.toThrow();
    await settle();

    expect(mocks.command).not.toHaveBeenCalled();
    expect(view.value.saving).toBe(false);
    expect(view.value.error).toBeTruthy();
    writes.mockRestore();
    await view.value.publish('Reviewed recommendations');
    await settle();
    expect(mocks.command).toHaveBeenCalledOnce();
  });

  it('keeps two tabs’ journals independent when the first tab receives a save acknowledgement', async () => {
    const firstTab = await openDraft();
    await stage(firstTab, 'first tab change');
    const firstKey = draftKey();
    const response = deferred<ContentCommandResult>();
    mocks.command.mockImplementationOnce(() => response.promise);
    const saving = firstTab.value.saveDraft();
    await settle();

    Object.assign(window, { sessionStorage: createMemoryStorage() });
    const secondTab = await openDraft();
    expect(secondTab.value.dirty).toBe(false);
    expect(secondTab.value.requiresSaveRetry).toBe(false);
    await stage(secondTab, 'second tab change');
    const secondKey = draftKey();
    const secondDraft = accountStorage.getItem(secondKey);
    expect(secondKey).not.toBe(firstKey);
    expect(accountStorage.getItem(firstKey)).toContain('first tab change');
    expect(secondDraft).toContain('second tab change');

    remote.set(firstDocument, snapshot(firstDocument, 'first tab change', 2));
    response.resolve({ status: 'ok', documentRevision: 2 });
    await saving;
    await settle();

    expect(accountStorage.getItem(firstKey)).toBeNull();
    expect(accountStorage.getItem(secondKey)).toBe(secondDraft);
    expect(secondTab.value.dirty).toBe(true);
    expect(secondTab.value.entities[0].payload.title).toBe('second tab change');
  });

  it.each(['save', 'publish'] as const)('restores only the original tab’s uncertain %s ID when that tab reloads', async (operation) => {
    const firstSession = window.sessionStorage;
    const firstTab = await openDraft();
    if (operation === 'save') await stage(firstTab, 'first tab change');
    mocks.command.mockImplementationOnce(async () => {
      if (operation === 'save') remote.set(firstDocument, snapshot(firstDocument, 'first tab change', 2));
      throw new TypeError('Failed to fetch after commit');
    });
    if (operation === 'save') expect(await firstTab.value.saveDraft()).toBe(false);
    else await expect(firstTab.value.publish('First tab publication')).rejects.toThrow('Failed to fetch');
    await settle();
    const originalRequest = mocks.command.mock.calls[0];
    const originalKey = operation === 'save' ? draftKey() : commandKey();
    expect(accountStorage.getItem(originalKey)).toContain(originalRequest[3]);
    firstTab.unmount();

    Object.assign(window, { sessionStorage: createMemoryStorage() });
    const secondTab = await openDraft();
    expect(secondTab.value.requiresSaveRetry).toBe(false);
    expect(secondTab.value.requiresCommandRetry).toBe(false);
    await stage(secondTab, 'second tab change', operation === 'save' ? 2 : 1);
    const secondKey = draftKey();
    const secondDraft = accountStorage.getItem(secondKey);

    Object.assign(window, { sessionStorage: firstSession });
    const reloadedFirstTab = await openDraft();
    expect(operation === 'save' ? draftKey() : commandKey()).toBe(originalKey);
    if (operation === 'save') {
      expect(reloadedFirstTab.value.requiresSaveRetry).toBe(true);
      expect(await reloadedFirstTab.value.saveDraft()).toBe(true);
    } else {
      expect(reloadedFirstTab.value.requiresCommandRetry).toBe(true);
      await reloadedFirstTab.value.retryCommand();
    }
    await settle();

    expect(mocks.command.mock.calls[1]).toEqual(originalRequest);
    expect(accountStorage.getItem(originalKey)).toBeNull();
    expect(accountStorage.getItem(secondKey)).toBe(secondDraft);
    expect(secondTab.value.entities[0].payload.title).toBe('second tab change');
  });

  it('keeps an unknown save from being bypassed through published mode and replays it on returning to draft', async () => {
    const view = await openDraft();
    await stage(view, 'committed');
    mocks.command.mockImplementationOnce(async () => {
      remote.set(firstDocument, snapshot(firstDocument, 'committed', 2));
      throw new TypeError('Failed to fetch after commit');
    });
    expect(await view.value.saveDraft()).toBe(false);
    await settle();
    const originalRequest = mocks.command.mock.calls[0];
    const savedDraft = accountStorage.getItem(draftKey());

    view.value.setMode('published');
    await settle();
    expect(view.value.mode).toBe('published');
    expect(view.value.requiresSaveRetry).toBe(true);
    await expect(view.value.execute('publish', { expectedRevision: 2, summary: 'Do not bypass the unknown save' })).rejects.toThrow('초안 저장');
    expect(mocks.command).toHaveBeenCalledOnce();
    expect(accountStorage.getItem(draftKey())).toBe(savedDraft);

    view.value.setMode('draft');
    await settle();
    expect(await view.value.saveDraft()).toBe(true);
    await settle();

    expect(mocks.command.mock.calls[1]).toEqual(originalRequest);
    expect(view.value.requiresSaveRetry).toBe(false);
    expect(view.value.dirty).toBe(false);
  });

  it('preserves the local draft and disables editing when both saving and the fresh read are denied', async () => {
    const view = await openDraft();
    await stage(view, 'preserve after permission removal');
    mocks.command.mockRejectedValueOnce({ code: '42501', message: 'editor permission required' });
    mocks.read.mockRejectedValueOnce({ code: '42501', message: 'draft access denied' });

    expect(await view.value.saveDraft()).toBe(false);
    await settle();

    expect(view.value.canEdit).toBe(false);
    expect(view.value.canPublish).toBe(false);
    expect(view.value.isReadOnly).toBe(true);
    expect(view.value.dirty).toBe(true);
    expect(view.value.requiresSaveRetry).toBe(false);
    const savedDraft = accountStorage.getItem(draftKey());
    expect(JSON.parse(savedDraft!).changes).toEqual([edit('preserve after permission removal')]);
    await stage(view, 'forbidden further edit');
    expect(accountStorage.getItem(draftKey())).toBe(savedDraft);
    expect(view.value.entities[0].payload.title).toBe('preserve after permission removal');
  });

  it('preserves an unknown publication ID when its replay is denied and reuses it after permission returns', async () => {
    const view = await openDraft();
    const denied = { code: '42501', message: 'publisher permission required' };
    const publishedReleaseId = `${firstDocument}-release-2`;
    mocks.command.mockImplementationOnce(async () => {
      const committed = snapshot(firstDocument);
      committed.document.publishedReleaseId = publishedReleaseId;
      committed.release = { ...committed.release!, id: publishedReleaseId, version: 2 };
      remote.set(firstDocument, committed);
      throw new TypeError('Failed to fetch after publication committed');
    }).mockRejectedValueOnce(denied).mockResolvedValueOnce({ status: 'ok', documentRevision: 1, releaseId: publishedReleaseId });
    await expect(view.value.publish('Publication committed before permission removal')).rejects.toThrow('Failed to fetch');
    await settle();
    const originalRequest = mocks.command.mock.calls[0];
    const journal = accountStorage.getItem(commandKey());
    expect(journal).toContain(originalRequest[3]);

    mocks.read.mockRejectedValueOnce(denied);
    await expect(view.value.retryCommand()).rejects.toMatchObject(denied);
    await settle();

    expect(mocks.command.mock.calls[1]).toEqual(originalRequest);
    expect(accountStorage.getItem(commandKey())).toBe(journal);
    expect(view.value.requiresCommandRetry).toBe(true);
    expect(view.value.canPublish).toBe(false);

    await view.value.reload();
    await settle();
    expect(view.value.canPublish).toBe(true);
    await view.value.retryCommand();
    await settle();

    expect(mocks.command.mock.calls[2]).toEqual(originalRequest);
    expect(accountStorage.getItem(commandKey())).toBeNull();
    expect(view.value.requiresCommandRetry).toBe(false);
    expect(remote.get(firstDocument)?.release?.version).toBe(2);
    expect(view.value.release?.version).toBe(2);
  });

  it('refreshes the published release metadata immediately after publishing from draft mode', async () => {
    const view = await openDraft();
    expect(view.value.release?.version).toBe(1);
    const nextReleaseId = `${firstDocument}-release-2`;
    mocks.command.mockImplementationOnce(async () => {
      const committed = snapshot(firstDocument);
      committed.document.publishedReleaseId = nextReleaseId;
      committed.release = { ...committed.release!, id: nextReleaseId, version: 2 };
      remote.set(firstDocument, committed);
      return { status: 'ok', documentRevision: 1, releaseId: nextReleaseId };
    });

    await view.value.publish('Publish updated draft');
    await settle();

    expect(view.value.mode).toBe('draft');
    expect(view.value.release?.version).toBe(2);
    expect(view.value.status).toBe('새 공용 버전 발행됨');
  });
});
