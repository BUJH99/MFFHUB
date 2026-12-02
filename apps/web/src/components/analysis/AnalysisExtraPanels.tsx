'use client';

import { ArrowUpRight } from 'lucide-react';
import { comparisonMetrics, crossMetricKeys, tierSettingMatrix, typeCtpMatrix, fieldCoverage, recognizedCtpCount, setupChecks, typeTierMatrix, uruSlotDistribution, type buildAnalysisDistributions } from '@/lib/characterAnalysisMetrics';
import { formatPercent, numericalSummary, type AnalysisDataset, type AnalysisRow } from '@/lib/characterAnalysis';
import { CountStats, DistributionBars, DistributionChart, EmptyChart, Panel, type Inspect } from './AnalysisCharts';
import styles from './Analysis.module.css';

type Distributions = ReturnType<typeof buildAnalysisDistributions>;
type Props = { rows: readonly AnalysisRow[]; charts: Distributions; dataset: AnalysisDataset; onInspect: Inspect };

export function GrowthPanels({ rows, charts, onInspect }: Props) {
  const levels = numericalSummary(rows.map(row => row.build.level));
  const enhancement = numericalSummary(rows.map(row => row.build.typeEnhancement));
  const elite = numericalSummary(rows.filter(row => row.build.eliteGearUnlocked === true).map(row => row.build.eliteGearLevel));
  const matrix = typeTierMatrix(rows);
  return <div className={styles.extraPanels}>
    <CountStats entries={[{ label: '평균 레벨', value: levels.average, detail: '입력 ' + levels.count + '명' }, { label: '중앙값 레벨', value: levels.median }, { label: '평균 타입강화', value: enhancement.average, detail: '입력 ' + enhancement.count + '명' }, { label: '개방 장비 평균 레벨', value: elite.average, detail: '개방·레벨 확인 ' + elite.count + '명' }]} />
    <div className={styles.twoColumns}><Panel title="레벨 구간"><DistributionBars data={charts.level} onInspect={onInspect} /></Panel><Panel title="타입강화 단계"><DistributionBars data={charts.enhancement} onInspect={onInspect} /></Panel></div>
    <Panel title="타입 × 티어 교차 분석">
      {matrix.length ? <div className={styles.tableScroll}><table className={styles.matrix}><thead><tr><th scope="col">타입</th>{['T4', 'T3', '초월', 'T2', 'T1', '미입력', '합계'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead><tbody>
        {matrix.map(item => <tr key={item.type}><th scope="row">{item.label}</th>{item.cells.map(cell => <td key={cell.tier}><button type="button" disabled={!cell.ids.length} onClick={() => onInspect({ title: item.label + ' · ' + (cell.tier === 'unknown' ? '티어 미입력' : cell.tier), ids: cell.ids })}>{cell.ids.length}</button></td>)}<td><strong>{item.rows.length}</strong></td></tr>)}
        <tr><th scope="row">합계</th>{['T4', 'T3', '초월', 'T2', 'T1', 'unknown'].map(tier => <td key={tier}><strong>{rows.filter(row => tier === 'unknown' ? row.build.tier === null : row.build.tier === tier).length}</strong></td>)}<td><strong>{rows.length}</strong></td></tr>
      </tbody></table></div> : <EmptyChart />}
    </Panel>
    <div className={styles.threeColumns}><Panel title="타입 분포"><DistributionChart data={charts.type} onInspect={onInspect} /></Panel><Panel title="진영 분포"><DistributionChart data={charts.side} onInspect={onInspect} /></Panel><Panel title="엘리트장비 개방"><DistributionChart data={charts.elite} onInspect={onInspect} /></Panel></div>
    <TierSettingTable rows={rows} onInspect={onInspect} />
    <Panel title="개방된 엘리트장비 레벨" detail="개방으로 저장된 캐릭터만 집계"><DistributionBars data={charts.eliteLevel} onInspect={onInspect} /></Panel>
  </div>;
}

export function GearPanels({ rows, charts, onInspect }: Props) {
  const ctp = rows.filter(row => row.gear.kind === 'ctp').length;
  const artifact = numericalSummary(rows.filter(row => row.build.artifactStars !== null && row.build.artifactStars > 0).map(row => row.build.artifactStars));
  return <div className={styles.extraPanels}>
    <CountStats entries={[{ label: 'CTP 장착', value: ctp, unit: '명' }, { label: '오벨리스크', value: rows.filter(row => row.gear.kind === 'obelisk').length, unit: '명' }, { label: '명시적 미장착', value: rows.filter(row => row.gear.kind === 'empty').length, unit: '명' }, { label: '장착 아티팩트 평균', value: artifact.average, unit: '성', detail: '장착·별 수 확인 ' + artifact.count + '명' }]} />
    <div className={styles.twoColumns}><Panel title="특수장비 상태"><DistributionChart data={charts.gear} onInspect={onInspect} /></Panel><Panel title="CTP 종류별 장착" detail="캐릭터 장착값 기준 · 인벤토리 재고와 별도"><DistributionBars data={charts.ctp} onInspect={onInspect} /></Panel></div>
    <TypeCtpTable rows={rows} onInspect={onInspect} />
    <div className={styles.threeColumns}><Panel title="CTP 등급" detail={"장착 CTP " + ctp + "개 기준"}><DistributionChart data={charts.ctpGrade} onInspect={onInspect} /></Panel><Panel title="CTP 역할 분류" detail={'앱에 등록된 ' + recognizedCtpCount + '종 분류 기준 · 성능 순위 아님'}><DistributionChart data={charts.ctpRole} onInspect={onInspect} /></Panel><Panel title="아티팩트 별 분포"><DistributionBars data={charts.artifact} onInspect={onInspect} /></Panel></div>
  </div>;
}

export function UniformPanels({ rows, charts, onInspect }: Props) {
  const uniforms = rows.flatMap(row => row.uniforms);
  const owned = uniforms.filter(item => item.owned === true);
  const distinctOwners = rows.filter(row => row.uniforms.some(item => item.owned)).length;
  return <div className={styles.extraPanels}>
    <CountStats entries={[{ label: '확인된 보유 유니폼', value: owned.length, unit: '벌', detail: '기본 외형 제외' }, { label: '신화 등급', value: owned.filter(item => item.rank === 'mythic').length, unit: '벌' }, { label: '보유 캐릭터', value: distinctOwners, unit: '명', detail: '1벌 이상 보유 표시' }, { label: '보유 여부 미입력', value: uniforms.filter(item => item.owned === null).length, unit: '벌' }]} />
    <div className={styles.twoColumns}><Panel title="보유 유니폼 등급" detail="벌수 기준 · 여러 등급 표시가 있으면 최고 등급 1개로 집계"><DistributionChart data={charts.uniform} unit="벌" onInspect={onInspect} /></Panel><Panel title="캐릭터별 보유 표시 수"><DistributionBars data={charts.uniformCount} onInspect={onInspect} /></Panel></div>
    <div className={styles.twoColumns}><Panel title="선택 외형 저장 상태"><DistributionBars data={charts.appearance} onInspect={onInspect} /></Panel><Panel title="유니폼 입력 범위"><CountStats entries={[{ label: '보유 표시', value: owned.length, unit: '벌' }, { label: '미보유 표시', value: uniforms.filter(item => item.owned === false).length, unit: '벌' }, { label: '보유·등급 미입력', value: owned.filter(item => item.rank === null).length, unit: '벌' }, { label: '카탈로그 대상', value: uniforms.length, unit: '벌' }]} /></Panel></div>
  </div>;
}

export function UruPanels({ rows, charts, onInspect }: Props) {
  const knownSlots = rows.reduce((sum, row) => sum + row.uru.knownSlots, 0);
  const equipped = rows.reduce((sum, row) => sum + row.uru.equipped, 0);
  const normal = rows.reduce((sum, row) => sum + row.uru.normal, 0);
  const odin = rows.filter(row => row.uru.source !== 'missing').reduce((sum, row) => sum + row.uru.odin, 0);
  const fullRows = rows.filter(row => row.uru.knownSlots === 20);
  const average = numericalSummary(fullRows.map(row => row.uru.equipped));
  return <div className={styles.extraPanels}>
    <CountStats entries={[{ label: '확인된 우루 장착', value: equipped, unit: '칸', detail: knownSlots + '칸 입력 / 대상 ' + rows.length * 20 + '칸' }, { label: '일반 우루', value: normal, unit: '칸', detail: '슬롯 형식 입력 기준' }, { label: '오딘의 축복', value: odin, unit: '개', detail: '이전 저장 형식의 개수 포함' }, { label: '캐릭터당 평균 장착', value: average.average, unit: '칸', detail: '20슬롯 확인 ' + fullRows.length + '명만 집계' }]} />
    <div className={styles.twoColumns}><Panel title="우루 입력 상태"><DistributionBars data={charts.uruCompleteness} onInspect={onInspect} /></Panel><Panel title="ISO-8 세트 분포"><DistributionBars data={charts.iso8} onInspect={onInspect} /></Panel></div>
    <div className={styles.twoColumns}><Panel title="일반 우루 종류" detail="확인된 슬롯 개수 기준"><DistributionBars data={uruSlotDistribution(rows, 'normal')} unit="칸" onInspect={onInspect} /></Panel><Panel title="오딘의 축복 종류" detail="현재 슬롯 형식만 집계 · 능력치 두 줄도 슬롯 1개"><DistributionBars data={uruSlotDistribution(rows, 'odin')} unit="칸" onInspect={onInspect} /></Panel></div>
    
  </div>;
}

export function QualityPanels({ rows, dataset, onInspect }: Props) {
  const checks = setupChecks(rows);
  return <div className={styles.extraPanels}>
    <Panel title="항목별 입력 범위">
      <div className={styles.coverageGrid}>{fieldCoverage.map(field => {
        const known = rows.filter(field.known);
        const missing = rows.filter(row => !field.known(row));
        return <button key={field.key} type="button" className={styles.coverageItem} disabled={!missing.length} onClick={() => onInspect({ title: field.label + ' 확인 필요', ids: missing.map(row => row.id) })}><span>{field.label}</span><progress max={Math.max(1, rows.length)} value={known.length} /><strong>{known.length} / {rows.length}명</strong><small>미입력·미확인 {missing.length}명</small></button>;
      })}</div>
    </Panel>
    <Panel title="세팅·입력 확인 목록">
      <div className={styles.checkList}>{checks.map(check => <button key={check.key} type="button" disabled={!check.ids.length} onClick={() => onInspect({ title: check.label, ids: check.ids, detail: check.detail })}><div><strong>{check.label}</strong><p>{check.detail}</p></div><b>{check.ids.length}명</b><ArrowUpRight size={16} /></button>)}</div>
    </Panel>
    <Panel title="집계 출처와 제외 항목">
      <CountStats entries={[{ label: '저장 항목', value: dataset.savedEntryCount, unit: '개' }, { label: '연결된 캐릭터', value: dataset.rows.length, unit: '명' }, { label: '카탈로그 미연결', value: dataset.skipped.filter(item => item.reason === 'unmatched').length, unit: '개' }, { label: '중복·형식 오류', value: dataset.skipped.filter(item => item.reason !== 'unmatched').length, unit: '개' }]} />
      
      {dataset.skipped.length ? <ul className={styles.skippedList}>{dataset.skipped.map((item, index) => <li key={item.key + ':' + index}><code>{item.key}</code><span>{item.reason === 'unmatched' ? '카탈로그 미연결' : item.reason === 'duplicate' ? '중복 ID · 정식 키 우선' : '저장 형식 확인 필요'}</span></li>)}</ul> : null}
      
    </Panel>
  </div>;
}

export function TierSettingTable({ rows, onInspect }: { rows: readonly AnalysisRow[]; onInspect: Inspect }) {
  const matrix = tierSettingMatrix(rows);
  return <Panel title="티어 × 세팅 지표" detail="셀은 충족 인원 / 확인된 입력 인원 · 미입력은 분모에서 제외">
    {matrix.length ? <div className={styles.tableScroll}><table className={[styles.matrix, styles.settingMatrix].join(' ')}><thead><tr><th scope="col">티어</th>{crossMetricKeys.map(key => <th scope="col" key={key}>{comparisonMetrics.find(metric => metric.key === key)?.label}</th>)}</tr></thead><tbody>{matrix.map(group => <tr key={group.tier}><th scope="row">{group.label}<small>{group.total}명</small></th>{group.metrics.map(metric => <td key={metric.key}><button type="button" disabled={!metric.matched} onClick={() => onInspect({ title: group.label + ' · ' + metric.label, ids: metric.matchedIds })}>{metric.known ? metric.matched + '/' + metric.known : '—'}<small>{formatPercent(metric.percent)}</small></button>{metric.unknown ? <small>미입력 {metric.unknown}</small> : null}</td>)}</tr>)}</tbody></table></div> : <EmptyChart />}
  </Panel>;
}

export function TypeCtpTable({ rows, onInspect }: { rows: readonly AnalysisRow[]; onInspect: Inspect }) {
  const matrix = typeCtpMatrix(rows);
  return <Panel title="타입 × 특수장비 교차 분석">
    {matrix.groups.length ? <div className={styles.tableScroll}><table className={styles.matrix}><thead><tr><th scope="col">타입</th>{matrix.columns.map(column => <th scope="col" key={column.key}>{column.label}</th>)}<th scope="col">합계</th></tr></thead><tbody>{matrix.groups.map(group => <tr key={group.type}><th scope="row">{group.label}</th>{group.cells.map(cell => <td key={cell.key}><button type="button" disabled={!cell.ids.length} onClick={() => onInspect({ title: group.label + ' · ' + cell.label, ids: cell.ids })}>{cell.ids.length}</button></td>)}<td><strong>{group.total}</strong></td></tr>)}</tbody></table></div> : <EmptyChart />}
  </Panel>;
}
