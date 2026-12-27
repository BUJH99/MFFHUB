import React, { type CSSProperties, type ReactNode } from 'react';
import Image from '@/components/ui/MffImage';
import { getCtpSelectorIconSrc } from '@/lib/ctpInventory';
import { Biohazard, Skull } from 'lucide-react';
import { ShieldArchiveIcon } from '@/components/ui/ShieldArchiveIcon';
import styles from './AccountSectionHeader.module.css';

export type AccountSectionIcon = 'cards' | 'swords' | 'team' | 'ctp' | 'artifact' | 'emblem' | 'shield' | 'worldboss' | 'zombie';

export type AccountHeaderMetric = {
  label: string;
  value: string | number;
  /** Rendered beside the value in a muted tone, e.g. "/ 144". */
  suffix?: string;
  detail?: string;
  /** Small decorative image shown before the label. */
  iconSrc?: string;
  testId?: string;
};

export interface AccountSectionHeaderProps {
  headingId: string;
  title: string;
  icon: AccountSectionIcon;
  /** `focus` highlights the first metric in the accent colour; `balanced` keeps every metric equal. */
  layout?: 'focus' | 'balanced';
  headingLevel?: 1 | 2;
  /** `compact` is the slim card for the character info pages; `regular` keeps the taller hero card. */
  density?: 'compact' | 'regular';
  primary: AccountHeaderMetric;
  secondary: readonly AccountHeaderMetric[];
  action?: ReactNode;
}

const selectorImages = {
  cards: '/mff-assets/items/premium-comic-card-selector.webp',
  swords: '/mff-assets/items/unknown-sword-selector.webp',
  team: '/mff-assets/items/team-up-token-selector.webp',
  ctp: getCtpSelectorIconSrc('brilliant'),
  artifact: '/mff-assets/items/artifact-selector.png',
  emblem: '/mff-assets/items/emblem-icon.png',
};

/** Presentational summary card shared by account pages; callers own calculations and saved state. */
export function AccountSectionHeader({ headingId, title, icon, primary, secondary, action, layout = 'focus', headingLevel = 2, density = 'compact' }: AccountSectionHeaderProps) {
  const Heading = headingLevel === 1 ? 'h1' : 'h2';
  const metrics = [primary, ...secondary];

  return (
    <header className={styles.header} data-testid="account-section-header" data-layout={layout} data-density={density} aria-labelledby={headingId}>
      <div className={styles.identity}>
        <span className={styles.iconTile} data-icon={icon} aria-hidden="true">
          {icon === 'worldboss'
            ? <Skull strokeWidth={2} focusable="false" />
            : icon === 'zombie' ? <Biohazard strokeWidth={2} focusable="false" />
            : icon === 'shield' ? <ShieldArchiveIcon />
            : <Image src={selectorImages[icon]} alt="" width={80} height={80} loading="eager" />}
        </span>
        <Heading id={headingId}>{title}</Heading>
        {action ? <div className={styles.action}>{action}</div> : null}
      </div>
      <dl className={styles.metrics} data-many={metrics.length > 5 || undefined} style={{ '--metric-count': metrics.length } as CSSProperties} aria-live="polite" aria-atomic="true">
        {metrics.map((metric, index) => (
          <div className={styles.metric} key={metric.label} data-emphasis={layout === 'focus' && index === 0 ? 'true' : undefined}>
            <dt>{metric.iconSrc ? <Image src={metric.iconSrc} alt="" width={18} height={18} unoptimized /> : null}{metric.label}</dt>
            <dd>
              <strong data-testid={metric.testId}>{metric.value}</strong>
              {metric.suffix ? <span className={styles.suffix}>{metric.suffix}</span> : null}
              {metric.detail ? <span className={styles.detail}>{metric.detail}</span> : null}
            </dd>
          </div>
        ))}
      </dl>
    </header>
  );
}
