/** Logical storage keys stay stable; every personal value belongs to one account. */
export type AccountScope = Readonly<{ userId: string | null; generation: number }>;
export type AccountStorageMeta = {
  baseVersion: number;
  dirty: boolean;
  pending?: { requestId: string; raw: string | null; expectedVersion: number };
  conflict?: { version: number; raw: string | null };
  error?: string;
};
export type AccountWrite = { key: string; raw: string | null; scope: AccountScope };

const valuePrefix = 'mff-data-hub:account:v2:';
const metaPrefix = 'mff-data-hub:account-meta:v1:';
const removedPrefix = 'mff-data-hub:account-removed:v1:';
const localAdminPrefix = 'mff-data-hub:local-admin:';
const fallbackTransports: ReadonlyArray<readonly [storageKey: string, cookieKey: string | null, hashKey: string]> = [
  ['mff-data-hub:comic-card-editor:v1', 'mff_comic_card_editor_v1', 'cards'],
  ['mff-data-hub:comic-card-editor:v1:set-2', null, 'cards2'],
  ['mff-data-hub:card-collection:v1', null, 'cardCollection'],
  ['mff-data-hub:x-sword-editor:v1', 'mff_x_sword_editor_v1', 'swords'],
  ['mff-data-hub:team-up-editor:v1', 'mff_team_up_editor_v1', 'teamUps'],
  ['mff-data-hub:ctp-inventory:v1', 'mff_ctp_inventory_v1', 'ctp'],
  ['mff-data-hub:shield-archive:v1', null, 'shieldArchive'],
  ['mff-data-hub:otherworld-effects:v1', null, 'otherworldEffects'],
  ['mff-data-hub:team-battle-costs:v1', null, 'teamBattleCosts'],
];
let scope: AccountScope = { userId: null, generation: 0 };
const scopeListeners = new Set<() => void>();
const writeListeners = new Set<(write: AccountWrite) => void>();

export function getAccountScope(): AccountScope { return scope; }
export function isCurrentAccountScope(expected: AccountScope) {
  return scope.userId === expected.userId && scope.generation === expected.generation;
}
export function setAccountScope(userId: string | null) {
  if (scope.userId === userId) return scope;
  scope = { userId, generation: scope.generation + 1 };
  for (const listener of scopeListeners) listener();
  return scope;
}
export function subscribeAccountScope(listener: () => void) {
  scopeListeners.add(listener);
  return () => { scopeListeners.delete(listener); };
}
export function subscribeAccountWrites(listener: (write: AccountWrite) => void) {
  writeListeners.add(listener);
  return () => { writeListeners.delete(listener); };
}

const scopeId = (owner: AccountScope) => owner.userId === null ? 'guest' : `user-${encodeURIComponent(owner.userId)}`;
export const getAccountStorageKey = (key: string, owner = scope) => `${valuePrefix}${scopeId(owner)}:${key}`;
export const getScopedTransportKey = (key: string, owner = scope) => `mff_scope_v2_${scopeId(owner)}_${encodeURIComponent(key)}`;
const metaKey = (key: string, owner: AccountScope) => `${metaPrefix}${scopeId(owner)}:${key}`;
const removedKey = (key: string, owner: AccountScope) => `${removedPrefix}${scopeId(owner)}:${key}`;
const storage = (session = false) => typeof window === 'undefined' ? undefined : session ? window.sessionStorage : window.localStorage;
const isAuthStorageKey = (key: string) => /^mff-data-hub(?::|-)auth(?:[:_-]|$)/.test(key);

export function isPersonalStorageKey(key: string) {
  return key.startsWith('mff-data-hub:')
    && !isAuthStorageKey(key)
    && ![valuePrefix, metaPrefix, removedPrefix, localAdminPrefix].some((prefix) => key.startsWith(prefix));
}

function assertLogicalKey(key: string) {
  if (isAuthStorageKey(key) || [valuePrefix, metaPrefix, removedPrefix, localAdminPrefix].some((prefix) => key.startsWith(prefix))) {
    throw new Error('계정 저장소 내부 키는 가져올 수 없음');
  }
}

export function readAccountMetadata(key: string, owner = scope): AccountStorageMeta {
  const transport = fallbackTransports.find(([storageKey]) => storageKey === key);
  const fallbackDirty = readAccountFallbackValue(key, owner) !== null;
  const fallbackMeta = fallbackDirty && transport && typeof window !== 'undefined' && window.location
    ? new URLSearchParams(window.location.hash.slice(1)).get(getScopedTransportKey(`${transport[2]}:meta`, owner)) : null;
  const raw = fallbackMeta ?? storage()?.getItem(metaKey(key, owner));
  const empty = { baseVersion: 0, dirty: fallbackDirty };
  if (!raw) return empty;
  try {
    const parsed = JSON.parse(raw) as AccountStorageMeta;
    return Number.isSafeInteger(parsed.baseVersion) && parsed.baseVersion >= 0 && typeof parsed.dirty === 'boolean'
      ? { ...parsed, dirty: parsed.dirty || fallbackDirty } : empty;
  } catch { return empty; }
}
export function writeAccountMetadata(key: string, meta: AccountStorageMeta, owner = scope) {
  storage()?.setItem(metaKey(key, owner), JSON.stringify(meta));
}
export function isAccountValueRemoved(key: string, owner = scope) {
  if (readAccountFallbackValue(key, owner) !== null) return false;
  return storage()?.getItem(removedKey(key, owner)) === '1';
}
export function hasScopedAccountValue(key: string, owner = scope) {
  return readScopedAccountValue(key, owner) !== null || isAccountValueRemoved(key, owner);
}
export function readScopedAccountValue(key: string, owner = scope): string | null {
  return readAccountFallbackValue(key, owner) ?? storage()?.getItem(getAccountStorageKey(key, owner)) ?? null;
}

/** A scoped hash is a durable unsent draft when the primary browser store is full. */
export function readAccountFallbackValue(key: string, owner = scope): string | null {
  const transport = fallbackTransports.find(([storageKey]) => storageKey === key);
  if (!transport || typeof window === 'undefined' || !window.location) return null;
  return new URLSearchParams(window.location.hash.slice(1)).get(getScopedTransportKey(transport[2], owner));
}
export function writeAccountFallbackValue(key: string, raw: string, owner = scope) {
  const transport = fallbackTransports.find(([storageKey]) => storageKey === key);
  if (!transport || !isCurrentAccountScope(owner) || typeof window === 'undefined' || !window.location) return false;
  const params = new URLSearchParams(window.location.hash.slice(1));
  let meta: AccountStorageMeta = { baseVersion: 0, dirty: true };
  try { meta = { ...readAccountMetadata(key, owner), dirty: true }; } catch { /* An unknown base must use CAS version zero. */ }
  const baseKey = getScopedTransportKey(`${transport[2]}:base`, owner);
  if (!params.has(getScopedTransportKey(transport[2], owner)) || !params.has(baseKey)) {
    let primary: { known: boolean; raw?: string | null; removed?: boolean } = { known: false };
    try { primary = { known: true, raw: storage()?.getItem(getAccountStorageKey(key, owner)) ?? null, removed: storage()?.getItem(removedKey(key, owner)) === '1' }; }
    catch { /* Recovery must inspect any unreadable primary draft before replacing it. */ }
    params.set(baseKey, JSON.stringify(primary));
  }
  params.set(getScopedTransportKey(transport[2], owner), raw);
  params.set(getScopedTransportKey(`${transport[2]}:meta`, owner), JSON.stringify(meta));
  window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}#${params}`);
  const saved = readAccountFallbackValue(key, owner) === raw;
  if (saved) for (const listener of writeListeners) listener({ key, raw, scope: owner });
  return saved;
}

/** Run before cloud reconciliation; a failed recovery leaves the hash draft intact. */
export function restoreAccountFallbacks(owner = scope) {
  if (!isCurrentAccountScope(owner)) return;
  for (const [key, , hashKey] of fallbackTransports) {
    const raw = readAccountFallbackValue(key, owner);
    if (raw === null) continue;
    const target = storage();
    const currentRaw = target?.getItem(getAccountStorageKey(key, owner)) ?? null;
    const currentRemoved = target?.getItem(removedKey(key, owner)) === '1';
    let baseline: { known?: boolean; raw?: string | null; removed?: boolean } = {};
    let currentMeta: Partial<AccountStorageMeta> = {};
    try { baseline = JSON.parse(new URLSearchParams(window.location.hash.slice(1)).get(getScopedTransportKey(`${hashKey}:base`, owner)) ?? '{}'); } catch { /* An unknown baseline cannot prove a replacement is safe. */ }
    try { currentMeta = JSON.parse(target?.getItem(metaKey(key, owner)) ?? '{}'); } catch { /* No valid pending primary metadata. */ }
    const unchanged = baseline.known && baseline.raw === currentRaw && baseline.removed === currentRemoved;
    if (!unchanged && (currentMeta.dirty || currentMeta.pending) && (currentRaw !== raw || currentRemoved)) {
      const error = new Error('다른 탭에 미전송 변경 있음 · 해당 탭의 동기화를 마친 뒤 다시 확인 필요 · 두 변경 내용은 그대로 보관 중');
      error.name = 'AccountStorageDraftConflictError';
      throw error;
    }
    accountStorage.setItem(key, raw);
  }
}

function updateScopedFallbacks(key: string, raw: string | null, owner: AccountScope) {
  const transport = fallbackTransports.find(([storageKey]) => storageKey === key);
  if (!transport) return;
  const [, cookieKey, hashKey] = transport;
  try {
    if (cookieKey && typeof document !== 'undefined') document.cookie = `${getScopedTransportKey(cookieKey, owner)}=${raw === null ? '' : encodeURIComponent(raw)}; Path=/; Max-Age=${raw === null ? 0 : 31536000}; SameSite=Lax`;
  } catch { /* The primary scoped store has already succeeded. */ }
  try {
    if (typeof window === 'undefined' || !hashKey || !window.location) return;
    const params = new URLSearchParams(window.location.hash.slice(1));
    const scopedHash = getScopedTransportKey(hashKey, owner);
    if (!params.has(scopedHash)) return;
    params.delete(scopedHash);
    params.delete(getScopedTransportKey(`${hashKey}:meta`, owner));
    params.delete(getScopedTransportKey(`${hashKey}:base`, owner));
    const hash = params.toString();
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}${hash ? `#${hash}` : ''}`);
  } catch { /* Never erase another account's or the guest's original hash fallback. */ }
}

/** Used only for acknowledged cloud values; never makes a clean download dirty. */
export function applyAccountServerValue(key: string, raw: string | null, version: number, owner: AccountScope) {
  if (!isCurrentAccountScope(owner)) return false;
  if (readAccountFallbackValue(key, owner) !== null) {
    throw new Error('브라우저 임시 저장 내용을 먼저 복구 필요 · 저장 권한과 남은 공간 확인 필요');
  }
  const target = storage();
  if (!target) return false;
  if (raw === null) {
    target.setItem(removedKey(key, owner), '1');
    target.removeItem(getAccountStorageKey(key, owner));
  } else {
    target.setItem(getAccountStorageKey(key, owner), raw);
    target.removeItem(removedKey(key, owner));
  }
  writeAccountMetadata(key, { baseVersion: version, dirty: false }, owner);
  updateScopedFallbacks(key, raw, owner);
  return true;
}

function readValue(key: string, owner: AccountScope, session: boolean) {
  assertLogicalKey(key);
  const fallback = session ? null : readAccountFallbackValue(key, owner);
  if (fallback !== null) return fallback;
  const target = storage(session);
  if (!target || target.getItem(removedKey(key, owner)) === '1') return null;
  const ownValue = target.getItem(getAccountStorageKey(key, owner));
  // Old browser data belongs to the guest only, even if that browser was once logged in.
  return ownValue ?? (owner.userId === null ? target.getItem(key) : null);
}

function logicalKeys(owner: AccountScope, session: boolean) {
  const target = storage(session);
  if (!target) return [];
  const prefix = `${valuePrefix}${scopeId(owner)}:`;
  const keys = new Set<string>();
  if (!session) for (const [key] of fallbackTransports) {
    if (readAccountFallbackValue(key, owner) !== null) keys.add(key);
  }
  for (let index = 0; index < target.length; index++) {
    const key = target.key(index);
    if (!key) continue;
    if (key.startsWith(prefix)) keys.add(key.slice(prefix.length));
    else if (owner.userId === null && isPersonalStorageKey(key)) keys.add(key);
  }
  return [...keys].filter((key) => readValue(key, owner, session) !== null);
}

function createAccountStorage(session: boolean): Storage {
  return {
    get length() { return logicalKeys(scope, session).length; },
    key(index: number) { return logicalKeys(scope, session)[index] ?? null; },
    getItem(key: string) { return readValue(key, scope, session); },
    setItem(key: string, raw: string) {
      assertLogicalKey(key);
      const owner = scope;
      const target = storage(session);
      if (!target) return;
      if (readValue(key, owner, session) === raw && (session || readAccountFallbackValue(key, owner) === null)) return;
      // Persist dirty intent before changing a value, so a reload cannot hide an unsent edit.
      if (!session) writeAccountMetadata(key, { ...readAccountMetadata(key, owner), dirty: true, error: undefined }, owner);
      target.setItem(getAccountStorageKey(key, owner), raw);
      target.removeItem(removedKey(key, owner));
      if (!session) updateScopedFallbacks(key, raw, owner);
      if (!session) for (const listener of writeListeners) listener({ key, raw, scope: owner });
    },
    removeItem(key: string) {
      assertLogicalKey(key);
      const owner = scope;
      const target = storage(session);
      if (!target) return;
      if (!session) writeAccountMetadata(key, { ...readAccountMetadata(key, owner), dirty: true, error: undefined }, owner);
      // A tombstone hides old guest/cookie/hash fallbacks without deleting the legacy backup.
      target.setItem(removedKey(key, owner), '1');
      target.removeItem(getAccountStorageKey(key, owner));
      if (!session) updateScopedFallbacks(key, null, owner);
      if (!session) for (const listener of writeListeners) listener({ key, raw: null, scope: owner });
    },
    clear() { for (const key of logicalKeys(scope, session)) this.removeItem(key); },
  };
}

export const accountStorage = createAccountStorage(false);
export const accountSessionStorage = createAccountStorage(true);
export function accountStorageKeys() { return logicalKeys(scope, false); }

export function isAccountStorageEvent(event: Pick<StorageEvent, 'key'>, key: string) {
  return event.key === null || event.key === getAccountStorageKey(key)
    || (scope.userId === null && event.key === key);
}

export function subscribeAccountData(keys: string[], refresh: () => void) {
  if (typeof window === 'undefined') return () => {};
  const owner = scope;
  const onStorage = (event: StorageEvent) => {
    if (isCurrentAccountScope(owner) && keys.some((key) => isAccountStorageEvent(event, key))) refresh();
  };
  const onHydrate = (event: Event) => {
    if (!isCurrentAccountScope(owner)) return;
    const detail = (event as CustomEvent<{ userId?: string | null; generation?: number; keys?: string[] }>).detail;
    if (detail?.generation !== undefined && detail.generation !== owner.generation) return;
    if (!detail?.keys || keys.some((key) => detail.keys!.includes(key))) refresh();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener('mff-data-hub:personal-data-hydrated', onHydrate);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener('mff-data-hub:personal-data-hydrated', onHydrate);
  };
}

/**
 * Run `onScope` now and after every account switch, keeping a data subscription for `keys`
 * bound to the active scope (each `subscribeAccountData` call is pinned to one owner).
 */
export function subscribeScopedAccountData(keys: string[], onScope: () => void, onData: () => void = onScope) {
  let unsubscribeData = () => {};
  const bindScope = () => {
    unsubscribeData();
    onScope();
    unsubscribeData = subscribeAccountData(keys, onData);
  };
  bindScope();
  const unsubscribeScope = subscribeAccountScope(bindScope);
  return () => {
    unsubscribeScope();
    unsubscribeData();
  };
}

/** Explicit import can inspect guest values without switching the active identity. */
export function readGuestStorage(): Record<string, string> {
  const guest: AccountScope = { userId: null, generation: -1 };
  const result = Object.fromEntries(logicalKeys(guest, false).map((key) => [key, readValue(key, guest, false)!]));
  const cookie = (key: string | null) => {
    try {
      if (!key || typeof document === 'undefined') return null;
      const prefix = `${key}=`;
      const row = document.cookie.split('; ').find((part) => part.startsWith(prefix));
      return row ? decodeURIComponent(row.slice(prefix.length)) : null;
    } catch { return null; }
  };
  const params = new URLSearchParams(typeof window === 'undefined' ? '' : window.location?.hash?.slice(1) ?? '');
  for (const [key, cookieKey, hashKey] of fallbackTransports) {
    if (isAccountValueRemoved(key, guest)) continue;
    const scoped = (hashKey ? params.get(getScopedTransportKey(hashKey, guest)) : null)
      ?? readScopedAccountValue(key, guest) ?? cookie(cookieKey && getScopedTransportKey(cookieKey, guest));
    const raw = scoped ?? (hashKey ? params.get(hashKey) : null) ?? result[key] ?? cookie(cookieKey);
    if (raw != null) result[key] = raw;
  }
  return result;
}

/** Include removed/dirty settings when resuming a pending upload after a reload. */
export function accountMetadataKeys(owner = scope) {
  const target = storage();
  if (!target) return [];
  const prefix = `${metaPrefix}${scopeId(owner)}:`;
  return [...new Set([...Array.from({ length: target.length }, (_, index) => target.key(index))
    .filter((key): key is string => Boolean(key?.startsWith(prefix))).map((key) => key.slice(prefix.length)),
    ...fallbackTransports.filter(([key]) => readAccountFallbackValue(key, owner) !== null).map(([key]) => key)])];
}
