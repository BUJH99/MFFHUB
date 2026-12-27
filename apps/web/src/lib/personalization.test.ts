import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PersonalSyncController, importGuestData, personalDataKeys, startPersonalSync, stopPersonalSync, type PersonalRemoteRow, type PersonalSaveResult, type PersonalSyncState, type PersonalSyncTransport } from './personalization';
import { accountStorage, applyAccountServerValue, getAccountScope, getAccountStorageKey, readAccountMetadata, setAccountScope, writeAccountMetadata } from './accountStorage';
import { createMemoryStorage } from '../test/memoryStorage';
import { worldBossAccountStatsStorageKey } from './worldBossAccountStats';
import { otherworldSettingsStorageKey } from './otherworldSettings';

describe('personal data key map', () => {
  it('covers account-specific website sections for cloud sync', () => {
    const contentKeys = personalDataKeys.map((entry) => entry.contentKey);

    expect(contentKeys).toContain('character_info.cards');
    expect(contentKeys).toContain('character_info.cards_set_2');
    expect(contentKeys).toContain('character_info.card_collection');
    expect(personalDataKeys).toContainEqual({
      storageKey: 'mff-data-hub:world-boss-stage-teams:v3',
      contentKey: 'world_boss.stage_picks',
      label: '월드보스 3인 세트',
    });
    expect(contentKeys).toContain('world_boss.progress');
    expect(personalDataKeys).toContainEqual({
      storageKey: worldBossAccountStatsStorageKey,
      contentKey: 'world_boss.account_stats',
      label: '월드보스 계정 수치',
    });
    expect(contentKeys).toContain('pvp.decks');
    expect(personalDataKeys).toContainEqual({
      storageKey: otherworldSettingsStorageKey,
      contentKey: 'pvp.otherworld_settings',
      label: '아더월드 점수·리그',
    });
    expect(contentKeys).toContain('my_characters.builds');
    expect(contentKeys).toContain('analytics.scores');
    expect(contentKeys).toContain('scores.entries');
    expect(contentKeys).toContain('board.local_posts');
  });

  it('keeps storage and cloud content keys unique after registering World Boss account statistics', () => {
    expect(new Set(personalDataKeys.map((entry) => entry.storageKey)).size).toBe(personalDataKeys.length);
    expect(new Set(personalDataKeys.map((entry) => entry.contentKey)).size).toBe(personalDataKeys.length);
  });
});

const cardsKey = 'mff-data-hub:comic-card-editor:v1';
const cardsContentKey = 'character_info.cards';
const row = (raw: string | null, version: number): PersonalRemoteRow => ({ content_key: cardsContentKey, settings: { storageKey: cardsKey, raw, version: 2 }, version });
let controllers: PersonalSyncController[] = [];
let local: Storage;
beforeEach(() => {
  local = createMemoryStorage();
  const events = new EventTarget();
  vi.stubGlobal('window', { localStorage: local, sessionStorage: createMemoryStorage(), dispatchEvent: events.dispatchEvent.bind(events), addEventListener: events.addEventListener.bind(events), removeEventListener: events.removeEventListener.bind(events) });
  vi.stubGlobal('navigator', { onLine: true });
  setAccountScope('alice');
});
afterEach(() => {
  for (const controller of controllers) controller.stop();
  controllers = [];
  stopPersonalSync();
  setAccountScope(null);
  vi.unstubAllGlobals();
});

function setup(rows: PersonalRemoteRow[] = []) {
  const read = vi.fn<PersonalSyncTransport['read']>().mockResolvedValue(rows);
  const save = vi.fn<PersonalSyncTransport['save']>().mockImplementation(async (request) => ({ status: 'ok', version: request.expectedVersion + 1 }));
  const states: PersonalSyncState[] = [];
  const controller = new PersonalSyncController({ read, save }, getAccountScope(), (state) => states.push(state));
  controllers.push(controller);
  return { controller, read, save, states };
}

describe('account settings compare-and-swap synchronization', () => {
  it('downloads the signed-in account without uploading guest data or unchanged values', async () => {
    local.setItem(cardsKey, '["guest"]');
    const test = setup([row('["server"]', 4)]);
    await test.controller.synchronize();
    expect(test.read).toHaveBeenCalledWith('alice');
    expect(accountStorage.getItem(cardsKey)).toBe('["server"]');
    expect(local.getItem(cardsKey)).toBe('["guest"]');
    expect(test.save).not.toHaveBeenCalled();
    expect(readAccountMetadata(cardsKey)).toEqual({ baseVersion: 4, dirty: false });
  });

  it('saves only dirty keys using the downloaded base version', async () => {
    const test = setup([row('[1]', 5)]);
    await test.controller.synchronize();
    accountStorage.setItem(cardsKey, '[2]');
    await test.controller.synchronize(false);
    expect(test.save).toHaveBeenCalledOnce();
    expect(test.save.mock.calls[0][0]).toMatchObject({ contentKey: cardsContentKey, expectedVersion: 5, settings: { raw: '[2]', version: 2 } });
    expect(readAccountMetadata(cardsKey)).toEqual({ baseVersion: 6, dirty: false });
    await test.controller.synchronize(false);
    expect(test.save).toHaveBeenCalledOnce();
  });

  it('retries a failed save on its own with a growing delay and stops once it succeeds', async () => {
    vi.useFakeTimers();
    try {
      const test = setup([row('[1]', 5)]);
      await test.controller.synchronize();
      test.save.mockRejectedValueOnce(new Error('connection lost')).mockRejectedValueOnce(new Error('connection lost'));
      accountStorage.setItem(cardsKey, '[2]');
      await vi.advanceTimersByTimeAsync(650);
      expect(test.save).toHaveBeenCalledTimes(1);
      expect(test.states.at(-1)?.phase).toBe('error');
      await vi.advanceTimersByTimeAsync(4_999);
      expect(test.save).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      expect(test.save).toHaveBeenCalledTimes(2);
      await vi.advanceTimersByTimeAsync(9_999);
      expect(test.save).toHaveBeenCalledTimes(2);
      await vi.advanceTimersByTimeAsync(1);
      expect(test.save).toHaveBeenCalledTimes(3);
      expect(test.states.at(-1)?.phase).toBe('ready');
      await vi.advanceTimersByTimeAsync(120_000);
      expect(test.save).toHaveBeenCalledTimes(3);
    } finally { vi.useRealTimers(); }
  });

  it('preserves a refresh requested during an upload when the follow-up is scheduled as a save-only pass', async () => {
    vi.useFakeTimers();
    try {
      applyAccountServerValue(cardsKey, '[1]', 1, getAccountScope());
      const test = setup([row('[3]', 3)]);
      accountStorage.setItem(cardsKey, '[2]');
      let finishSave!: (result: PersonalSaveResult) => void;
      test.save.mockImplementationOnce(() => new Promise((resolve) => { finishSave = resolve; }));

      const saving = test.controller.synchronize(false);
      const refreshing = test.controller.synchronize(true);
      const anotherSave = test.controller.synchronize(false);
      finishSave({ status: 'ok', version: 2 });
      await Promise.all([saving, refreshing, anotherSave]);
      expect(test.read).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(650);

      expect(test.read).toHaveBeenCalledOnce();
      expect(test.save).toHaveBeenCalledOnce();
      expect(accountStorage.getItem(cardsKey)).toBe('[3]');
      expect(readAccountMetadata(cardsKey)).toEqual({ baseVersion: 3, dirty: false });
    } finally { vi.useRealTimers(); }
  });

  it('keeps local drafts on a newer server version until the user chooses the server value', async () => {
    applyAccountServerValue(cardsKey, '[1]', 1, getAccountScope());
    accountStorage.setItem(cardsKey, '[2]');
    const test = setup([row('[3]', 2)]);
    await test.controller.synchronize();
    expect(accountStorage.getItem(cardsKey)).toBe('[2]');
    expect(test.save).not.toHaveBeenCalled();
    expect(test.states.at(-1)?.conflicts).toEqual([{ storageKey: cardsKey, label: '카드', local: '[2]', server: '[3]', serverVersion: 2 }]);
    await test.controller.resolveConflict(cardsKey, 'server');
    expect(accountStorage.getItem(cardsKey)).toBe('[3]');
    expect(readAccountMetadata(cardsKey)).toEqual({ baseVersion: 2, dirty: false });
  });

  it('retries a deliberate keep-mine choice against the shown conflicting version', async () => {
    accountStorage.setItem(cardsKey, '[2]');
    const test = setup();
    test.save.mockResolvedValueOnce({ status: 'conflict', version: 7, settings: { raw: '[3]' } });
    await test.controller.synchronize(false);
    const initialId = test.save.mock.calls[0][0].requestId;
    expect(accountStorage.getItem(cardsKey)).toBe('[2]');
    await test.controller.resolveConflict(cardsKey, 'local');
    expect(test.save.mock.calls[1][0]).toMatchObject({ expectedVersion: 7, settings: { raw: '[2]' } });
    expect(test.save.mock.calls[1][0].requestId).not.toBe(initialId);
    expect(readAccountMetadata(cardsKey)).toEqual({ baseVersion: 8, dirty: false });
  });

  it('reuses an uncertain operation ID and payload after reload, then sends newer typing as a new operation', async () => {
    accountStorage.setItem(cardsKey, '[1]');
    const first = setup();
    first.save.mockRejectedValueOnce(new Error('network disconnected after send'));
    await first.controller.synchronize(false);
    const uncertain = first.save.mock.calls[0][0];
    first.controller.stop();
    accountStorage.setItem(cardsKey, '[2]');
    const resumed = setup([row('[1]', 1)]);
    await resumed.controller.synchronize(true);
    expect(resumed.save.mock.calls[0][0]).toEqual(uncertain);
    expect(readAccountMetadata(cardsKey)).toEqual({ baseVersion: 1, dirty: true });
    await resumed.controller.synchronize(false);
    expect(resumed.save.mock.calls[1][0]).toMatchObject({ expectedVersion: 1, settings: { raw: '[2]' } });
    expect(resumed.save.mock.calls[1][0].requestId).not.toBe(uncertain.requestId);
    expect(accountStorage.getItem(cardsKey)).toBe('[2]');
  });

  it('reconciles the latest server value after an old replay acknowledgement before reporting ready', async () => {
    accountStorage.setItem(cardsKey, '[1]');
    const pending = { requestId: 'saved-before-disconnect', raw: '[1]', expectedVersion: 0 };
    writeAccountMetadata(cardsKey, { baseVersion: 0, dirty: true, pending });
    const test = setup([row('[2]', 2)]);
    test.save.mockResolvedValueOnce({ status: 'ok', version: 1 });

    await test.controller.synchronize(true);

    expect(test.save).toHaveBeenCalledOnce();
    expect(test.save.mock.calls[0][0]).toMatchObject({ requestId: pending.requestId, expectedVersion: 0, settings: { raw: '[1]' } });
    expect(test.read).toHaveBeenCalledTimes(2);
    expect(accountStorage.getItem(cardsKey)).toBe('[2]');
    expect(readAccountMetadata(cardsKey)).toEqual({ baseVersion: 2, dirty: false });
    expect(test.states.at(-1)).toMatchObject({ phase: 'ready', pendingCount: 0 });
  });

  it('treats a late replay the server no longer remembers as saved when the server already holds that value', async () => {
    accountStorage.setItem(cardsKey, '[1]');
    writeAccountMetadata(cardsKey, { baseVersion: 0, dirty: true, pending: { requestId: 'pruned-request', raw: '[1]', expectedVersion: 0 } });
    const test = setup([row('[1]', 1)]);
    test.save.mockResolvedValueOnce({ status: 'conflict', version: 1, settings: { storageKey: cardsKey, raw: '[1]', version: 2 } });

    await test.controller.synchronize(true);

    expect(readAccountMetadata(cardsKey)).toEqual({ baseVersion: 1, dirty: false });
    expect(test.states.at(-1)).toMatchObject({ phase: 'ready', pendingCount: 0, conflicts: [] });

    // A different server value is still a real conflict.
    accountStorage.setItem(cardsKey, '[2]');
    test.save.mockResolvedValueOnce({ status: 'conflict', version: 2, settings: { storageKey: cardsKey, raw: '[3]', version: 2 } });
    await test.controller.synchronize(false);
    expect(readAccountMetadata(cardsKey).conflict).toEqual({ version: 2, raw: '[3]' });
  });

  it('preserves new typing while the post-replay server read is in flight and exposes a conflict', async () => {
    accountStorage.setItem(cardsKey, '[1]');
    writeAccountMetadata(cardsKey, { baseVersion: 0, dirty: true, pending: { requestId: 'saved-before-disconnect', raw: '[1]', expectedVersion: 0 } });
    const test = setup([row('[3]', 2)]);
    let finishRead!: (rows: PersonalRemoteRow[]) => void;
    let markReading!: () => void;
    const reading = new Promise<void>((resolve) => { markReading = resolve; });
    test.read.mockResolvedValueOnce([row('[3]', 2)]).mockImplementationOnce(() => new Promise((resolve) => {
      finishRead = resolve;
      markReading();
    }));
    test.save.mockResolvedValueOnce({ status: 'ok', version: 1 });

    const syncing = test.controller.synchronize(true);
    await reading;
    accountStorage.setItem(cardsKey, '[2]');
    finishRead([row('[3]', 2)]);
    await syncing;

    expect(test.save).toHaveBeenCalledOnce();
    expect(accountStorage.getItem(cardsKey)).toBe('[2]');
    expect(readAccountMetadata(cardsKey)).toEqual({ baseVersion: 1, dirty: true, conflict: { version: 2, raw: '[3]' } });
    expect(test.states.at(-1)).toMatchObject({ phase: 'conflict', conflicts: [{ local: '[2]', server: '[3]', serverVersion: 2 }] });
  });

  it('reports a failed post-replay refresh instead of declaring stale local data synchronized', async () => {
    accountStorage.setItem(cardsKey, '[1]');
    writeAccountMetadata(cardsKey, { baseVersion: 0, dirty: true, pending: { requestId: 'saved-before-disconnect', raw: '[1]', expectedVersion: 0 } });
    const test = setup([row('[2]', 2)]);
    test.read.mockResolvedValueOnce([row('[2]', 2)]).mockRejectedValueOnce(new Error('connection lost'));
    test.save.mockResolvedValueOnce({ status: 'ok', version: 1 });

    await test.controller.synchronize(true);

    expect(accountStorage.getItem(cardsKey)).toBe('[1]');
    expect(test.states.at(-1)?.phase).toBe('error');
    expect(test.states.at(-1)?.lastSyncedAt).toBeNull();
    await test.controller.synchronize(true);
    expect(accountStorage.getItem(cardsKey)).toBe('[2]');
    expect(test.save).toHaveBeenCalledOnce();
  });

  it('does not apply late reads or write acknowledgements to the next account', async () => {
    let finishRead!: (rows: PersonalRemoteRow[]) => void;
    const test = setup();
    test.read.mockImplementation(() => new Promise((resolve) => { finishRead = resolve; }));
    const waiting = test.controller.synchronize();
    setAccountScope('bob');
    finishRead([row('["alice"]', 1)]);
    await waiting;
    expect(accountStorage.getItem(cardsKey)).toBeNull();
    expect(test.save).not.toHaveBeenCalled();
    setAccountScope('alice');
    accountStorage.setItem(cardsKey, '[1]');
    const writer = setup();
    let finishSave!: (result: PersonalSaveResult) => void;
    writer.save.mockImplementation(() => new Promise((resolve) => { finishSave = resolve; }));
    const saving = writer.controller.synchronize(false);
    setAccountScope('bob');
    accountStorage.setItem(cardsKey, '["bob"]');
    finishSave({ status: 'ok', version: 99 });
    await saving;
    expect(accountStorage.getItem(cardsKey)).toBe('["bob"]');
    expect(readAccountMetadata(cardsKey).baseVersion).toBe(0);
  });

  it('sends removals as versioned tombstones without deleting guest originals', async () => {
    local.setItem(cardsKey, '["guest"]');
    applyAccountServerValue(cardsKey, '[1]', 3, getAccountScope());
    accountStorage.removeItem(cardsKey);
    const test = setup();
    await test.controller.synchronize(false);
    expect(test.save.mock.calls[0][0]).toMatchObject({ expectedVersion: 3, settings: { raw: null, deleted: true } });
    expect(accountStorage.getItem(cardsKey)).toBeNull();
    expect(local.getItem(cardsKey)).toBe('["guest"]');
  });

  it('does not clear another tab’s newer pending request when an older acknowledgement arrives', async () => {
    accountStorage.setItem(cardsKey, '[1]');
    const test = setup();
    let finish!: (result: PersonalSaveResult) => void;
    test.save.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    const waiting = test.controller.synchronize(false);
    const newerPending = { requestId: 'other-tab-request', raw: '[2]', expectedVersion: 1 };
    accountStorage.setItem(cardsKey, '[2]');
    writeAccountMetadata(cardsKey, { baseVersion: 1, dirty: true, pending: newerPending });
    finish({ status: 'ok', version: 1 });
    await waiting;
    expect(readAccountMetadata(cardsKey).pending).toEqual(newerPending);
    expect(accountStorage.getItem(cardsKey)).toBe('[2]');
  });

  it('lets the user resolve an absent server row without treating its null value as malformed', async () => {
    applyAccountServerValue(cardsKey, '[1]', 4, getAccountScope());
    accountStorage.setItem(cardsKey, '[2]');
    const test = setup();
    test.save.mockResolvedValueOnce({ status: 'conflict', version: 0, settings: null });
    await test.controller.synchronize(false);
    expect(test.states.at(-1)?.conflicts[0]).toMatchObject({ local: '[2]', server: null, serverVersion: 0 });
    await test.controller.resolveConflict(cardsKey, 'local');
    expect(test.save.mock.calls[1][0].expectedVersion).toBe(0);
  });

  it('requires reviewing the new conflict if another tab changed it after comparison opened', async () => {
    accountStorage.setItem(cardsKey, '[1]');
    writeAccountMetadata(cardsKey, { baseVersion: 1, dirty: true, conflict: { version: 3, raw: '[3]' } });
    const test = setup();
    await expect(test.controller.resolveConflict(cardsKey, 'local', 2)).rejects.toThrow('다시 변경됨');
    expect(test.save).not.toHaveBeenCalled();
    expect(readAccountMetadata(cardsKey).conflict?.version).toBe(3);
    expect(accountStorage.getItem(cardsKey)).toBe('[1]');
  });

  it.each(['server', 'local'] as const)('rejects the %s choice when another tab changed the displayed local value', async (choice) => {
    accountStorage.setItem(cardsKey, '[1]');
    writeAccountMetadata(cardsKey, { baseVersion: 1, dirty: true, conflict: { version: 3, raw: '[3]' } });
    const test = setup();
    await test.controller.synchronize(false);
    const displayed = test.states.at(-1)!.conflicts[0];
    // A different tab writes the shared store without notifying this module's write subscribers.
    local.setItem(getAccountStorageKey(cardsKey), '[2]');

    await expect(test.controller.resolveConflict(cardsKey, choice, displayed.serverVersion, displayed.local))
      .rejects.toThrow('이 브라우저의 값다시 변경됨');

    expect(test.save).not.toHaveBeenCalled();
    expect(accountStorage.getItem(cardsKey)).toBe('[2]');
    expect(readAccountMetadata(cardsKey)).toEqual({ baseVersion: 1, dirty: true, conflict: { version: 3, raw: '[3]' } });
    expect(test.states.at(-1)?.conflicts[0].local).toBe('[2]');
  });

  it('treats a displayed deletion as an explicit local snapshot during conflict resolution', async () => {
    writeAccountMetadata(cardsKey, { baseVersion: 1, dirty: true, conflict: { version: 3, raw: '[3]' } });
    const test = setup();
    local.setItem(getAccountStorageKey(cardsKey), '[2]');

    await expect(test.controller.resolveConflict(cardsKey, 'server', 3, null)).rejects.toThrow('이 브라우저의 값다시 변경됨');

    expect(accountStorage.getItem(cardsKey)).toBe('[2]');
    expect(test.save).not.toHaveBeenCalled();
  });

  it('keeps drafts offline and makes guest import an explicit selected action', async () => {
    local.setItem(cardsKey, '["guest"]');
    const read = vi.fn<PersonalSyncTransport['read']>().mockResolvedValue([]);
    const save = vi.fn<PersonalSyncTransport['save']>().mockResolvedValue({ status: 'ok', version: 1 });
    const controller = startPersonalSync({ read, save })!;
    controllers.push(controller);
    await controller.synchronize();
    expect(accountStorage.getItem(cardsKey)).toBeNull();
    expect(save).not.toHaveBeenCalled();
    await importGuestData([cardsKey]);
    expect(accountStorage.getItem(cardsKey)).toBe('["guest"]');
    expect(save).toHaveBeenCalledOnce();
    expect(local.getItem(cardsKey)).toBe('["guest"]');
    vi.stubGlobal('navigator', { onLine: false });
    accountStorage.setItem(cardsKey, '["offline"]');
    await controller.synchronize();
    expect(save).toHaveBeenCalledOnce();
    expect(readAccountMetadata(cardsKey).dirty).toBe(true);
  });
});
