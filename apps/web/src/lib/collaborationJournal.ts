import { accountSessionStorage, accountStorage } from './accountStorage';

export type CollaborationJournalKeys = { draftKey: string; commandKey: string };
const tabIdentityKey = 'mff-data-hub:collab-tab:v1';

/** Session storage keeps this browser tab's identity through a reload. Values remain account-scoped. */
export function collaborationJournalKeys(documentId: string): CollaborationJournalKeys {
  let tabId = 'shared';
  try {
    const existing = accountSessionStorage.getItem(tabIdentityKey);
    if (existing && /^[a-zA-Z0-9-]{1,80}$/.test(existing)) tabId = existing;
    else {
      const created = crypto.randomUUID();
      accountSessionStorage.setItem(tabIdentityKey, created);
      if (accountSessionStorage.getItem(tabIdentityKey) === created) tabId = created;
    }
  } catch { /* Restricted session storage retains the durable shared journal and its ACK checks. */ }
  return {
    draftKey: `mff-data-hub:collab-draft:v1:${documentId}:${tabId}`,
    commandKey: `mff-data-hub:collab-command:v1:${documentId}:${tabId}`,
  };
}

/** Move legacy pending work only after the new per-tab copy is durably written. */
export function migrateCollaborationJournal(documentId: string, keys: CollaborationJournalKeys) {
  for (const [legacy, current] of [
    [`mff-data-hub:collab-draft:v1:${documentId}`, keys.draftKey],
    [`mff-data-hub:collab-command:v1:${documentId}`, keys.commandKey],
  ]) {
    const raw = accountStorage.getItem(legacy);
    if (raw === null || accountStorage.getItem(current) !== null) continue;
    accountStorage.setItem(current, raw);
    if (accountStorage.getItem(current) === raw) accountStorage.removeItem(legacy);
  }
}
