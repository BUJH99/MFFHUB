'use client';

import { useMemo, useState } from 'react';
import { ArrowLeftRight, ArrowUpRight, ChevronDown, Download, Info } from 'lucide-react';
import {
  combatTypeLabels,
  emptyAnalysisFilters,
  formatNumber,
  formatPercent,
  sideLabels,
  tierLabels,
  tierOrder,
  type AnalysisFilters,
  type AnalysisRow,
} from '@/lib/characterAnalysis';
import {
  comparisonCsv,
  comparisonGroups,
  comparisonMetrics,
  evaluateMetric,
  selectComparisonGroup,
  type ComparisonMetricKey,
  type MetricResult,
} from '@/lib/characterAnalysisMetrics';
import { downloadAnalysisText } from '@/lib/analysisDownload';
import { getKstDateKey } from '@/lib/allianceBattle';
import { comparisonMetricFocusMap, type Inspect } from './AnalysisCharts';
import styles from './Analysis.module.css';

export type ComparisonControlState = {
  a: string;
  b: string;
  customA: AnalysisFilters;
  customB: AnalysisFilters;
  allMetrics: boolean;
  expandedMetric: ComparisonMetricKey | null;
};

export const defaultComparisonState: ComparisonControlState = {
  a: 'T4',
  b: 'nonT4',
  customA: emptyAnalysisFilters,
  customB: emptyAnalysisFilters,
  allMetrics: false,
  expandedMetric: 'ctp',
};

function CustomGroup({
  name,
  value,
  onChange,
}: {
  name: string;
  value: AnalysisFilters;
  onChange: (value: AnalysisFilters) => void;
}) {
  return (
    <div className={styles.customGroup}>
      <label>
        티어
        <select
          aria-label={name + ' 직접 티어'}
          value={value.tier}
          onChange={(event) => onChange({ ...value, tier: event.target.value })}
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
          aria-label={name + ' 직접 타입'}
          value={value.type}
          onChange={(event) => onChange({ ...value, type: event.target.value })}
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
          aria-label={name + ' 직접 진영'}
          value={value.side}
          onChange={(event) => onChange({ ...value, side: event.target.value })}
        >
          <option value="all">전체</option>
          {Object.entries(sideLabels).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

export function ComparisonBar({
  result,
  label,
  group,
  onInspect,
}: {
  result: MetricResult;
  label: string;
  group: 'a' | 'b';
  onInspect: Inspect;
}) {
  const focus = comparisonMetricFocusMap[result.key];
  return (
    <button
      type="button"
      className={styles.comparisonBar}
      data-group={group}
      disabled={result.matched === 0}
      onClick={() =>
        onInspect({
          title: label + ' · ' + result.label,
          ids: result.matchedIds,
          detail:
            '충족 ' +
            result.matched +
            '명 / 확인된 입력 ' +
            result.known +
            '명 · 미입력 ' +
            result.unknown +
            '명 별도',
          focus,
        })
      }
      aria-label={
        label +
        ' ' +
        result.label +
        ' ' +
        result.matched +
        '명, 확인 ' +
        result.known +
        '명, 미입력 ' +
        result.unknown +
        '명'
      }
    >
      <span className={styles.comparisonGroupBadge} data-group={group}>
        {label}
      </span>
      <span className={styles.comparisonBarVisual}>
        {result.percent === null ? (
          <span className={styles.noMeasurement}>확인된 입력 없음</span>
        ) : (
          <span className={styles.comparisonTrack} aria-hidden="true">
            <span
              className={styles.comparisonFill}
              data-group={group}
              style={{ width: `${result.percent === 0 ? 0 : Math.max(2, result.percent)}%` }}
            />
          </span>
        )}
      </span>
      <strong className={styles.comparisonFigure}>
        <span>{result.percent === null ? '—' : formatPercent(result.percent)}</span>
        <small>{result.known ? `${result.matched}/${result.known}명` : `미입력 ${result.unknown}명`}</small>
      </strong>
    </button>
  );
}

export function AnalysisComparison({
  rows,
  activeFilterCount = 0,
  totalSavedCount,
  state,
  onStateChange,
  onInspect,
}: {
  rows: readonly AnalysisRow[];
  activeFilterCount?: number;
  totalSavedCount?: number;
  state?: ComparisonControlState;
  onStateChange?: (next: ComparisonControlState) => void;
  onInspect: Inspect;
}) {
  const [localState, setLocalState] = useState<ComparisonControlState>(defaultComparisonState);
  const [exportNotice, setExportNotice] = useState('');
  const current = state ?? localState;
  const update = (patch: Partial<ComparisonControlState>) => {
    const next = { ...current, ...patch };
    if (onStateChange) onStateChange(next);
    else setLocalState(next);
  };

  const groupA = useMemo(() => selectComparisonGroup(rows, current.a, current.customA), [rows, current.a, current.customA]);
  const groupB = useMemo(() => selectComparisonGroup(rows, current.b, current.customB), [rows, current.b, current.customB]);
  const groupOptions = useMemo(
    () =>
      comparisonGroups.map((item) =>
        item.key === 'all' && activeFilterCount > 0 ? { ...item, label: '현재 필터의 전체 캐릭터' } : item,
      ),
    [activeFilterCount],
  );
  const labelA = groupOptions.find((item) => item.key === current.a)?.label ?? '그룹 A';
  const labelB = groupOptions.find((item) => item.key === current.b)?.label ?? '그룹 B';

  const overlapCount = useMemo(() => {
    if (!groupA.length || !groupB.length) return 0;
    const setA = new Set(groupA.map((row) => row.id));
    return groupB.filter((row) => setA.has(row.id)).length;
  }, [groupA, groupB]);

  const visibleMetrics = current.allMetrics
    ? comparisonMetrics
    : comparisonMetrics.filter((item) => ['ctp', 'artifact4'].includes(item.key));

  return (
    <section
      className={styles.comparison}
      aria-labelledby="analysis-comparison-title"
      data-testid="analysis-group-comparison"
    >
      <header className={styles.comparisonHeading}>
        <div>
          <h2 id="analysis-comparison-title">그룹 비교 분석</h2>
          <p className={styles.comparisonScopeNote}>
            {activeFilterCount > 0
              ? `현재 필터 적용 대상 ${rows.length}명${totalSavedCount !== undefined ? ` (전체 ${totalSavedCount}명 중)` : ''} 안에서 A·B 그룹을 비교합니다.`
              : `저장된 캐릭터 ${rows.length}명 안에서 두 조건의 세팅 비율을 비교합니다.`}
          </p>
        </div>
        <button
          type="button"
          className={styles.inlineExport}
          disabled={!rows.length}
          onClick={() => {
            downloadAnalysisText(
              'mff-group-comparison-' + getKstDateKey() + '.csv',
              comparisonCsv(
                groupA,
                groupB,
                current.a === 'custom' ? JSON.stringify(current.customA) : labelA,
                current.b === 'custom' ? JSON.stringify(current.customB) : labelB,
              ),
            );
            setExportNotice('두 그룹의 14개 지표를 CSV로 내려받았습니다.');
          }}
        >
          <Download size={14} aria-hidden="true" />
          비교 CSV (14개 지표)
        </button>
      </header>

      {exportNotice ? (
        <p className={styles.notice} role="status">
          {exportNotice}
        </p>
      ) : null}

      <div className={styles.groupControls}>
        <div className={styles.groupControl} data-group="a">
          <label>
            <span className={styles.groupDot} data-group="a" aria-hidden="true" />
            <span className={styles.groupTag}>그룹 A</span>
            <select
              aria-label="비교 그룹 A"
              value={current.a}
              onChange={(event) => update({ a: event.target.value })}
            >
              {groupOptions.map((item) => (
                <option key={item.key} value={item.key}>
                  {item.label}
                </option>
              ))}
            </select>
            <strong data-testid="analysis-group-a-count">{groupA.length}명</strong>
          </label>
          {current.a === 'custom' ? (
            <CustomGroup name="그룹 A" value={current.customA} onChange={(customA) => update({ customA })} />
          ) : null}
        </div>

        <button
          type="button"
          className={styles.swapButton}
          aria-label="비교 그룹 바꾸기"
          title="그룹 A와 그룹 B 바꾸기"
          onClick={() =>
            update({
              a: current.b,
              b: current.a,
              customA: current.customB,
              customB: current.customA,
            })
          }
        >
          <ArrowLeftRight size={16} aria-hidden="true" />
        </button>

        <div className={styles.groupControl} data-group="b">
          <label>
            <span className={styles.groupDot} data-group="b" aria-hidden="true" />
            <span className={styles.groupTag}>그룹 B</span>
            <select
              aria-label="비교 그룹 B"
              value={current.b}
              onChange={(event) => update({ b: event.target.value })}
            >
              {groupOptions.map((item) => (
                <option key={item.key} value={item.key}>
                  {item.label}
                </option>
              ))}
            </select>
            <strong data-testid="analysis-group-b-count">{groupB.length}명</strong>
          </label>
          {current.b === 'custom' ? (
            <CustomGroup name="그룹 B" value={current.customB} onChange={(customB) => update({ customB })} />
          ) : null}
        </div>
      </div>

      {rows.length > 0 && (groupA.length === 0 || groupB.length === 0) ? (
        <p className={styles.contextHint} role="note">
          <Info size={14} aria-hidden="true" />
          {groupA.length === 0 && groupB.length === 0
            ? '두 비교 그룹 모두 해당하는 캐릭터가 없습니다. 상단 필터나 그룹 조건을 조정해 보세요.'
            : `${groupA.length === 0 ? `그룹 A(${labelA})` : `그룹 B(${labelB})`}에 해당하는 캐릭터가 0명입니다.${activeFilterCount > 0 ? ' 상단 전역 필터가 먼저 적용되어 제외되었을 수 있습니다.' : ''}`}
        </p>
      ) : overlapCount > 0 ? (
        <p className={styles.contextHint} role="note">
          <Info size={14} aria-hidden="true" />
          두 그룹에 공통으로 포함된 캐릭터가 {overlapCount}명 있습니다.
        </p>
      ) : null}

      <div className={styles.comparisonList}>
        {visibleMetrics.map((metric) => {
          const resultA = evaluateMetric(groupA, metric.key);
          const resultB = evaluateMetric(groupB, metric.key);
          const difference =
            resultA.percent === null || resultB.percent === null ? null : resultA.percent - resultB.percent;
          const isOpen = current.expandedMetric === metric.key;
          const focus = comparisonMetricFocusMap[metric.key];
          const deltaTone =
            difference === null ? 'neutral' : Math.abs(difference) < 0.05 ? 'even' : difference > 0 ? 'positive' : 'negative';

          return (
            <article
              key={metric.key}
              className={styles.comparisonCard}
              data-expanded={isOpen}
              data-testid={'analysis-compare-' + metric.key}
            >
              <div className={styles.comparisonCardHeader}>
                <button
                  type="button"
                  className={styles.metricToggleButton}
                  aria-expanded={isOpen}
                  aria-controls={isOpen ? `compare-detail-${metric.key}` : undefined}
                  onClick={() => update({ expandedMetric: isOpen ? null : metric.key })}
                >
                  <ChevronDown size={16} aria-hidden="true" />
                  <span>{metric.label}</span>
                </button>
                <span className={styles.deltaBadge} data-tone={deltaTone}>
                  {difference === null
                    ? '비교 입력 필요'
                    : Math.abs(difference) < 0.05
                      ? '차이 없음'
                      : `${difference > 0 ? '+' : ''}${formatNumber(difference, 1)}%p`}
                </span>
              </div>

              <div className={styles.pairedBars}>
                <ComparisonBar result={resultA} label="A" group="a" onInspect={onInspect} />
                <ComparisonBar result={resultB} label="B" group="b" onInspect={onInspect} />
                <div className={styles.barScale} aria-hidden="true">
                  <span>0%</span>
                  <span>50%</span>
                  <span>100%</span>
                </div>
                {resultA.unknown > 0 || resultB.unknown > 0 ? (
                  <p className={styles.metricMissing}>
                    미입력·미확인 제외: A {resultA.unknown}명 / B {resultB.unknown}명
                  </p>
                ) : null}
              </div>

              {isOpen ? (
                <div className={styles.inlineDetail} id={`compare-detail-${metric.key}`}>
                  <p className={styles.inlineDetailDesc}>{metric.detail}</p>
                  <div className={styles.inlineDetailGrid}>
                    {[
                      { group: 'a' as const, label: `A · ${labelA}`, result: resultA },
                      { group: 'b' as const, label: `B · ${labelB}`, result: resultB },
                    ].map(({ group, label, result }) => (
                      <div key={group} className={styles.inlineDetailGroup} data-group={group}>
                        <div className={styles.inlineDetailGroupHead}>
                          <span className={styles.groupDot} data-group={group} aria-hidden="true" />
                          <strong>{label}</strong>
                          <span>{result.known ? `${result.matched}/${result.known}명` : '확인 없음'}</span>
                        </div>
                        <div className={styles.resultPills}>
                          {[
                            { tone: 'matched', label: '충족', ids: result.matchedIds },
                            { tone: 'unmatched', label: '미충족', ids: result.unmatchedIds },
                            { tone: 'unknown', label: '미입력·미확인', ids: result.unknownIds },
                          ].map((pill) => (
                            <button
                              key={pill.label}
                              type="button"
                              className={styles.resultPill}
                              data-tone={pill.tone}
                              disabled={!pill.ids.length}
                              onClick={() =>
                                onInspect({
                                  title: `${label} · ${result.label} · ${pill.label}`,
                                  ids: pill.ids,
                                  detail: metric.detail,
                                  focus,
                                })
                              }
                            >
                              <span>{pill.label}</span>
                              <b>{pill.ids.length}명</b>
                              <ArrowUpRight size={12} aria-hidden="true" />
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </article>
          );
        })}

        <button
          type="button"
          className={styles.showAll}
          aria-expanded={current.allMetrics}
          onClick={() => update({ allMetrics: !current.allMetrics })}
        >
          <ChevronDown size={15} aria-hidden="true" />
          {current.allMetrics ? '핵심 2개 지표만 보기' : '비교 지표 14개 모두 보기'}
        </button>
      </div>
    </section>
  );
}
