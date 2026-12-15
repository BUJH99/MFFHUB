'use client';

import { isAccountStorageEvent } from '@/lib/accountStorage';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowUpRight, BarChart3, Download, Gem, LayoutGrid, LineChart, RefreshCw, Shield, Skull, Swords, Trophy } from 'lucide-react';
import { catalogCharacters, type TierListMode } from '@mff-data-hub/data';
import { getKstDateKey } from '@/lib/allianceBattle';
import { myCharacterStorageKey } from '@/lib/myCharacterBuild';
import { downloadAnalysisText } from '@/lib/analysisDownload';
import type { TeamKind } from '@/lib/allianceBattleSheet';
import { pvpDeckUpdatedEvent } from '@/lib/pvpDeckState';
import { ctpInventoryStorageKey, readStoredCtpInventory } from '@/lib/ctpInventoryStore';
import {
  analysisRowsCsv,
  buildAnalysisDataset,
  formatNumber,
  readAnalysisSource,
  type AnalysisDataset,
  type AnalysisSource,
} from '@/lib/characterAnalysis';
import {
  analysisContentStorageKeys,
  buildOverviewTierSummary,
  buildOverviewUniformSummary,
  buildTierListAnalysisBundle,
  readLiveAnalysisContext,
  type LiveAnalysisContext,
  type UniformScope,
} from '@/lib/characterAnalysisContent';
import { buildSavedScoreAnalysis, emptyScoreAnalysis, scoreAnalysisStorageKey, type SavedScoreAnalysis } from '@/lib/characterAnalysisRecords';
import {
  buildAllianceBoard,
  buildGearBoard,
  buildOverviewGrowth,
  buildPvpBoard,
  buildRecordsBoard,
  buildTierBoard,
  buildWorldBossBoard,
  worldBossRunCount,
  type PvpBoardMode,
} from '@/lib/analysisBoards';
import { PageHero } from '@/components/ui/PageHero';
import { Segmented } from '@/components/analysis/BoardParts';
import { ModeChip, OverviewBoard, type ModeCard } from '@/components/analysis/OverviewBoard';
import { TierBoard } from '@/components/analysis/TierBoard';
import { AllianceBoard, contentTone } from '@/components/analysis/AllianceBoard';
import { WorldBossBoard } from '@/components/analysis/WorldBossBoard';
import { PvpBoard, pvpModeMeta } from '@/components/analysis/PvpBoard';
import { GearBoard } from '@/components/analysis/GearBoard';
import { defaultRecordsState, RecordsBoard, type RecordsState } from '@/components/analysis/RecordsBoard';
import styles from '@/components/analysis/AnalysisShell.module.css';

const tabs = [
  { key: 'summary', label: '개요', icon: LayoutGrid },
  { key: 'tier', label: '티어 분석', icon: Trophy },
  { key: 'pve', label: 'PVE', icon: Swords },
  { key: 'pvp', label: 'PVP', icon: Shield },
  { key: 'gear', label: '장비·세팅', icon: Gem },
  { key: 'records', label: '점수 기록', icon: LineChart },
] as const;

export type AnalysisViewKey = (typeof tabs)[number]['key'];
export type PveBoardMode = 'ABX' | 'ABL' | 'boss';
type SourceStatus = AnalysisSource['status'] | 'loading';

const validViews = new Set<string>(tabs.map((tab) => tab.key));
const normalizeView = (view: string | undefined): AnalysisViewKey => (view && validViews.has(view) ? (view as AnalysisViewKey) : 'summary');

export type AnalysisSessionState = {
  view: AnalysisViewKey;
  uniformScope: UniformScope;
  pveTeamKind: TeamKind;
  pveMode: PveBoardMode;
  pvpMode: PvpBoardMode;
  tierMode: TierListMode;
  overviewTier: TierListMode;
  records: RecordsState;
};

export const defaultAnalysisSessionState: AnalysisSessionState = {
  view: 'summary',
  uniformScope: 'catalog',
  pveTeamKind: 'tagPlay',
  pveMode: 'ABX',
  pvpMode: 'tlb',
  tierMode: 'pve',
  overviewTier: 'pve',
  records: defaultRecordsState,
};

export function AnalysisDashboard({
  dataset,
  status = 'ready',
  scores = emptyScoreAnalysis,
  scoreStatus = 'ready',
  contentContext,
  ctpInventory,
  sessionState,
  onSessionStateChange,
  onRefresh,
  onOpenCharacter,
  onOpenRecord,
}: {
  dataset: AnalysisDataset;
  status?: SourceStatus;
  scores?: SavedScoreAnalysis;
  scoreStatus?: SourceStatus;
  contentContext?: LiveAnalysisContext;
  ctpInventory?: unknown;
  sessionState?: AnalysisSessionState;
  onSessionStateChange?: (next: AnalysisSessionState) => void;
  onRefresh?: () => void;
  onOpenCharacter?: (id?: string) => void;
  onOpenRecord?: () => void;
}) {
  const [localSession, setLocalSession] = useState<AnalysisSessionState>(defaultAnalysisSessionState);
  const current: AnalysisSessionState = { ...defaultAnalysisSessionState, ...(sessionState ?? localSession) };
  const view = normalizeView(current.view);
  const { uniformScope, pveTeamKind, pveMode, pvpMode, tierMode, overviewTier, records } = current;
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const updateSession = (patch: Partial<AnalysisSessionState>) => {
    const next: AnalysisSessionState = { ...current, ...patch, view: normalizeView(patch.view ?? current.view) };
    if (onSessionStateChange) onSessionStateChange(next);
    else setLocalSession(next);
  };

  const liveContext = useMemo(() => contentContext ?? readLiveAnalysisContext(), [contentContext]);
  const rows = dataset.rows;
  const isSummary = view === 'summary';

  const tierSummary = useMemo(() => buildOverviewTierSummary(rows, catalogCharacters), [rows]);
  const headerUniforms = useMemo(() => buildOverviewUniformSummary(rows, catalogCharacters, 'catalog'), [rows]);
  const uniformSummary = useMemo(() => (uniformScope === 'catalog' ? headerUniforms : buildOverviewUniformSummary(rows, catalogCharacters, uniformScope)),
    [rows, uniformScope, headerUniforms]);
  const tierBundle = useMemo(() => buildTierListAnalysisBundle(rows, liveContext.tierSources), [rows, liveContext.tierSources]);
  const pveTier = useMemo(() => buildTierBoard('pve', tierBundle, rows), [tierBundle, rows]);
  const tierBoard = useMemo(() => {
    const mode = view === 'tier' ? tierMode : overviewTier;
    return mode === 'pve' ? pveTier : buildTierBoard(mode, tierBundle, rows);
  }, [view, tierMode, overviewTier, pveTier, tierBundle, rows]);

  const wantAbx = isSummary || (view === 'pve' && pveMode === 'ABX');
  const wantAbl = isSummary || (view === 'pve' && pveMode === 'ABL');
  const wantBoss = isSummary || (view === 'pve' && pveMode === 'boss');
  const abx = useMemo(() => (wantAbx ? buildAllianceBoard('ABX', liveContext.allianceSources.abxEntities, rows, pveTeamKind) : null),
    [wantAbx, liveContext.allianceSources.abxEntities, rows, pveTeamKind]);
  const abl = useMemo(() => (wantAbl ? buildAllianceBoard('ABL', liveContext.allianceSources.ablEntities, rows, pveTeamKind) : null),
    [wantAbl, liveContext.allianceSources.ablEntities, rows, pveTeamKind]);
  const boss = useMemo(() => (wantBoss ? buildWorldBossBoard(rows, liveContext.worldBossSources, tierBundle) : null),
    [wantBoss, rows, liveContext.worldBossSources, tierBundle]);
  const pvpBoards = useMemo(() => (['tlb', 'owb', 'tba'] as const).map((mode) => (isSummary || (view === 'pvp' && pvpMode === mode)
    ? buildPvpBoard(mode, rows, liveContext.pvpOverrides, tierBundle) : null)), [isSummary, view, pvpMode, rows, liveContext.pvpOverrides, tierBundle]);
  const growth = useMemo(() => (isSummary ? buildOverviewGrowth(rows, catalogCharacters) : null), [isSummary, rows]);
  const gear = useMemo(() => (view === 'gear' ? buildGearBoard(rows, ctpInventory) : null), [view, rows, ctpInventory]);
  const recordsBoard = useMemo(() => (view === 'records' ? buildRecordsBoard(scores.rows) : null), [view, scores.rows]);

  const loading = (view === 'records' ? scoreStatus : status) === 'loading';
  const charUnavailable = status === 'invalid' || status === 'unavailable';
  const isCharacterView = view !== 'records';

  const switchView = (next: AnalysisViewKey) => updateSession({ view: next });
  const exportCsv = () => downloadAnalysisText(`mff-analysis-${getKstDateKey()}.csv`, analysisRowsCsv(rows));
  const openCharacter = onOpenCharacter ? (id: string) => onOpenCharacter(id) : undefined;

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key as 'ArrowRight' | 'ArrowLeft'];
    const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : step ? (index + step + tabs.length) % tabs.length : -1;
    if (nextIndex < 0) return;
    event.preventDefault();
    switchView(tabs[nextIndex].key);
    tabRefs.current[nextIndex]?.focus();
  };

  const pveNav = <Segmented label="PVE 콘텐츠" value={pveMode} onChange={(mode) => updateSession({ pveMode: mode })} items={[
    { key: 'ABX', label: 'ABX', dot: contentTone.ABX.dot },
    { key: 'ABL', label: 'ABL', dot: contentTone.ABL.dot },
    { key: 'boss', label: 'World Boss', dot: 'var(--board-accent)' },
  ]} />;
  const pvpNav = <Segmented label="PVP 콘텐츠" value={pvpMode} onChange={(mode) => updateSession({ pvpMode: mode })}
    items={(['tlb', 'owb', 'tba'] as const).map((mode) => ({ key: mode, label: pvpModeMeta[mode].label, icon: pvpModeMeta[mode].icon }))} />;

  const cards: ModeCard[] = [];
  if (isSummary && abx && abl && boss) {
    const alliance = (board: typeof abx, mode: 'ABX' | 'ABL'): ModeCard => ({
      key: mode, name: mode, cat: 'PVE', icon: <ModeChip label={mode} ink={contentTone[mode].ink} />, iconBg: contentTone[mode].bg,
      n: board.readyFull, of: board.battleRounds, unit: '회', gaps: board.gaps, onOpen: () => updateSession({ view: 'pve', pveMode: mode }),
    });
    cards.push(alliance(abx, 'ABX'), alliance(abl, 'ABL'), {
      key: 'boss', name: 'World Boss', cat: 'PVE', icon: <Skull size={17} aria-hidden="true" />, iconBg: '#eef2f6',
      n: boss.readyRuns, of: boss.runs.length || worldBossRunCount, unit: '판', caption: '현재 층 편성', gaps: boss.gaps,
      onOpen: () => updateSession({ view: 'pve', pveMode: 'boss' }),
    });
    (['tlb', 'owb', 'tba'] as const).forEach((mode, index) => {
      const board = pvpBoards[index];
      if (!board) return;
      cards.push({
        key: mode, name: pvpModeMeta[mode].label, cat: 'PVP', icon: pvpModeMeta[mode].icon, iconBg: mode === 'owb' ? '#f2f5f8' : '#e8f0fb',
        n: board.readyN, of: board.roster.length, unit: '명', gaps: board.gaps, onOpen: () => updateSession({ view: 'pvp', pvpMode: mode }),
      });
    });
  }

  let body: ReactNode = null;
  if (view === 'summary' && growth) {
    body = <OverviewBoard tier={tierBoard} tierMode={overviewTier} onTierMode={(mode) => updateSession({ overviewTier: mode })}
      onOpenTier={() => updateSession({ view: 'tier', tierMode: overviewTier })} cards={cards} growth={growth}
      uniforms={uniformSummary} uniformScope={uniformScope} onUniformScope={(scope) => updateSession({ uniformScope: scope })} />;
  } else if (view === 'tier') {
    body = <TierBoard board={tierBoard} mode={tierMode} onMode={(mode) => updateSession({ tierMode: mode })} onOpenCharacter={openCharacter} />;
  } else if (view === 'pve') {
    const alliance = pveMode === 'ABX' ? abx : pveMode === 'ABL' ? abl : null;
    body = alliance ? <AllianceBoard board={alliance} nav={pveNav} teamKind={pveTeamKind} onTeamKind={(kind) => updateSession({ pveTeamKind: kind })} />
      : boss ? <WorldBossBoard board={boss} rows={rows} nav={pveNav} /> : null;
  } else if (view === 'pvp') {
    const board = pvpBoards[(['tlb', 'owb', 'tba'] as const).indexOf(pvpMode)];
    body = board ? <PvpBoard board={board} nav={pvpNav} /> : null;
  } else if (view === 'gear' && gear) {
    body = <GearBoard board={gear} />;
  } else if (view === 'records' && recordsBoard) {
    body = <RecordsBoard board={recordsBoard} state={records} onState={(next) => updateSession({ records: next })} onOpenRecord={onOpenRecord}
      unavailable={scoreStatus === 'invalid' || scoreStatus === 'unavailable'} />;
  }

  const core = pveTier.meta.done + pveTier.s.done;
  const coreTotal = pveTier.meta.total + pveTier.s.total;

  return <section className={styles.root} data-testid="owned-character-analysis" data-view={view} aria-busy={loading}>
    <PageHero icon={<BarChart3 />} title="통계 / 분석" titleId="analysis-title" testId="analysis-hero-header" metrics={[
      { label: '보유', value: formatNumber(rows.length), unit: `/ ${formatNumber(dataset.catalogCount)}` },
      { label: 'T4', value: formatNumber(tierSummary.t4Count), unit: '명' },
      { label: '핵심 티어 완성', value: formatNumber(core), unit: `/ ${formatNumber(coreTotal)}` },
      { label: '유니폼', value: formatNumber(headerUniforms.ownedCount), unit: `/ ${formatNumber(headerUniforms.totalUniforms)}` },
    ]} actions={<>
      <button type="button" className={styles.heroButton} onClick={onRefresh} disabled={loading} aria-label="저장 데이터 새로 읽기" title="새로고침">
        <RefreshCw size={17} aria-hidden="true" />
      </button>
      {isCharacterView ? <button type="button" className={styles.heroButton} onClick={exportCsv} disabled={!rows.length} aria-label="CSV 내려받기" title="CSV">
        <Download size={17} aria-hidden="true" />
      </button> : null}
    </>} />

    <nav aria-label="통계 분석 보기" role="tablist" className={styles.tabs}>
      {tabs.map((tab, index) => {
        const active = view === tab.key;
        return <button key={tab.key} ref={(node) => { tabRefs.current[index] = node; }} type="button" role="tab" id={`analysis-tab-${tab.key}`}
          aria-selected={active} aria-controls={active ? `analysis-panel-${tab.key}` : undefined} tabIndex={active ? 0 : -1}
          onKeyDown={(event) => handleTabKeyDown(event, index)} onClick={() => switchView(tab.key)}>
          <tab.icon size={16} aria-hidden="true" />{tab.label}
        </button>;
      })}
    </nav>

    {isCharacterView && charUnavailable ? <div className={styles.notice} role="alert">
      저장 데이터 읽기 실패<button type="button" onClick={onRefresh}>다시 읽기</button>
    </div> : null}
    {isCharacterView && (status === 'ready' || status === 'missing') && !rows.length ? <div className={styles.notice}>
      등록된 캐릭터 없음
      {onOpenCharacter ? <button type="button" onClick={() => onOpenCharacter()}>나의 캐릭터<ArrowUpRight size={14} aria-hidden="true" /></button> : null}
    </div> : null}

    <div className={styles.view} role="tabpanel" tabIndex={0} id={`analysis-panel-${view}`} aria-labelledby={`analysis-tab-${view}`} data-testid={`analysis-view-${view}`}>
      {body}
    </div>
  </section>;
}

export function AnalysisSection({
  sessionState,
  onSessionStateChange,
  onOpenCharacter,
  onOpenRecord,
}: {
  sessionState?: AnalysisSessionState;
  onSessionStateChange?: (next: AnalysisSessionState) => void;
  onOpenCharacter?: (id?: string) => void;
  onOpenRecord?: () => void;
}) {
  const [source, setSource] = useState<{ status: SourceStatus; value: unknown }>({ status: 'loading', value: {} });
  const [scoreSource, setScoreSource] = useState<{ status: SourceStatus; value: unknown }>({ status: 'loading', value: [] });
  const [contentContext, setContentContext] = useState<LiveAnalysisContext | undefined>(undefined);
  const [ctpInventory, setCtpInventory] = useState<unknown>(undefined);

  const refresh = useCallback(() => {
    setSource(readAnalysisSource());
    setScoreSource(readAnalysisSource(undefined, scoreAnalysisStorageKey, 'array'));
    setContentContext(readLiveAnalysisContext());
    setCtpInventory(readStoredCtpInventory());
  }, []);

  useEffect(() => {
    const watchedKeys = [myCharacterStorageKey, scoreAnalysisStorageKey, ctpInventoryStorageKey, ...analysisContentStorageKeys];
    const onStorage = (event: StorageEvent) => {
      if (watchedKeys.some((key) => isAccountStorageEvent(event, key))) refresh();
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    refresh();
    window.addEventListener('storage', onStorage);
    window.addEventListener('mff-data-hub:personal-data-hydrated', refresh);
    window.addEventListener(pvpDeckUpdatedEvent, refresh);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('mff-data-hub:personal-data-hydrated', refresh);
      window.removeEventListener(pvpDeckUpdatedEvent, refresh);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  const dataset = useMemo(() => buildAnalysisDataset(catalogCharacters, source.value), [source.value]);
  const scores = useMemo(() => buildSavedScoreAnalysis(scoreSource.value), [scoreSource.value]);

  return <AnalysisDashboard dataset={dataset} status={source.status} scores={scores} scoreStatus={scoreSource.status}
    contentContext={contentContext} ctpInventory={ctpInventory} sessionState={sessionState} onSessionStateChange={onSessionStateChange}
    onRefresh={refresh} onOpenCharacter={onOpenCharacter} onOpenRecord={onOpenRecord} />;
}
