'use client';

import { isLocalAdmin } from '@/lib/localAdmin';

import { accountStorage, subscribeAccountData } from '@/lib/accountStorage';
import { type AccountProfile as SidebarAccountProfile, accountProfileStorageKey as sidebarAccountStorageKey, defaultAccountProfile as defaultSidebarAccountProfile, normalizeAccountProfile, readAccountProfile } from "@/lib/accountProfile"; const readStoredAccountProfile = () => toAccountDraft(readAccountProfile());


import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  Award, BookOpen, Calculator, ChartColumnIncreasing, ChartNoAxesCombined, Check,
  ChevronDown, ClipboardList, ContactRound, Crown, Gem,
  Home, Layers3, MessageSquare, PanelTop, RefreshCw, Settings2, ShieldCheck, Shirt,
  SquareChartGantt, SquareUserRound, Star, Swords, Target, Trophy, UserRound,
  UsersRound, X, type LucideIcon,
} from 'lucide-react';
import { ensureAppProfile } from '@/lib/auth';
import type { Section } from '@/lib/navigation';
import { supabase } from '@/lib/supabase';
import { openOverlayFocus } from '@/lib/useModalDialog';
import styles from './Sidebar.module.css';

type NavigationItem = { label: string; section: Section; icon: LucideIcon };

const characterInfoItems: NavigationItem[] = [
  { label: '카드', section: 'accountCards', icon: Layers3 },
  { label: 'X-소드', section: 'accountXSwords', icon: Swords },
  { label: '팀업', section: 'accountTeamUps', icon: ContactRound },
  { label: 'CTP', section: 'ctpInventory', icon: ShieldCheck },
  { label: 'Artifact', section: 'artifactInventory', icon: Gem },
  { label: 'Emblem', section: 'emblemInventory', icon: Award },
];
const pveItems: NavigationItem[] = [
  { label: 'World Boss', section: 'worldBoss', icon: Crown },
  { label: 'ABX & ABL', section: 'allianceBattle', icon: SquareChartGantt },
];
const pvpItems: NavigationItem[] = [
  { label: 'Team Battle Arena', section: 'teamBattleArena', icon: Target },
  { label: '아더월드', section: 'otherworld', icon: PanelTop },
  { label: '타임라인', section: 'timeline', icon: ClipboardList },
];
type SidebarAccountDraft = {
  agentName: string;
  agentLevel: string;
  vip: string;
};
type SidebarProps = {
  section: Section;
  setSection: (section: Section) => void;
  mobileOpen?: boolean;
  onMobileClose?: () => void;
};
type SidebarPanelProps = {
  section: Section;
  selectSection: (section: Section) => void;
  showCloseButton?: boolean;
  onMobileClose?: () => void;
};

function toAccountDraft(value: SidebarAccountProfile): SidebarAccountDraft {
  return {
    agentName: value.agentName,
    agentLevel: String(value.agentLevel),
    vip: String(value.vip),
  };
}

function NavItem({ icon: Icon, label, active, onClick, badge, nested }: {
  icon: LucideIcon;
  label: string;
  active?: boolean;
  badge?: string;
  nested?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`${styles.navItem} ${nested ? styles.nestedItem : ''} ${active ? styles.active : ''}`}
    >
      <Icon className={styles.navIcon} aria-hidden="true" strokeWidth={1.9} />
      <span className={styles.navLabel}>{label}</span>
      {badge ? <span className={styles.badge}>{badge}</span> : null}
    </button>
  );
}

function NavigationGroup({ label, icon: Icon, expanded, onToggle, items, section, selectSection, bordered }: {
  label: string;
  icon: LucideIcon;
  expanded: boolean;
  onToggle: () => void;
  items: NavigationItem[];
  section: Section;
  selectSection: (section: Section) => void;
  bordered?: boolean;
}) {
  const groupId = useId();
  return (
    <div className={`${styles.navigationGroup} ${bordered ? styles.borderedGroup : ''}`}>
      <button
        type="button"
        className={styles.groupToggle}
        onClick={onToggle}
        aria-expanded={expanded}
        aria-controls={groupId}
      >
        <Icon className={styles.navIcon} aria-hidden="true" strokeWidth={2} />
        <span>{label}</span>
        <ChevronDown className={`${styles.chevron} ${expanded ? styles.expandedChevron : ''}`} aria-hidden="true" />
      </button>
      {expanded ? (
        <div id={groupId} className={`${styles.groupItems} ${bordered ? styles.ruledGroupItems : ''}`}>
          {items.map((item) => (
            <NavItem
              key={item.section}
              icon={item.icon}
              label={item.label}
              active={section === item.section}
              onClick={() => selectSection(item.section)}
              nested
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function SidebarPanel({ section, selectSection, showCloseButton, onMobileClose }: SidebarPanelProps) {
  const [profile, setProfile] = useState<SidebarAccountDraft>(toAccountDraft(defaultSidebarAccountProfile));
  const [saveState, setSaveState] = useState<'idle' | 'saved'>('idle');
  const [profileExpanded, setProfileExpanded] = useState(false);
  const [charInfoExpanded, setCharInfoExpanded] = useState(true);
  const [pveExpanded, setPveExpanded] = useState(true);
  const [pvpExpanded, setPvpExpanded] = useState(true);
  const [adminNavVisible, setAdminNavVisible] = useState(false);
  const [localStudioVisible, setLocalStudioVisible] = useState(false);
  const profileId = useId();
  const profileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setLocalStudioVisible(typeof window !== 'undefined' && ['127.0.0.1', 'localhost'].includes(window.location.hostname));
  }, []);

  useEffect(() => {
    setProfile(readStoredAccountProfile());
    const refreshProfile = (event: Event) => {
      const detail = (event as CustomEvent<SidebarAccountProfile>).detail;
      setProfile(detail ? toAccountDraft(normalizeAccountProfile(detail)) : readStoredAccountProfile());
    };
    const openProfile = () => setProfileExpanded(true);
    window.addEventListener('mff-account-profile-updated', refreshProfile);
    window.addEventListener('mff-open-account-profile', openProfile);
    const stopData = subscribeAccountData([sidebarAccountStorageKey], () => setProfile(readStoredAccountProfile()));
    return () => {
      stopData();
      window.removeEventListener('mff-account-profile-updated', refreshProfile);
      window.removeEventListener('mff-open-account-profile', openProfile);
    };
  }, []);

  useEffect(() => {
    if (profileExpanded && profileInput.current?.getClientRects().length) {
      profileInput.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      profileInput.current.focus({ preventScroll: true });
    }
  }, [profileExpanded]);

  useEffect(() => {
    if (isLocalAdmin()) {
      setAdminNavVisible(true);
      return undefined;
    }
    if (!supabase) {
      setAdminNavVisible(false);
      return undefined;
    }

    const authClient = supabase;
    let active = true;

    const refreshAdminAccess = async () => {
      const { data } = await authClient.auth.getSession();
      if (!active) return;
      if (!data.session?.user) {
        setAdminNavVisible(false);
        return;
      }

      try {
        const appProfile = await ensureAppProfile(data.session.user);
        if (active) setAdminNavVisible(appProfile.role === 'admin');
      } catch {
        if (active) setAdminNavVisible(false);
      }
    };

    void refreshAdminAccess();
    const { data: listener } = authClient.auth.onAuthStateChange(() => {
      setTimeout(() => { if (active) void refreshAdminAccess(); }, 0);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const saveProfile = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalized = normalizeAccountProfile({
      agentName: profile.agentName,
      agentLevel: Number(profile.agentLevel),
      vip: Number(profile.vip),
    });
    setProfile(toAccountDraft(normalized));
    try {
      accountStorage.setItem(sidebarAccountStorageKey, JSON.stringify(normalized));
    } catch {
      // The visible draft still updates if browser storage is unavailable.
    }
    window.dispatchEvent(new CustomEvent('mff-account-profile-updated', { detail: normalized }));
    setSaveState('saved');
  };

  return (
    <>
      <div className={styles.brand}>
        <div>
          <p className={styles.wordmark}>MFF DATA HUB</p>
          <p className={styles.brandCaption}>Marvel Future Fight</p>
        </div>
        {showCloseButton ? (
          <button type="button" aria-label="좌측 메뉴 닫기" onClick={onMobileClose} className={styles.closeButton}>
            <X size={20} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <nav className={styles.navigation} aria-label="주 메뉴">
        <NavItem icon={Home} label="대시보드" onClick={() => selectSection('accountCards')} />
        <NavigationGroup
          label="캐릭터 정보"
          icon={UserRound}
          expanded={charInfoExpanded}
          onToggle={() => setCharInfoExpanded((previous) => !previous)}
          items={characterInfoItems}
          section={section}
          selectSection={selectSection}
        />
        <NavigationGroup
          label="PVE"
          icon={Star}
          expanded={pveExpanded}
          onToggle={() => setPveExpanded((previous) => !previous)}
          items={pveItems}
          section={section}
          selectSection={selectSection}
          bordered
        />
        <NavigationGroup
          label="PVP"
          icon={Trophy}
          expanded={pvpExpanded}
          onToggle={() => setPvpExpanded((previous) => !previous)}
          items={pvpItems}
          section={section}
          selectSection={selectSection}
          bordered
        />
        <div className={styles.standaloneItems}>
          <NavItem icon={ChartColumnIncreasing} label="티어리스트" active={section === 'tierList'} onClick={() => selectSection('tierList')} />
          <NavItem icon={Shirt} label="시즌 유니폼" active={section === 'seasonUniforms'} onClick={() => selectSection('seasonUniforms')} />
          <NavItem icon={ChartNoAxesCombined} label="통계 / 분석" active={section === 'analysis'} onClick={() => selectSection('analysis')} />
          <NavItem icon={ClipboardList} label="내 기록" active={section === 'record'} onClick={() => selectSection('record')} />
          <NavItem icon={SquareChartGantt} label="사용자 랭킹" active={section === 'userScores'} onClick={() => selectSection('userScores')} />
          <NavItem icon={MessageSquare} label="게시판" active={section === 'board'} onClick={() => selectSection('board')} />
          {adminNavVisible ? <NavItem icon={ShieldCheck} label="관리자 콘솔" active={section === 'admin'} onClick={() => selectSection('admin')} badge="ADMIN" /> : null}
          <NavItem icon={BookOpen} label="캐릭터 가이드" active={section === 'guide'} onClick={() => selectSection('guide')} />
          <NavItem icon={SquareUserRound} label="캐릭터 DB" active={section === 'db'} onClick={() => selectSection('db')} />
          <NavItem icon={UsersRound} label="나의 캐릭터" active={section === 'myCharacters'} onClick={() => selectSection('myCharacters')} />
          <NavItem icon={Calculator} label="계산기" active={section === 'calculator'} onClick={() => selectSection('calculator')} />
          {(adminNavVisible || localStudioVisible) && (
            <Link href="/sync" prefetch={false} onNavigate={(event) => { if (isLocalAdmin()) { event.preventDefault(); window.location.assign('/sync'); } }} className={styles.navItem}>
              <RefreshCw className={styles.navIcon} aria-hidden="true" strokeWidth={1.9} />
              <span className={styles.navLabel}>에셋·동기화 스튜디오</span>
            </Link>
          )}
        </div>
      </nav>

      <section className={styles.accountEditor}>
        <button type="button" className={styles.profileToggle} onClick={() => setProfileExpanded((previous) => !previous)} aria-expanded={profileExpanded} aria-controls={profileId}>
          <Settings2 size={16} aria-hidden="true" />
          <span>계정 정보 편집</span>
          <ChevronDown size={14} className={profileExpanded ? styles.expandedChevron : ''} aria-hidden="true" />
        </button>
        {profileExpanded ? (
          <form id={profileId} className={styles.profileForm} onSubmit={saveProfile}>
            <label>
              <span>에이전트명</span>
              <input
                ref={profileInput}
                value={profile.agentName}
                onChange={(event) => {
                  setProfile((previous) => ({ ...previous, agentName: event.target.value }));
                  setSaveState('idle');
                }}
                aria-label="계정 이름"
                maxLength={60}
              />
            </label>
            <div className={styles.profileNumbers}>
              <label>
                <span>Agent Lv.</span>
                <input type="number" min={1} max={999} value={profile.agentLevel} onChange={(event) => {
                  setProfile((previous) => ({ ...previous, agentLevel: event.target.value }));
                  setSaveState('idle');
                }} aria-label="Agent 레벨" />
              </label>
              <label>
                <span>VIP</span>
                <input type="number" min={0} max={30} value={profile.vip} onChange={(event) => {
                  setProfile((previous) => ({ ...previous, vip: event.target.value }));
                  setSaveState('idle');
                }} aria-label="VIP 레벨" />
              </label>
            </div>
            <button type="submit" className={styles.saveProfile} aria-label="계정 정보 저장">
              <Check size={14} aria-hidden="true" />
              <span>{saveState === 'saved' ? '저장됨' : '저장'}</span>
            </button>
            <span role="status" className={styles.saveStatus}>{saveState === 'saved' ? '계정 정보 저장 완료' : ''}</span>
          </form>
        ) : null}
      </section>
    </>
  );
}

export function Sidebar({ section, setSection, mobileOpen = false, onMobileClose }: SidebarProps) {
  const drawerRef = useRef<HTMLElement>(null);
  const selectSection = (nextSection: Section) => {
    setSection(nextSection);
    onMobileClose?.();
  };

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const desktopViewport = window.matchMedia('(min-width: 1280px)');
    if (desktopViewport.matches) {
      onMobileClose?.();
      return undefined;
    }
    const drawer = drawerRef.current;
    if (!drawer) return undefined;
    let released = false;
    const releaseFocus = openOverlayFocus(drawer, { initialFocus: 'button', onEscape: () => onMobileClose?.() });
    const releaseDrawer = () => {
      if (released) return;
      released = true;
      releaseFocus();
    };
    const closeAtDesktop = (event: MediaQueryListEvent) => {
      if (!event.matches) return;
      // Release immediately, even before the parent processes the close state.
      releaseDrawer();
      onMobileClose?.();
    };
    desktopViewport.addEventListener('change', closeAtDesktop);
    return () => {
      releaseDrawer();
      desktopViewport.removeEventListener('change', closeAtDesktop);
    };
  }, [mobileOpen, onMobileClose]);

  return (
    <>
      <aside className={styles.desktopSidebar}>
        <SidebarPanel section={section} selectSection={selectSection} />
      </aside>
      {mobileOpen ? (
        <div className="fixed inset-0 z-[90] xl:hidden" role="dialog" aria-modal="true" aria-label="전체 메뉴">
          <button type="button" aria-label="배경을 눌러 좌측 메뉴 닫기" onClick={onMobileClose} className={styles.drawerBackdrop} tabIndex={-1} />
          <aside ref={drawerRef} className={styles.mobileSidebar}>
            <SidebarPanel section={section} selectSection={selectSection} showCloseButton onMobileClose={onMobileClose} />
          </aside>
        </div>
      ) : null}
    </>
  );
}
