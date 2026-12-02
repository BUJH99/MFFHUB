'use client';

import { isAccountStorageEvent } from '@/lib/accountStorage';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3, ChevronDown, Download, Ellipsis, Filter, Gem, Info, LineChart, RefreshCw, Search, Shirt, Swords, Trophy, Users, type LucideIcon } from 'lucide-react';
import { catalogCharacters } from '@mff-data-hub/data';
import { getKstDateKey } from '@/lib/allianceBattle';
import { myCharacterStorageKey } from '@/lib/myCharacterBuild';
import { downloadAnalysisText } from '@/lib/analysisDownload';
import {
  analysisRowsCsv, buildAnalysisDataset, combatTypeLabels, emptyAnalysisFilters, formatNumber, formatPercent, matchesAnalysisFilters,
  readAnalysisSource, sideLabels, tierLabels, tierOrder, type AnalysisDataset, type AnalysisFilters, type AnalysisSource,
} from '@/lib/characterAnalysis';
import { buildAnalysisDistributions, evaluateMetric } from '@/lib/characterAnalysisMetrics';
import { buildSavedScoreAnalysis, emptyScoreAnalysis, scoreAnalysisStorageKey, type SavedScoreAnalysis } from '@/lib/characterAnalysisRecords';
import { AnalysisRecords } from '@/components/analysis/AnalysisRecords';
import { AnalysisComparison } from '@/components/analysis/AnalysisComparison';
import { AnalysisDetails } from '@/components/analysis/AnalysisDetails';
import { GearPanels, GrowthPanels, QualityPanels, UniformPanels, UruPanels } from '@/components/analysis/AnalysisExtraPanels';
import { DistributionChart, MetricRing, Panel, type InspectSelection } from '@/components/analysis/AnalysisCharts';
import styles from '@/components/analysis/Analysis.module.css';

const tabs = [
  { key: 'summary', label: '종합', icon: BarChart3 }, { key: 'growth', label: '육성·교차 통계', icon: Trophy },
  { key: 'gear', label: 'CTP·아티팩트', icon: Swords }, { key: 'uniform', label: '유니폼', icon: Shirt },
  { key: 'uru', label: '우루·ISO-8', icon: Gem }, { key: 'quality', label: '세팅·입력 점검', icon: Info },
  { key: 'records', label: '점수 기록', icon: LineChart },
] as const;
type ViewKey = (typeof tabs)[number]['key'];
type SourceStatus = AnalysisSource['status'] | 'loading';

function SummaryMetric({ label, value, suffix = '명', detail, denominator, percent, icon: Icon, children }: { label: string; value: string; suffix?: string; detail?: string; denominator?: number; percent?: number | null; icon: LucideIcon; children?: React.ReactNode }) {
  return <article className={styles.summaryMetric}><header><Icon size={20} aria-hidden="true" /><h3>{label}</h3></header>
    <div className={styles.metricContent}><div><strong>{value}<small>{value === '—' ? '' : suffix}</small></strong>{denominator !== undefined && value !== '—' ? <span className={styles.metricDenominator}>/ {denominator}명</span> : null}{detail ? <p>{detail}</p> : null}</div>{percent !== undefined ? <MetricRing value={percent} /> : null}{children}</div>
  </article>;
}

export function AnalysisDashboard({ dataset, status = 'ready', scores = emptyScoreAnalysis, scoreStatus = 'ready', onRefresh, onOpenCharacter }: { dataset: AnalysisDataset; status?: SourceStatus; scores?: SavedScoreAnalysis; scoreStatus?: SourceStatus; onRefresh?: () => void; onOpenCharacter?: (id?: string) => void }) {
  const [filters, setFilters] = useState<AnalysisFilters>(emptyAnalysisFilters);
  const [view, setView] = useState<ViewKey>('summary');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [selection, setSelection] = useState<InspectSelection | null>(null);
  const [notice, setNotice] = useState('');
  const rows = useMemo(() => dataset.rows.filter(row => matchesAnalysisFilters(row, filters)), [dataset.rows, filters]);
  const charts = useMemo(() => buildAnalysisDistributions(rows), [rows]);
  const ctp = evaluateMetric(rows, 'ctp'), uniform = evaluateMetric(rows, 'uniform'), artifact = evaluateMetric(rows, 'artifact4');
  const tierKnown = rows.filter(row => row.build.tier !== null).length;
  const activeFilters = Object.entries(filters).filter(([key, value]) => key === 'search' ? value.trim() : value !== 'all').length;
  const loading = status === 'loading';
  const unavailable = status === 'invalid' || status === 'unavailable';
  const unmeasured = loading || unavailable;
  const extraProps = { rows, charts, dataset, onInspect: setSelection };
  const updateFilter = (key: keyof AnalysisFilters, value: string) => { setFilters(current => ({ ...current, [key]: value })); setSelection(null); };
  const exportCsv = () => {
    downloadAnalysisText('mff-analysis-' + getKstDateKey() + '.csv', analysisRowsCsv(rows));
    setNotice('현재 필터의 캐릭터 ' + rows.length + '명을 CSV로 내려받았습니다.');
  };

  return <section className={styles.root} data-testid="owned-character-analysis" data-view={view} aria-busy={loading}>
    <header className={styles.pageHeading}><h1>통계 / 분석</h1></header>
    {(status === 'unavailable' || status === 'invalid') ? <div className={styles.errorBanner} role="alert"><Info size={18} /><p>저장 데이터를 읽지 못했습니다. 설정의 백업 또는 저장소 접근 상태를 확인해 주세요.</p><button type="button" onClick={onRefresh}>다시 읽기</button></div> : null}

    {view !== 'records' ? <section className={styles.filters} data-open={filtersOpen}>
      <button type="button" className={styles.mobileFilterToggle} aria-label={activeFilters ? '필터 ' + activeFilters : '필터'} aria-expanded={filtersOpen} aria-controls="analysis-filter-fields" onClick={() => setFiltersOpen(value => !value)}><Filter size={17} /><strong>필터{activeFilters ? ' ' + activeFilters : ''}</strong><span>검색 · 티어 · 타입 · 진영 · 장비</span><ChevronDown size={16} /></button>
      <div className={styles.filterFields} id="analysis-filter-fields">
        <span className={styles.filterTitle}><Filter size={16} />필터</span>
        <label className={styles.searchField}>캐릭터·유니폼<div><Search size={15} /><input aria-label="통계 캐릭터 검색" value={filters.search} onChange={event => updateFilter('search', event.target.value)} placeholder="이름 또는 장비 검색" /></div></label>
        <label>티어<select aria-label="통계 티어 필터" value={filters.tier} onChange={event => updateFilter('tier', event.target.value)}><option value="all">전체</option>{tierOrder.map(tier => <option key={tier} value={tier}>{tierLabels[tier]}</option>)}<option value="unknown">미입력</option></select></label>
        <label>타입<select aria-label="통계 타입 필터" value={filters.type} onChange={event => updateFilter('type', event.target.value)}><option value="all">전체</option>{Object.entries(combatTypeLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label>진영<select aria-label="통계 진영 필터" value={filters.side} onChange={event => updateFilter('side', event.target.value)}><option value="all">전체</option>{Object.entries(sideLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label>특수장비<select aria-label="통계 특수장비 필터" value={filters.gear} onChange={event => updateFilter('gear', event.target.value)}>{[['all', '전체'], ['ctp', 'CTP'], ['obelisk', '오벨리스크'], ['empty', '미장착'], ['missing', '미입력'], ['unrecognized', '분류 미확인']].map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <button type="button" className={styles.resetButton} onClick={() => { setFilters(emptyAnalysisFilters); setSelection(null); setFiltersOpen(false); }}><RefreshCw size={14} />필터 초기화</button>
        <button type="button" className={styles.mobileFilterApply} onClick={() => setFiltersOpen(false)}>결과 {rows.length}명 보기</button>
      </div>
    </section> : null}

    <div className={styles.toolbar}>
      <nav aria-label="통계 분석 보기" className={styles.tabs}>{tabs.map(tab => <button key={tab.key} type="button" aria-pressed={view === tab.key} onClick={() => { setView(tab.key); setSelection(null); }}><tab.icon size={14} aria-hidden="true" />{tab.label}</button>)}</nav>
      <div className={styles.toolbarActionMenu} onKeyDown={event => { if (event.key === 'Escape') setActionsOpen(false); }} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setActionsOpen(false); }}>
        <button type="button" className={styles.mobileActionsToggle} aria-label="통계 작업 메뉴" aria-expanded={actionsOpen} aria-controls="analysis-toolbar-actions" onClick={() => setActionsOpen(value => !value)}><Ellipsis size={20} /></button>
        <div className={styles.toolbarActions} id="analysis-toolbar-actions" data-open={actionsOpen}><button type="button" onClick={() => { onRefresh?.(); setActionsOpen(false); }} disabled={loading} aria-label="저장 데이터 새로 읽기"><RefreshCw size={15} /><span>새로 읽기</span></button><button type="button" onClick={() => { exportCsv(); setActionsOpen(false); }} disabled={!rows.length || view === 'records'}><Download size={15} />캐릭터 CSV</button></div>
      </div>
    </div>
    {notice ? <p role="status" className={styles.notice}>{notice}</p> : null}

    {view !== 'records' ? <div className={styles.summaryGrid}>
      <SummaryMetric label="전체 저장 캐릭터" value={unmeasured ? '—' : formatNumber(dataset.rows.length)} detail={'현재 필터 ' + rows.length + '명 / 카탈로그 ' + dataset.catalogCount + '명'} icon={Users} percent={unmeasured || !dataset.catalogCount ? null : dataset.rows.length / dataset.catalogCount * 100} />
      <SummaryMetric label="티어 분포" value={unmeasured ? '—' : formatNumber(tierKnown)} detail={rows.length > tierKnown ? '미입력 ' + (rows.length - tierKnown) + '명' : undefined} icon={Trophy}>
        <div className={styles.tierMini}>{charts.tier.filter(item => item.key !== 'unknown').map(item => <div key={item.key}><span>{item.key}</span><b>{item.value}명</b><progress max={Math.max(1, rows.length)} value={item.value} /><small>{rows.length ? formatPercent(item.value / rows.length * 100) : '—'}</small></div>)}</div>
      </SummaryMetric>
      <SummaryMetric label="CTP 장착" value={unmeasured || !ctp.known ? '—' : formatNumber(ctp.matched)} denominator={ctp.known} detail={ctp.unknown ? '미입력·미확인 ' + ctp.unknown + '명' : undefined} icon={Swords} percent={unmeasured ? null : ctp.percent} />
      <SummaryMetric label="유니폼 보유 캐릭터" value={unmeasured || !uniform.known ? '—' : formatNumber(uniform.matched)} denominator={uniform.known} detail={uniform.unknown ? '보유 여부 미확인 ' + uniform.unknown + '명' : undefined} icon={Shirt} percent={unmeasured ? null : uniform.percent} />
      <SummaryMetric label="4성 이상 아티팩트" value={unmeasured || !artifact.known ? '—' : formatNumber(artifact.matched)} denominator={artifact.known} detail={artifact.unknown ? '별 수 미입력 ' + artifact.unknown + '명' : undefined} icon={Gem} percent={unmeasured ? null : artifact.percent} />
    </div> : null}

    {!unmeasured && !dataset.rows.length && view !== 'records' ? <div className={styles.emptyState}><Users size={30} /><h2>아직 집계할 캐릭터 저장값이 없습니다.</h2>{onOpenCharacter ? <button type="button" onClick={() => onOpenCharacter()}>나의 캐릭터 열기<ArrowIcon /></button> : null}</div> : null}
    {!loading && dataset.rows.length > 0 && !rows.length && view !== 'records' ? <div className={styles.emptyState}><Search size={25} /><h2>현재 필터에 해당하는 저장 캐릭터가 없습니다.</h2><button type="button" onClick={() => setFilters(emptyAnalysisFilters)}>필터 초기화</button></div> : null}

    <div className={styles.activeView} data-testid={'analysis-view-' + view}>
      {view === 'records' ? <AnalysisRecords data={scores} unavailable={scoreStatus === 'invalid' || scoreStatus === 'unavailable'} /> : view === 'summary' ? <div className={styles.threeColumns}>
        <Panel title="티어별 캐릭터 분포" className={styles.compactPanel}><DistributionChart data={charts.tier} kind="bar" onInspect={setSelection} compact /></Panel>
        <Panel title="CTP 장착 종류" className={styles.compactPanel}><DistributionChart data={charts.ctp} onInspect={setSelection} compact /><p className={styles.chartFootnote}>오벨리스크 {rows.filter(row => row.gear.kind === 'obelisk').length}명 · 미장착 {rows.filter(row => row.gear.kind === 'empty').length}명 · 미입력/미확인 {ctp.unknown}명</p></Panel>
        <Panel title="보유 유니폼 등급" className={styles.compactPanel}><DistributionChart data={charts.uniform} unit="벌" totalLabel="기본 외형 제외" onInspect={setSelection} compact /></Panel>
      </div> : view === 'growth' ? <GrowthPanels {...extraProps} /> : view === 'gear' ? <GearPanels {...extraProps} /> : view === 'uniform' ? <UniformPanels {...extraProps} /> : view === 'uru' ? <UruPanels {...extraProps} /> : <QualityPanels {...extraProps} />}
    </div>
    {view !== 'records' ? <AnalysisComparison rows={rows} onInspect={setSelection} /> : null}
    <footer className={styles.pageFootnote}><button type="button" onClick={() => setView('quality')}>집계 기준·입력 상태 보기</button></footer>
    {selection ? <AnalysisDetails key={selection.title} selection={selection} rows={rows} onClose={() => setSelection(null)} onOpenCharacter={onOpenCharacter} /> : null}
  </section>;
}

function ArrowIcon() { return <ChevronDown size={15} className={styles.arrowIcon} aria-hidden="true" />; }

export function AnalysisSection({ onOpenCharacter }: { onOpenCharacter?: (id?: string) => void }) {
  const [source, setSource] = useState<{ status: SourceStatus; value: unknown }>({ status: 'loading', value: {} });
  const [scoreSource, setScoreSource] = useState<{ status: SourceStatus; value: unknown }>({ status: 'loading', value: [] });
  const refresh = useCallback(() => {
    setSource(readAnalysisSource());
    setScoreSource(readAnalysisSource(undefined, scoreAnalysisStorageKey, 'array'));
  }, []);
  useEffect(() => {
    const onStorage = (event: StorageEvent) => { if (isAccountStorageEvent(event, myCharacterStorageKey) || isAccountStorageEvent(event, scoreAnalysisStorageKey)) refresh(); };
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    refresh();
    window.addEventListener('storage', onStorage);
    window.addEventListener('mff-data-hub:personal-data-hydrated', refresh);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', onVisible);
    return () => { window.removeEventListener('storage', onStorage); window.removeEventListener('mff-data-hub:personal-data-hydrated', refresh); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', onVisible); };
  }, [refresh]);
  const dataset = useMemo(() => buildAnalysisDataset(catalogCharacters, source.value), [source.value]);
  const scores = useMemo(() => buildSavedScoreAnalysis(scoreSource.value), [scoreSource.value]);
  return <AnalysisDashboard dataset={dataset} status={source.status} scores={scores} scoreStatus={scoreSource.status} onRefresh={refresh} onOpenCharacter={onOpenCharacter} />;
}
