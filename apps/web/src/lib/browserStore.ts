import { accountStorage, getAccountScope, getScopedTransportKey, hasScopedAccountValue, isAccountValueRemoved, readScopedAccountValue, writeAccountFallbackValue } from './accountStorage';

/** The account editors share this transport; their normalizers own the data schema. */
export type BrowserStoreOptions<T> = {
  storageKey: string;
  /** null keeps the value out of cookies; local storage and the hash draft still apply. */
  cookieKey: string | null;
  hashKey: string;
  createDefault: () => T;
  normalize: (value: unknown) => T;
};

function attempt<T>(read: () => T): T | undefined {
  try { return read(); } catch { return undefined; }
}

export function createBrowserStore<T>(options: BrowserStoreOptions<T>) {
  const { storageKey, cookieKey, hashKey, createDefault, normalize } = options;
  const readCookie = (key = cookieKey && getScopedTransportKey(cookieKey)) => attempt(() => {
    if (!key || typeof document === 'undefined') return undefined;
    const prefix = `${key}=`;
    const row = document.cookie.split('; ').find((item) => item.startsWith(prefix));
    return row ? decodeURIComponent(row.slice(prefix.length)) : undefined;
  });

  const parse = (raw?: string | null): T => {
    if (!raw) return createDefault();
    return attempt(() => normalize(JSON.parse(raw))) ?? createDefault();
  };

  return {
    ...options,
    parse,
    read(): T {
      if (typeof window === 'undefined') return createDefault();
      if (attempt(() => isAccountValueRemoved(storageKey))) return createDefault();
      const params = attempt(() => new URLSearchParams(window.location.hash.slice(1)));
      const fromHash = params?.get(getScopedTransportKey(hashKey));
      const fromLocal = attempt(() => readScopedAccountValue(storageKey));
      const fromCookie = readCookie();
      // Within each scope preserve hash > local > cookie; legacy transports are guest-only.
      if (fromHash != null || fromLocal != null || fromCookie != null || attempt(() => hasScopedAccountValue(storageKey))) {
        return parse(fromHash ?? fromLocal ?? fromCookie);
      }
      if (getAccountScope().userId !== null) return createDefault();
      return parse(params?.get(hashKey) ?? attempt(() => accountStorage.getItem(storageKey)) ?? readCookie(cookieKey));
    },
    write(value: T): void {
      if (typeof window === 'undefined') return;
      const raw = JSON.stringify(value);
      const localSaved = attempt(() => {
        accountStorage.setItem(storageKey, raw);
        return accountStorage.getItem(storageKey) === raw;
      });
      attempt(() => {
        if (!cookieKey || typeof document === 'undefined') return false;
        document.cookie = `${getScopedTransportKey(cookieKey)}=${encodeURIComponent(raw)}; Path=/; Max-Age=31536000; SameSite=Lax`;
        return readCookie() === raw;
      });
      if (!localSaved && attempt(() => writeAccountFallbackValue(storageKey, raw))) return;
      const params = new URLSearchParams(window.location.hash.slice(1));
      const scopedHashKey = getScopedTransportKey(hashKey);
      // Keep a durable dirty draft even when only the cookie succeeded. A stale
      // primary value must never hide it or let cloud hydration replace it.
      if (localSaved) params.delete(scopedHashKey);
      else params.set(scopedHashKey, raw);
      const hash = params.toString();
      window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}${hash ? `#${hash}` : ''}`);
    },
  };
}

export type BrowserStore<T> = ReturnType<typeof createBrowserStore<T>>;
