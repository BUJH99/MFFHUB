import {
  accountMetadataKeys, accountStorage, accountStorageKeys, applyAccountServerValue, getAccountScope, isCurrentAccountScope,
  readAccountMetadata, readGuestStorage, restoreAccountFallbacks, subscribeAccountWrites, writeAccountMetadata,
  type AccountScope,
} from './accountStorage';
import { migrateLegacyWorldBossStagePicks } from './worldBossTeams';
import { timelineTierStorageKey } from './timelineDeck';

export type PersonalDataKey = { storageKey: string; contentKey: string; label: string };
export const personalDataKeys: PersonalDataKey[] = [
  { storageKey: 'mff-data-hub:comic-card-editor:v1', contentKey: 'character_info.cards', label: '카드' },
  { storageKey: 'mff-data-hub:comic-card-editor:v1:set-2', contentKey: 'character_info.cards_set_2', label: '카드 세트 2' },
  { storageKey: 'mff-data-hub:card-collection:v1', contentKey: 'character_info.card_collection', label: '카드 컬렉션' },
  { storageKey: 'mff-data-hub:x-sword-editor:v1', contentKey: 'character_info.x_swords', label: 'X-소드' },
  { storageKey: 'mff-data-hub:team-up-editor:v1', contentKey: 'character_info.team_ups', label: '팀업' },
  { storageKey: 'mff-data-hub:ctp-inventory:v1', contentKey: 'character_info.ctp', label: 'CTP 인벤토리' },
  { storageKey: 'mff-data-hub:emblem-inventory:v1', contentKey: 'character_info.emblems', label: '엠블럼' },
  { storageKey: 'mff-data-hub:shield-archive:v1', contentKey: 'character_info.shield_archive', label: '쉴드 아카이브' },
  { storageKey: 'mff-data-hub:world-boss-stage-teams:v3', contentKey: 'world_boss.stage_picks', label: '월드보스 3인 세트' },
  { storageKey: 'mff-data-hub:world-boss-progress:v1', contentKey: 'world_boss.progress', label: '월드보스 진행' },
  { storageKey: 'mff-data-hub:world-boss-account-stats:v1', contentKey: 'world_boss.account_stats', label: '월드보스 계정 수치' },
  { storageKey: 'mff-data-hub:zombie-survival:v1', contentKey: 'zombie_survival.workspace', label: '좀비 서바이벌' },
  { storageKey: 'mff-data-hub:shadowland:v1', contentKey: 'shadowland.workspace', label: '섀도우랜드' },
  { storageKey: 'mff-data-hub:pvp-deck-customizations:v1', contentKey: 'pvp.decks', label: 'PVP 덱' },
  { storageKey: 'mff-data-hub:otherworld-settings:v1', contentKey: 'pvp.otherworld_settings', label: '아더월드 점수·리그' },
  { storageKey: 'mff-data-hub:otherworld-effects:v1', contentKey: 'pvp.otherworld_effects', label: '아더월드 전장 효과' },
  { storageKey: 'mff-data-hub:team-battle-costs:v1', contentKey: 'pvp.team_battle_costs', label: '팀 배틀 아레나 코스트' },
  { storageKey: 'mff-data-hub:pvp-restrictions:v1', contentKey: 'pvp.restrictions', label: 'PVP 제한' },
  { storageKey: 'mff-data-hub:team-battle-workspace:v1', contentKey: 'pvp.team_battle_workspace', label: '팀배아 팀 설정' },
  { storageKey: timelineTierStorageKey, contentKey: 'pvp.timeline_tier', label: '타임라인 티어' },
  { storageKey: 'mff-data-hub:my-character-builds:v1', contentKey: 'my_characters.builds', label: '나의 캐릭터' },
  { storageKey: 'mff-data-hub:character-rotations:v1', contentKey: 'my_characters.rotations', label: '캐릭터 로테이션' },
  { storageKey: 'mff-data-hub:uru-presets:v1', contentKey: 'my_characters.uru_presets', label: '우루 프리셋' },
  { storageKey: 'mff-data-hub:alliance-battle-sheet:v1', contentKey: 'alliance_battle.personal_sheet', label: 'ABX/ABL 나의 조합' },
  { storageKey: 'mff-data-hub:tier-list-editor:v1:pve', contentKey: 'tier_list.personal_pve', label: '나의 PVE 티어표' },
  { storageKey: 'mff-data-hub:tier-list-editor:v1:pvp', contentKey: 'tier_list.personal_pvp', label: '나의 PVP 티어표' },
  { storageKey: 'mff-data-hub:tier-list-editor:v1:support', contentKey: 'tier_list.personal_support', label: '나의 Support 티어표' },
  { storageKey: 'mff-data-hub:season-uniform-ownership:v1', contentKey: 'my_characters.season_uniforms', label: '시즌 유니폼' },
  { storageKey: 'mff-data-hub:alliance-score-analysis:v1', contentKey: 'analytics.scores', label: '통계 분석' },
  { storageKey: 'mff-data-hub:user-score-entries:v1', contentKey: 'scores.entries', label: '점수 입력' },
  { storageKey: 'mff-data-hub:board-posts:v1', contentKey: 'board.local_posts', label: '게시판' },
  { storageKey: 'mff-data-hub:sidebar-account-profile:v1', contentKey: 'account.profile', label: '계정 프로필' },
  { storageKey: 'mff-data-hub:ui-preferences:v1', contentKey: 'account.preferences', label: '화면 설정' },
];

const byStorage = new Map(personalDataKeys.map((entry) => [entry.storageKey, entry]));
const byContent = new Map(personalDataKeys.map((entry) => [entry.contentKey, entry]));
export function personalKeyForStorage(key: string): PersonalDataKey | undefined {
  return byStorage.get(key);
}

export type PersonalSettingsPayload = { storageKey: string; raw: string | null; deleted?: boolean; version: 2 };
export type PersonalRemoteRow = { content_key: string; settings: unknown; version: number };
export type PersonalSaveResult = { status: 'ok' | 'conflict'; version: number; settings?: unknown };
export type PersonalSyncTransport = {
  read: (userId: string) => Promise<PersonalRemoteRow[]>;
  save: (request: { contentKey: string; settings: PersonalSettingsPayload; expectedVersion: number; requestId: string }) => Promise<PersonalSaveResult>;
};
export type PersonalSyncConflict = { storageKey: string; label: string; local: string | null; server: string | null; serverVersion: number };
export type PersonalSyncState = {
  phase: 'guest' | 'loading' | 'ready' | 'saving' | 'offline' | 'error' | 'conflict' | 'expired';
  userId: string | null;
  pendingCount: number;
  conflicts: PersonalSyncConflict[];
  message: string;
  lastSyncedAt: string | null;
};

let state: PersonalSyncState = { phase: 'guest', userId: null, pendingCount: 0, conflicts: [], message: '게스트 데이터 → 이 브라우저에 보관', lastSyncedAt: null };
const stateListeners = new Set<() => void>();
let currentController: PersonalSyncController | null = null;
export function getPersonalSyncState() { return state; }
export function subscribePersonalSync(listener: () => void) { stateListeners.add(listener); return () => { stateListeners.delete(listener); }; }
function publishState(next: PersonalSyncState) { state = next; for (const listener of stateListeners) listener(); }

function rawFromSettings(settings: unknown): string | null {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings) || !('raw' in settings)) {
    throw new Error('서버 데이터 형식을 확인할 수 없어 기존 값 유지 완료');
  }
  const raw = (settings as { raw: unknown }).raw;
  if (raw !== null && typeof raw !== 'string') throw new Error('서버 데이터 형식 오류');
  return raw;
}
function checkedVersion(version: number) {
  const number = Number(version);
  if (!Number.isSafeInteger(number) || number < 0) throw new Error('서버 버전 확인 불가');
  return number;
}
function messageForError(error: unknown) {
  const message = error instanceof Error ? error.message : typeof error === 'object' && error && 'message' in error ? String(error.message) : String(error);
  if (error instanceof Error && error.name === 'AccountStorageDraftConflictError') return message;
  if (/quota|브라우저 임시 저장|저장 권한|저장 공간/i.test(message)) return '브라우저 저장 공간이 부족하거나 저장 권한 없음 · 임시 저장 내용은 보관 중이며, 공간과 권한을 확인한 뒤 다시 시도';
  if (/jwt|token.*expired|session.*expired|not authenticated/i.test(message)) return '로그인 세션 만료됨 · 다시 로그인 시 저장 재개';
  if (/function.*does not exist|schema cache|PGRST202|column.*version/i.test(message)) return '서버 동기화 준비 필요 · 변경 내용 → 이 계정 브라우저에 보관 중';
  return '동기화에 연결 실패 · 변경 내용은 이 계정의 브라우저에 보관 중';
}
export function notifyPersonalDataHydrated(keys: string[], owner = getAccountScope()) {
  if (!keys.length || !isCurrentAccountScope(owner) || typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('mff-data-hub:personal-data-hydrated', { detail: { ...owner, keys, hydrated: keys.length } }));
}

/** One controller per identity; all reads, acknowledgements and retry IDs stay in that scope. */
export class PersonalSyncController {
  private active = true;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private retryAttempt = 0;
  private running: Promise<void> | undefined;
  private requested = false;
  private refreshRequested = false;
  private stopWrites: () => void;
  private lastSyncedAt: string | null = null;
  constructor(private transport: PersonalSyncTransport, readonly owner: AccountScope, private onState = publishState) {
    this.stopWrites = subscribeAccountWrites((write) => {
      if (!this.valid() || write.scope.generation !== owner.generation || !personalKeyForStorage(write.key)) return;
      this.emit('ready');
      this.schedule();
    });
  }
  private valid() { return this.active && this.owner.userId !== null && isCurrentAccountScope(this.owner); }
  private keys() {
    return [...new Set([...personalDataKeys.map((entry) => entry.storageKey), ...accountMetadataKeys(this.owner), ...accountStorageKeys()])]
      .filter((key) => personalKeyForStorage(key));
  }
  private emit(phase: PersonalSyncState['phase'], message?: string) {
    if (!this.valid()) return;
    const conflicts: PersonalSyncConflict[] = [];
    let pendingCount = 0;
    try {
      for (const key of this.keys()) {
        const meta = readAccountMetadata(key, this.owner);
        if (meta.dirty || meta.pending) pendingCount++;
        if (meta.conflict) conflicts.push({ storageKey: key, label: personalKeyForStorage(key)!.label,
          local: accountStorage.getItem(key), server: meta.conflict.raw, serverVersion: meta.conflict.version });
      }
    } catch {
      phase = 'error'; message = '브라우저 저장소에 접근 실패 · 저장 권한과 남은 공간 확인 필요';
    }
    const effective = conflicts.length && phase !== 'loading' && phase !== 'saving' ? 'conflict' : phase;
    this.onState({ phase: effective, userId: this.owner.userId, pendingCount, conflicts, lastSyncedAt: this.lastSyncedAt,
      message: message ?? (effective === 'conflict' ? '다른 곳에서 수정된 항목 있음 · 사용할 값 선택 필요'
        : phase === 'saving' ? '변경 내용 저장 중' : phase === 'loading' ? '내 계정 데이터를 불러오고 있음'
          : pendingCount ? '변경 내용이 브라우저에 저장됨 · 서버 저장을 기다리고 있음' : '내 계정 데이터 동기화됨') });
  }
  private schedule() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => { void this.synchronize(false); }, 650);
  }
  /** A failed save retries on its own (5s → 10s → … → 60s) so nobody has to press a button. */
  private retryLater() {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    const delay = Math.min(60_000, 5_000 * 2 ** this.retryAttempt);
    this.retryAttempt += 1;
    this.retryTimer = setTimeout(() => { this.retryTimer = undefined; void this.synchronize(true); }, delay);
  }
  stop() { this.active = false; this.stopWrites(); if (this.timer) clearTimeout(this.timer); if (this.retryTimer) clearTimeout(this.retryTimer); }

  async synchronize(refresh = true): Promise<void> {
    if (!this.valid()) return;
    this.refreshRequested ||= refresh;
    if (this.running) { this.requested = true; return this.running; }
    const shouldRefresh = this.refreshRequested;
    this.refreshRequested = false;
    this.running = this.run(shouldRefresh);
    try { await this.running; }
    finally {
      this.running = undefined;
      if (this.requested && this.valid()) { this.requested = false; this.schedule(); }
    }
  }
  private async refreshFromServer() {
    this.emit('loading');
    const rows = await this.transport.read(this.owner.userId!);
    if (!this.valid()) return;
    const hydrated: string[] = [];
    for (const row of rows) {
      const entry = byContent.get(row.content_key);
      if (!entry) continue;
      const key = entry.storageKey;
      const raw = rawFromSettings(row.settings);
      const version = checkedVersion(row.version);
      const meta = readAccountMetadata(key, this.owner);
      const local = accountStorage.getItem(key);
      if (version < meta.baseVersion) continue;
      if (meta.pending) {
        // An uncertain request must be replayed with its original ID before reconciliation.
        continue;
      } else if (meta.dirty) {
        if (local === raw) {
          writeAccountMetadata(key, { baseVersion: version, dirty: false }, this.owner);
        } else if (version !== meta.baseVersion) {
          writeAccountMetadata(key, { ...meta, conflict: { version, raw } }, this.owner);
        }
      } else {
        applyAccountServerValue(key, raw, version, this.owner);
        if (local !== raw) hydrated.push(key);
      }
    }
    notifyPersonalDataHydrated(hydrated, this.owner);
  }
  private async run(refresh: boolean) {
    try {
      restoreAccountFallbacks(this.owner);
      if (typeof navigator !== 'undefined' && navigator.onLine === false) { this.emit('offline', '오프라인 → 연결 시 이 계정 변경 내용 다시 저장'); return; }
      if (refresh) await this.refreshFromServer();
      let replayAcknowledged = false;
      for (const key of this.keys()) {
        if (!this.valid()) return;
        let meta = readAccountMetadata(key, this.owner);
        if ((!meta.dirty && !meta.pending) || meta.conflict) continue;
        const entry = personalKeyForStorage(key)!;
        const replaying = Boolean(meta.pending);
        const operation = meta.pending ?? { requestId: crypto.randomUUID(), raw: accountStorage.getItem(key), expectedVersion: meta.baseVersion };
        meta = { ...meta, pending: operation };
        writeAccountMetadata(key, meta, this.owner);
        this.emit('saving');
        const result = await this.transport.save({ contentKey: entry.contentKey,
          settings: { storageKey: key, raw: operation.raw, ...(operation.raw === null ? { deleted: true } : {}), version: 2 },
          expectedVersion: operation.expectedVersion, requestId: operation.requestId });
        if (!this.valid()) return;
        const version = checkedVersion(result.version);
        const latest = readAccountMetadata(key, this.owner);
        const serverRaw = result.status === 'conflict' ? (result.settings === null ? null : rawFromSettings(result.settings)) : undefined;
        // The server keeps request IDs only briefly. A late replay of a save that already landed
        // comes back as a conflict holding this exact value; that is an acknowledgement, not a conflict.
        const saved = result.status === 'ok' || (result.status === 'conflict' && serverRaw === operation.raw);
        replayAcknowledged ||= replaying && saved;
        if ((saved && latest.baseVersion > version) || (latest.pending && latest.pending.requestId !== operation.requestId)) {
          // Another tab may already have acknowledged this request and started a newer one.
          this.requested = true;
          continue;
        }
        if (result.status === 'conflict' && !saved) {
          writeAccountMetadata(key, { ...latest, pending: undefined, conflict: { version, raw: serverRaw ?? null } }, this.owner);
        } else if (saved) {
          const dirty = accountStorage.getItem(key) !== operation.raw;
          writeAccountMetadata(key, { baseVersion: version, dirty }, this.owner);
          if (dirty) this.requested = true;
        } else { throw new Error('서버 저장 결과 확인 불가'); }
      }
      // An idempotent replay can acknowledge an older version than the current server value.
      // Reconcile before reporting ready; dirty edits made during the request stay protected.
      if (replayAcknowledged && this.valid()) await this.refreshFromServer();
      this.lastSyncedAt = new Date().toISOString();
      this.retryAttempt = 0;
      if (this.retryTimer) { clearTimeout(this.retryTimer); this.retryTimer = undefined; }
      this.emit('ready');
    } catch (error) {
      const message = messageForError(error);
      const expired = message.includes('세션이 만료');
      this.emit(expired ? 'expired' : 'error', message);
      if (!expired && this.valid()) this.retryLater();
    }
  }

  async resolveConflict(key: string, choice: 'server' | 'local', expectedServerVersion?: number, expectedLocalRaw?: string | null) {
    if (!this.valid()) return;
    const meta = readAccountMetadata(key, this.owner);
    if (!meta.conflict) return;
    if (expectedServerVersion !== undefined && meta.conflict.version !== expectedServerVersion) {
      this.emit('conflict');
      throw new Error('비교 중 서버 값다시 변경됨 · 갱신된 내용을 확인하고 선택 필요');
    }
    if (expectedLocalRaw !== undefined && accountStorage.getItem(key) !== expectedLocalRaw) {
      this.emit('conflict');
      throw new Error('비교 중 이 브라우저의 값다시 변경됨 · 갱신된 내용을 확인하고 선택 필요');
    }
    if (choice === 'server') {
      applyAccountServerValue(key, meta.conflict.raw, meta.conflict.version, this.owner);
      notifyPersonalDataHydrated([key], this.owner);
      this.emit('ready');
    } else {
      // This deliberate choice accepts the shown server version as the next CAS base.
      writeAccountMetadata(key, { baseVersion: meta.conflict.version, dirty: true }, this.owner);
      await this.synchronize(false);
    }
  }
}

export function startPersonalSync(transport: PersonalSyncTransport, owner = getAccountScope()) {
  currentController?.stop();
  if (!owner.userId) {
    currentController = null;
    publishState({ phase: 'guest', userId: null, pendingCount: 0, conflicts: [], message: '게스트 데이터 → 이 브라우저에 보관', lastSyncedAt: null });
    return null;
  }
  const controller = new PersonalSyncController(transport, owner);
  currentController = controller;
  return controller;
}
export function stopPersonalSync() { currentController?.stop(); currentController = null; }
export function retryPersonalSync() { return currentController?.synchronize(true) ?? Promise.resolve(); }
export function resolvePersonalSyncConflict(key: string, choice: 'server' | 'local', expectedServerVersion?: number, expectedLocalRaw?: string | null) { return currentController?.resolveConflict(key, choice, expectedServerVersion, expectedLocalRaw) ?? Promise.resolve(); }

export function previewGuestImport() {
  const guest = readGuestStorage();
  const teamsKey = 'mff-data-hub:world-boss-stage-teams:v3';
  if (guest[teamsKey] === undefined && guest['mff-data-hub:world-boss-stage-picks:v2']) {
    try { guest[teamsKey] = JSON.stringify(migrateLegacyWorldBossStagePicks(JSON.parse(guest['mff-data-hub:world-boss-stage-picks:v2']))); }
    catch { /* Preserve malformed legacy data for manual backup; do not silently import an empty value. */ }
  }
  return Object.entries(guest).flatMap(([storageKey, raw]) => {
    const entry = personalKeyForStorage(storageKey);
    return entry ? [{ ...entry, raw, hasAccountValue: accountStorage.getItem(storageKey) !== null }] : [];
  });
}
export async function importGuestData(keys: string[], overwriteExisting = false) {
  const owner = getAccountScope();
  if (!owner.userId) throw new Error('로그인한 계정으로 가져올 수 있음');
  const selected = new Set(keys);
  const imported: string[] = [];
  for (const item of previewGuestImport()) {
    if (!selected.has(item.storageKey) || (item.hasAccountValue && !overwriteExisting)) continue;
    accountStorage.setItem(item.storageKey, item.raw);
    imported.push(item.storageKey);
  }
  notifyPersonalDataHydrated(imported, owner);
  await currentController?.synchronize(false);
  return imported.length;
}
