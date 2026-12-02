import { accountStorage, accountStorageKeys, getAccountScope, isPersonalStorageKey } from '@/lib/accountStorage';
import { isRecord } from '@/lib/valueGuards';

export type SettingsTab = 'appearance' | 'data' | 'diagnostics';

export type StorageSnapshot = Record<string, string>;

export type StorageSummary = {
  count: number;
  bytes: number;
  updatedAt: string;
};

type StorageRow = {
  key: string;
  label: string;
  bytes: number;
  preview: string;
};

type UiAccent = 'purple' | 'blue' | 'emerald' | 'rose';

type UiDensity = 'comfortable' | 'compact' | 'spacious';

type TextScale = 'normal' | 'large';

export type UiPreferences = {
  accent: UiAccent;
  density: UiDensity;
  textScale: TextScale;
  reduceMotion: boolean;
  stickyHeader: boolean;
  mobileNav: boolean;
};

type AppDiagnostics = {
  viewport: string;
  screen: string;
  online: string;
  language: string;
  timezone: string;
  storage: string;
  userAgent: string;
};

const appStoragePrefix = 'mff-data-hub:';

export const uiPreferenceStorageKey = 'mff-data-hub:ui-preferences:v1';

const legacyChecklistStoragePrefix = 'mff-data-hub:daily-tasks:';

const backupVersion = 1;

export const defaultSummary: StorageSummary = {
  count: 0,
  bytes: 0,
  updatedAt: '-',
};

export const defaultUiPreferences: UiPreferences = {
  accent: 'emerald',
  density: 'comfortable',
  textScale: 'normal',
  reduceMotion: false,
  stickyHeader: true,
  mobileNav: true,
};

export const accentOptions: Array<{ value: UiAccent; label: string; className: string; swatch: string }> = [
  { value: 'purple', label: 'Purple', className: 'border-purple-300 bg-purple-50 text-purple-700', swatch: 'bg-purple-600' },
  { value: 'blue', label: 'Blue', className: 'border-blue-300 bg-blue-50 text-blue-700', swatch: 'bg-blue-600' },
  { value: 'emerald', label: 'Emerald', className: 'border-emerald-300 bg-emerald-50 text-emerald-700', swatch: 'bg-emerald-600' },
  { value: 'rose', label: 'Rose', className: 'border-rose-300 bg-rose-50 text-rose-700', swatch: 'bg-rose-600' },
];

export const densityOptions: Array<{ value: UiDensity; label: string }> = [
  { value: 'comfortable', label: '기본' },
  { value: 'compact', label: '촘촘' },
  { value: 'spacious', label: '넓게' },
];

export const textScaleOptions: Array<{ value: TextScale; label: string }> = [
  { value: 'normal', label: '기본' },
  { value: 'large', label: '크게' },
];

const storageLabels: Record<string, string> = {
  [uiPreferenceStorageKey]: 'UI 설정',
  'mff-data-hub:comic-card-editor:v1': '카드 편집',
  'mff-data-hub:x-sword-editor:v1': 'X-Sword 편집',
  'mff-data-hub:team-up-editor:v1': 'Team-Up 편집',
  'mff-data-hub:ctp-inventory:v1': 'CTP 인벤토리',
  'mff-data-hub:my-character-builds:v1': '나의 캐릭터',
  'mff-data-hub:character-rotations:v1': '캐릭터 로테이션',
  'mff-data-hub:alliance-battle-sheet:v1': 'ABX/ABL 커스텀',
  'mff-data-hub:alliance-score-analysis:v1': '점수 기록',
  'mff-data-hub:user-score-entries:v1': '점수 입력',
  'mff-data-hub:board-posts:v1': '게시판',
  'mff-data-hub:world-boss-stage-teams:v3': '월드보스 3인 세트',
  'mff-data-hub:world-boss-stage-picks:v2': '월드보스 픽 (이전)',
  'mff-data-hub:world-boss-progress:v1': '월드보스 진행',
  'mff-data-hub:world-boss-account-stats:v1': '월드보스 계정 수치',
  'mff-data-hub:season-uniform-ownership:v1': '시즌 유니폼',
  'mff-data-hub:pvp-deck-customizations:v1': 'PVP 덱',
  'mff-data-hub:pvp-restrictions:v1': 'PVP 제한',
  'mff-data-hub:tier-list-editor:v1:pve': 'PVE 티어 편집',
  'mff-data-hub:tier-list-editor:v1:pvp': 'PVP 티어 편집',
  'mff-data-hub:sidebar-account-profile:v1': '계정 프로필',
};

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
    reduceMotion: typeof value.reduceMotion === 'boolean' ? value.reduceMotion : defaultUiPreferences.reduceMotion,
    stickyHeader: typeof value.stickyHeader === 'boolean' ? value.stickyHeader : defaultUiPreferences.stickyHeader,
    mobileNav: typeof value.mobileNav === 'boolean' ? value.mobileNav : defaultUiPreferences.mobileNav,
  };
}

export function readUiPreferences(): UiPreferences {
  if (typeof window === 'undefined') return defaultUiPreferences;

  try {
    return normalizeUiPreferences(JSON.parse(accountStorage.getItem(uiPreferenceStorageKey) ?? '{}'));
  } catch {
    return defaultUiPreferences;
  }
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

export function storageDisplayName(key: string) {
  if (storageLabels[key]) return storageLabels[key];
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

export function createDiagnostics(summary: StorageSummary): AppDiagnostics {
  if (typeof window === 'undefined') {
    return {
      viewport: '-',
      screen: '-',
      online: '-',
      language: '-',
      timezone: '-',
      storage: `${summary.count} items / ${formatBytes(summary.bytes)}`,
      userAgent: '-',
    };
  }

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

