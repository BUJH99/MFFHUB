import { accountStorage, getAccountScope, getScopedTransportKey, hasScopedAccountValue, isAccountValueRemoved } from './accountStorage';
import { createDefaultCtpInventory, normalizeCtpInventory } from './ctpInventory';

/** Saved CTP counts: scoped account storage first, then the cookie transport. */
export const ctpInventoryStorageKey = 'mff-data-hub:ctp-inventory:v1';
export const ctpInventoryCookieKey = 'mff_ctp_inventory_v1';
function readCtpInventoryCookie() {
  if (typeof document === 'undefined') return undefined;
  try {
    const scopedPrefix = `${getScopedTransportKey(ctpInventoryCookieKey)}=`;
    const legacyPrefix = `${ctpInventoryCookieKey}=`;
    const rows = document.cookie.split('; ');
    const scopedRow = rows.find((item) => item.startsWith(scopedPrefix));
    if (scopedRow) return decodeURIComponent(scopedRow.slice(scopedPrefix.length));
    let hasScoped = false;
    try { hasScoped = hasScopedAccountValue(ctpInventoryStorageKey); } catch { /* Cookie transport can work independently. */ }
    const useLegacy = getAccountScope().userId === null && !hasScoped;
    const row = scopedRow ?? (useLegacy ? rows.find((item) => item.startsWith(legacyPrefix)) : undefined);
    const prefix = scopedRow ? scopedPrefix : legacyPrefix;
    return row ? decodeURIComponent(row.slice(prefix.length)) : undefined;
  } catch {
    return undefined;
  }
}

export function parseStoredCtpInventory(stored?: string | null) {
  if (!stored) return undefined;
  try {
    const parsed: unknown = JSON.parse(stored);
    return Array.isArray(parsed) ? normalizeCtpInventory(parsed) : undefined;
  } catch {
    return undefined;
  }
}

export function readStoredCtpInventory() {
  if (typeof window === 'undefined') return createDefaultCtpInventory();
  try {
    if (isAccountValueRemoved(ctpInventoryStorageKey)) return createDefaultCtpInventory();
    const local = parseStoredCtpInventory(accountStorage?.getItem(ctpInventoryStorageKey));
    if (local) return local;
  } catch {
    // Continue to the existing cookie fallback when browser storage is unavailable.
  }
  return parseStoredCtpInventory(readCtpInventoryCookie()) ?? createDefaultCtpInventory();
}
