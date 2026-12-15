'use client';

import { isLocalAdmin } from '@/lib/localAdmin';
import { subscribeAccountData } from '@/lib/accountStorage';
import { PersonalSyncIndicator } from '@/components/PersonalSyncPanel';
import { useEffect, useState, type ReactNode } from 'react';
import { ChevronRight, Crown, Menu, Search, Settings, UserRound } from 'lucide-react';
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
  type UiPreferences,
  uiPreferenceStorageKey,
  defaultUiPreferences,
  readUiPreferences,
  writeUiPreferences,
  applyUiPreferences,
} from '@/lib/appSettings';
import { ModalShell } from './ModalShell';
import { SettingsPanel } from './SettingsPanel';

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
        )) : <p className={styles.searchEmpty}>일치하는 메뉴 없음 · 다른 이름으로 검색 필요</p>}
      </div>
    </ModalShell>
  );
}

export function Header({ section, onSelect, onOpenMobileMenu }: { section: Section; onSelect?: (section: Section) => void; onOpenMobileMenu?: () => void }) {
  const localAdmin = isLocalAdmin();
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
    <header className={styles.header} data-site-header>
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
          {localAdmin ? <div className="flex items-center gap-2 text-sm"><span className="font-semibold text-emerald-800">로컬 관리자</span><button type="button" onClick={() => window.location.assign('/')} className="rounded border border-slate-200 px-2 py-1 text-slate-700">나가기</button></div> : <>
            <div className={styles.auth}><AuthButton /></div>
            <PersonalSyncIndicator onOpen={() => openSettings('data')} />
          </>}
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
