'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import { DashboardSection } from '@/components/sections/DashboardSection';
import { Header } from '@/components/layout/Header';
import { MobileNav } from '@/components/MobileNav';
import { PanelSkeleton } from '@/components/layout/PanelSkeleton';
import { Sidebar } from '@/components/Sidebar';
import { characters } from '@/lib/data';
import { getKstDateKey } from '@/lib/allianceBattle';
import { readLastSection, readUiPreferences, resolveStartSection, writeLastSection } from '@/lib/appSettings';
import type { Section } from '@/lib/navigation';
import type { AnalysisSessionState } from '@/components/sections/AnalysisSection';
import styles from './AppShell.module.css';

const AllianceBattleSection = dynamic(() => import('@/components/sections/AllianceBattleSection').then((mod) => mod.AllianceBattleSection), {
  loading: () => <PanelSkeleton title="ABX & ABL" />,
});
const ArtifactInventorySection = dynamic(() => import('@/components/sections/ArtifactInventorySection').then((mod) => mod.ArtifactInventorySection), {
  loading: () => <PanelSkeleton title="Artifact" />,
});
const EmblemInventorySection = dynamic(() => import('@/components/sections/EmblemInventorySection').then((mod) => mod.EmblemInventorySection), {
  loading: () => <PanelSkeleton title="Emblem" />,
});
const ShieldArchiveSection = dynamic(() => import('@/components/sections/ShieldArchiveSection').then((mod) => mod.ShieldArchiveSection), {
  loading: () => <PanelSkeleton title="쉴드 아카이브" />,
});
const RecordSection = dynamic(() => import('@/components/sections/RecordSection').then((mod) => mod.RecordSection), {
  loading: () => <PanelSkeleton title="내 기록" />,
});
const DamageCalculator = dynamic(() => import('@/components/DamageCalculator').then((mod) => mod.DamageCalculator), {
  loading: () => <PanelSkeleton title="데미지 계산기" />,
});
const AnalysisSection = dynamic(() => import('@/components/sections/AnalysisSection').then((mod) => mod.AnalysisSection), {
  loading: () => <PanelSkeleton title="통계 / 분석" />,
});
const EnhancedCharacterDB = dynamic(() => import('@/components/EnhancedCharacterDB').then((mod) => mod.EnhancedCharacterDB), {
  loading: () => <PanelSkeleton title="캐릭터 DB" />,
});
const PvpModeSection = dynamic(() => import('@/components/sections/PvpModeSection').then((mod) => mod.PvpModeSection), {
  loading: () => <PanelSkeleton title="PVP 점수" />,
});
const WorldBossSection = dynamic(() => import('@/components/sections/WorldBossSection').then((mod) => mod.WorldBossSection), {
  loading: () => <PanelSkeleton title="월드보스" />,
});
const ZombieSurvivalSection = dynamic(() => import('@/components/sections/ZombieSurvivalSection').then((mod) => mod.ZombieSurvivalSection), {
  loading: () => <PanelSkeleton title="좀비 서바이벌" />,
});
const ShadowlandSection = dynamic(() => import('@/components/sections/ShadowlandSection').then((mod) => mod.ShadowlandSection), {
  loading: () => <PanelSkeleton title="섀도우랜드" />,
});
const SeasonUniformSection = dynamic(() => import('@/components/sections/SeasonUniformSection').then((mod) => mod.SeasonUniformSection), {
  loading: () => <PanelSkeleton title="시즌 유니폼" />,
});
const TierListSection = dynamic(() => import('@/components/sections/TierListSection').then((mod) => mod.TierListSection), {
  loading: () => <PanelSkeleton title="티어리스트" />,
});
const UserScoreSection = dynamic(() => import('@/components/sections/UserScoreSection').then((mod) => mod.UserScoreSection), {
  loading: () => <PanelSkeleton title="사용자 랭킹" />,
});
const BoardSection = dynamic(() => import('@/components/sections/BoardSection').then((mod) => mod.BoardSection), {
  loading: () => <PanelSkeleton title="게시판" />,
});
const CharacterGuideSection = dynamic(() => import('@/components/sections/CharacterGuideSection').then((mod) => mod.CharacterGuideSection), {
  loading: () => <PanelSkeleton title="캐릭터 가이드" />,
});
const AdminSection = dynamic(() => import('@/components/sections/AdminSection').then((mod) => mod.AdminSection), {
  loading: () => <PanelSkeleton title="관리자 콘솔" />,
});

/** The app mounts only on the client (after the account scope is ready), so the saved start screen can be read up front. */
function startSection(): Section {
  if (typeof window === 'undefined') return 'accountCards';
  return resolveStartSection(readUiPreferences(), readLastSection()) ?? 'accountCards';
}

export function AppShell({ initialSection }: { initialSection?: Section } = {}) {
  const [section, setSection] = useState<Section>(() => initialSection ?? startSection());
  useEffect(() => { writeLastSection(section); }, [section]);
  const [scoreCompareDate, setScoreCompareDate] = useState<string | null>(null);
  const [recordDate, setRecordDate] = useState<string>();
  const [selectedId, setSelectedId] = useState(characters[0].id);
  const [ledgerOpenToken, setLedgerOpenToken] = useState(0);
  const [analysisSession, setAnalysisSession] = useState<AnalysisSessionState | undefined>(undefined);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const today = getKstDateKey();
  const isAccountSpec = section === 'accountCards' || section === 'accountXSwords' || section === 'accountTeamUps';
  const isWorkspace = ['record', 'userScores', 'board', 'guide', 'calculator', 'analysis'].includes(section);
  const isAllianceBattle = section === 'allianceBattle';
  const isPveMatch = isAllianceBattle || section === 'worldBoss' || section === 'zombieSurvival' || section === 'shadowland';
  const pveTabsRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const tabs = pveTabsRef.current;
    const active = tabs?.querySelector<HTMLElement>('[aria-current]');
    if (tabs && active) tabs.scrollLeft = active.offsetLeft - (tabs.clientWidth - active.offsetWidth) / 2;
  }, [section]);

  return (
    <div className={`mff-app-shell ${styles.shell} ${isAccountSpec ? styles.accountSpecShell : ''} ${isWorkspace ? styles.workspaceShell : ''} ${section === 'analysis' ? styles.analysisShell : ''} ${isAllianceBattle ? styles.allianceShell : ''}`}>
      <div className={styles.layout}>
        <Sidebar section={section} setSection={setSection} mobileOpen={mobileSidebarOpen} onMobileClose={() => setMobileSidebarOpen(false)} />
        <main className={`${styles.main}`}>
          <Header section={section} onSelect={setSection} onOpenMobileMenu={() => setMobileSidebarOpen(true)} />
          <div className={`mff-main-grid ${styles.content}`}>
            <div className="min-w-0 space-y-5">
              {isPveMatch ? <nav ref={pveTabsRef} aria-label="PVE 자료" className={styles.pveTabs}>
                <button type="button" aria-current={section === 'worldBoss' ? 'page' : undefined} onClick={() => setSection('worldBoss')}>World Boss</button>
                <button type="button" aria-current={isAllianceBattle ? 'page' : undefined} onClick={() => setSection('allianceBattle')}>ABX &amp; ABL</button>
                <button type="button" aria-current={section === 'zombieSurvival' ? 'page' : undefined} onClick={() => setSection('zombieSurvival')}>좀비 서바이벌</button>
                <button type="button" aria-current={section === 'shadowland' ? 'page' : undefined} onClick={() => setSection('shadowland')}>섀도우랜드</button>
              </nav> : null}
              {section === 'accountCards' ? <DashboardSection page="cards" /> : null}
              {section === 'accountXSwords' ? <DashboardSection page="xSwords" /> : null}
              {section === 'accountTeamUps' ? <DashboardSection page="teamUps" /> : null}
              {section === 'ctpInventory' ? <DashboardSection page="ctp" /> : null}
              {section === 'artifactInventory' ? <ArtifactInventorySection /> : null}
              {section === 'emblemInventory' ? <EmblemInventorySection /> : null}
              {section === 'shieldArchive' ? <ShieldArchiveSection /> : null}
              {section === 'worldBoss' ? <WorldBossSection /> : null}
              {isAllianceBattle ? <AllianceBattleSection today={today} /> : null}
              {section === 'zombieSurvival' ? <ZombieSurvivalSection /> : null}
              {section === 'shadowland' ? <ShadowlandSection /> : null}
              {section === 'tierList' ? <TierListSection /> : null}
              {section === 'seasonUniforms' ? <SeasonUniformSection /> : null}
              {section === 'teamBattleArena' ? <PvpModeSection content="Team Battle Arena" onSelectCharacter={setSelectedId} onNavigate={setSection} /> : null}
              {section === 'otherworld' ? <PvpModeSection content="Otherworld" onSelectCharacter={setSelectedId} onNavigate={setSection} /> : null}
              {section === 'timeline' ? <PvpModeSection content="Timeline Battle" onSelectCharacter={setSelectedId} onNavigate={setSection} /> : null}
              {section === 'db' ? <EnhancedCharacterDB selectedId={selectedId} onSelect={setSelectedId} /> : null}
              {section === 'myCharacters' ? (
                <EnhancedCharacterDB
                  mode="my"
                  selectedId={selectedId}
                  onSelect={setSelectedId}
                  openEditorToken={ledgerOpenToken}
                  onEditorRequestHandled={() => setLedgerOpenToken(0)}
                />
              ) : null}
              {section === 'calculator' ? <DamageCalculator /> : null}
              {section === 'analysis' ? (
                <AnalysisSection
                  sessionState={analysisSession}
                  onSessionStateChange={setAnalysisSession}
                  onOpenCharacter={(id) => {
                    if (id) {
                      setSelectedId(id);
                      setLedgerOpenToken((token) => token + 1);
                    }
                    setSection('myCharacters');
                  }}
                  onOpenRecord={() => setSection('record')}
                />
              ) : null}
              {section === 'record' ? <RecordSection initialDate={recordDate} onCompare={(date) => { setScoreCompareDate(date ?? today); setSection('userScores'); }} /> : null}
              {section === 'userScores' ? <UserScoreSection compareDate={scoreCompareDate} onCompareHandled={() => setScoreCompareDate(null)}
                onTeamApplied={(date) => { setRecordDate(date); setSection('record'); }} /> : null}
              {section === 'board' ? <BoardSection /> : null}
              {section === 'admin' ? <AdminSection /> : null}
              {section === 'guide' ? <CharacterGuideSection onNavigate={setSection} /> : null}
            </div>
          </div>
        </main>
      </div>
      {mobileSidebarOpen ? null : <MobileNav section={section} setSection={setSection} />}
    </div>
  );
}
