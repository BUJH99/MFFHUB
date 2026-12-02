'use client';

import { useMemo, useState } from 'react';
import { LineChart, Line, ResponsiveContainer, CartesianGrid, XAxis, YAxis, Tooltip } from 'recharts';
import { formatNumber } from '@/lib/characterAnalysis';
import { filterScoreDates, scoreAnalysisCsv, scoreModeSummary, scorePlotData, type SavedScoreAnalysis } from '@/lib/characterAnalysisRecords';
import { downloadAnalysisText } from '@/lib/analysisDownload';
import { getKstDateKey } from '@/lib/allianceBattle';
import { pveWeeklyModes, type PveWeeklyContent } from '@/lib/scoreDisplay';
import { catalogCharacters } from '@mff-data-hub/data';
import { analysisAxisTick, CountStats, EmptyChart, Panel } from './AnalysisCharts';
import styles from './Analysis.module.css';

const characterNames = new Map(catalogCharacters.map(character => [character.id, character.name]));
function shortScore(value: number) { return value >= 10000 ? formatNumber(value / 10000, 0) + '만' : formatNumber(value); }

export function ScoreHistoryPlot({ plot, mode }: { plot: ReturnType<typeof scorePlotData>; mode: PveWeeklyContent }) {
  const first = plot[0]?.timestamp ?? 0, last = plot.at(-1)?.timestamp ?? 0;
  const domain: [number, number] = first === last ? [first - 43200000, last + 43200000] : [first, last];
  return <div className={styles.recordChart}><ResponsiveContainer width="100%" height={265} minWidth={0}>
    <LineChart data={plot} margin={{ left: 8, top: 14, right: 20, bottom: 12 }}>
      <CartesianGrid vertical={false} stroke="#e5eeea" />
      <XAxis type="number" scale="time" dataKey="timestamp" domain={domain} tickFormatter={value => new Date(Number(value)).toISOString().slice(5, 10)} tick={{ ...analysisAxisTick, fontSize: 11, fill: '#71867a' }} tickLine={false} axisLine={false} />
      <YAxis tickFormatter={shortScore} tick={{ ...analysisAxisTick, fontSize: 10, fill: '#71867a' }} tickLine={false} axisLine={false} width={60} />
      <Tooltip labelFormatter={value => new Date(Number(value)).toISOString().slice(0, 10)} formatter={(value: number) => [formatNumber(value), mode]} />
      <Line type="linear" dataKey="score" stroke="#007456" strokeWidth={2} dot={{ r: 4, fill: '#007456' }} activeDot={{ r: 6 }} connectNulls={false} isAnimationActive={false} />
    </LineChart>
  </ResponsiveContainer></div>;
}

export function AnalysisRecords({ data, unavailable }: { data: SavedScoreAnalysis; unavailable?: boolean }) {
  const [mode, setMode] = useState<PveWeeklyContent>('ABX');
  const [from, setFrom] = useState(''), [to, setTo] = useState('');
  const [notice, setNotice] = useState('');
  const rows = useMemo(() => filterScoreDates(data.rows, from, to), [data.rows, from, to]);
  const selected = scoreModeSummary(rows, mode);
  const plot = scorePlotData(rows, mode);

  return <div className={styles.extraPanels} data-testid="analysis-saved-score-records">
    <div className={styles.recordsHeading}><div><h2>점수 기록 분석</h2></div>
      <div className={styles.recordDates}><label>시작일<input type="date" aria-label="점수 분석 시작일" value={from} onChange={event => setFrom(event.target.value)} /></label><label>종료일<input type="date" aria-label="점수 분석 종료일" value={to} onChange={event => setTo(event.target.value)} /></label><button type="button" onClick={() => { setFrom(''); setTo(''); }}>전체 기간</button></div>
    </div>
    <div className={styles.recordExport}><button type="button" className={styles.inlineExport} disabled={!rows.length} onClick={() => { downloadAnalysisText('mff-score-records-' + getKstDateKey() + '.csv', scoreAnalysisCsv(rows)); setNotice('현재 기간의 3개 모드 기록을 CSV로 내려받았습니다.'); }}>점수 기록 CSV</button></div>
    {notice ? <p className={styles.notice} role="status">{notice}</p> : null}
    {unavailable ? <p className={styles.recordWarning} role="alert">점수 저장 데이터를 읽지 못했습니다.</p> : null}
    {from && to && from > to ? <p className={styles.recordWarning} role="alert">시작일은 종료일보다 늦을 수 없습니다.</p> : null}
    <div className={styles.threeColumns}>{pveWeeklyModes.map(({ content, label }) => {
      const stat = scoreModeSummary(rows, content);
      return <button type="button" key={content} className={styles.scoreSummary} aria-pressed={mode === content} onClick={() => setMode(content)}><span>{label}</span><strong>{formatNumber(stat.highest)}<small>최고점</small></strong><p>양수 기록 {stat.count}회 · 0값 {stat.zero}회 · 미입력 {stat.missing}회</p><dl><div><dt>평균</dt><dd>{formatNumber(stat.average)}</dd></div><div><dt>중앙값</dt><dd>{formatNumber(stat.median)}</dd></div></dl></button>;
    })}</div>
    <Panel title={mode + ' 날짜별 입력 점수'}>
      {selected.count ? <ScoreHistoryPlot plot={plot} mode={mode} /> : <EmptyChart text="선택한 기간에 양수로 저장된 점수가 없습니다." />}
      
    </Panel>
    <CountStats entries={[{ label: '기간 내 기록 날짜', value: rows.length, unit: '일' }, { label: '최근 양수 점수', value: selected.latest, detail: selected.latestDate ?? '기록 없음' }, { label: '3인 조합 입력', value: selected.completeTeams, unit: '회', detail: '선택 모드 양수 기록 기준' }, { label: '기록 조합 등장 캐릭터', value: selected.uniqueCharacters, unit: '명', detail: '저장 ID 중복 제외' }]} />
    <Panel title={mode + ' 저장 기록 목록'}>
      {rows.length ? <div className={styles.tableScroll}><table className={styles.scoreTable}><thead><tr><th scope="col">날짜</th><th scope="col">입력 점수</th><th scope="col">저장한 조합</th></tr></thead><tbody>{[...rows].reverse().map(row => <tr key={row.date}><th scope="row">{row.date}</th><td>{row.scores[mode] === null ? '미입력' : row.scores[mode] === 0 ? '0 · 미입력 가능' : formatNumber(row.scores[mode])}</td><td>{row.combos[mode].length ? row.combos[mode].map(id => characterNames.get(id) ?? id).join(' / ') : '조합 미입력'}</td></tr>)}</tbody></table></div> : <EmptyChart text="저장된 점수 기록이 없습니다." />}
    </Panel>
    {(data.invalidRows > 0 || data.duplicateDates > 0) ? <p className={styles.sourceNote}>날짜·형식 오류 {data.invalidRows}개 제외 · 중복 날짜 {data.duplicateDates}개는 마지막 저장 항목 사용</p> : null}
  </div>;
}
