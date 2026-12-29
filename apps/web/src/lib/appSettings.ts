import { accountStorage, accountStorageKeys, getAccountScope, isPersonalStorageKey } from '@/lib/accountStorage';
import { isRecord } from '@/lib/valueGuards';
import { readStoredJson } from './browserStorage';
import type { Section } from './navigation';
import { titles } from './navigationMeta';
import { activeCardSetStorageKey } from './cardSets';

export type SettingsTab = 'appearance' | 'data';

export type StorageSnapshot = Record<string, string>;

export type StorageSummary = {
  count: number;
  bytes: number;
  updatedAt: string;
};

/** mine: your records (synced) · cache: a published snapshot fetched again on demand · pending: unsent shared edits. */
export type StorageKind = 'mine' | 'cache' | 'pending';

type StorageRow = {
  key: string;
  label: string;
  bytes: number;
  preview: string;
  kind: StorageKind;
};

type UiAccent = 'purple' | 'blue' | 'emerald' | 'rose';

type UiDensity = 'comfortable' | 'compact' | 'spacious';

type TextScale = 'normal' | 'large';

/** default: the card screen · last: the screen open when the app was last closed · or a fixed screen. */
export type StartSection = 'default' | 'last' | Exclude<Section, 'admin'>;

export type UiPreferences = {
  startSection: StartSection;
  accent: UiAccent;
  density: UiDensity;
  textScale: TextScale;
  reduceMotion: boolean;
  stickyHeader: boolean;
  mobileNav: boolean;
};

const appStoragePrefix = 'mff-data-hub:';

export const uiPreferenceStorageKey = 'mff-data-hub:ui-preferences:v1';

export const lastSectionStorageKey = 'mff-data-hub:last-section:v1';

const collabCachePrefix = 'mff-data-hub:collab-cache:';

const legacyChecklistStoragePrefix = 'mff-data-hub:daily-tasks:';

const backupVersion = 1;

export const defaultSummary: StorageSummary = {
  count: 0,
  bytes: 0,
  updatedAt: '-',
};

export const defaultUiPreferences: UiPreferences = {
  startSection: 'default',
  accent: 'emerald',
  density: 'comfortable',
  textScale: 'normal',
  reduceMotion: false,
  stickyHeader: true,
  mobileNav: true,
};

/** Swatch colours match the --mff-accent values in globals.css. */
export const accentOptions: Array<{ value: UiAccent; label: string; color: string }> = [
  { value: 'purple', label: '보라', color: '#7c3aed' },
  { value: 'blue', label: '파랑', color: '#2563eb' },
  { value: 'emerald', label: '초록', color: '#08694c' },
  { value: 'rose', label: '장미', color: '#be123c' },
];

export const densityOptions: Array<{ value: UiDensity; label: string }> = [
  { value: 'compact', label: '촘촘' },
  { value: 'comfortable', label: '기본' },
  { value: 'spacious', label: '넓게' },
];

const startScreens: Array<Exclude<Section, 'admin'>> = ['myCharacters', 'tierList', 'record', 'worldBoss', 'allianceBattle', 'zombieSurvival', 'shadowland', 'teamBattleArena', 'db', 'userScores'];

export const startSectionOptions: Array<{ value: StartSection; label: string }> = [
  { value: 'default', label: `기본 · ${titles.accountCards}` },
  { value: 'last', label: '마지막으로 본 화면' },
  ...startScreens.map((value) => ({ value, label: titles[value] })),
];

function isStartSection(value: unknown): value is StartSection {
  return value === 'default' || value === 'last' || (typeof value === 'string' && value !== 'admin' && value in titles);
}

export const textScaleOptions: Array<{ value: TextScale; label: string }> = [
  { value: 'normal', label: '기본' },
  { value: 'large', label: '크게' },
];

const storageLabels: Record<string, string> = {
  [uiPreferenceStorageKey]: 'UI 설정',
  'mff-data-hub:comic-card-editor:v1': '카드 편집',
  'mff-data-hub:comic-card-editor:v1:set-2': '카드 편집 · 세트 2',
  'mff-data-hub:card-collection:v1': '카드 컬렉션',
  [activeCardSetStorageKey]: '선택한 카드 세트',
  'mff-data-hub:x-sword-editor:v1': 'X-Sword 편집',
  'mff-data-hub:team-up-editor:v1': 'Team-Up 편집',
  'mff-data-hub:ctp-inventory:v1': 'CTP 인벤토리',
  'mff-data-hub:emblem-inventory:v1': '엠블럼',
  'mff-data-hub:shield-archive:v1': '쉴드 아카이브',
  'mff-data-hub:my-character-builds:v1': '나의 캐릭터',
  'mff-data-hub:character-rotations:v1': '캐릭터 로테이션',
  'mff-data-hub:uru-presets:v1': '우루 프리셋',
  'mff-data-hub:alliance-battle-sheet:v1': 'ABX/ABL 커스텀',
  'mff-data-hub:alliance-score-analysis:v1': '점수 기록',
  'mff-data-hub:user-score-entries:v1': '점수 입력',
  'mff-data-hub:board-posts:v1': '게시판',
  'mff-data-hub:world-boss-stage-teams:v3': '월드보스 3인 세트',
  'mff-data-hub:world-boss-stage-picks:v2': '월드보스 픽 (이전)',
  'mff-data-hub:world-boss-progress:v1': '월드보스 진행',
  'mff-data-hub:world-boss-account-stats:v1': '월드보스 계정 수치',
  'mff-data-hub:zombie-survival:v1': '좀비 서바이벌',
  'mff-data-hub:shadowland:v1': '섀도우랜드',
  'mff-data-hub:season-uniform-ownership:v1': '시즌 유니폼',
  'mff-data-hub:pvp-deck-customizations:v1': 'PVP 덱',
  'mff-data-hub:pvp-restrictions:v1': 'PVP 제한',
  'mff-data-hub:tier-list-editor:v1:pve': 'PVE 티어 편집',
  'mff-data-hub:tier-list-editor:v1:pvp': 'PVP 티어 편집',
  'mff-data-hub:tier-list-editor:v1:support': 'Support 티어 편집',
  'mff-data-hub:team-battle-workspace:v1': '팀 배틀 아레나',
  'mff-data-hub:timeline-tier:v1': '타임라인 티어',
  'mff-data-hub:otherworld-settings:v1': '아더월드 설정',
  'mff-data-hub:otherworld-effects:v1': '아더월드 전장 효과',
  'mff-data-hub:team-battle-costs:v1': '팀 배틀 아레나 코스트',
  'mff-data-hub:character-rotation-drafts:v1': '로테이션 초안',
  'mff-data-hub:sidebar-account-profile:v1': '계정 프로필',
  [lastSectionStorageKey]: '마지막 화면',
};

const documentLabels: Record<string, string> = {
  'tier-pve': 'PVE 티어', 'tier-pvp': 'PVP 티어', 'tier-support': 'Support 티어', 'alliance-abx': 'ABX', 'alliance-abl': 'ABL',
};

/** Shared-document keys carry a document id after the version: `collab-cache:v1:tier-pve`, `collab-draft:v1:<user>:tier-pve:<release>`. */
function collabDocumentLabel(key: string) {
  const parts = key.split(':');
  const id = parts.find((part) => part in documentLabels);
  return id ? documentLabels[id] : parts.slice(3).join(' ');
}

export function storageKind(key: string): StorageKind {
  if (key.startsWith(collabCachePrefix)) return 'cache';
  if (key.startsWith('mff-data-hub:collab-draft:') || key.startsWith('mff-data-hub:collab-command:')) return 'pending';
  return 'mine';
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function collectAppStorage(): StorageSnapshot {
  if (typeof window === 'undefined') return {};

  return Object.fromEntries(
    accountStorageKeys()
      .filter((key): key is string => Boolean(key?.startsWith(appStoragePrefix)))
      .map((key) => [key, accountStorage.getItem(key) ?? '']),
  );
}

export function normalizeUiPreferences(value: unknown): UiPreferences {
  if (!isRecord(value)) return defaultUiPreferences;

  return {
    accent: accentOptions.some((option) => option.value === value.accent) ? value.accent as UiAccent : defaultUiPreferences.accent,
    density: densityOptions.some((option) => option.value === value.density) ? value.density as UiDensity : defaultUiPreferences.density,
    textScale: textScaleOptions.some((option) => option.value === value.textScale) ? value.textScale as TextScale : defaultUiPreferences.textScale,
    startSection: isStartSection(value.startSection) ? value.startSection : defaultUiPreferences.startSection,
    reduceMotion: typeof value.reduceMotion === 'boolean' ? value.reduceMotion : defaultUiPreferences.reduceMotion,
    stickyHeader: typeof value.stickyHeader === 'boolean' ? value.stickyHeader : defaultUiPreferences.stickyHeader,
    mobileNav: typeof value.mobileNav === 'boolean' ? value.mobileNav : defaultUiPreferences.mobileNav,
  };
}

export function readUiPreferences(): UiPreferences {
  return normalizeUiPreferences(readStoredJson(uiPreferenceStorageKey));
}

export function writeUiPreferences(preferences: UiPreferences) {
  accountStorage.setItem(uiPreferenceStorageKey, JSON.stringify(preferences));
}

export function applyUiPreferences(preferences: UiPreferences) {
  if (typeof document === 'undefined') return;

  const root = document.documentElement;
  root.dataset.mffAccent = preferences.accent;
  root.dataset.mffDensity = preferences.density;
  root.dataset.mffTextScale = preferences.textScale;
  root.dataset.mffMotion = preferences.reduceMotion ? 'reduce' : 'default';
  root.dataset.mffStickyHeader = preferences.stickyHeader ? 'on' : 'off';
  root.dataset.mffMobileNav = preferences.mobileNav ? 'on' : 'off';
}

/** The screen to open on launch, or null for the app's own default. */
export function resolveStartSection(preferences: UiPreferences, lastSection: string | null): Exclude<Section, 'admin'> | null {
  const target = preferences.startSection === 'last' ? lastSection : preferences.startSection;
  return target && target !== 'default' && target !== 'last' && isStartSection(target) ? target as Exclude<Section, 'admin'> : null;
}

export function readLastSection() {
  try { return accountStorage.getItem(lastSectionStorageKey); } catch { return null; }
}

export function writeLastSection(section: Section) {
  if (section === 'admin') return;
  try { if (accountStorage.getItem(lastSectionStorageKey) !== section) accountStorage.setItem(lastSectionStorageKey, section); } catch { /* Storage can be unavailable in private modes. */ }
}

export function storageDisplayName(key: string) {
  if (storageLabels[key]) return storageLabels[key];
  if (key.startsWith(collabCachePrefix)) return `${collabDocumentLabel(key)} 공용본 캐시`;
  if (key.startsWith('mff-data-hub:collab-draft:')) return `${collabDocumentLabel(key)} 편집 초안`;
  if (key.startsWith('mff-data-hub:collab-command:')) return `${collabDocumentLabel(key)} 전송 대기`;
  if (key.startsWith(legacyChecklistStoragePrefix)) return `이전 체크리스트 ${key.slice(legacyChecklistStoragePrefix.length)}`;
  return key.replace(appStoragePrefix, '').replace(/:v\d+$/, '').replaceAll('-', ' ');
}

export function createStorageRows(snapshot: StorageSnapshot, filter: string): StorageRow[] {
  const query = filter.trim().toLowerCase();

  return Object.entries(snapshot)
    .map(([key, value]) => ({
      key,
      label: storageDisplayName(key),
      bytes: value.length,
      preview: value.slice(0, 96),
      kind: storageKind(key),
    }))
    .filter((row) => {
      const haystack = `${row.key} ${row.label} ${row.preview}`.toLowerCase();
      return !query || haystack.includes(query);
    })
    .sort((a, b) => b.bytes - a.bytes);
}

export function summarizeStorage(): StorageSummary {
  const data = collectAppStorage();
  const payload = JSON.stringify(data);

  return {
    count: Object.keys(data).length,
    bytes: payload.length,
    updatedAt: new Intl.DateTimeFormat('ko-KR', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date()),
  };
}

export function createBackupJson() {
  return JSON.stringify(
    {
      app: 'mff-data-hub',
      version: backupVersion,
      owner: getAccountScope().userId ?? 'guest',
      exportedAt: new Date().toISOString(),
      data: collectAppStorage(),
    },
    null,
    2,
  );
}

/** Shared-document snapshots that the app downloads again when needed. */
export function clearableCacheKeys(snapshot: StorageSnapshot) {
  return Object.keys(snapshot).filter((key) => storageKind(key) === 'cache');
}

function createDiagnostics(summary: StorageSummary) {
  if (typeof window === 'undefined') return { storage: `${summary.count} items / ${formatBytes(summary.bytes)}` };
  return {
    viewport: `${window.innerWidth} x ${window.innerHeight}`,
    screen: `${window.screen.width} x ${window.screen.height}`,
    online: navigator.onLine ? 'online' : 'offline',
    language: navigator.language,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    storage: `${summary.count} items / ${formatBytes(summary.bytes)}`,
    userAgent: navigator.userAgent,
  };
}

/** A bug-report snapshot: browser, viewport, storage size and display settings, no stored values. */
export function createDiagnosticsText(summary: StorageSummary, preferences: UiPreferences) {
  const diagnostics = createDiagnostics(summary);
  return JSON.stringify(
    {
      app: 'mff-data-hub',
      checkedAt: new Date().toISOString(),
      diagnostics,
      preferences,
    },
    null,
    2,
  );
}

export function extractBackupData(raw: string): StorageSnapshot {
  const parsed = JSON.parse(raw) as unknown;
  const data = isRecord(parsed) && isRecord(parsed.data) ? parsed.data : parsed;

  if (!isRecord(data)) {
    throw new Error('Invalid backup shape');
  }

  return Object.fromEntries(
    Object.entries(data)
      .filter((entry): entry is [string, string] => isPersonalStorageKey(entry[0]) && typeof entry[1] === 'string')
      .map(([key, value]) => [key, value]),
  );
}

