'use client';

import { isAccountStorageEvent } from '@/lib/accountStorage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  ClipboardCheck,
  Download,
  Ellipsis,
  Filter,
  Gem,
  Info,
  LineChart,
  RefreshCw,
  Search,
  Shirt,
  Swords,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { catalogCharacters } from '@mff-data-hub/data';
import { getKstDateKey } from '@/lib/allianceBattle';
import { myCharacterStorageKey } from '@/lib/myCharacterBuild';
import { downloadAnalysisText } from '@/lib/analysisDownload';
import {
  analysisRowsCsv,
  buildAnalysisDataset,
  combatTypeLabels,
  emptyAnalysisFilters,
  formatNumber,
  formatPercent,
  matchesAnalysisFilters,
  readAnalysisSource,
  sideLabels,
  tierLabels,
  tierOrder,
  type AnalysisDataset,
  type AnalysisFilters,
  type AnalysisSource,
} from '@/lib/characterAnalysis';
import { buildAnalysisDistributions, evaluateMetric, type MetricResult } from '@/lib/characterAnalysisMetrics';
import {
  buildSavedScoreAnalysis,
  emptyScoreAnalysis,
  scoreAnalysisStorageKey,
  type SavedScoreAnalysis,
} from '@/lib/characterAnalysisRecords';
import { AnalysisRecords, defaultScoreRecordsState, type ScoreRecordsState } from '@/components/analysis/AnalysisRecords';
import {
  AnalysisComparison,
  defaultComparisonState,
  type ComparisonControlState,
} from '@/components/analysis/AnalysisComparison';
import { AnalysisDetails } from '@/components/analysis/AnalysisDetails';
import {
  CrossStatisticsPanel,
  GearUniformHub,
  GrowthDetailsSection,
  QualityPanels,
  type GearSubView,
} from '@/components/analysis/AnalysisExtraPanels';
import { DistributionBars, Panel, SubTabList, type InspectFocus, type InspectSelection } from '@/components/analysis/AnalysisCharts';
import styles from '@/components/analysis/Analysis.module.css';

const tabs = [
  { key: 'summary', label: '개요', icon: BarChart3 },
  { key: 'gear', label: '장비·유니폼', icon: Swords },
  { key: 'compare', label: '비교', icon: ArrowLeftRight },
  { key: 'quality', label: '입력 점검', icon: ClipboardCheck },
  { key: 'records', label: '점수 기록', icon: LineChart },
] as const;

export type AnalysisViewKey = (typeof tabs)[number]['key'];
type CompareSubView = 'groups' | 'cross';
type SourceStatus = AnalysisSource['status'] | 'loading';

export type AnalysisSessionState = {
  view: AnalysisViewKey;
  filters: AnalysisFilters;
  gearSubView: GearSubView;
  compareSubView: CompareSubView;
  comparison: ComparisonControlState;
  records: ScoreRecordsState;
};

export const defaultAnalysisSessionState: AnalysisSessionState = {
  view: 'summary',
  filters: emptyAnalysisFilters,
  gearSubView: 'equipment',
  compareSubView: 'groups',
  comparison: defaultComparisonState,
  records: defaultScoreRecordsState,
};

const gearFilterLabels: Record<string, string> = {
  ctp: 'CTP',
  obelisk: '오벨리스크',
  empty: '미장착',
  missing: '미입력',
  unrecognized: '분류 미확인',
};

function KpiCard({
  label,
  metric,
  icon: Icon,
  loading,
  unavailable,
  focus,
  onInspect,
}: {
  label: string;
  metric: MetricResult;
  icon: LucideIcon;
  loading: boolean;
  unavailable: boolean;
  focus: InspectFocus;
  onInspect: (selection: InspectSelection) => void;
}) {
  const unmeasured = loading || unavailable;
  const hasKnown = !unmeasured && metric.known > 0 && metric.percent !== null;
  const clickable = hasKnown && metric.matched > 0;
  const subtext = loading
    ? '불러오는 중'
    : unavailable
      ? '저장 데이터 확인 필요'
      : !metric.known
        ? '확인된 입력 없음'
        : `확인 ${formatNumber(metric.known)}명 중 ${formatNumber(metric.matched)}명`;

  return (
    <button
      type="button"
      className={styles.kpiCard}
      disabled={!clickable}
      onClick={() =>
        onInspect({
          title: `${label} · 충족`,
          ids: metric.matchedIds,
          detail: `${subtext}${metric.unknown ? ` · 미입력·미확인 ${metric.unknown}명 별도` : ''}`,
          focus,
        })
      }
      aria-label={`${label} ${hasKnown ? formatPercent(metric.percent) : subtext}${hasKnown ? ` (${subtext})` : ''}`}
    >
      <div className={styles.kpiHead}>
        <span className={styles.kpiLabel}>
          <Icon size={16} aria-hidden="true" />
          <span>{label}</span>
        </span>
        {!unmeasured && metric.unknown > 0 ? <span className={styles.kpiUnknownTag}>미입력 {metric.unknown}</span> : null}
      </div>
      <div className={styles.kpiValueRow}>
        <strong>{hasKnown ? formatPercent(metric.percent) : '—'}</strong>
        {clickable ? <ArrowUpRight size={15} className={styles.kpiArrow} aria-hidden="true" /> : null}
      </div>
      <div className={styles.kpiFooter}>
        <span className={styles.kpiRail} aria-hidden="true">
          <span className={styles.kpiRailFill} style={{ width: `${hasKnown && metric.percent !== null ? metric.percent : 0}%` }} />
        </span>
        <p>{subtext}</p>
      </div>
    </button>
  );
}

export function AnalysisDashboard({
  dataset,
  status = 'ready',
  scores = emptyScoreAnalysis,
  scoreStatus = 'ready',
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
  sessionState?: AnalysisSessionState;
  onSessionStateChange?: (next: AnalysisSessionState) => void;
  onRefresh?: () => void;
  onOpenCharacter?: (id?: string) => void;
  onOpenRecord?: () => void;
}) {
  const [localSession, setLocalSession] = useState<AnalysisSessionState>(defaultAnalysisSessionState);
  const current = sessionState ?? localSession;
  const updateSession = (patch: Partial<AnalysisSessionState>) => {
    const next = { ...current, ...patch };
    if (onSessionStateChange) onSessionStateChange(next);
    else setLocalSession(next);
  };

  const { view, filters, gearSubView, compareSubView, comparison, records } = current;
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [selection, setSelection] = useState<InspectSelection | null>(null);
  const [notice, setNotice] = useState('');
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const rows = useMemo(() => dataset.rows.filter((row) => matchesAnalysisFilters(row, filters)), [dataset.rows, filters]);
  const charts = useMemo(() => buildAnalysisDistributions(rows), [rows]);
  const ctp = useMemo(() => evaluateMetric(rows, 'ctp'), [rows]);
  const uniform = useMemo(() => evaluateMetric(rows, 'uniform'), [rows]);
  const artifact = useMemo(() => evaluateMetric(rows, 'artifact4'), [rows]);

  const filterChips = useMemo(() => {
    const chips: Array<{ key: keyof AnalysisFilters; label: string }> = [];
    if (filters.search.trim()) chips.push({ key: 'search', label: `검색 "${filters.search.trim()}"` });
    if (filters.tier !== 'all') {
      chips.push({
        key: 'tier',
        label: `티어 ${filters.tier === 'unknown' ? '미입력' : tierLabels[filters.tier as keyof typeof tierLabels] ?? filters.tier}`,
      });
    }
    if (filters.type !== 'all') {
      chips.push({ key: 'type', label: `타입 ${combatTypeLabels[filters.type as keyof typeof combatTypeLabels] ?? filters.type}` });
    }
    if (filters.side !== 'all') {
      chips.push({ key: 'side', label: `진영 ${sideLabels[filters.side as keyof typeof sideLabels] ?? filters.side}` });
    }
    if (filters.gear !== 'all') {
      chips.push({ key: 'gear', label: `특수장비 ${gearFilterLabels[filters.gear] ?? filters.gear}` });
    }
    return chips;
  }, [filters]);

  const activeFilterCount = filterChips.length;
  const isCharacterView = view !== 'records';
  const activeStatus = isCharacterView ? status : scoreStatus;
  const loading = activeStatus === 'loading';
  const charUnavailable = status === 'invalid' || status === 'unavailable';
  const scoreUnavailable = scoreStatus === 'invalid' || scoreStatus === 'unavailable';
  const unmeasured = status === 'loading' || charUnavailable;
  const tierChartData = useMemo(
    () => charts.tier.filter((item) => item.key !== 'unknown' || item.value > 0),
    [charts.tier],
  );

  const switchView = (next: AnalysisViewKey) => {
    updateSession({ view: next });
    setSelection(null);
    setNotice('');
  };

  const updateFilter = (key: keyof AnalysisFilters, value: string) => {
    updateSession({ filters: { ...filters, [key]: value } });
    setSelection(null);
  };

  const resetFilters = () => {
    updateSession({ filters: emptyAnalysisFilters });
    setSelection(null);
  };

  const exportCsv = () => {
    downloadAnalysisText('mff-analysis-' + getKstDateKey() + '.csv', analysisRowsCsv(rows));
    setNotice(`현재 필터의 캐릭터 ${rows.length}명을 CSV로 내려받았습니다.`);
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

  const hasSavedButUnmatched = !unmeasured && dataset.rows.length === 0 && dataset.savedEntryCount > 0;

  return (
    <section
      className={styles.root}
      data-testid="owned-character-analysis"
      data-view={view}
      aria-busy={loading}
    >
      <header className={styles.pageHeading}>
        <div className={styles.pageTitleGroup}>
          <h1>통계 / 분석</h1>
          <span className={styles.scopePill} data-testid="analysis-scope-summary">
            {isCharacterView
              ? status === 'loading'
                ? '저장 데이터 불러오는 중'
                : charUnavailable
                  ? '저장 데이터 확인 필요'
                  : `현재 ${formatNumber(rows.length)}명 / 전체 저장 ${formatNumber(dataset.rows.length)}명`
              : scoreStatus === 'loading'
                ? '점수 기록 불러오는 중'
                : scoreUnavailable
                  ? '점수 데이터 확인 필요'
                  : `저장 기록 ${formatNumber(scores.rows.length)}일`}
          </span>
        </div>

        <div
          className={styles.toolbarActionMenu}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setActionsOpen(false);
          }}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node)) setActionsOpen(false);
          }}
        >
          <button
            type="button"
            className={styles.mobileActionsToggle}
            aria-label="통계 작업 메뉴"
            aria-expanded={actionsOpen}
            aria-controls="analysis-toolbar-actions"
            onClick={() => setActionsOpen((value) => !value)}
          >
            <Ellipsis size={20} />
          </button>
          <div className={styles.toolbarActions} id="analysis-toolbar-actions" data-open={actionsOpen}>
            <button
              type="button"
              onClick={() => {
                onRefresh?.();
                setActionsOpen(false);
              }}
              disabled={loading}
              aria-label="저장 데이터 새로 읽기"
            >
              <RefreshCw size={15} aria-hidden="true" />
              <span>새로 읽기</span>
            </button>
            {isCharacterView ? (
              <button
                type="button"
                onClick={() => {
                  exportCsv();
                  setActionsOpen(false);
                }}
                disabled={!rows.length}
              >
                <Download size={15} aria-hidden="true" />
                <span>캐릭터 CSV ({rows.length}명)</span>
              </button>
            ) : null}
          </div>
        </div>
      </header>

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

      {isCharacterView && charUnavailable ? (
        <div className={styles.errorBanner} role="alert">
          <Info size={18} aria-hidden="true" />
          <p>저장 데이터를 읽지 못했습니다. 설정의 백업 또는 저장소 접근 상태를 확인해 주세요.</p>
          <button type="button" onClick={onRefresh}>
            다시 읽기
          </button>
        </div>
      ) : null}

      {isCharacterView ? (
        <section className={styles.filterBar} data-open={filtersOpen} aria-label="캐릭터 통계 필터">
          <div className={styles.filterTopRow}>
            <div className={styles.filterChipsRegion}>
              {filterChips.length ? (
                filterChips.map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    className={styles.filterChip}
                    aria-label={`${chip.label} 필터 해제`}
                    onClick={() => updateFilter(chip.key, chip.key === 'search' ? '' : 'all')}
                  >
                    <span>{chip.label}</span>
                    <X size={13} aria-hidden="true" />
                  </button>
                ))
              ) : (
                <span className={styles.filterIdleHint}>전체 저장 캐릭터 기준 · 필터로 조건을 좁힐 수 있습니다.</span>
              )}
            </div>

            <div className={styles.filterQuickControls}>
              <label className={styles.inlineSearch}>
                <Search size={15} aria-hidden="true" />
                <input
                  aria-label="통계 캐릭터 검색"
                  value={filters.search}
                  onChange={(event) => updateFilter('search', event.target.value)}
                  placeholder="캐릭터·유니폼·장비 검색"
                />
                {filters.search ? (
                  <button
                    type="button"
                    className={styles.clearInlineInput}
                    aria-label="검색어 지우기"
                    onClick={() => updateFilter('search', '')}
                  >
                    <X size={13} />
                  </button>
                ) : null}
              </label>

              <button
                type="button"
                className={styles.filterToggleButton}
                aria-expanded={filtersOpen}
                aria-controls="analysis-filter-fields"
                data-active={filtersOpen || activeFilterCount > 0}
                onClick={() => setFiltersOpen((value) => !value)}
              >
                <Filter size={15} aria-hidden="true" />
                <span>필터</span>
                {activeFilterCount > 0 ? <b className={styles.filterCountBadge}>{activeFilterCount}</b> : null}
              </button>

              {activeFilterCount > 0 ? (
                <button type="button" className={styles.resetButton} onClick={resetFilters}>
                  필터 초기화
                </button>
              ) : null}
            </div>
          </div>

          <div className={styles.filterDrawer} id="analysis-filter-fields" hidden={!filtersOpen}>
            <label>
              티어
              <select
                aria-label="통계 티어 필터"
                value={filters.tier}
                onChange={(event) => updateFilter('tier', event.target.value)}
              >
                <option value="all">전체</option>
                {tierOrder.map((tier) => (
                  <option key={tier} value={tier}>
                    {tierLabels[tier]}
                  </option>
                ))}
                <option value="unknown">미입력</option>
              </select>
            </label>
            <label>
              타입
              <select
                aria-label="통계 타입 필터"
                value={filters.type}
                onChange={(event) => updateFilter('type', event.target.value)}
              >
                <option value="all">전체</option>
                {Object.entries(combatTypeLabels).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              진영
              <select
                aria-label="통계 진영 필터"
                value={filters.side}
                onChange={(event) => updateFilter('side', event.target.value)}
              >
                <option value="all">전체</option>
                {Object.entries(sideLabels).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              특수장비
              <select
                aria-label="통계 특수장비 필터"
                value={filters.gear}
                onChange={(event) => updateFilter('gear', event.target.value)}
              >
                {[
                  ['all', '전체'],
                  ['ctp', 'CTP'],
                  ['obelisk', '오벨리스크'],
                  ['empty', '미장착'],
                  ['missing', '미입력'],
                  ['unrecognized', '분류 미확인'],
                ].map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <div className={styles.filterDrawerFooter}>
              <button type="button" className={styles.resetButton} onClick={resetFilters}>
                필터 초기화
              </button>
              <button type="button" className={styles.applyDrawerButton} onClick={() => setFiltersOpen(false)}>
                필터 패널 닫기 ({rows.length}명)
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {notice ? (
        <p role="status" className={styles.notice}>
          {notice}
        </p>
      ) : null}

      {isCharacterView && !unmeasured && !dataset.rows.length ? (
        <div className={styles.emptyState}>
          <Users size={28} aria-hidden="true" />
          <h2>{hasSavedButUnmatched ? '카탈로그와 연결된 캐릭터가 없습니다.' : '아직 집계할 캐릭터 저장값이 없습니다.'}</h2>
          <p>
            {hasSavedButUnmatched
              ? `저장 항목 ${dataset.savedEntryCount}개가 있지만 카탈로그 ID와 일치하지 않습니다. 입력 점검 탭에서 제외 항목을 확인해 주세요.`
              : '나의 캐릭터에서 티어·장비·유니폼을 입력하면 여기서 자동으로 집계됩니다.'}
          </p>
          <div className={styles.emptyStateActions}>
            {hasSavedButUnmatched ? (
              <button type="button" onClick={() => switchView('quality')}>
                입력 점검 보기
                <ArrowUpRight size={15} aria-hidden="true" />
              </button>
            ) : null}
            {onOpenCharacter ? (
              <button type="button" onClick={() => onOpenCharacter()}>
                나의 캐릭터 열기
                <ArrowUpRight size={15} aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {isCharacterView && !loading && dataset.rows.length > 0 && !rows.length ? (
        <div className={styles.emptyState}>
          <Search size={24} aria-hidden="true" />
          <h2>현재 필터에 해당하는 저장 캐릭터가 없습니다.</h2>
          <p>적용된 필터 조건을 일부 해제하거나 초기화해 주세요.</p>
          <button type="button" onClick={resetFilters}>
            필터 초기화
          </button>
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
          <div className={styles.extraPanels}>
            <div className={styles.kpiGrid} aria-label="핵심 세팅 지표">
              <KpiCard label="CTP 장착률" metric={ctp} icon={Swords} loading={status === 'loading'} unavailable={charUnavailable} focus="gear" onInspect={setSelection} />
              <KpiCard label="4성 이상 아티팩트" metric={artifact} icon={Gem} loading={status === 'loading'} unavailable={charUnavailable} focus="artifact" onInspect={setSelection} />
              <KpiCard label="유니폼 보유 비율" metric={uniform} icon={Shirt} loading={status === 'loading'} unavailable={charUnavailable} focus="uniform" onInspect={setSelection} />
            </div>

            <Panel
              title="티어별 캐릭터 분포"
              badge={`${formatNumber(rows.length)}명`}
              detail="항목을 클릭하면 해당 티어 캐릭터 명단을 바로 확인하고 편집할 수 있습니다."
            >
              <DistributionBars data={tierChartData} denominator={rows.length} focus="tier" onInspect={setSelection} />
            </Panel>

            {rows.length > 0 ? <GrowthDetailsSection rows={rows} charts={charts} onInspect={setSelection} /> : null}
          </div>
        ) : view === 'gear' ? (
          <GearUniformHub
            rows={rows}
            charts={charts}
            subView={gearSubView}
            onSubViewChange={(next) => updateSession({ gearSubView: next })}
            onInspect={setSelection}
          />
        ) : view === 'compare' ? (
          <div className={styles.extraPanels}>
            <SubTabList
              label="비교 분석 보기"
              idPrefix="analysis-compare"
              value={compareSubView}
              onChange={(next) => updateSession({ compareSubView: next })}
              items={[
                { key: 'groups', label: '그룹 비교' },
                { key: 'cross', label: '교차 통계' },
              ]}
            />
            <div
              role="tabpanel"
              tabIndex={0}
              id={`analysis-compare-panel-${compareSubView}`}
              aria-labelledby={`analysis-compare-tab-${compareSubView}`}
            >
              {compareSubView === 'groups' ? (
                <AnalysisComparison
                  rows={rows}
                  activeFilterCount={activeFilterCount}
                  totalSavedCount={dataset.rows.length}
                  state={comparison}
                  onStateChange={(next) => updateSession({ comparison: next })}
                  onInspect={setSelection}
                />
              ) : (
                <CrossStatisticsPanel rows={rows} onInspect={setSelection} />
              )}
            </div>
          </div>
        ) : (
          <QualityPanels rows={rows} dataset={dataset} onInspect={setSelection} />
        )}
      </div>

      {isCharacterView && view !== 'quality' ? (
        <footer className={styles.pageFootnote}>
          <button type="button" onClick={() => switchView('quality')}>
            집계 기준·입력 상태 보기
          </button>
        </footer>
      ) : null}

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

  const refresh = useCallback(() => {
    setSource(readAnalysisSource());
    setScoreSource(readAnalysisSource(undefined, scoreAnalysisStorageKey, 'array'));
  }, []);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (isAccountStorageEvent(event, myCharacterStorageKey) || isAccountStorageEvent(event, scoreAnalysisStorageKey)) refresh();
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    refresh();
    window.addEventListener('storage', onStorage);
    window.addEventListener('mff-data-hub:personal-data-hydrated', refresh);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('mff-data-hub:personal-data-hydrated', refresh);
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
      sessionState={sessionState}
      onSessionStateChange={onSessionStateChange}
      onRefresh={refresh}
      onOpenCharacter={onOpenCharacter}
      onOpenRecord={onOpenRecord}
    />
  );
}
