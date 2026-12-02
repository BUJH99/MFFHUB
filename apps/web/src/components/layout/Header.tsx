'use client';

import { accountStorage, subscribeAccountData } from '@/lib/accountStorage';
import { notifyPersonalDataHydrated } from '@/lib/personalization';
import { PersonalSyncIndicator, PersonalSyncPanel } from '@/components/PersonalSyncPanel';

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronRight,
  Clipboard,
  Crown,
  Database,
  Download,
  Eraser,
  FileJson,
  Gauge,
  Laptop,
  Menu,
  Palette,
  RefreshCw,
  Search,
  Settings,
  Smartphone,
  Trash2,
  Upload,
  UserRound,
  X,
} from 'lucide-react';
import { AuthButton } from '@/components/AuthButton';
import type { Section } from '@/lib/navigation';
import styles from './Header.module.css';
import { titles, topNavigation, searchableSections, searchAliases, sectionGroup } from '@/lib/navigationMeta';
import {
  type AccountProfile,
  accountProfileStorageKey,
  defaultAccountProfile,
  normalizeAccountProfile,
  readAccountProfile,
} from '@/lib/accountProfile';
import {
  type SettingsTab,
  type StorageSnapshot,
  type StorageSummary,
  type UiPreferences,
  uiPreferenceStorageKey,
  defaultSummary,
  defaultUiPreferences,
  accentOptions,
  densityOptions,
  textScaleOptions,
  formatBytes,
  collectAppStorage,
  readUiPreferences,
  writeUiPreferences,
  applyUiPreferences,
  storageDisplayName,
  createStorageRows,
  summarizeStorage,
  createBackupJson,
  createDiagnostics,
  createDiagnosticsText,
  extractBackupData,
} from '@/lib/appSettings';

type HeaderPanel = 'settings' | 'search' | null;

function IconButton({
  label,
  active,
  children,
  onClick,
}: {
  label: string;
  active?: boolean;
  children: ReactNode;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      aria-pressed={active}
      className={`${styles.iconButton} ${active ? styles.iconButtonActive : ''}`}
    >
      {children}
    </button>
  );
}

function SettingsTabButton({
  active,
  children,
  icon,
  onClick,
}: {
  active: boolean;
  children: ReactNode;
  icon: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      data-active={active}
      className={styles.settingsTab}
    >
      {icon}
      <span className="truncate">{children}</span>
      {active ? <Check size={13} aria-hidden="true" /> : null}
    </button>
  );
}

function ToggleRow({ checked, label, onChange }: { checked: boolean; label: string; onChange: (checked: boolean) => void }) {
  return (
    <label className={styles.toggleRow}>
      <span>{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.currentTarget.checked)}
        className={styles.toggleInput}
      />
    </label>
  );
}

function ModalShell({ title, subtitle, onClose, children }: { title: string; subtitle: string; onClose: () => void; children: ReactNode }) {
  const titleId = useId();
  const panelRef = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusable = () => Array.from(panelRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex="0"]') ?? []);
    const initialFocus = panelRef.current?.querySelector<HTMLElement>('[data-autofocus]') ?? focusable()[0];
    initialFocus?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
      }
      if (event.key !== 'Tab') return;
      const elements = focusable();
      const first = elements[0];
      const last = elements.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      previouslyFocused?.focus();
    };
  }, []);

  if (typeof document === 'undefined') return null;

  return createPortal((
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <button type="button" aria-label="배경을 눌러 패널 닫기" onClick={onClose} className={styles.backdrop} tabIndex={-1} />
      <section ref={panelRef} className={styles.panel}>
        <div className={styles.panelHeading}>
          <div>
            <p className={styles.panelEyebrow}>{subtitle}</p>
            <h3 id={titleId} className={styles.panelTitle}>{title}</h3>
          </div>
          <button type="button" aria-label="패널 닫기" onClick={onClose} className={styles.panelClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className={styles.panelBody}>{children}</div>
      </section>
    </div>
  ), document.body);
}

function SettingsPanel({
  activeTab,
  onClose,
  onTabChange,
  onUpdatePreferences,
  preferences,
}: {
  activeTab: SettingsTab;
  onClose: () => void;
  onTabChange: (tab: SettingsTab) => void;
  onUpdatePreferences: (preferences: UiPreferences) => void;
  preferences: UiPreferences;
}) {
  const [summary, setSummary] = useState<StorageSummary>(defaultSummary);
  const [storageSnapshot, setStorageSnapshot] = useState<StorageSnapshot>({});
  const [storageFilter, setStorageFilter] = useState('');
  const [importText, setImportText] = useState('');
  const [status, setStatus] = useState('준비됨');
  const storageRows = useMemo(() => createStorageRows(storageSnapshot, storageFilter), [storageFilter, storageSnapshot]);
  const diagnostics = useMemo(() => createDiagnostics(summary), [summary]);

  const refreshStorage = () => {
    setStorageSnapshot(collectAppStorage());
    setSummary(summarizeStorage());
  };

  useEffect(() => {
    refreshStorage();
  }, []);

  const updatePreferences = (next: UiPreferences, message: string) => {
    onUpdatePreferences(next);
    setStatus(message);
    window.setTimeout(refreshStorage, 0);
  };

  const downloadBackup = () => {
    const json = createBackupJson();
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `mff-data-hub-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setStatus('백업 파일 생성됨');
    refreshStorage();
  };

  const copyBackup = async () => {
    try {
      await navigator.clipboard.writeText(createBackupJson());
      setStatus('클립보드에 복사됨');
    } catch {
      setStatus('클립보드 복사 실패');
    }
  };

  const importBackup = () => {
    try {
      const data = extractBackupData(importText);
      Object.entries(data).forEach(([key, value]) => {
        accountStorage.setItem(key, value);
      });
      notifyPersonalDataHydrated(Object.keys(data));
      if (uiPreferenceStorageKey in data) onUpdatePreferences(readUiPreferences());
      setImportText('');
      setStatus(`${Object.keys(data).length}개 항목 가져옴`);
      refreshStorage();
    } catch {
      setStatus('가져오기 실패');
    }
  };

  const clearAppData = () => {
    if (!window.confirm('현재 계정의 MFF Data Hub 저장 데이터를 초기화할까요? 다른 계정과 게스트 원본은 유지됩니다.')) return;
    const keys = Object.keys(collectAppStorage());
    keys.forEach((key) => accountStorage.removeItem(key));
    notifyPersonalDataHydrated(keys);
    onUpdatePreferences(defaultUiPreferences);
    setStatus('앱 저장 데이터 초기화됨');
    refreshStorage();
  };

  const deleteStorageItem = (key: string) => {
    if (!window.confirm(`${storageDisplayName(key)} 데이터를 삭제할까요?`)) return;
    accountStorage.removeItem(key);
    notifyPersonalDataHydrated([key]);
    if (key === uiPreferenceStorageKey) onUpdatePreferences(defaultUiPreferences);
    setStatus(`${storageDisplayName(key)} 삭제됨`);
    refreshStorage();
  };

  const copyStorageItem = async (key: string) => {
    try {
      await navigator.clipboard.writeText(JSON.stringify({ [key]: storageSnapshot[key] ?? '' }, null, 2));
      setStatus(`${storageDisplayName(key)} 복사됨`);
    } catch {
      setStatus('항목 복사 실패');
    }
  };

  const copyDiagnostics = async () => {
    try {
      await navigator.clipboard.writeText(createDiagnosticsText(summary, preferences));
      setStatus('진단 정보 복사됨');
    } catch {
      setStatus('진단 정보 복사 실패');
    }
  };

  return (
    <ModalShell title="설정 / 데이터 관리" subtitle="Settings" onClose={onClose}>
      <div className="grid grid-cols-3 gap-2">
        <SettingsTabButton active={activeTab === 'appearance'} icon={<Palette size={16} />} onClick={() => onTabChange('appearance')}>
          화면
        </SettingsTabButton>
        <SettingsTabButton active={activeTab === 'data'} icon={<Database size={16} />} onClick={() => onTabChange('data')}>
          데이터
        </SettingsTabButton>
        <SettingsTabButton active={activeTab === 'diagnostics'} icon={<Gauge size={16} />} onClick={() => onTabChange('diagnostics')}>
          진단
        </SettingsTabButton>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:mt-4">
          <p className="text-xs font-bold text-slate-500">저장 항목</p>
          <p className="mt-1 text-2xl font-black text-slate-950">{summary.count}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 sm:mt-4">
          <p className="text-xs font-bold text-slate-500">용량</p>
          <p className="mt-1 text-2xl font-black text-slate-950">{formatBytes(summary.bytes)}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 sm:mt-4">
          <p className="text-xs font-bold text-slate-500">확인</p>
          <p className="mt-2 text-sm font-black text-slate-950">{summary.updatedAt}</p>
        </div>
      </div>

      {activeTab === 'appearance' ? (
        <div className="mt-4 space-y-4">
          <div className="rounded-xl border border-slate-200 p-3">
            <p className="text-xs font-black text-slate-500">강조색</p>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {accentOptions.map((option) => (
                <button
                  type="button"
                  key={option.value}
                  onClick={() => updatePreferences({ ...preferences, accent: option.value }, `${option.label} 적용됨`)}
                  aria-pressed={preferences.accent === option.value}
                  className={`flex items-center justify-center gap-2 rounded-xl border px-2 py-2 text-xs font-black ${preferences.accent === option.value ? option.className : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}
                >
                  <span className={`h-3 w-3 rounded-full ${option.swatch}`} />
                  {option.label}
                  {preferences.accent === option.value ? <Check size={12} aria-hidden="true" /> : null}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-xs font-black text-slate-500">간격</p>
              <div className={`mt-2 grid grid-cols-3 ${styles.choiceGroup}`}>
                {densityOptions.map((option) => (
                  <button
                    type="button"
                    key={option.value}
                    onClick={() => updatePreferences({ ...preferences, density: option.value }, `${option.label} 간격 적용됨`)}
                    aria-pressed={preferences.density === option.value}
                    data-active={preferences.density === option.value}
                    className={styles.choiceButton}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-xs font-black text-slate-500">글자</p>
              <div className={`mt-2 grid grid-cols-2 ${styles.choiceGroup}`}>
                {textScaleOptions.map((option) => (
                  <button
                    type="button"
                    key={option.value}
                    onClick={() => updatePreferences({ ...preferences, textScale: option.value }, `${option.label} 글자 적용됨`)}
                    aria-pressed={preferences.textScale === option.value}
                    data-active={preferences.textScale === option.value}
                    className={styles.choiceButton}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <ToggleRow checked={preferences.reduceMotion} label="모션 줄이기" onChange={(reduceMotion) => updatePreferences({ ...preferences, reduceMotion }, reduceMotion ? '모션 줄이기 켜짐' : '모션 줄이기 꺼짐')} />
            <ToggleRow checked={preferences.stickyHeader} label="모바일 상단 고정" onChange={(stickyHeader) => updatePreferences({ ...preferences, stickyHeader }, stickyHeader ? '상단 고정 켜짐' : '상단 고정 꺼짐')} />
            <ToggleRow checked={preferences.mobileNav} label="모바일 하단 메뉴" onChange={(mobileNav) => updatePreferences({ ...preferences, mobileNav }, mobileNav ? '하단 메뉴 켜짐' : '하단 메뉴 꺼짐')} />
            <button type="button" onClick={() => updatePreferences(defaultUiPreferences, '화면 설정 초기화됨')} className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-3 text-sm font-black text-slate-700 hover:bg-slate-50">
              <Eraser size={18} /> 화면 초기화
            </button>
          </div>
        </div>
      ) : null}

      {activeTab === 'data' ? (
        <div className="mt-4 space-y-4">
          <PersonalSyncPanel />
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={downloadBackup} className={styles.primaryButton}>
              <Download size={18} /> 내보내기
            </button>
            <button type="button" onClick={copyBackup} className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-3 text-sm font-black text-slate-700 hover:bg-slate-50">
              <Clipboard size={18} /> 복사
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 p-3">
            <label className="text-xs font-black text-slate-500" htmlFor="header-backup-json">백업 JSON</label>
            <textarea
              id="header-backup-json"
              value={importText}
              onChange={(event) => setImportText(event.currentTarget.value)}
              placeholder="백업 JSON"
              className={`mt-2 h-28 resize-none ${styles.formField}`}
            />
            <button
              type="button"
              onClick={importBackup}
              disabled={!importText.trim()}
              className={`mt-2 w-full ${styles.primaryButton}`}
            >
              <Upload size={18} /> 가져오기
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 p-3">
            <label className="flex items-center gap-2 text-xs font-black text-slate-500" htmlFor="storage-filter">
              <Search size={14} /> 저장 항목
            </label>
            <input
              id="storage-filter"
              value={storageFilter}
              onChange={(event) => setStorageFilter(event.currentTarget.value)}
              placeholder="검색"
              className={`mt-2 ${styles.formField}`}
            />
            <div className="mt-3 max-h-56 space-y-2 overflow-auto pr-1">
              {storageRows.length ? storageRows.map((row) => (
                <div key={row.key} className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-black text-slate-950">{row.label}</p>
                      <p className="truncate text-[0.6875rem] font-bold text-slate-500">{row.key}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-white px-2 py-1 text-[0.6875rem] font-black text-slate-500 ring-1 ring-slate-200">{formatBytes(row.bytes)}</span>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => copyStorageItem(row.key)} className="flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs font-black text-slate-600 hover:bg-slate-50">
                      <Clipboard size={14} /> 복사
                    </button>
                    <button type="button" onClick={() => deleteStorageItem(row.key)} className="flex items-center justify-center gap-1 rounded-lg border border-red-100 bg-white px-2 py-2 text-xs font-black text-red-600 hover:bg-red-50">
                      <Trash2 size={14} /> 삭제
                    </button>
                  </div>
                </div>
              )) : (
                <p className="rounded-xl bg-slate-50 px-3 py-4 text-center text-sm font-bold text-slate-500">저장 항목 없음</p>
              )}
            </div>
          </div>

          <div className="flex justify-end">
            <button type="button" onClick={clearAppData} className="flex items-center justify-center gap-2 rounded-xl border border-red-200 px-3 py-3 text-sm font-black text-red-600 hover:bg-red-50">
              <Trash2 size={18} /> 전체 초기화
            </button>
          </div>
        </div>
      ) : null}

      {activeTab === 'diagnostics' ? (
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="flex items-center gap-2 text-xs font-black text-slate-500"><Smartphone size={14} /> 뷰포트</p>
              <p className="mt-1 text-lg font-black text-slate-950">{diagnostics.viewport}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="flex items-center gap-2 text-xs font-black text-slate-500"><Laptop size={14} /> 화면</p>
              <p className="mt-1 text-lg font-black text-slate-950">{diagnostics.screen}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs font-black text-slate-500">연결</p>
              <p className="mt-1 text-lg font-black text-slate-950">{diagnostics.online}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs font-black text-slate-500">언어</p>
              <p className="mt-1 text-lg font-black text-slate-950">{diagnostics.language}</p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 p-3">
            <div className="grid grid-cols-1 gap-2 text-sm font-bold text-slate-600 sm:grid-cols-2">
              <p><span className="font-black text-slate-950">시간대</span> {diagnostics.timezone}</p>
              <p><span className="font-black text-slate-950">저장소</span> {diagnostics.storage}</p>
            </div>
            <p className="mt-3 break-words rounded-xl bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500">{diagnostics.userAgent}</p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={copyDiagnostics} className={styles.primaryButton}>
              <FileJson size={18} /> 진단 복사
            </button>
            <button type="button" onClick={() => window.location.reload()} className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-3 text-sm font-black text-slate-700 hover:bg-slate-50">
              <RefreshCw size={18} /> 새로고침
            </button>
          </div>
        </div>
      ) : null}

      <p className={styles.panelStatus} role="status">{status}</p>
    </ModalShell>
  );
}

function SearchPanel({ onSelect, onClose }: { onSelect?: (section: Section) => void; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const normalizedQuery = query.trim().toLocaleLowerCase('ko-KR');
  const results = searchableSections.filter(([key, label]) => `${label} ${sectionGroup(key)} ${key} ${searchAliases[key] ?? ''}`.toLocaleLowerCase('ko-KR').includes(normalizedQuery));

  return (
    <ModalShell title="빠른 이동" subtitle="메뉴 검색" onClose={onClose}>
      <label className={styles.searchField}>
        <Search size={19} aria-hidden="true" />
        <input data-autofocus aria-label="메뉴 검색" placeholder="카드, 월드보스, 나의 캐릭터…" value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      <div className={styles.searchResults}>
        {results.length ? results.map(([target, label]) => (
          <button key={target} type="button" onClick={() => { onSelect?.(target); onClose(); }} className={styles.searchResult}>
            <span><strong>{label}</strong><small>{sectionGroup(target)}</small></span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        )) : <p className={styles.searchEmpty}>일치하는 메뉴가 없습니다. 다른 이름으로 검색해 주세요.</p>}
      </div>
    </ModalShell>
  );
}

export function Header({ section, onSelect, onOpenMobileMenu }: { section: Section; onSelect?: (section: Section) => void; onOpenMobileMenu?: () => void }) {
  const [openPanel, setOpenPanel] = useState<HeaderPanel>(null);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('appearance');
  const [uiPreferences, setUiPreferences] = useState<UiPreferences>(defaultUiPreferences);
  const [profile, setProfile] = useState<AccountProfile>(defaultAccountProfile);

  useEffect(() => {
    const refresh = () => {
      const storedPreferences = readUiPreferences();
      setUiPreferences(storedPreferences);
      applyUiPreferences(storedPreferences);
    };
    refresh();
    return subscribeAccountData([uiPreferenceStorageKey], refresh);
  }, []);

  useEffect(() => {
    const refreshProfile = (event: Event) => {
      setProfile(event instanceof CustomEvent && event.detail ? normalizeAccountProfile(event.detail) : readAccountProfile());
    };
    setProfile(readAccountProfile());
    window.addEventListener('mff-account-profile-updated', refreshProfile);
    const stopData = subscribeAccountData([accountProfileStorageKey], () => setProfile(readAccountProfile()));
    return () => {
      window.removeEventListener('mff-account-profile-updated', refreshProfile);
      stopData();
    };
  }, []);

  const updateUiPreferences = (preferences: UiPreferences) => {
    writeUiPreferences(preferences);
    applyUiPreferences(preferences);
    setUiPreferences(preferences);
  };

  const openSettings = (tab: SettingsTab) => {
    setSettingsTab(tab);
    setOpenPanel('settings');
  };

  return (
    <header className={styles.header}>
      <div className={styles.topRow}>
        <div className={styles.pageIdentity}>
          <button type="button" aria-label="좌측 메뉴 열기" onClick={onOpenMobileMenu} className={`${styles.iconButton} ${styles.menuButton}`}>
            <Menu size={22} aria-hidden="true" />
          </button>
          <div className={styles.breadcrumb} aria-label="현재 위치">
            <span className={styles.breadcrumbGroup}>{sectionGroup(section)}</span>
            <ChevronRight size={15} className={styles.breadcrumbDivider} aria-hidden="true" />
            <strong>{titles[section]}</strong>
          </div>
        </div>
        <div className={styles.actions}>
          <div className={styles.accountProfile}>
            <button type="button" className={styles.profileButton} aria-label="계정 정보 편집" onClick={() => window.dispatchEvent(new Event('mff-open-account-profile'))}>
              <UserRound size={19} aria-hidden="true" /><span>{profile.agentName}</span>
            </button>
            <span className={styles.agentLevel}>Agent Lv. {profile.agentLevel}</span>
            <span className={styles.vip}><Crown size={21} aria-hidden="true" /> VIP {profile.vip}</span>
          </div>
          <div className={styles.auth}><AuthButton /></div>
          <PersonalSyncIndicator onOpen={() => openSettings('data')} />
          <IconButton label="메뉴 검색" active={openPanel === 'search'} onClick={() => setOpenPanel('search')}>
            <Search size={22} aria-hidden="true" />
          </IconButton>
          <IconButton label="설정 / 데이터 관리" active={openPanel === 'settings'} onClick={() => openSettings('appearance')}>
            <Settings size={22} aria-hidden="true" />
          </IconButton>
        </div>
      </div>
      <nav className={styles.navigation} aria-label="주요 섹션">
        {topNavigation.map((item) => {
          const active = item.section === section || Boolean(item.sections?.includes(section));
          return (
            <button type="button" key={item.section} className={`${styles.navItem} ${active ? styles.navItemActive : ''}`} aria-current={active ? 'page' : undefined} onClick={() => onSelect?.(item.section)}>
              {item.label}
            </button>
          );
        })}
      </nav>
      {openPanel === 'settings' ? (
        <SettingsPanel
          activeTab={settingsTab}
          onClose={() => setOpenPanel(null)}
          onTabChange={setSettingsTab}
          onUpdatePreferences={updateUiPreferences}
          preferences={uiPreferences}
        />
      ) : null}
      {openPanel === 'search' ? <SearchPanel onSelect={onSelect} onClose={() => setOpenPanel(null)} /> : null}
    </header>
  );
}
