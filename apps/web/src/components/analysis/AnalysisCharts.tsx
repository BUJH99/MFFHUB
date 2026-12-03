'use client';

import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowUpRight, ChevronDown, Info } from 'lucide-react';
import { formatNumber, formatPercent, type ChartDatum } from '@/lib/characterAnalysis';
import type { ComparisonMetricKey } from '@/lib/characterAnalysisMetrics';
import styles from './Analysis.module.css';

export type InspectFocus =
  | 'tier'
  | 'unowned'
  | 'gear'
  | 'artifact'
  | 'uniform'
  | 'uru'
  | 'iso8'
  | 'elite'
  | 'level'
  | 'enhancement'
  | 'general';

export const comparisonMetricFocusMap: Record<ComparisonMetricKey, InspectFocus> = {
  ctp: 'gear',
  reforged: 'gear',
  artifact4: 'artifact',
  artifact6: 'artifact',
  uniform: 'uniform',
  mythic: 'uniform',
  selectedMythic: 'uniform',
  level80: 'level',
  enhancement6: 'enhancement',
  elite: 'elite',
  elite20: 'elite',
  uru20: 'uru',
  odin: 'uru',
  iso8: 'iso8',
};

export type InspectSelection = {
  title: string;
  ids: string[];
  detail?: string;
  focus?: InspectFocus;
  unitCount?: number;
  unitLabel?: string;
};

export type Inspect = (selection: InspectSelection) => void;

export const analysisAxisTick = { fontFamily: 'var(--mff-font-sans)', fontWeight: 600 };

export function Panel({
  title,
  detail,
  badge,
  children,
  action,
  className = '',
}: {
  title: string;
  detail?: string;
  badge?: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <section className={[styles.panel, className].filter(Boolean).join(' ')}>
      <header className={styles.panelHeading}>
        <div className={styles.panelTitleGroup}>
          <div className={styles.panelTitleRow}>
            <h3>{title}</h3>
            {badge ? <span className={styles.panelBadge}>{badge}</span> : null}
          </div>
          {detail ? <p>{detail}</p> : null}
        </div>
        {action ? <div className={styles.panelAction}>{action}</div> : null}
      </header>
      {children}
    </section>
  );
}

export function EmptyChart({ text = '집계 데이터 없음' }: { text?: string }) {
  return (
    <div className={styles.emptyChart}>
      <Info size={18} aria-hidden="true" />
      <p>{text}</p>
    </div>
  );
}

/** Retained export for unit test compatibility and precision percentage display. */
export function MetricRing({ value }: { value: number | null }) {
  if (value === null) {
    return (
      <span className={styles.unknownMetric} aria-label="계산할 입력값 없음">
        —
      </span>
    );
  }
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div className={styles.metricRing} aria-label={formatPercent(value)}>
      <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r="26" fill="none" stroke="var(--analysis-track)" strokeWidth="6" />
        <circle
          cx="32"
          cy="32"
          r="26"
          fill="none"
          stroke="var(--analysis-accent)"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={`${(clamped / 100) * 163.36} 163.36`}
          transform="rotate(-90 32 32)"
        />
      </svg>
      <span>{formatPercent(value)}</span>
    </div>
  );
}

export type DistributionBarItem = ChartDatum & {
  displayValue?: string;
  unmeasured?: boolean;
};

export function SubTabList<T extends string>({
  label,
  idPrefix,
  items,
  value,
  onChange,
}: {
  label: string;
  idPrefix: string;
  items: ReadonlyArray<{ key: T; label: string }>;
  value: T;
  onChange: (next: T) => void;
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  return (
    <div className={styles.subTabs} role="tablist" aria-label={label}>
      {items.map((item, index) => {
        const active = value === item.key;
        return (
          <button
            key={item.key}
            ref={(node) => {
              refs.current[index] = node;
            }}
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${item.key}`}
            aria-selected={active}
            aria-controls={active ? `${idPrefix}-panel-${item.key}` : undefined}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(item.key)}
            onKeyDown={(event) => {
              let nextIndex = -1;
              if (event.key === 'ArrowRight') nextIndex = (index + 1) % items.length;
              else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + items.length) % items.length;
              else if (event.key === 'Home') nextIndex = 0;
              else if (event.key === 'End') nextIndex = items.length - 1;
              if (nextIndex >= 0) {
                event.preventDefault();
                onChange(items[nextIndex].key);
                refs.current[nextIndex]?.focus();
              }
            }}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

export function DistributionBars({
  data,
  unit = '명',
  onInspect,
  denominator,
  scale = 'total',
  focus = 'general',
  initialLimit,
  hideZero = false,
  showPercent = true,
  allowZeroTotal = false,
}: {
  data: DistributionBarItem[];
  unit?: string;
  onInspect?: Inspect;
  denominator?: number;
  scale?: 'total' | 'max';
  focus?: InspectFocus;
  initialLimit?: number;
  hideZero?: boolean;
  showPercent?: boolean;
  allowZeroTotal?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const filtered = hideZero ? data.filter((item) => item.value > 0) : data;
  const total = denominator ?? data.reduce((sum, item) => sum + item.value, 0);
  if ((!allowZeroTotal && total === 0) || filtered.length === 0) return <EmptyChart />;

  const maxValue = Math.max(1, ...filtered.map((item) => item.value));
  const barMax = scale === 'max' ? maxValue : Math.max(1, total);
  const hasMore = initialLimit !== undefined && filtered.length > initialLimit;
  const visible = hasMore && !expanded ? filtered.slice(0, initialLimit) : filtered;
  const remaining = filtered.length - visible.length;

  return (
    <div className={styles.distributionBars}>
      {visible.map((item) => {
        const share = total > 0 ? (item.value / total) * 100 : 0;
        const fillPercent = item.unmeasured || item.value === 0 ? 0 : Math.max(2, (item.value / barMax) * 100);
        const interactive = Boolean(onInspect && item.ids.length > 0);
        const valueLabel = item.displayValue ?? `${formatNumber(item.value)}${unit}`;
        return (
          <button
            key={item.key}
            type="button"
            disabled={!interactive}
            onClick={() =>
              onInspect?.({
                title: item.label,
                ids: item.ids,
                focus,
                unitCount: unit !== '명' && unit !== '%' ? item.value : undefined,
                unitLabel: unit !== '명' && unit !== '%' ? unit : undefined,
              })
            }
            className={styles.distributionRow}
            aria-label={`${item.label} ${valueLabel} 캐릭터 보기`}
          >
            <span className={styles.barRowLabel}>{item.label}</span>
            <span className={styles.barTrack} aria-hidden="true">
              <span
                className={styles.barFill}
                style={{
                  width: `${fillPercent}%`,
                  '--analysis-progress-color': item.color,
                  backgroundColor: 'var(--analysis-progress-color)',
                } as CSSProperties}
              />
            </span>
            <strong className={styles.barValue}>
              {item.displayValue !== undefined ? (
                <span>{item.displayValue}</span>
              ) : (
                <span>
                  {formatNumber(item.value)}
                  <small>{unit}</small>
                </span>
              )}
              {showPercent && !item.unmeasured ? <em className={styles.barShare}>{formatPercent(share)}</em> : null}
            </strong>
            {onInspect ? <ArrowUpRight size={14} className={styles.rowArrow} aria-hidden="true" /> : null}
          </button>
        );
      })}
      {hasMore ? (
        <button
          type="button"
          className={styles.expandListButton}
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          <ChevronDown size={15} aria-hidden="true" />
          {expanded ? '상위 항목만 보기' : `나머지 ${remaining}개 항목 더 보기`}
        </button>
      ) : null}
    </div>
  );
}

/** Crisp proportional stacked bar + interactive breakdown grid (replaces cramped donut + scrollable legend). */
export function SegmentedBar({
  data,
  unit = '명',
  onInspect,
  focus = 'general',
  totalLabel,
  columns = 2,
}: {
  data: ChartDatum[];
  unit?: string;
  onInspect?: Inspect;
  focus?: InspectFocus;
  totalLabel?: string;
  columns?: 2 | 3;
}) {
  const total = data.reduce((sum, item) => sum + item.value, 0);
  if (!total) return <EmptyChart />;
  const positive = data.filter((item) => item.value > 0);

  return (
    <div className={styles.segmentedWrap}>
      <div className={styles.segmentedMeta}>
        <span>{totalLabel ?? '전체 합계'}</span>
        <strong>
          {formatNumber(total)}
          <small>{unit}</small>
        </strong>
      </div>
      <div className={styles.segmentedTrack} role="presentation">
        {positive.map((item) => {
          const share = (item.value / total) * 100;
          const interactive = Boolean(onInspect && item.ids.length > 0);
          return (
            <button
              key={item.key}
              type="button"
              disabled={!interactive}
              className={styles.segmentedSlice}
              style={{
                flexGrow: item.value,
                backgroundColor: item.color,
              }}
              title={`${item.label}: ${formatNumber(item.value)}${unit} (${formatPercent(share)})`}
              aria-label={`${item.label} ${item.value}${unit} (${formatPercent(share)}) 캐릭터 보기`}
              onClick={() =>
                onInspect?.({
                  title: item.label,
                  ids: item.ids,
                  focus,
                  unitCount: unit !== '명' ? item.value : undefined,
                  unitLabel: unit !== '명' ? unit : undefined,
                })
              }
            />
          );
        })}
      </div>
      <ul className={styles.segmentedGrid} data-columns={columns}>
        {data.map((item) => {
          const share = (item.value / total) * 100;
          const interactive = Boolean(onInspect && item.ids.length > 0);
          return (
            <li key={item.key}>
              <button
                type="button"
                className={styles.segmentedItem}
                disabled={!interactive}
                onClick={() =>
                  onInspect?.({
                    title: item.label,
                    ids: item.ids,
                    focus,
                    unitCount: unit !== '명' ? item.value : undefined,
                    unitLabel: unit !== '명' ? unit : undefined,
                  })
                }
                aria-label={`${item.label} ${item.value}${unit} 캐릭터 보기`}
              >
                <span className={styles.legendLabel}>
                  <i style={{ backgroundColor: item.color }} />
                  <span>{item.label}</span>
                </span>
                <strong>
                  {formatNumber(item.value)}
                  <small>{unit}</small>
                  <em>{formatPercent(share)}</em>
                </strong>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function DistributionChart({
  data,
  kind = 'bar',
  unit = '명',
  onInspect,
  compact = false,
}: {
  data: ChartDatum[];
  kind?: 'donut' | 'bar';
  unit?: string;
  totalLabel?: string;
  onInspect?: Inspect;
  compact?: boolean;
}) {
  const total = data.reduce((sum, item) => sum + item.value, 0);
  if (!total) return <EmptyChart />;
  if (kind === 'donut') {
    return <SegmentedBar data={data} unit={unit} onInspect={onInspect} />;
  }
  const plotted = compact ? data.filter((item) => item.key !== 'unknown' || item.value > 0) : data;
  return (
    <div className={styles.recordChart}>
      <ResponsiveContainer width="100%" height={compact ? 148 : 196} minWidth={0}>
        <BarChart data={plotted} margin={{ top: 18, right: 8, bottom: 0, left: -20 }}>
          <CartesianGrid vertical={false} stroke="#edf1f2" />
          <XAxis dataKey="label" tick={{ ...analysisAxisTick, fontSize: 11, fill: '#596875' }} axisLine={false} tickLine={false} interval={0} />
          <YAxis allowDecimals={false} tick={{ ...analysisAxisTick, fontSize: 10, fill: '#879099' }} axisLine={false} tickLine={false} />
          <Tooltip cursor={{ fill: '#f2f7f5' }} formatter={(value: number) => [formatNumber(value) + unit, '']} />
          <Bar
            dataKey="value"
            maxBarSize={40}
            radius={[6, 6, 0, 0]}
            isAnimationActive={false}
            label={{ position: 'top', fontSize: 12, fill: '#14191f' }}
            onClick={(_entry, index) => onInspect?.({ title: plotted[index].label, ids: plotted[index].ids })}
          >
            {plotted.map((item) => (
              <Cell key={item.key} fill={item.color} cursor={onInspect ? 'pointer' : undefined} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CountStats({
  entries,
  compact = false,
}: {
  entries: Array<{ label: string; value: number | null; unit?: string; detail?: string }>;
  compact?: boolean;
}) {
  return (
    <dl className={[styles.countStats, compact ? styles.countStatsCompact : ''].filter(Boolean).join(' ')}>
      {entries.map((item) => (
        <div key={item.label}>
          <dt>{item.label}</dt>
          <dd>
            {formatNumber(item.value, 1)}
            {item.value !== null && item.unit ? <small>{item.unit}</small> : null}
          </dd>
          {item.detail ? <dd className={styles.statDetail}>{item.detail}</dd> : null}
        </div>
      ))}
    </dl>
  );
}
