import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBrowserStore } from './browserStore';
import { comicCardStore, teamUpStore, xSwordStore } from './accountEditorStores';
import { getScopedTransportKey } from './accountStorage';

afterEach(() => vi.unstubAllGlobals());

function memoryBrowser(options: { localBlocked?: boolean; cookieBlocked?: boolean; cookieIgnored?: boolean; hash?: string; cookie?: string } = {}) {
  const local = new Map<string, string>();
  let cookie = options.cookie ?? '';
  const location = { pathname: '/hub', search: '?mode=cards', hash: options.hash ?? '' };
  const replaceState = vi.fn((_state: unknown, _title: string, url: string) => {
    location.hash = url.includes('#') ? `#${url.split('#')[1]}` : '';
  });
  vi.stubGlobal('window', {
    location,
    history: { state: { retained: true }, replaceState },
    localStorage: {
      getItem: (key: string) => { if (options.localBlocked) throw Error('blocked'); return local.get(key) ?? null; },
      setItem: (key: string, value: string) => { if (options.localBlocked) throw Error('blocked'); local.set(key, value); },
      removeItem: (key: string) => { if (options.localBlocked) throw Error('blocked'); local.delete(key); },
    },
  });
  vi.stubGlobal('document', {
    get cookie() { if (options.cookieBlocked) throw Error('blocked'); return cookie; },
    set cookie(value: string) { if (options.cookieBlocked) throw Error('blocked'); if (!options.cookieIgnored) cookie = value.split(';')[0]; },
  });
  return { local, location, replaceState };
}

const store = createBrowserStore({
  storageKey: 'test:items:v1', cookieKey: 'test_items', hashKey: 'items',
  createDefault: () => [0],
  normalize: (value: unknown) => Array.isArray(value) ? value.filter((item): item is number => typeof item === 'number') : [0],
});

describe('account editor browser transport', () => {
  it('is SSR-safe and returns fresh defaults for invalid JSON', () => {
    vi.stubGlobal('window', undefined);
    expect(store.read()).toEqual([0]);
    expect(() => store.write([1])).not.toThrow();
    expect(store.parse('{')).toEqual([0]);
    expect(store.parse('')).not.toBe(store.parse(''));
    expect(store.parse('[1,"bad",2]')).toEqual([1, 2]);
  });

  it('preserves hash, local and cookie precedence, including explicit empty primary data', () => {
    const memory = memoryBrowser({ hash: '#items=%5B3%5D', cookie: 'test_items=%5B1%5D' });
    memory.local.set(store.storageKey, '[2]');
    expect(store.read()).toEqual([3]);
    memory.location.hash = '';
    expect(store.read()).toEqual([2]);
    memory.local.delete(store.storageKey);
    expect(store.read()).toEqual([1]);
    memory.local.set(store.storageKey, '');
    expect(store.read()).toEqual([0]);
  });

  it.each([
    { localBlocked: false, cookieBlocked: false },
    { localBlocked: true, cookieBlocked: false },
    { localBlocked: false, cookieBlocked: true },
    { localBlocked: true, cookieBlocked: true },
    { localBlocked: true, cookieIgnored: true },
  ])('round-trips when individual storage channels are unavailable: %j', (options) => {
    const memory = memoryBrowser({ ...options, hash: '#other=keep&items=old' });
    store.write([2, 7]);
    expect(store.read()).toEqual([2, 7]);
    const params = new URLSearchParams(memory.location.hash.slice(1));
    expect(params.get('other')).toBe('keep');
    expect(params.get('items')).toBe('old');
    expect(params.has(getScopedTransportKey('items'))).toBe(options.localBlocked);
    expect(memory.replaceState).toHaveBeenCalledWith({ retained: true }, '', expect.stringMatching(/^\/hub\?mode=cards(?:#|$)/));
  });

  it('does not let malformed cookies break a blocked-storage fallback', () => {
    memoryBrowser({ localBlocked: true, cookie: 'test_items=%broken' });
    expect(store.read()).toEqual([0]);
  });

  it.each([
    [comicCardStore, 'comic-card-editor', 'mff_comic_card_editor_v1', 'cards'],
    [xSwordStore, 'x-sword-editor', 'mff_x_sword_editor_v1', 'swords'],
    [teamUpStore, 'team-up-editor', 'mff_team_up_editor_v1', 'teamUps'],
  ] as const)('keeps the existing %s editor contracts and restores its normalized values', (editor, key, cookieKey, hashKey) => {
    expect(editor.storageKey).toBe(`mff-data-hub:${key}:v1`);
    expect(editor.cookieKey).toBe(cookieKey);
    expect(editor.hashKey).toBe(hashKey);
    memoryBrowser();
    const value = editor.normalize(editor.createDefault());
    // Each store is checked against its own schema, not another editor's type.
    expect(editor.parse(JSON.stringify(value))).toEqual(value);
  });
});
