'use client';

import { isAccountStorageEvent } from '@/lib/accountStorage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BarChart3,
  Download,
  Gem,
  Info,
  LineChart,
  RefreshCw,
  Shield,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import { catalogCharacters } from '@mff-data-hub/data';
import { getKstDateKey } from '@/lib/allianceBattle';
import { myCharacterStorageKey } from '@/lib/myCharacterBuild';
import { downloadAnalysisText } from '@/lib/analysisDownload';
import type { ScheduleContent, TeamKind } from '@/lib/allianceBattleSheet';
import { pvpDeckUpdatedEvent } from '@/lib/pvpDeckState';
import {
  analysisRowsCsv,
  buildAnalysisDataset,
  emptyAnalysisFilters,
  formatNumber,
  formatPercent,
  readAnalysisSource,
  type AnalysisDataset,
  type AnalysisFilters,
  type AnalysisSource,
} from '@/lib/characterAnalysis';
import {
  analysisContentStorageKeys,
  buildAllianceContentAnalysis,
  buildOverviewTierSummary,
  buildOverviewUniformSummary,
  buildPvpAnalysis,
  buildTierListAnalysisBundle,
  buildWorldBossAnalysis,
  readLiveAnalysisContext,
  type LiveAnalysisContext,
  type UniformScope,
} from '@/lib/characterAnalysisContent';
import {
  buildSavedScoreAnalysis,
  emptyScoreAnalysis,
  scoreAnalysisStorageKey,
  type SavedScoreAnalysis,
} from '@/lib/characterAnalysisRecords';
import { AnalysisOverviewPanel } from '@/components/analysis/AnalysisOverviewPanel';
import { AnalysisTierPanel } from '@/components/analysis/AnalysisTierPanel';
import { AnalysisPvePanel } from '@/components/analysis/AnalysisPvePanel';
import { AnalysisPvpPanel } from '@/components/analysis/AnalysisPvpPanel';
import { AnalysisGearPanel } from '@/components/analysis/AnalysisGearPanel';
import { AnalysisRecords, defaultScoreRecordsState, type ScoreRecordsState } from '@/components/analysis/AnalysisRecords';
import { AnalysisDetails } from '@/components/analysis/AnalysisDetails';
import type { InspectSelection } from '@/components/analysis/AnalysisCharts';
import styles from '@/components/analysis/Analysis.module.css';

const tabs = [
  { key: 'summary', label: '개요', icon: BarChart3 },
  { key: 'tier', label: '티어 연동', icon: Trophy },
  { key: 'pve', label: 'PVE', icon: Swords },
  { key: 'pvp', label: 'PVP', icon: Shield },
  { key: 'gear', label: '장비·세팅', icon: Gem },
  { key: 'records', label: '점수 기록', icon: LineChart },
] as const;

export type AnalysisViewKey = (typeof tabs)[number]['key'];
type SourceStatus = AnalysisSource['status'] | 'loading';

const validViews = new Set<string>(tabs.map((tab) => tab.key));

function normalizeView(view: string | undefined): AnalysisViewKey {
  return view && validViews.has(view) ? (view as AnalysisViewKey) : 'summary';
}

export type AnalysisSessionState = {
  view: AnalysisViewKey;
  filters: AnalysisFilters;
  uniformScope: UniformScope;
  pveTeamKind: TeamKind;
  pveContentFilter: 'ALL' | ScheduleContent;
  records: ScoreRecordsState;
};

export const defaultAnalysisSessionState: AnalysisSessionState = {
  view: 'summary',
  filters: emptyAnalysisFilters,
  uniformScope: 'catalog',
  pveTeamKind: 'tagPlay',
  pveContentFilter: 'ALL',
  records: defaultScoreRecordsState,
};

export function AnalysisDashboard({
  dataset,
  status = 'ready',
  scores = emptyScoreAnalysis,
  scoreStatus = 'ready',
  contentContext,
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
  sessionState?: AnalysisSessionState;
  onSessionStateChange?: (next: AnalysisSessionState) => void;
  onRefresh?: () => void;
  onOpenCharacter?: (id?: string) => void;
  onOpenRecord?: () => void;
}) {
  const [localSession, setLocalSession] = useState<AnalysisSessionState>(defaultAnalysisSessionState);
  const current = sessionState ?? localSession;
  const view = normalizeView(current.view);
  const uniformScope = current.uniformScope ?? 'catalog';
  const pveTeamKind = current.pveTeamKind ?? 'tagPlay';
  const pveContentFilter = current.pveContentFilter ?? 'ALL';
  const records = current.records ?? defaultScoreRecordsState;

  const updateSession = (patch: Partial<AnalysisSessionState>) => {
    const next: AnalysisSessionState = {
      ...defaultAnalysisSessionState,
      ...current,
      ...patch,
      view: normalizeView(patch.view ?? current.view),
    };
    if (onSessionStateChange) onSessionStateChange(next);
    else setLocalSession(next);
  };

  const [selection, setSelection] = useState<InspectSelection | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const liveContext = useMemo(() => contentContext ?? readLiveAnalysisContext(), [contentContext]);
  const rows = dataset.rows;

  const tierSummary = useMemo(() => buildOverviewTierSummary(rows, catalogCharacters), [rows]);
  const uniformSummary = useMemo(
    () => buildOverviewUniformSummary(rows, catalogCharacters, uniformScope),
    [rows, uniformScope],
  );
  const tierBundle = useMemo(
    () => buildTierListAnalysisBundle(rows, liveContext.tierSources),
    [rows, liveContext.tierSources],
  );
  const allianceSummary = useMemo(
    () => buildAllianceContentAnalysis(rows, liveContext.allianceSources, pveTeamKind, pveContentFilter),
    [rows, liveContext.allianceSources, pveTeamKind, pveContentFilter],
  );
  const worldBossSummary = useMemo(
    () => buildWorldBossAnalysis(rows, liveContext.worldBossSources, tierBundle),
    [rows, liveContext.worldBossSources, tierBundle],
  );
  const pvpSummary = useMemo(
    () => buildPvpAnalysis(rows, liveContext.pvpOverrides, tierBundle),
    [rows, liveContext.pvpOverrides, tierBundle],
  );

  const isCharacterView = view !== 'records';
  const activeStatus = isCharacterView ? status : scoreStatus;
  const loading = activeStatus === 'loading';
  const charUnavailable = status === 'invalid' || status === 'unavailable';
  const unmeasured = status === 'loading' || charUnavailable;
  const activeTabLabel = tabs.find((t) => t.key === view)?.label ?? '개요';

  const combinedMetaReady = tierBundle.pve.metaReadyCount + tierBundle.pvp.metaReadyCount;
  const combinedMetaTotal = tierBundle.pve.metaTotal + tierBundle.pvp.metaTotal;
  const combinedMetaPercent = combinedMetaTotal > 0 ? Math.round((combinedMetaReady / combinedMetaTotal) * 1000) / 10 : 0;

  const switchView = (next: AnalysisViewKey) => {
    updateSession({ view: next });
    setSelection(null);
  };

  const exportCsv = () => {
    downloadAnalysisText('mff-analysis-' + getKstDateKey() + '.csv', analysisRowsCsv(rows));
  };

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex = -1;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = tabs.length - 1;
    if (nextIndex >= 0) {
      event.preventDefault();
      switchView(tabs[nextIndex].key);
      tabRefs.current[nextIndex]?.focus();
    }
  };

  return (
    <section
      className={styles.root}
      data-testid="owned-character-analysis"
      data-view={view}
      aria-busy={loading}
    >
      {/* Breadcrumb (matches mff_moCK) */}
      <div className={styles.breadcrumb} aria-label="현재 위치">
        <span>통계 / 분석</span>
        <span aria-hidden="true">&gt;</span>
        <strong>{activeTabLabel}</strong>
      </div>

      {/* Underline Primary Tabs */}
      <nav aria-label="통계 분석 보기" role="tablist" className={styles.tabs}>
        {tabs.map((tab, index) => {
          const active = view === tab.key;
          return (
            <button
              key={tab.key}
              ref={(node) => {
                tabRefs.current[index] = node;
              }}
              type="button"
              role="tab"
              id={`analysis-tab-${tab.key}`}
              aria-selected={active}
              aria-controls={active ? `analysis-panel-${tab.key}` : undefined}
              tabIndex={active ? 0 : -1}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
              onClick={() => switchView(tab.key)}
            >
              <tab.icon size={15} aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Hero Summary Card (matches AccountSectionHeader & mff_moCK) */}
      <header className={styles.heroHeader} data-testid="analysis-hero-header">
        <div className={styles.heroIdentity}>
          <span className={styles.heroIconTile} aria-hidden="true">
            <BarChart3 size={24} strokeWidth={2.2} />
          </span>
          <div className={styles.heroTitleBlock}>
            <h1>통계 / 분석</h1>
            {loading ? <span className={styles.heroSubtext}>불러오는 중</span> : null}
          </div>
          <div className={styles.heroActions}>
            <button
              type="button"
              className={styles.toolbarBtn}
              onClick={onRefresh}
              disabled={loading}
              aria-label="저장 데이터 새로 읽기"
            >
              <RefreshCw size={14} aria-hidden="true" />
              <span>새로고침</span>
            </button>
            {isCharacterView ? (
              <button
                type="button"
                className={styles.toolbarBtn}
                onClick={exportCsv}
                disabled={!rows.length}
              >
                <Download size={14} aria-hidden="true" />
                <span>CSV</span>
              </button>
            ) : null}
          </div>
        </div>

        <dl className={styles.heroMetrics} aria-live="polite">
          <div className={styles.heroMetric} data-emphasis="true">
            <dt>보유 캐릭터</dt>
            <dd>
              <strong>{formatNumber(rows.length)}</strong>
              <span className={styles.heroMetricSuffix}>/ {formatNumber(dataset.catalogCount)}</span>
            </dd>
          </div>
          <div className={styles.heroMetric}>
            <dt>T4 보유</dt>
            <dd>
              <strong>{formatNumber(tierSummary.t4Count)}</strong>
              <span className={styles.heroMetricSuffix}>명</span>
            </dd>
          </div>
          <div className={styles.heroMetric}>
            <dt>보유 유니폼</dt>
            <dd>
              <strong>{formatNumber(uniformSummary.ownedCount)}</strong>
              <span className={styles.heroMetricSuffix}>/ {formatNumber(uniformSummary.totalUniforms)}</span>
            </dd>
          </div>
          <div className={styles.heroMetric}>
            <dt>메타 완성률</dt>
            <dd>
              <strong>{formatPercent(combinedMetaPercent)}</strong>
              <span className={styles.heroMetricSuffix}>
                ({combinedMetaReady}/{combinedMetaTotal})
              </span>
            </dd>
          </div>
        </dl>
      </header>

      {isCharacterView && charUnavailable ? (
        <div className={styles.errorBanner} role="alert">
          <Info size={18} aria-hidden="true" />
          <p>저장 데이터를 읽지 못했습니다.</p>
          <button type="button" onClick={onRefresh}>
            다시 읽기
          </button>
        </div>
      ) : null}

      {isCharacterView && !unmeasured && !rows.length && view === 'gear' ? (
        <div className={styles.emptyState}>
          <Users size={28} aria-hidden="true" />
          <h2>등록된 캐릭터 없음</h2>
          {onOpenCharacter ? (
            <div className={styles.emptyStateActions}>
              <button type="button" className={styles.primaryBtn} onClick={() => onOpenCharacter()}>
                나의 캐릭터 열기
                <ArrowUpRight size={15} aria-hidden="true" />
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      <div
        className={styles.activeView}
        role="tabpanel"
        tabIndex={0}
        id={`analysis-panel-${view}`}
        aria-labelledby={`analysis-tab-${view}`}
        data-testid={'analysis-view-' + view}
      >
        {view === 'records' ? (
          <AnalysisRecords
            data={scores}
            unavailable={scoreStatus === 'invalid' || scoreStatus === 'unavailable'}
            state={records}
            onStateChange={(next) => updateSession({ records: next })}
            onOpenRecord={onOpenRecord}
          />
        ) : view === 'summary' ? (
          <AnalysisOverviewPanel
            tierSummary={tierSummary}
            ownershipAvailable={!unmeasured}
            uniformSummary={uniformSummary}
            uniformScope={uniformScope}
            onUniformScopeChange={(scope) => updateSession({ uniformScope: scope })}
            tierBundle={tierBundle}
            allianceSummary={allianceSummary}
            worldBossSummary={worldBossSummary}
            pvpSummary={pvpSummary}
            onInspect={setSelection}
            onSwitchTab={(tab) => switchView(tab)}
          />
        ) : view === 'tier' ? (
          <AnalysisTierPanel
            bundle={tierBundle}
            onInspect={setSelection}
            onOpenCharacter={onOpenCharacter ? (id) => onOpenCharacter(id) : undefined}
          />
        ) : view === 'pve' ? (
          <AnalysisPvePanel
            alliance={allianceSummary}
            worldBoss={worldBossSummary}
            teamKind={pveTeamKind}
            contentFilter={pveContentFilter}
            onTeamKindChange={(kind) => updateSession({ pveTeamKind: kind })}
            onContentFilterChange={(filter) => updateSession({ pveContentFilter: filter })}
            onInspect={setSelection}
            onOpenCharacter={onOpenCharacter ? (id) => onOpenCharacter(id) : undefined}
          />
        ) : view === 'pvp' ? (
          <AnalysisPvpPanel
            pvp={pvpSummary}
            onOpenCharacter={onOpenCharacter ? (id) => onOpenCharacter(id) : undefined}
          />
        ) : (
          <AnalysisGearPanel rows={rows} onInspect={setSelection} />
        )}
      </div>

      {selection ? (
        <AnalysisDetails
          key={selection.title}
          selection={selection}
          rows={rows}
          onClose={() => setSelection(null)}
          onOpenCharacter={onOpenCharacter}
        />
      ) : null}
    </section>
  );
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

  const refresh = useCallback(() => {
    setSource(readAnalysisSource());
    setScoreSource(readAnalysisSource(undefined, scoreAnalysisStorageKey, 'array'));
    setContentContext(readLiveAnalysisContext());
  }, []);

  useEffect(() => {
    const watchedKeys = [myCharacterStorageKey, scoreAnalysisStorageKey, ...analysisContentStorageKeys];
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

  return (
    <AnalysisDashboard
      dataset={dataset}
      status={source.status}
      scores={scores}
      scoreStatus={scoreSource.status}
      contentContext={contentContext}
      sessionState={sessionState}
      onSessionStateChange={onSessionStateChange}
      onRefresh={refresh}
      onOpenCharacter={onOpenCharacter}
      onOpenRecord={onOpenRecord}
    />
  );
}
