import type { ReactNode } from 'react';
import { Calendar } from 'lucide-react';
import type { TeamKind } from '@/lib/allianceBattleSheet';
import styles from './AllianceBattleSheetHeader.module.css';

export type SheetHeaderMetric = {
  label: string;
  value: string;
  unit?: string;
  tone?: 'accent';
};

type Props = {
  title: string;
  titleId?: string;
  date: string;
  teamKind: TeamKind;
  filters?: readonly string[];
  metrics?: readonly SheetHeaderMetric[];
  children?: ReactNode;
};

export function AllianceBattleSheetHeader({ title, titleId, date, teamKind, filters, metrics, children }: Props) {
  const playLabel = teamKind === 'tagPlay' ? 'Tag Play' : 'Solo Play';
  const displayDate = date.replaceAll('-', '.');
  return (
    <header className={styles.header}>
      <div className={styles.leading}>
        <time className={styles.date} dateTime={date}>
          <Calendar size={13.5} strokeWidth={2.1} aria-hidden="true" />
          <span>{displayDate}</span>
        </time>
      </div>
      <div className={styles.center}>
        <h2 id={titleId} className={styles.title}>
          <span className={styles.code}>{title}</span>{' '}
          <span className={styles.play} data-play={teamKind}>
            <span className={styles.playDot} aria-hidden="true" />
            {playLabel}
          </span>
        </h2>
        {filters?.length ? (
          <ul className={styles.filters} aria-label="적용 필터">
            {filters.map((item) => <li key={item}>{item}</li>)}
          </ul>
        ) : null}
      </div>
      <div className={styles.trailing}>
        {metrics?.length ? (
          <dl className={styles.metrics}>
            {metrics.map((metric) => (
              <div key={metric.label} className={styles.metric}>
                <dt>{metric.label}</dt>
                <dd>
                  <strong data-tone={metric.tone}>{metric.value}</strong>
                  {metric.unit ? <span>{metric.unit}</span> : null}
                </dd>
              </div>
            ))}
          </dl>
        ) : children ?? null}
      </div>
    </header>
  );
}
