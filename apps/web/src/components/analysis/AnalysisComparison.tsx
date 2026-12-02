'use client';

import { useMemo, useState } from 'react';
import { ArrowLeftRight, ArrowUpRight, ChevronDown, Download, Info } from 'lucide-react';
import { combatTypeLabels, emptyAnalysisFilters, formatNumber, formatPercent, sideLabels, tierLabels, tierOrder, type AnalysisFilters, type AnalysisRow } from '@/lib/characterAnalysis';
import { comparisonCsv, comparisonGroups, comparisonMetrics, evaluateMetric, selectComparisonGroup, type ComparisonMetricKey, type MetricResult } from '@/lib/characterAnalysisMetrics';
import { downloadAnalysisText } from '@/lib/analysisDownload';
import { getKstDateKey } from '@/lib/allianceBattle';
import { type Inspect } from './AnalysisCharts';
import styles from './Analysis.module.css';

function CustomGroup({ name, value, onChange }: { name: string; value: AnalysisFilters; onChange: (value: AnalysisFilters) => void }) {
  return <div className={styles.customGroup}>
    <label>티어<select aria-label={name + ' 직접 티어'} value={value.tier} onChange={event => onChange({ ...value, tier: event.target.value })}><option value="all">전체</option>{tierOrder.map(tier => <option key={tier} value={tier}>{tierLabels[tier]}</option>)}<option value="unknown">미입력</option></select></label>
    <label>타입<select aria-label={name + ' 직접 타입'} value={value.type} onChange={event => onChange({ ...value, type: event.target.value })}><option value="all">전체</option>{Object.entries(combatTypeLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
    <label>진영<select aria-label={name + ' 직접 진영'} value={value.side} onChange={event => onChange({ ...value, side: event.target.value })}><option value="all">전체</option>{Object.entries(sideLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
  </div>;
}

export function ComparisonBar({ result, label, group, onInspect }: { result: MetricResult; label: string; group: 'a' | 'b'; onInspect: Inspect }) {
  return <button type="button" className={styles.comparisonBar} data-group={group} disabled={result.matched === 0}
    onClick={() => onInspect({ title: label + ' · ' + result.label, ids: result.matchedIds, detail: '충족 ' + result.matched + '명 / 확인된 입력 ' + result.known + '명 · 미입력 ' + result.unknown + '명 별도' })}
    aria-label={label + ' ' + result.label + ' ' + result.matched + '명, 확인 ' + result.known + '명, 미입력 ' + result.unknown + '명'}>
    <span className={styles.comparisonGroupLabel}>{label}</span>
    {result.percent === null ? <span className={styles.noMeasurement}>확인된 입력 없음</span> : <progress max={100} value={result.percent} />}
    <strong>{result.known ? result.matched + ' / ' + result.known + '명' : '—'}<small>{result.percent === null ? '미입력 ' + result.unknown + '명' : formatPercent(result.percent)}</small></strong>
  </button>;
}

export function AnalysisComparison({ rows, onInspect }: { rows: readonly AnalysisRow[]; onInspect: Inspect }) {
  const [a, setA] = useState('T4'), [b, setB] = useState('nonT4');
  const [customA, setCustomA] = useState<AnalysisFilters>(emptyAnalysisFilters);
  const [customB, setCustomB] = useState<AnalysisFilters>(emptyAnalysisFilters);
  const [allMetrics, setAllMetrics] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [selectedMetric, setSelectedMetric] = useState<ComparisonMetricKey>('ctp');
  const [exportNotice, setExportNotice] = useState('');
  const groupA = useMemo(() => selectComparisonGroup(rows, a, customA), [rows, a, customA]);
  const groupB = useMemo(() => selectComparisonGroup(rows, b, customB), [rows, b, customB]);
  const labelA = comparisonGroups.find(item => item.key === a)?.label ?? '그룹 A';
  const labelB = comparisonGroups.find(item => item.key === b)?.label ?? '그룹 B';
  const visibleMetrics = allMetrics ? comparisonMetrics : comparisonMetrics.filter(item => ['ctp', 'artifact4'].includes(item.key));
  const selectedA = evaluateMetric(groupA, selectedMetric), selectedB = evaluateMetric(groupB, selectedMetric);
  const selectedDefinition = comparisonMetrics.find(item => item.key === selectedMetric)!;

  return <section className={styles.comparison} aria-labelledby="analysis-comparison-title" data-testid="analysis-group-comparison">
    <header className={styles.comparisonHeading}><div><h2 id="analysis-comparison-title">그룹 비교 분석</h2></div><span><button type="button" className={styles.inlineExport} disabled={!rows.length} onClick={() => { downloadAnalysisText('mff-group-comparison-' + getKstDateKey() + '.csv', comparisonCsv(groupA, groupB, a === 'custom' ? JSON.stringify(customA) : labelA, b === 'custom' ? JSON.stringify(customB) : labelB)); setExportNotice('두 그룹의 14개 지표를 CSV로 내려받았습니다.'); }}><Download size={13} />비교 CSV</button></span></header>
    {exportNotice ? <p className={styles.notice} role="status">{exportNotice}</p> : null}
    <div className={styles.groupControls}>
      <div className={styles.groupControl} data-group="a"><label><i />그룹 A<select aria-label="비교 그룹 A" value={a} onChange={event => setA(event.target.value)}>{comparisonGroups.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}</select><strong data-testid="analysis-group-a-count">{groupA.length}명</strong></label>{a === 'custom' ? <CustomGroup name="그룹 A" value={customA} onChange={setCustomA} /> : null}</div>
      <button type="button" className={styles.swapButton} aria-label="비교 그룹 바꾸기" onClick={() => { setA(b); setB(a); setCustomA(customB); setCustomB(customA); }}><ArrowLeftRight size={17} /></button>
      <div className={styles.groupControl} data-group="b"><label><i />그룹 B<select aria-label="비교 그룹 B" value={b} onChange={event => setB(event.target.value)}>{comparisonGroups.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}</select><strong data-testid="analysis-group-b-count">{groupB.length}명</strong></label>{b === 'custom' ? <CustomGroup name="그룹 B" value={customB} onChange={setCustomB} /> : null}</div>
    </div>
    <div className={styles.comparisonBody}>
      <div className={styles.comparisonRows}>
        {visibleMetrics.map(metric => {
          const resultA = evaluateMetric(groupA, metric.key), resultB = evaluateMetric(groupB, metric.key);
          const difference = resultA.percent === null || resultB.percent === null ? null : resultA.percent - resultB.percent;
          return <article key={metric.key} className={styles.comparisonMetric} data-selected={selectedMetric === metric.key} data-testid={'analysis-compare-' + metric.key}>
            <div className={styles.metricDefinition}><h3><button type="button" aria-label={metric.label + ' 비교 상세 선택'} aria-pressed={selectedMetric === metric.key} onClick={() => { setSelectedMetric(metric.key); setInspectorOpen(true); }}>{metric.label}<Info size={13} aria-hidden="true" /></button></h3><small>{difference === null ? '비교 가능한 입력 필요' : 'A − B ' + (difference > 0 ? '+' : '') + formatNumber(difference, 1) + '%p'}</small></div>
            <div className={styles.pairedBars}><ComparisonBar result={resultA} label="A" group="a" onInspect={onInspect} /><ComparisonBar result={resultB} label="B" group="b" onInspect={onInspect} />
              <div className={styles.barScale} aria-hidden="true"><span>0%</span><span>50%</span><span>100%</span></div>
              {(resultA.unknown > 0 || resultB.unknown > 0) ? <p className={styles.metricMissing}>미입력·미확인 제외: A {resultA.unknown}명 / B {resultB.unknown}명</p> : null}
            </div>
          </article>;
        })}
        <button type="button" className={styles.showAll} aria-expanded={allMetrics} onClick={() => setAllMetrics(value => !value)}><ChevronDown size={15} />{allMetrics ? '핵심 2개 지표만 보기' : '비교 지표 14개 모두 보기'}</button>
      </div>
      <aside className={styles.comparisonInspector} data-open={inspectorOpen}>
        <button type="button" className={styles.inspectorToggle} aria-expanded={inspectorOpen} aria-controls="analysis-comparison-inspector" onClick={() => setInspectorOpen(value => !value)}>선택 항목 결과<ChevronDown size={18} /></button>
        <div className={styles.inspectorContent} id="analysis-comparison-inspector">
        <label>선택 항목 결과<select aria-label="비교 상세 지표" value={selectedMetric} onChange={event => setSelectedMetric(event.target.value as ComparisonMetricKey)}>{comparisonMetrics.map(metric => <option key={metric.key} value={metric.key}>{metric.label}</option>)}</select></label>
        {[{ label: 'A · ' + labelA, value: selectedA }, { label: 'B · ' + labelB, value: selectedB }].map(({ label, value }) => <section key={label} className={styles.groupResult}>
          <h4>{label}</h4><strong>{value.known ? value.matched + ' / ' + value.known + '명' : '확인된 입력 없음'} <small>{formatPercent(value.percent)}</small></strong>
          <div className={styles.resultActions}>{[{ label: '충족', ids: value.matchedIds }, { label: '미충족', ids: value.unmatchedIds }, { label: '미입력·미확인', ids: value.unknownIds }].map(result => <button key={result.label} type="button" disabled={!result.ids.length} onClick={() => onInspect({ title: label + ' · ' + value.label + ' · ' + result.label, ids: result.ids })}>{result.label}<b>{result.ids.length}명</b><ArrowUpRight size={13} /></button>)}</div>
        </section>)}
        <details className={styles.inspectorHelp}><summary>지표 정의·비교 기준</summary><p className={styles.inspectorDefinition}>{selectedDefinition.detail}</p></details>
        </div>
      </aside>
    </div>
  </section>;
}
