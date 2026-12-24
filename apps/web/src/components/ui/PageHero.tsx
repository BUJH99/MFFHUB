import type { CSSProperties, ReactNode } from 'react';
import styles from './PageHero.module.css';

export type PageHeroMetric = { label: string; value: ReactNode; unit?: ReactNode; tone?: 'accent' | 'danger' };

/** Page header card: icon tile + title + divided metrics (mockup header pattern). `primary` stays visible on phones; `children` replace the metrics. */
export function PageHero({ icon, title, titleId, metrics = [], primary = 0, actions, testId, children }: {
  icon: ReactNode; title: string; titleId?: string; metrics?: PageHeroMetric[]; primary?: number; actions?: ReactNode; testId?: string; children?: ReactNode;
}) {
  const main = metrics[primary];
  return <section className={styles.hero} data-dense={children ? true : undefined} aria-labelledby={titleId} data-testid={testId}>
    <div className={styles.title}>
      <span className={styles.icon} aria-hidden="true">{icon}</span>
      <h2 id={titleId}>{title}</h2>
      {main ? <span className={styles.mobileMetric}>{main.label}<strong>{main.value}{main.unit ? <small>{main.unit}</small> : null}</strong></span> : null}
      {actions ? <span className={styles.actions}>{actions}</span> : null}
    </div>
    {children ?? (metrics.length ? <dl className={styles.metrics} style={{ '--metric-count': metrics.length } as CSSProperties}>
      {metrics.map((metric) => <div key={metric.label}>
        <dt>{metric.label}</dt>
        <dd><strong data-tone={metric.tone}>{metric.value}</strong>{metric.unit ? <span>{metric.unit}</span> : null}</dd>
      </div>)}
    </dl> : null)}
  </section>;
}
