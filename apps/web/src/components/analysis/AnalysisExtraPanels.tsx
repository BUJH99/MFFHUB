'use client';

import { useMemo, useState, type CSSProperties } from 'react';
import { ArrowUpRight, CheckCircle2, HelpCircle, MinusCircle, Table2 } from 'lucide-react';
import {
  comparisonMetrics,
  crossMetricKeys,
  fieldCoverage,
  recognizedCtpCount,
  setupChecks,
  tierSettingMatrix,
  typeCtpMatrix,
  typeTierMatrix,
  uruSlotDistribution,
  type buildAnalysisDistributions,
  type ComparisonMetricKey,
} from '@/lib/characterAnalysisMetrics';
import { formatPercent, numericalSummary, type AnalysisDataset, type AnalysisRow } from '@/lib/characterAnalysis';
import { comparisonMetricFocusMap, CountStats, DistributionBars, EmptyChart, Panel, SegmentedBar, SubTabList, type DistributionBarItem, type Inspect, type InspectFocus } from './AnalysisCharts';
import styles from './Analysis.module.css';

type Distributions = ReturnType<typeof buildAnalysisDistributions>;
type Props = { rows: readonly AnalysisRow[]; charts: Distributions; dataset: AnalysisDataset; onInspect: Inspect };

export type GearSubView = 'equipment' | 'uniform' | 'uru';
export type CrossSubView = 'typeTier' | 'tierSetting' | 'typeGear';

const fieldFocusMap: Record<string, InspectFocus> = {
  tier: 'tier',
  level: 'level',
  gear: 'gear',
  artifact: 'artifact',
  typeEnhancement: 'enhancement',
  elite: 'elite',
  uniform: 'uniform',
  iso8: 'iso8',
  uru: 'uru',
  appearance: 'uniform',
};

const checkFocusMap: Record<string, InspectFocus> = {
  't4-gear': 'gear',
  'gear-unknown': 'gear',
  'artifact-missing': 'artifact',
  'uniform-rank': 'uniform',
  'uniform-selected': 'uniform',
  'uru-partial': 'uru',
  'elite-level': 'elite',
  invalid: 'general',
};

function heatCellStyle(ratio: number): CSSProperties | undefined {
  if (ratio <= 0) return undefined;
  const alpha = Math.min(0.24, 0.06 + ratio * 0.18);
  return { '--cell-heat': `${Math.round(alpha * 100)}%` } as CSSProperties;
}

const descendingAccentRamp = ['#08694c', '#1b8263', '#3fa083', '#73bda7', '#a7d6c8', '#cbe4dc', '#dde7e4'];

function applySemanticRamp<T extends { key: string; color: string }>(
  items: T[],
  neutralKeys: readonly string[] = ['unknown'],
): T[] {
  let rank = 0;
  return items.map((item) => {
    if (neutralKeys.includes(item.key)) {
      return { ...item, color: item.key === 'unknown' ? '#d1d9e0' : '#b7c4cf' };
    }
    const color = descendingAccentRamp[Math.min(rank, descendingAccentRamp.length - 1)];
    rank += 1;
    return { ...item, color };
  });
}

export function GrowthDetailsSection({ rows, charts, onInspect }: Pick<Props, 'rows' | 'charts' | 'onInspect'>) {
  const levels = numericalSummary(rows.map((row) => row.build.level));
  const enhancement = numericalSummary(rows.map((row) => row.build.typeEnhancement));
  const elite = numericalSummary(rows.filter((row) => row.build.eliteGearUnlocked === true).map((row) => row.build.eliteGearLevel));
  const orderedLevels = useMemo(() => {
    const order = ['80', '70s', '70', '60s', 'under60', 'unknown'];
    return applySemanticRamp(
      [...charts.level]
        .sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key))
        .filter((item) => item.key !== 'unknown' || item.value > 0),
    );
  }, [charts.level]);
  const orderedEnhancement = useMemo(
    () =>
      applySemanticRamp(
        [...charts.enhancement]
          .sort((a, b) => {
            if (a.key === 'unknown') return 1;
            if (b.key === 'unknown') return -1;
            return Number(b.key) - Number(a.key);
          })
          .filter((item) => item.key !== 'unknown' || item.value > 0),
        ['0', 'unknown'],
      ),
    [charts.enhancement],
  );
  const eliteLevels = useMemo(
    () =>
      applySemanticRamp(
        [...charts.eliteLevel].reverse().filter((item) => item.key !== 'unknown' || item.value > 0),
        ['0', 'unknown'],
      ),
    [charts.eliteLevel],
  );

  return (
    <section className={styles.sectionBlock} aria-labelledby="analysis-growth-heading">
      <header className={styles.sectionBlockHeader}>
        <div>
          <h2 id="analysis-growth-heading">육성 상세</h2>
          <p>레벨·타입강화·엘리트장비와 타입·진영 구성을 확인합니다.</p>
        </div>
      </header>

      <CountStats
        entries={[
          { label: '평균 레벨', value: levels.average, detail: `입력 ${levels.count}명` },
          { label: '중앙값 레벨', value: levels.median, detail: levels.min !== null && levels.max !== null ? `${levels.min}–${levels.max}` : undefined },
          { label: '평균 타입강화', value: enhancement.average, unit: '단계', detail: `입력 ${enhancement.count}명` },
          { label: '개방 엘리트 평균', value: elite.average, unit: 'Lv', detail: `개방·레벨 확인 ${elite.count}명` },
        ]}
      />

      <div className={styles.twoColumns}>
        <Panel title="레벨 구간" badge="명" detail="구간 폭이 다르므로 구간별 캐릭터 수로 표시합니다.">
          <DistributionBars data={orderedLevels} denominator={rows.length} focus="level" onInspect={onInspect} />
        </Panel>
        <Panel title="타입강화 단계" badge="명" detail="높은 단계부터 내림차순으로 정렬했습니다.">
          <DistributionBars data={orderedEnhancement} denominator={rows.length} focus="enhancement" onInspect={onInspect} />
        </Panel>
      </div>

      <div className={styles.threeColumns}>
        <Panel title="타입 분포" badge="명">
          <SegmentedBar data={charts.type.filter((item) => item.key !== 'Unknown' || item.value > 0)} focus="tier" onInspect={onInspect} />
        </Panel>
        <Panel title="진영 분포" badge="명">
          <SegmentedBar data={charts.side.filter((item) => item.key !== 'Unknown' || item.value > 0)} focus="tier" onInspect={onInspect} />
        </Panel>
        <Panel title="엘리트장비 개방" badge="명">
          <SegmentedBar data={charts.elite.filter((item) => item.key !== 'unknown' || item.value > 0)} focus="elite" onInspect={onInspect} />
        </Panel>
      </div>

      {rows.some((row) => row.build.eliteGearUnlocked === true) ? (
        <Panel title="개방된 엘리트장비 레벨" badge="명" detail="개방으로 저장된 캐릭터만 집계합니다.">
          <DistributionBars data={eliteLevels} focus="elite" onInspect={onInspect} />
        </Panel>
      ) : null}
    </section>
  );
}

export function GearUniformHub({
  rows,
  charts,
  subView,
  onSubViewChange,
  onInspect,
}: Pick<Props, 'rows' | 'charts' | 'onInspect'> & {
  subView: GearSubView;
  onSubViewChange: (next: GearSubView) => void;
}) {
  const ctpCount = rows.filter((row) => row.gear.kind === 'ctp').length;
  const obeliskCount = rows.filter((row) => row.gear.kind === 'obelisk').length;
  const emptyGearCount = rows.filter((row) => row.gear.kind === 'empty').length;
  const artifactSummary = numericalSummary(
    rows.filter((row) => row.build.artifactStars !== null && row.build.artifactStars > 0).map((row) => row.build.artifactStars),
  );
  const artifactOrdered = useMemo(() => {
    const order = ['6', '5', '4', '3', '0', 'unknown'];
    return applySemanticRamp(
      [...charts.artifact]
        .sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key))
        .filter((item) => item.key !== 'unknown' || item.value > 0),
      ['0', 'unknown'],
    );
  }, [charts.artifact]);

  const uniforms = rows.flatMap((row) => row.uniforms);
  const ownedUniforms = uniforms.filter((item) => item.owned === true);
  const distinctUniformOwners = rows.filter((row) => row.uniforms.some((item) => item.owned)).length;

  const knownSlots = rows.reduce((sum, row) => sum + row.uru.knownSlots, 0);
  const equippedUru = rows.reduce((sum, row) => sum + row.uru.equipped, 0);
  const normalUru = rows.reduce((sum, row) => sum + row.uru.normal, 0);
  const odinCount = rows.filter((row) => row.uru.source !== 'missing').reduce((sum, row) => sum + row.uru.odin, 0);
  const fullUruRows = rows.filter((row) => row.uru.knownSlots === 20);
  const avgUru = numericalSummary(fullUruRows.map((row) => row.uru.equipped));
  const normalUruDist = useMemo(() => [...uruSlotDistribution(rows, 'normal')].sort((a, b) => b.value - a.value), [rows]);
  const odinUruDist = useMemo(() => [...uruSlotDistribution(rows, 'odin')].sort((a, b) => b.value - a.value), [rows]);
  const iso8Ordered = useMemo(
    () =>
      [...charts.iso8]
        .filter((item) => item.value > 0)
        .sort((a, b) => {
          if (a.key === 'unknown') return 1;
          if (b.key === 'unknown') return -1;
          return b.value - a.value;
        }),
    [charts.iso8],
  );

  return (
    <div className={styles.extraPanels}>
      <SubTabList
        label="장비 및 유니폼 세부 보기"
        idPrefix="analysis-gear"
        value={subView}
        onChange={onSubViewChange}
        items={[
          { key: 'equipment', label: '특수장비 · 아티팩트' },
          { key: 'uniform', label: '유니폼' },
          { key: 'uru', label: '우루 · ISO-8' },
        ]}
      />

      <div
        role="tabpanel"
        tabIndex={0}
        id={`analysis-gear-panel-${subView}`}
        aria-labelledby={`analysis-gear-tab-${subView}`}
      >
      {subView === 'equipment' ? (
        <div className={styles.extraPanels}>
          <CountStats
            entries={[
              { label: 'CTP 장착', value: ctpCount, unit: '명' },
              { label: '오벨리스크', value: obeliskCount, unit: '명' },
              { label: '명시적 미장착', value: emptyGearCount, unit: '명' },
              { label: '장착 아티팩트 평균', value: artifactSummary.average, unit: '성', detail: `장착·별 수 확인 ${artifactSummary.count}명` },
            ]}
          />
          <div className={styles.twoColumns}>
            <Panel title="특수장비 상태" badge="명">
              <SegmentedBar data={charts.gear} focus="gear" onInspect={onInspect} />
            </Panel>
            <Panel title="아티팩트 별 분포" badge="명" detail="6성부터 내림차순으로 정렬했습니다.">
              <DistributionBars data={artifactOrdered} denominator={rows.length} focus="artifact" onInspect={onInspect} />
            </Panel>
          </div>
          <div className={styles.twoColumns}>
            <Panel title="CTP 종류별 장착" badge="명" detail="캐릭터 장착값 기준 · 인벤토리 재고와 별도">
              <DistributionBars
                data={charts.ctp}
                denominator={Math.max(1, ctpCount)}
                scale="max"
                initialLimit={7}
                focus="gear"
                onInspect={onInspect}
              />
            </Panel>
            <div className={styles.stackColumn}>
              <Panel title="CTP 등급" badge="개" detail={`장착 CTP ${ctpCount}개 기준`}>
                <SegmentedBar data={charts.ctpGrade} unit="개" totalLabel="장착 CTP" focus="gear" onInspect={onInspect} />
              </Panel>
              <Panel title="CTP 역할 분류" badge="개" detail={`앱 등록 ${recognizedCtpCount}종 분류 기준 · 성능 순위 아님`}>
                <SegmentedBar data={charts.ctpRole} unit="개" totalLabel="역할 분류" focus="gear" onInspect={onInspect} />
              </Panel>
            </div>
          </div>
        </div>
      ) : subView === 'uniform' ? (
        <div className={styles.extraPanels}>
          <CountStats
            entries={[
              { label: '확인된 보유 유니폼', value: ownedUniforms.length, unit: '벌', detail: '기본 외형 제외' },
              { label: '신화 등급', value: ownedUniforms.filter((item) => item.rank === 'mythic').length, unit: '벌' },
              { label: '보유 캐릭터', value: distinctUniformOwners, unit: '명', detail: '1벌 이상 보유 표시' },
              { label: '보유 여부 미입력', value: uniforms.filter((item) => item.owned === null).length, unit: '벌' },
            ]}
          />
          <div className={styles.twoColumns}>
            <Panel title="보유 유니폼 등급" badge="벌" detail="벌수 기준 · 여러 등급 표시가 있으면 최고 등급 1개로 집계">
              <SegmentedBar
                data={charts.uniform.filter((item) => item.key !== 'unknown' || item.value > 0)}
                unit="벌"
                totalLabel="보유 유니폼 합계"
                focus="uniform"
                onInspect={onInspect}
              />
            </Panel>
            <Panel title="캐릭터별 보유 표시 수" badge="명">
              <DistributionBars data={charts.uniformCount} denominator={rows.length} focus="uniform" onInspect={onInspect} />
            </Panel>
          </div>
          <div className={styles.twoColumns}>
            <Panel title="선택 외형 저장 상태" badge="명">
              <DistributionBars data={charts.appearance} denominator={rows.length} focus="uniform" onInspect={onInspect} />
            </Panel>
            <Panel title="유니폼 입력 범위" badge="벌">
              <CountStats
                compact
                entries={[
                  { label: '보유 표시', value: ownedUniforms.length, unit: '벌' },
                  { label: '미보유 표시', value: uniforms.filter((item) => item.owned === false).length, unit: '벌' },
                  { label: '보유·등급 미입력', value: ownedUniforms.filter((item) => item.rank === null).length, unit: '벌' },
                  { label: '카탈로그 대상', value: uniforms.length, unit: '벌' },
                ]}
              />
            </Panel>
          </div>
        </div>
      ) : (
        <div className={styles.extraPanels}>
          <CountStats
            entries={[
              { label: '확인된 우루 장착', value: equippedUru, unit: '칸', detail: `${knownSlots}칸 입력 / 대상 ${rows.length * 20}칸` },
              { label: '일반 우루', value: normalUru, unit: '칸', detail: '슬롯 형식 입력 기준' },
              { label: '오딘의 축복', value: odinCount, unit: '개', detail: '이전 저장 형식 개수 포함' },
              { label: '캐릭터당 평균 장착', value: avgUru.average, unit: '칸', detail: `20슬롯 확인 ${fullUruRows.length}명만 집계` },
            ]}
          />
          <div className={styles.twoColumns}>
            <Panel title="우루 입력 상태" badge="명">
              <DistributionBars data={charts.uruCompleteness} denominator={rows.length} focus="uru" onInspect={onInspect} />
            </Panel>
            <Panel title="ISO-8 세트 분포" badge="명">
              <DistributionBars data={iso8Ordered} denominator={rows.length} scale="max" initialLimit={6} focus="iso8" onInspect={onInspect} />
            </Panel>
          </div>
          <div className={styles.twoColumns}>
            <Panel title="일반 우루 종류" badge="칸" detail="확인된 슬롯 개수 기준">
              <DistributionBars data={normalUruDist} unit="칸" scale="max" initialLimit={6} focus="uru" onInspect={onInspect} />
            </Panel>
            <Panel title="오딘의 축복 종류" badge="칸" detail="현재 슬롯 형식만 집계 · 능력치 두 줄도 슬롯 1개">
              <DistributionBars data={odinUruDist} unit="칸" scale="max" initialLimit={6} focus="uru" onInspect={onInspect} />
            </Panel>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}

export function CrossStatisticsPanel({ rows, onInspect }: { rows: readonly AnalysisRow[]; onInspect: Inspect }) {
  const [matrixKind, setMatrixKind] = useState<CrossSubView>('typeTier');
  const [mobileTierKey, setMobileTierKey] = useState('T4');
  const [mobileSettingKey, setMobileSettingKey] = useState<ComparisonMetricKey>('ctp');
  const [mobileGearKey, setMobileGearKey] = useState('');
  const [showFullMobileTable, setShowFullMobileTable] = useState(false);

  const typeTier = useMemo(() => typeTierMatrix(rows), [rows]);
  const tierSetting = useMemo(() => tierSettingMatrix(rows), [rows]);
  const typeCtp = useMemo(() => typeCtpMatrix(rows), [rows]);

  const effectiveGearKey =
    mobileGearKey && typeCtp.columns.some((col) => col.key === mobileGearKey)
      ? mobileGearKey
      : typeCtp.columns[0]?.key ?? 'obelisk';

  const typeTierMax = useMemo(
    () => Math.max(1, ...typeTier.flatMap((group) => group.cells.map((cell) => cell.ids.length))),
    [typeTier],
  );
  const typeCtpMax = useMemo(
    () => Math.max(1, ...typeCtp.groups.flatMap((group) => group.cells.map((cell) => cell.ids.length))),
    [typeCtp],
  );

  const mobileTypeTierData = useMemo(
    () =>
      typeTier.map((group) => {
        const cell = group.cells.find((item) => item.tier === mobileTierKey);
        return {
          key: group.type,
          label: group.label,
          value: cell?.ids.length ?? 0,
          ids: cell?.ids ?? [],
          color: 'var(--analysis-accent)',
        };
      }),
    [typeTier, mobileTierKey],
  );

  const mobileTierSettingData: DistributionBarItem[] = useMemo(
    () =>
      tierSetting.map((group) => {
        const metric = group.metrics.find((item) => item.key === mobileSettingKey);
        const percent = metric?.percent ?? null;
        return {
          key: group.tier,
          label: `${group.label} (${metric?.known ? `${metric.matched}/${metric.known}` : '확인 없음'})`,
          value: percent ?? 0,
          displayValue: percent === null ? '—' : formatPercent(percent),
          unmeasured: percent === null,
          ids: metric?.matchedIds ?? [],
          color: 'var(--analysis-accent)',
        };
      }),
    [tierSetting, mobileSettingKey],
  );

  const mobileTypeGearData = useMemo(
    () =>
      typeCtp.groups.map((group) => {
        const cell = group.cells.find((item) => item.key === effectiveGearKey);
        return {
          key: group.type,
          label: group.label,
          value: cell?.ids.length ?? 0,
          ids: cell?.ids ?? [],
          color: 'var(--analysis-accent)',
        };
      }),
    [typeCtp, effectiveGearKey],
  );

  return (
    <div className={styles.extraPanels}>
      <div className={styles.crossToolbar}>
        <SubTabList
          label="교차 통계 선택"
          idPrefix="analysis-cross"
          value={matrixKind}
          onChange={setMatrixKind}
          items={[
            { key: 'typeTier', label: '타입 × 티어' },
            { key: 'tierSetting', label: '티어 × 세팅 지표' },
            { key: 'typeGear', label: '타입 × 특수장비' },
          ]}
        />
        <button
          type="button"
          className={styles.mobileTableToggle}
          aria-pressed={showFullMobileTable}
          onClick={() => setShowFullMobileTable((value) => !value)}
        >
          <Table2 size={14} aria-hidden="true" />
          {showFullMobileTable ? '항목별 요약 보기' : '전체 표 보기'}
        </button>
      </div>

      <div role="tabpanel" tabIndex={0} id={`analysis-cross-panel-${matrixKind}`} aria-labelledby={`analysis-cross-tab-${matrixKind}`}>
      {matrixKind === 'typeTier' ? (
        <Panel title="타입 × 티어 교차 분석" badge="명" detail="셀을 클릭하면 해당 조건의 캐릭터 명단을 바로 봅니다.">
          {typeTier.length ? (
            <>
              {!showFullMobileTable ? (
                <div className={styles.mobileMatrixExplorer}>
                  <label className={styles.mobileMatrixPicker}>
                    <span>비교할 티어</span>
                    <select aria-label="교차표 비교 티어 선택" value={mobileTierKey} onChange={(e) => setMobileTierKey(e.target.value)}>
                      {[
                        ['T4', '티어 4'],
                        ['T3', '티어 3'],
                        ['초월', '초월'],
                        ['T2', '티어 2'],
                        ['T1', '티어 1'],
                        ['unknown', '미입력'],
                      ].map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <DistributionBars data={mobileTypeTierData} scale="max" allowZeroTotal focus="tier" onInspect={onInspect} />
                </div>
              ) : null}
              <div className={[styles.tableScroll, !showFullMobileTable ? styles.desktopOnlyTable : ''].filter(Boolean).join(' ')}>
                <table className={styles.matrix}>
                  <thead>
                    <tr>
                      <th scope="col">타입</th>
                      {['T4', 'T3', '초월', 'T2', 'T1', '미입력', '합계'].map((label) => (
                        <th scope="col" key={label}>
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {typeTier.map((item) => (
                      <tr key={item.type}>
                        <th scope="row">{item.label}</th>
                        {item.cells.map((cell) => (
                          <td key={cell.tier}>
                            <button
                              type="button"
                              disabled={!cell.ids.length}
                              style={heatCellStyle(cell.ids.length / typeTierMax)}
                              onClick={() =>
                                onInspect({
                                  title: `${item.label} · ${cell.tier === 'unknown' ? '티어 미입력' : cell.tier}`,
                                  ids: cell.ids,
                                  focus: 'tier',
                                })
                              }
                            >
                              {cell.ids.length}
                            </button>
                          </td>
                        ))}
                        <td>
                          <strong>{item.rows.length}</strong>
                        </td>
                      </tr>
                    ))}
                    <tr className={styles.matrixTotalRow}>
                      <th scope="row">합계</th>
                      {['T4', 'T3', '초월', 'T2', 'T1', 'unknown'].map((tier) => (
                        <td key={tier}>
                          <strong>{rows.filter((row) => (tier === 'unknown' ? row.build.tier === null : row.build.tier === tier)).length}</strong>
                        </td>
                      ))}
                      <td>
                        <strong>{rows.length}</strong>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <EmptyChart />
          )}
        </Panel>
      ) : matrixKind === 'tierSetting' ? (
        <Panel title="티어 × 세팅 지표" badge="%" detail="셀은 충족 인원 / 확인된 입력 인원 · 미입력은 분모에서 제외합니다.">
          {tierSetting.length ? (
            <>
              {!showFullMobileTable ? (
                <div className={styles.mobileMatrixExplorer}>
                  <label className={styles.mobileMatrixPicker}>
                    <span>비교할 세팅 지표</span>
                    <select
                      aria-label="교차표 비교 지표 선택"
                      value={mobileSettingKey}
                      onChange={(e) => setMobileSettingKey(e.target.value as ComparisonMetricKey)}
                    >
                      {crossMetricKeys.map((key) => (
                        <option key={key} value={key}>
                          {comparisonMetrics.find((m) => m.key === key)?.label ?? key}
                        </option>
                      ))}
                    </select>
                  </label>
                  <DistributionBars
                    data={mobileTierSettingData}
                    unit="%"
                    denominator={100}
                    showPercent={false}
                    allowZeroTotal
                    focus={comparisonMetricFocusMap[mobileSettingKey]}
                    onInspect={onInspect}
                  />
                </div>
              ) : null}
              <div className={[styles.tableScroll, !showFullMobileTable ? styles.desktopOnlyTable : ''].filter(Boolean).join(' ')}>
                <table className={[styles.matrix, styles.settingMatrix].join(' ')}>
                  <thead>
                    <tr>
                      <th scope="col">티어</th>
                      {crossMetricKeys.map((key) => (
                        <th scope="col" key={key}>
                          {comparisonMetrics.find((metric) => metric.key === key)?.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {tierSetting.map((group) => (
                      <tr key={group.tier}>
                        <th scope="row">
                          {group.label}
                          <small>{group.total}명</small>
                        </th>
                        {group.metrics.map((metric) => (
                          <td key={metric.key}>
                            <button
                              type="button"
                              disabled={!metric.matched}
                              style={heatCellStyle((metric.percent ?? 0) / 100)}
                              onClick={() =>
                                onInspect({
                                  title: `${group.label} · ${metric.label}`,
                                  ids: metric.matchedIds,
                                  focus: comparisonMetricFocusMap[metric.key],
                                })
                              }
                            >
                              <span>{metric.known ? `${metric.matched}/${metric.known}` : '—'}</span>
                              <small>{formatPercent(metric.percent)}</small>
                            </button>
                            {metric.unknown ? <small className={styles.cellMissingNote}>미입력 {metric.unknown}</small> : null}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <EmptyChart />
          )}
        </Panel>
      ) : (
        <Panel title="타입 × 특수장비 교차 분석" badge="명" detail="현재 필터에 장착 기록이 있는 CTP와 장비 상태를 함께 표시합니다.">
          {typeCtp.groups.length ? (
            <>
              {!showFullMobileTable ? (
                <div className={styles.mobileMatrixExplorer}>
                  <label className={styles.mobileMatrixPicker}>
                    <span>비교할 특수장비</span>
                    <select aria-label="교차표 특수장비 선택" value={effectiveGearKey} onChange={(e) => setMobileGearKey(e.target.value)}>
                      {typeCtp.columns.map((column) => (
                        <option key={column.key} value={column.key}>
                          {column.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <DistributionBars data={mobileTypeGearData} scale="max" allowZeroTotal focus="gear" onInspect={onInspect} />
                </div>
              ) : null}
              <div className={[styles.tableScroll, !showFullMobileTable ? styles.desktopOnlyTable : ''].filter(Boolean).join(' ')}>
                <table className={styles.matrix}>
                  <thead>
                    <tr>
                      <th scope="col">타입</th>
                      {typeCtp.columns.map((column) => (
                        <th scope="col" key={column.key}>
                          {column.label}
                        </th>
                      ))}
                      <th scope="col">합계</th>
                    </tr>
                  </thead>
                  <tbody>
                    {typeCtp.groups.map((group) => (
                      <tr key={group.type}>
                        <th scope="row">{group.label}</th>
                        {group.cells.map((cell) => (
                          <td key={cell.key}>
                            <button
                              type="button"
                              disabled={!cell.ids.length}
                              style={heatCellStyle(cell.ids.length / typeCtpMax)}
                              onClick={() =>
                                onInspect({
                                  title: `${group.label} · ${cell.label}`,
                                  ids: cell.ids,
                                  focus: 'gear',
                                })
                              }
                            >
                              {cell.ids.length}
                            </button>
                          </td>
                        ))}
                        <td>
                          <strong>{group.total}</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <EmptyChart />
          )}
        </Panel>
      )}
      </div>
    </div>
  );
}

export function QualityPanels({ rows, dataset, onInspect }: Pick<Props, 'rows' | 'dataset' | 'onInspect'>) {
  const checks = useMemo(
    () => [...setupChecks(rows)].sort((a, b) => Number(b.ids.length > 0) - Number(a.ids.length > 0) || b.ids.length - a.ids.length),
    [rows],
  );
  const coverage = useMemo(
    () =>
      fieldCoverage
        .map((field) => {
          const known = rows.filter(field.known);
          const missing = rows.filter((row) => !field.known(row));
          return { ...field, knownCount: known.length, missingIds: missing.map((row) => row.id) };
        })
        .sort((a, b) => b.missingIds.length - a.missingIds.length),
    [rows],
  );

  return (
    <div className={styles.extraPanels}>
      <section className={styles.criteriaCard} aria-label="집계 기준 안내">
        <div className={styles.criteriaItem}>
          <CheckCircle2 size={16} aria-hidden="true" />
          <div>
            <strong>충족 · 확인</strong>
            <p>실제로 저장된 값만 분모에 포함해 비율을 계산합니다.</p>
          </div>
        </div>
        <div className={styles.criteriaItem}>
          <MinusCircle size={16} aria-hidden="true" />
          <div>
            <strong>미장착 · 미충족</strong>
            <p>명시적으로 미장착/0값으로 저장한 항목은 0%로 정확히 구분합니다.</p>
          </div>
        </div>
        <div className={styles.criteriaItem}>
          <HelpCircle size={16} aria-hidden="true" />
          <div>
            <strong>미입력 · 미확인</strong>
            <p>비어 있거나 형식이 맞지 않는 값은 비율 분모에서 제외하고 별도로 안내합니다.</p>
          </div>
        </div>
      </section>

      <Panel title="항목별 입력 범위" badge="현재 필터 기준" detail="미입력·미확인 인원이 많은 항목부터 위쪽에 정렬했습니다.">
        <div className={styles.coverageGrid}>
          {coverage.map((field) => {
            const pct = rows.length ? (field.knownCount / rows.length) * 100 : 0;
            const hasGap = field.missingIds.length > 0;
            return (
              <button
                key={field.key}
                type="button"
                className={styles.coverageItem}
                data-complete={!hasGap}
                disabled={!hasGap}
                onClick={() =>
                  onInspect({
                    title: `${field.label} 확인 필요`,
                    ids: field.missingIds,
                    focus: fieldFocusMap[field.key] ?? 'general',
                  })
                }
              >
                <div className={styles.coverageHead}>
                  <span>{field.label}</span>
                  <strong>
                    {field.knownCount} / {rows.length}명
                  </strong>
                </div>
                <span className={styles.barTrack} aria-hidden="true">
                  <span className={styles.barFill} style={{ width: `${pct}%`, backgroundColor: hasGap ? 'var(--analysis-accent)' : '#10b981' }} />
                </span>
                <div className={styles.coverageFoot}>
                  <small>{hasGap ? `확인 필요 ${field.missingIds.length}명` : '모두 입력 완료'}</small>
                  {hasGap ? <ArrowUpRight size={13} aria-hidden="true" /> : null}
                </div>
              </button>
            );
          })}
        </div>
      </Panel>

      <Panel title="세팅 · 입력 확인 목록" badge="현재 필터 기준" detail="확인이 필요한 항목을 클릭하면 대상 캐릭터 명단이 열립니다.">
        <div className={styles.checkList}>
          {checks.map((check) => (
            <button
              key={check.key}
              type="button"
              data-has-items={check.ids.length > 0}
              disabled={!check.ids.length}
              onClick={() =>
                onInspect({
                  title: check.label,
                  ids: check.ids,
                  detail: check.detail,
                  focus: checkFocusMap[check.key] ?? 'general',
                })
              }
            >
              <div>
                <strong>{check.label}</strong>
                <p>{check.detail}</p>
              </div>
              <b>{check.ids.length}명</b>
              <ArrowUpRight size={15} aria-hidden="true" />
            </button>
          ))}
        </div>
      </Panel>

      <Panel title="집계 출처와 제외 항목" badge="전체 저장 항목 기준" detail="필터와 무관하게 계정 전체 저장소와 카탈로그 연결 상태를 표시합니다.">
        <CountStats
          compact
          entries={[
            { label: '저장 항목', value: dataset.savedEntryCount, unit: '개' },
            { label: '연결된 캐릭터', value: dataset.rows.length, unit: '명' },
            { label: '카탈로그 미연결', value: dataset.skipped.filter((item) => item.reason === 'unmatched').length, unit: '개' },
            { label: '중복·형식 오류', value: dataset.skipped.filter((item) => item.reason !== 'unmatched').length, unit: '개' },
          ]}
        />
        {dataset.skipped.length ? (
          <ul className={styles.skippedList}>
            {dataset.skipped.map((item, index) => (
              <li key={item.key + ':' + index}>
                <code>{item.key}</code>
                <span>
                  {item.reason === 'unmatched'
                    ? '카탈로그 미연결'
                    : item.reason === 'duplicate'
                      ? '중복 ID · 정식 키 우선'
                      : '저장 형식 확인 필요'}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </Panel>
    </div>
  );
}
