'use client';

import { Cell, Pie, PieChart, ResponsiveContainer, BarChart, Bar, CartesianGrid, XAxis, YAxis, Tooltip } from 'recharts';
import type { CSSProperties, ReactNode } from 'react';
import { ArrowUpRight, Info } from 'lucide-react';
import { formatNumber, formatPercent, type ChartDatum } from '@/lib/characterAnalysis';
import styles from './Analysis.module.css';

export type InspectSelection = { title: string; ids: string[]; detail?: string };
export type Inspect = (selection: InspectSelection) => void;
export const analysisAxisTick = { fontFamily: 'var(--mff-font-sans)', fontWeight: 600 };

export function Panel({ title, detail, children, action, className = '' }: { title: string; detail?: string; children: ReactNode; action?: ReactNode; className?: string }) {
  return <section className={[styles.panel, className].join(' ')}>
    <header className={styles.panelHeading}><div><h3>{title}</h3>{detail ? <p>{detail}</p> : null}</div>{action}</header>{children}
  </section>;
}

export function EmptyChart({ text = '집계할 저장값이 없습니다.' }: { text?: string }) {
  return <div className={styles.emptyChart}><Info size={20} aria-hidden="true" /><p>{text}</p></div>;
}

export function MetricRing({ value }: { value: number | null }) {
  if (value === null) return <span className={styles.unknownMetric} aria-label="계산할 입력값 없음">—</span>;
  return <div className={styles.metricRing} aria-label={formatPercent(value)}>
    <PieChart width={80} height={80} margin={{ top: 0, right: 0, bottom: 0, left: 0 }} accessibilityLayer={false}>
      <Pie data={[{ value }, { value: 100 - value }]} dataKey="value" cx={40} cy={40} innerRadius={29} outerRadius={37} startAngle={90} endAngle={-270} stroke="none" isAnimationActive={false}>
        <Cell fill="#007456" /><Cell fill="#e7edef" />
      </Pie>
    </PieChart>
    <span>{formatPercent(value)}</span>
  </div>;
}

export function ChartLegend({ data, unit = '명', denominator, onInspect }: { data: ChartDatum[]; unit?: string; denominator?: number; onInspect?: Inspect }) {
  return <ul className={styles.legend}>{data.map(item => <li key={item.key}>
    <button type="button" disabled={!onInspect || item.ids.length === 0} onClick={() => onInspect?.({ title: item.label, ids: item.ids })} aria-label={item.label + ' ' + item.value + unit + ' 캐릭터 보기'}>
      <span className={styles.legendLabel}><i style={{ backgroundColor: item.color }} />{item.label}</span>
      <strong>{formatNumber(item.value)}{unit}<small>{denominator ? ' (' + formatPercent(item.value / denominator * 100) + ')' : ''}</small></strong>
    </button>
  </li>)}</ul>;
}

export function DistributionChart({ data, kind = 'donut', unit = '명', totalLabel, onInspect, compact = false }: { data: ChartDatum[]; kind?: 'donut' | 'bar'; unit?: string; totalLabel?: string; onInspect?: Inspect; compact?: boolean }) {
  const total = data.reduce((sum, item) => sum + item.value, 0);
  if (!total) return <EmptyChart />;
  const plotted = kind === 'donut' ? data.filter(item => item.value > 0) : compact ? data.filter(item => item.key !== 'unknown' || item.value > 0) : data;
  return <div className={kind === 'donut' ? styles.donutLayout : styles.barLayout} data-compact={compact}>
    <div className={styles.chartPlot} aria-hidden="true">
      <ResponsiveContainer width="100%" height={compact ? 132 : 185} minWidth={0}>
        {kind === 'donut' ? <PieChart>
          <Pie data={plotted} dataKey="value" nameKey="label" cx="50%" cy="50%" innerRadius="62%" outerRadius="88%" stroke="#fff" strokeWidth={2} isAnimationActive={false}
            onClick={(_entry, index) => onInspect?.({ title: plotted[index].label, ids: plotted[index].ids })}>
            {plotted.map(item => <Cell key={item.key} fill={item.color} cursor={onInspect ? 'pointer' : undefined} />)}
          </Pie><Tooltip formatter={(value: number) => [formatNumber(value) + unit, '']} />
        </PieChart> : <BarChart data={plotted} margin={{ top: 18, right: 8, bottom: 0, left: -22 }}>
          <CartesianGrid vertical={false} stroke="#edf1f2" /><XAxis dataKey="label" tick={{ ...analysisAxisTick, fontSize: 11, fill: '#596875' }} axisLine={false} tickLine={false} interval={0} /><YAxis allowDecimals={false} tick={{ ...analysisAxisTick, fontSize: 10, fill: '#879099' }} axisLine={false} tickLine={false} />
          <Tooltip cursor={{ fill: '#f2f7f5' }} formatter={(value: number) => [formatNumber(value) + unit, '']} />
          <Bar dataKey="value" maxBarSize={40} radius={[4, 4, 0, 0]} isAnimationActive={false} label={{ position: 'top', fontSize: 12, fill: '#152c25' }}
            onClick={(_entry, index) => onInspect?.({ title: plotted[index].label, ids: plotted[index].ids })}>
            {plotted.map(item => <Cell key={item.key} fill={item.color} cursor={onInspect ? 'pointer' : undefined} />)}
          </Bar>
        </BarChart>}
      </ResponsiveContainer>
      {kind === 'donut' ? <div className={styles.donutCenter}><span>{totalLabel ?? '합계'}</span><strong>{formatNumber(total)}<small>{unit}</small></strong></div> : null}
    </div>
    <ChartLegend data={compact && kind === 'bar' ? data.filter(item => item.value > 0) : data} unit={unit} denominator={total} onInspect={onInspect} />
  </div>;
}

export function DistributionBars({ data, unit = '명', onInspect, denominator }: { data: ChartDatum[]; unit?: string; onInspect?: Inspect; denominator?: number }) {
  const total = denominator ?? data.reduce((sum, item) => sum + item.value, 0);
  if (total === 0) return <EmptyChart />;
  return <div className={styles.distributionBars}>{data.map(item => <button key={item.key} type="button" disabled={!onInspect || item.ids.length === 0} onClick={() => onInspect?.({ title: item.label, ids: item.ids })} className={styles.distributionRow} aria-label={item.label + ' ' + item.value + unit + ' 캐릭터 보기'}>
    <span>{item.label}</span><progress max={total} value={item.value} style={{ '--analysis-progress-color': item.color } as CSSProperties} /><strong>{formatNumber(item.value)}<small>{unit}</small></strong>{onInspect ? <ArrowUpRight size={13} aria-hidden="true" /> : null}
  </button>)}</div>;
}

export function CountStats({ entries }: { entries: Array<{ label: string; value: number | null; unit?: string; detail?: string }> }) {
  return <dl className={styles.countStats}>{entries.map(item => <div key={item.label}><dt>{item.label}</dt><dd>{formatNumber(item.value, 1)}<small>{item.unit}</small></dd>{item.detail ? <dd className={styles.statDetail}>{item.detail}</dd> : null}</div>)}</dl>;
}
