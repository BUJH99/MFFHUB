'use client';

import { useMemo, useState } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowUpRight, Calendar, Download } from 'lucide-react';
import { formatNumber } from '@/lib/characterAnalysis';
import {
  filterScoreDates,
  scoreAnalysisCsv,
  scoreModeSummary,
  scorePlotData,
  type SavedScoreAnalysis,
  type SavedScoreRow,
} from '@/lib/characterAnalysisRecords';
import { downloadAnalysisText } from '@/lib/analysisDownload';
import { getKstDateKey } from '@/lib/allianceBattle';
import { pveWeeklyModes, type PveWeeklyContent } from '@/lib/scoreDisplay';
import { catalogCharacters } from '@mff-data-hub/data';
import { analysisAxisTick, CountStats, EmptyChart, Panel } from './AnalysisCharts';
import styles from './Analysis.module.css';

const characterNames = new Map(catalogCharacters.map((character) => [character.id, character.name]));

function shortScore(value: number) {
  if (value >= 100000000) return formatNumber(value / 100000000, 1) + '억';
  if (value >= 10000) return formatNumber(value / 10000, 0) + '만';
  return formatNumber(value);
}

export type ScoreRecordsState = {
  mode: PveWeeklyContent;
  from: string;
  to: string;
};

export const defaultScoreRecordsState: ScoreRecordsState = {
  mode: 'ABX',
  from: '',
  to: '',
};

export function ScoreHistoryPlot({
  plot,
  mode,
  rowsByDate,
}: {
  plot: ReturnType<typeof scorePlotData>;
  mode: PveWeeklyContent;
  rowsByDate?: Map<string, SavedScoreRow>;
}) {
  const first = plot[0]?.timestamp ?? 0;
  const last = plot.at(-1)?.timestamp ?? 0;
  const domain: [number, number] = first === last ? [first - 43200000, last + 43200000] : [first, last];
  const gradientId = `score-area-${mode.replace(/[^a-zA-Z0-9]/g, '')}`;

  return (
    <div className={styles.recordChart}>
      <ResponsiveContainer width="100%" height={272} minWidth={0}>
        <AreaChart data={plot} margin={{ left: 4, top: 14, right: 16, bottom: 8 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--analysis-accent)" stopOpacity={0.22} />
              <stop offset="100%" stopColor="var(--analysis-accent)" stopOpacity={0.01} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="#e7edf0" strokeDasharray="3 3" />
          <XAxis
            type="number"
            scale="time"
            dataKey="timestamp"
            domain={domain}
            tickFormatter={(value) => new Date(Number(value)).toISOString().slice(5, 10)}
            tick={{ ...analysisAxisTick, fontSize: 11, fill: '#68727f' }}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            tickFormatter={shortScore}
            tick={{ ...analysisAxisTick, fontSize: 10, fill: '#68727f' }}
            tickLine={false}
            axisLine={false}
            width={58}
          />
          <Tooltip
            contentStyle={{
              borderRadius: 10,
              border: '1px solid #dfe5e9',
              boxShadow: '0 8px 24px rgb(15 23 42 / 8%)',
              fontSize: 12,
            }}
            labelFormatter={(value) => {
              const date = new Date(Number(value)).toISOString().slice(0, 10);
              const combo = rowsByDate?.get(date)?.combos[mode];
              const names = combo?.length ? combo.map((id) => characterNames.get(id) ?? id).join(' / ') : '';
              return names ? `${date} · ${names}` : date;
            }}
            formatter={(value: number) => [formatNumber(value) + '점', mode]}
          />
          <Area
            type="linear"
            dataKey="score"
            stroke="var(--analysis-accent)"
            strokeWidth={2.25}
            fill={`url(#${gradientId})`}
            dot={{ r: 3.5, fill: '#ffffff', stroke: 'var(--analysis-accent)', strokeWidth: 2 }}
            activeDot={{ r: 5.5, fill: 'var(--analysis-accent)', stroke: '#ffffff', strokeWidth: 2 }}
            connectNulls={false}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function AnalysisRecords({
  data,
  unavailable,
  state,
  onStateChange,
  onOpenRecord,
}: {
  data: SavedScoreAnalysis;
  unavailable?: boolean;
  state?: ScoreRecordsState;
  onStateChange?: (next: ScoreRecordsState) => void;
  onOpenRecord?: () => void;
}) {
  const [localState, setLocalState] = useState<ScoreRecordsState>(defaultScoreRecordsState);
  const [notice, setNotice] = useState('');
  const current = state ?? localState;
  const update = (patch: Partial<ScoreRecordsState>) => {
    const next = { ...current, ...patch };
    if (onStateChange) onStateChange(next);
    else setLocalState(next);
  };

  const rows = useMemo(() => filterScoreDates(data.rows, current.from, current.to), [data.rows, current.from, current.to]);
  const rowsByDate = useMemo(() => new Map(rows.map((row) => [row.date, row])), [rows]);
  const selected = scoreModeSummary(rows, current.mode);
  const plot = scorePlotData(rows, current.mode);
  const selectedModeLabel = pveWeeklyModes.find((item) => item.content === current.mode)?.label ?? current.mode;

  return (
    <div className={styles.extraPanels} data-testid="analysis-saved-score-records">
      <div className={styles.recordsControlCard}>
        <div className={styles.recordsHeaderRow}>
          <div>
            <h2>점수 기록 분석</h2>
            <p className={styles.recordsSourceHint}>내 기록에 저장된 날짜별 점수와 3인 조합 추세를 확인합니다.</p>
          </div>
          <div className={styles.recordsHeaderActions}>
            {onOpenRecord ? (
              <button type="button" className={styles.secondaryAction} onClick={onOpenRecord}>
                내 기록 열기
                <ArrowUpRight size={14} aria-hidden="true" />
              </button>
            ) : null}
            <button
              type="button"
              className={styles.inlineExport}
              disabled={!rows.length}
              onClick={() => {
                downloadAnalysisText('mff-score-records-' + getKstDateKey() + '.csv', scoreAnalysisCsv(rows));
                setNotice('현재 기간의 3개 모드 기록을 CSV로 내려받았습니다.');
              }}
            >
              <Download size={14} aria-hidden="true" />
              점수 기록 CSV (3개 모드 전체)
            </button>
          </div>
        </div>

        <div className={styles.recordDates}>
          <span className={styles.dateIconLabel}>
            <Calendar size={14} aria-hidden="true" />
            기간
          </span>
          <label>
            시작일
            <input
              type="date"
              aria-label="점수 분석 시작일"
              value={current.from}
              onChange={(event) => update({ from: event.target.value })}
            />
          </label>
          <label>
            종료일
            <input
              type="date"
              aria-label="점수 분석 종료일"
              value={current.to}
              onChange={(event) => update({ to: event.target.value })}
            />
          </label>
          <button
            type="button"
            disabled={!current.from && !current.to}
            onClick={() => update({ from: '', to: '' })}
          >
            전체 기간
          </button>
        </div>
      </div>

      {notice ? (
        <p className={styles.notice} role="status">
          {notice}
        </p>
      ) : null}
      {unavailable ? (
        <p className={styles.recordWarning} role="alert">
          점수 저장 데이터를 읽지 못했습니다.
        </p>
      ) : null}
      {current.from && current.to && current.from > current.to ? (
        <p className={styles.recordWarning} role="alert">
          시작일은 종료일보다 늦을 수 없습니다.
        </p>
      ) : null}

      <div className={styles.threeColumns}>
        {pveWeeklyModes.map(({ content, label }) => {
          const stat = scoreModeSummary(rows, content);
          return (
            <button
              type="button"
              key={content}
              className={styles.scoreSummary}
              aria-pressed={current.mode === content}
              onClick={() => update({ mode: content })}
            >
              <div className={styles.scoreSummaryTop}>
                <span>{label}</span>
                <small>{stat.count}회 기록</small>
              </div>
              <strong>
                {formatNumber(stat.highest)}
                <small>최고점</small>
              </strong>
              <dl>
                <div>
                  <dt>평균</dt>
                  <dd>{formatNumber(stat.average)}</dd>
                </div>
                <div>
                  <dt>중앙값</dt>
                  <dd>{formatNumber(stat.median)}</dd>
                </div>
              </dl>
              <p>
                0값 {stat.zero}회 · 미입력 {stat.missing}회
              </p>
            </button>
          );
        })}
      </div>

      <Panel
        title={`${selectedModeLabel} 날짜별 입력 점수`}
        badge={`양수 ${selected.count}회`}
        detail="선형 시간축 위에 확인된 양수 점수만 연결해 표시합니다."
      >
        {selected.count ? (
          <ScoreHistoryPlot plot={plot} mode={current.mode} rowsByDate={rowsByDate} />
        ) : (
          <EmptyChart text="선택한 기간에 양수로 저장된 점수가 없습니다." />
        )}
      </Panel>

      <CountStats
        entries={[
          { label: '기간 내 기록 날짜', value: rows.length, unit: '일' },
          { label: '최근 양수 점수', value: selected.latest, detail: selected.latestDate ?? '기록 없음' },
          { label: '3인 조합 입력', value: selected.completeTeams, unit: '회', detail: '선택 모드 양수 기록 기준' },
          { label: '조합 등장 캐릭터', value: selected.uniqueCharacters, unit: '명', detail: '저장 ID 중복 제외' },
        ]}
      />

      <Panel title={`${selectedModeLabel} 저장 기록 목록`} badge={`${rows.length}일`}>
        {rows.length ? (
          <div className={styles.tableScroll}>
            <table className={styles.scoreTable}>
              <thead>
                <tr>
                  <th scope="col">날짜</th>
                  <th scope="col">입력 점수</th>
                  <th scope="col">저장한 조합</th>
                </tr>
              </thead>
              <tbody>
                {[...rows].reverse().map((row) => (
                  <tr key={row.date}>
                    <th scope="row">{row.date}</th>
                    <td data-state={row.scores[current.mode] === null ? 'missing' : row.scores[current.mode] === 0 ? 'zero' : 'value'}>
                      {row.scores[current.mode] === null
                        ? '미입력'
                        : row.scores[current.mode] === 0
                          ? '0 · 미입력 가능'
                          : formatNumber(row.scores[current.mode])}
                    </td>
                    <td>
                      {row.combos[current.mode].length
                        ? row.combos[current.mode].map((id) => characterNames.get(id) ?? id).join(' / ')
                        : '조합 미입력'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyChart text="저장된 점수 기록이 없습니다." />
        )}
      </Panel>

      {data.invalidRows > 0 || data.duplicateDates > 0 ? (
        <p className={styles.sourceNote}>
          날짜·형식 오류 {data.invalidRows}개 제외 · 중복 날짜 {data.duplicateDates}개는 마지막 저장 항목 사용
        </p>
      ) : null}
    </div>
  );
}
