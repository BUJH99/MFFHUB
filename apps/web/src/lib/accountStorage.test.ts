import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryStorage } from '../test/memoryStorage';
import {
  accountStorage, accountSessionStorage, applyAccountServerValue, getAccountScope, getAccountStorageKey,
  getScopedTransportKey, readAccountMetadata, readGuestStorage, restoreAccountFallbacks, setAccountScope, subscribeScopedAccountData, writeAccountMetadata, writeAccountFallbackValue,
} from './accountStorage';
import { createBrowserStore } from './browserStore';
import { collectAppStorage, extractBackupData } from './appSettings';

const key = 'mff-data-hub:comic-card-editor:v1';
let local: Storage;
beforeEach(() => {
  local = createMemoryStorage({ [key]: '[1]', 'mff-data-hub-auth-token-v1': 'secret-session' });
  vi.stubGlobal('window', { localStorage: local, sessionStorage: createMemoryStorage(), location: { hash: '', pathname: '/', search: '' }, history: { replaceState: vi.fn() } });
  window.history.replaceState = (_state, _title, url) => { window.location.hash = String(url).includes('#') ? `#${String(url).split('#')[1]}` : ''; };
  setAccountScope(null);
});
afterEach(() => { setAccountScope(null); vi.unstubAllGlobals(); });

describe('account-owned browser storage', () => {
  it('keeps old data exclusively in the guest and never deletes its legacy backup', () => {
    expect(accountStorage.getItem(key)).toBe('[1]');
    accountStorage.setItem(key, '[2]');
    expect(accountStorage.getItem(key)).toBe('[2]');
    expect(local.getItem(key)).toBe('[1]');
    accountStorage.removeItem(key);
    expect(accountStorage.getItem(key)).toBeNull();
    expect(local.getItem(key)).toBe('[1]');
    expect(accountStorage.length).toBe(0);
  });

  it('isolates accounts and pending drafts while exporting logical keys for the current owner only', () => {
    setAccountScope('alice');
    expect(accountStorage.getItem(key)).toBeNull();
    accountStorage.setItem(key, '[3]');
    accountSessionStorage.setItem('draft', 'alice typing');
    setAccountScope('bob');
    expect(accountStorage.getItem(key)).toBeNull();
    expect(accountSessionStorage.getItem('draft')).toBeNull();
    accountStorage.setItem(key, '[4]');
    expect(collectAppStorage()).toEqual({ [key]: '[4]' });
    expect(Object.keys(collectAppStorage())).not.toContain('mff-data-hub-auth-token-v1');
    expect(() => accountStorage.getItem('mff-data-hub-auth-token-v1')).toThrow();
    setAccountScope('alice');
    expect(accountStorage.getItem(key)).toBe('[3]');
    expect(accountSessionStorage.getItem('draft')).toBe('alice typing');
    expect(readGuestStorage()).toEqual({ [key]: '[1]' });
  });

  it('rejects backup keys that try to name another account namespace', () => {
    const otherKey = getAccountStorageKey(key, { userId: 'someone-else', generation: 0 });
    expect(extractBackupData(JSON.stringify({ [otherKey]: '[999]', [key]: '[2]' }))).toEqual({ [key]: '[2]' });
    expect(extractBackupData(JSON.stringify({ 'mff-data-hub:auth-token:v1': 'private' }))).toEqual({});
    expect(() => accountStorage.setItem(otherKey, '[999]')).toThrow();
  });

  it('drops a late download after switching accounts and marks actual edits dirty', () => {
    setAccountScope('alice');
    const alice = getAccountScope();
    accountStorage.setItem(key, '[3]');
    expect(readAccountMetadata(key).dirty).toBe(true);
    setAccountScope('bob');
    expect(applyAccountServerValue(key, '[9]', 2, alice)).toBe(false);
    expect(accountStorage.getItem(key)).toBeNull();
    expect(applyAccountServerValue(key, '[4]', 7, getAccountScope())).toBe(true);
    expect(readAccountMetadata(key)).toEqual({ baseVersion: 7, dirty: false });
    accountStorage.setItem(key, '[4]');
    expect(readAccountMetadata(key).dirty).toBe(false);
  });

  it('reads legacy cookie/hash transports only in the guest and keeps scoped fallbacks separate', () => {
    const store = createBrowserStore({ storageKey: key, cookieKey: 'cards_cookie', hashKey: 'cards', createDefault: () => [] as number[], normalize: (value) => Array.isArray(value) ? value : [] });
    window.location.hash = '#cards=%5B8%5D';
    vi.stubGlobal('document', { cookie: 'cards_cookie=%5B7%5D' });
    expect(store.read()).toEqual([8]);
    setAccountScope('alice');
    expect(store.read()).toEqual([]);
    const aliceHash = getScopedTransportKey('cards');
    window.location.hash += `&${aliceHash}=%5B3%5D`;
    expect(store.read()).toEqual([3]);
    setAccountScope('bob');
    expect(store.read()).toEqual([]);
    setAccountScope('alice');
    accountStorage.removeItem(key);
    expect(store.read()).toEqual([]);
    expect(local.getItem(key)).toBe('[1]');
  });

  it('offers cookie-only and hash-only guest values to explicit import without adopting them into the account', () => {
    local.removeItem(key);
    vi.stubGlobal('document', { cookie: 'mff_ctp_inventory_v1=%5B9%5D' });
    window.location.hash = '#cards=%5B8%5D';
    setAccountScope('alice');
    expect(accountStorage.getItem(key)).toBeNull();
    expect(readGuestStorage()).toMatchObject({ [key]: '[8]', 'mff-data-hub:ctp-inventory:v1': '[9]' });
    expect(accountStorage.getItem(key)).toBeNull();
  });

  it('protects an unsent hash draft until it is restored into primary storage, preserving other scopes', () => {
    setAccountScope('alice');
    const scopedHash = getScopedTransportKey('cards');
    window.location.hash = `#cards=%5B8%5D&${scopedHash}=%5B2%5D&unrelated=keep`;
    window.history.replaceState = (_state, _title, url) => { window.location.hash = String(url).split('#')[1] ? `#${String(url).split('#')[1]}` : ''; };
    expect(() => applyAccountServerValue(key, '[5]', 3, getAccountScope())).toThrow('임시 저장');
    expect(accountStorage.getItem(key)).toBe('[2]');
    expect(readAccountMetadata(key).dirty).toBe(true);
    restoreAccountFallbacks();
    expect(new URLSearchParams(window.location.hash.slice(1)).has(scopedHash)).toBe(false);
    expect(new URLSearchParams(window.location.hash.slice(1)).get('cards')).toBe('[8]');
    expect(new URLSearchParams(window.location.hash.slice(1)).get('unrelated')).toBe('keep');
    expect(accountStorage.getItem(key)).toBe('[2]');
  });

  it('retains a quota-rejected new value and its original CAS base even when a cookie succeeds and another tab syncs', () => {
    setAccountScope('alice');
    const store = createBrowserStore({ storageKey: key, cookieKey: 'mff_comic_card_editor_v1', hashKey: 'cards', createDefault: () => [] as number[], normalize: (value) => Array.isArray(value) ? value : [] });
    vi.stubGlobal('document', { cookie: '' });
    window.history.replaceState = (_state, _title, url) => { window.location.hash = String(url).includes('#') ? `#${String(url).split('#')[1]}` : ''; };
    applyAccountServerValue(key, '[1]', 1, getAccountScope());
    const originalSet = local.setItem.bind(local);
    const rejectWrites = vi.spyOn(local, 'setItem').mockImplementation(() => { throw new Error('quota'); });
    store.write([2]);
    expect(document.cookie).toContain('%5B2%5D');
    expect(local.getItem(getAccountStorageKey(key))).toBe('[1]');
    expect(store.read()).toEqual([2]);
    expect(accountStorage.getItem(key)).toBe('[2]');
    expect(readAccountMetadata(key)).toMatchObject({ baseVersion: 1, dirty: true });
    expect(() => restoreAccountFallbacks()).toThrow('quota');
    expect(() => applyAccountServerValue(key, '[1]', 1, getAccountScope())).toThrow('임시 저장');
    expect(store.read()).toEqual([2]);
    setAccountScope('bob');
    expect(accountStorage.getItem(key)).toBeNull();
    setAccountScope('alice');
    rejectWrites.mockImplementation(originalSet);
    // Another tab's acknowledgement must not silently change this draft's CAS base.
    writeAccountMetadata(key, { baseVersion: 5, dirty: false });
    expect(readAccountMetadata(key)).toMatchObject({ baseVersion: 1, dirty: true });
    restoreAccountFallbacks();
    expect(local.getItem(getAccountStorageKey(key))).toBe('[2]');
    expect(readAccountMetadata(key)).toMatchObject({ baseVersion: 1, dirty: true });
    expect(new URLSearchParams(window.location.hash.slice(1)).has(getScopedTransportKey('cards'))).toBe(false);
    expect(new URLSearchParams(window.location.hash.slice(1)).has(getScopedTransportKey('cards:meta'))).toBe(false);
  });

  it('keeps CTP fallback drafts visible and dirty until the primary store can be restored', () => {
    const ctpKey = 'mff-data-hub:ctp-inventory:v1';
    setAccountScope('alice');
    window.history.replaceState = (_state, _title, url) => { window.location.hash = String(url).includes('#') ? `#${String(url).split('#')[1]}` : ''; };
    applyAccountServerValue(ctpKey, '[1]', 4, getAccountScope());
    expect(writeAccountFallbackValue(ctpKey, '[2]')).toBe(true);
    expect(accountStorage.getItem(ctpKey)).toBe('[2]');
    expect(readAccountMetadata(ctpKey)).toEqual({ baseVersion: 4, dirty: true });
    restoreAccountFallbacks();
    expect(local.getItem(getAccountStorageKey(ctpKey))).toBe('[2]');
    expect(readAccountMetadata(ctpKey)).toMatchObject({ baseVersion: 4, dirty: true });
  });

  it('does not replace another tab\'s unsent primary draft during automatic fallback recovery', () => {
    setAccountScope('alice');
    applyAccountServerValue(key, '[1]', 1, getAccountScope());
    expect(writeAccountFallbackValue(key, '[2]')).toBe(true);
    // A second tab has no copy of this tab's URL hash and saves a separate draft.
    local.setItem(getAccountStorageKey(key), '[3]');
    writeAccountMetadata(key, { baseVersion: 1, dirty: true });
    expect(() => restoreAccountFallbacks()).toThrow('다른 탭에 미전송 변경');
    expect(local.getItem(getAccountStorageKey(key))).toBe('[3]');
    expect(accountStorage.getItem(key)).toBe('[2]');
    expect(readAccountMetadata(key)).toEqual({ baseVersion: 1, dirty: true });
    // Once the second draft is acknowledged, restoring the first is safe:
    // its original CAS base will require comparison against the newer cloud value.
    writeAccountMetadata(key, { baseVersion: 2, dirty: false });
    restoreAccountFallbacks();
    expect(accountStorage.getItem(key)).toBe('[2]');
    expect(readAccountMetadata(key)).toMatchObject({ baseVersion: 1, dirty: true });
  });
});

describe('scoped account data subscriptions', () => {
  it('rebinds data listeners to each new account and releases both subscriptions', () => {
    const listeners = new Map<string, Set<(event: Event) => void>>();
    Object.assign(window, {
      addEventListener: (type: string, listener: (event: Event) => void) => { listeners.set(type, (listeners.get(type) ?? new Set()).add(listener)); },
      removeEventListener: (type: string, listener: (event: Event) => void) => { listeners.get(type)?.delete(listener); },
    });
    const storageEvent = (eventKey: string) => listeners.get('storage')?.forEach((listener) => listener({ key: eventKey } as StorageEvent));
    const onScope = vi.fn();
    const onData = vi.fn();
    const unsubscribe = subscribeScopedAccountData([key], onScope, onData);
    expect(onScope).toHaveBeenCalledTimes(1);
    storageEvent(getAccountStorageKey(key));
    expect(onData).toHaveBeenCalledTimes(1);

    setAccountScope('alice');
    expect(onScope).toHaveBeenCalledTimes(2);
    expect(listeners.get('storage')?.size).toBe(1);
    storageEvent(getAccountStorageKey(key, { userId: null, generation: 0 }));
    expect(onData).toHaveBeenCalledTimes(1);
    storageEvent(getAccountStorageKey(key));
    expect(onData).toHaveBeenCalledTimes(2);

    unsubscribe();
    setAccountScope('bob');
    expect(onScope).toHaveBeenCalledTimes(2);
    expect(listeners.get('storage')?.size).toBe(0);
  });
});
