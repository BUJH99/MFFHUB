import React, { type ReactNode } from 'react';
import Image from '@/components/ui/MffImage';
import { ArchiveIcon } from '@phosphor-icons/react/dist/csr/Archive';
import { DotsSixIcon } from '@phosphor-icons/react/dist/csr/DotsSix';
import { LightningIcon } from '@phosphor-icons/react/dist/csr/Lightning';
import { LockKeyOpenIcon } from '@phosphor-icons/react/dist/csr/LockKeyOpen';
import { SkullIcon } from '@phosphor-icons/react/dist/csr/Skull';
import { SquaresFourIcon } from '@phosphor-icons/react/dist/csr/SquaresFour';
import { SwordIcon } from '@phosphor-icons/react/dist/csr/Sword';
import styles from './AccountSectionHeader.module.css';

export type AccountSectionIcon = 'cards' | 'swords' | 'team' | 'worldboss';
export type AccountMetricIcon = 'physical' | 'energy' | 'equipped' | 'mastery' | 'collections' | 'unlocked';

type AccountSecondaryMetric = {
  label: string;
  value: string | number;
  icon: AccountMetricIcon;
  testId?: string;
  detail?: string;
};

export interface AccountSectionHeaderProps {
  headingId: string;
  title: string;
  icon: AccountSectionIcon;
  layout?: 'focus' | 'balanced';
  headingLevel?: 1 | 2;
  primary: {
    label: string;
    value: string | number;
    suffix?: string;
    detail?: string;
    testId?: string;
  };
  secondary: readonly [AccountSecondaryMetric, AccountSecondaryMetric];
  action?: ReactNode;
}

const selectorImages = {
  cards: '/mff-assets/items/premium-comic-card-selector.webp',
  swords: '/mff-assets/items/unknown-sword-selector.webp',
  team: '/mff-assets/items/team-up-token-selector.webp',
};

const metricIcons = {
  physical: SwordIcon,
  energy: LightningIcon,
  equipped: ArchiveIcon,
  mastery: DotsSixIcon,
  collections: SquaresFourIcon,
  unlocked: LockKeyOpenIcon,
};

/** Presentational account summary; callers retain calculations and saved state. */
export function AccountSectionHeader({ headingId, title, icon, primary, secondary, action, layout = 'focus', headingLevel = 2 }: AccountSectionHeaderProps) {
  const Heading = headingLevel === 1 ? 'h1' : 'h2';

  return (
    <div className={styles.root} data-testid="account-section-header" data-layout={layout}>
      <header className={styles.header} aria-labelledby={headingId}>
        <div className={styles.identity}>
          <span className={styles.sectionIcon} data-icon={icon} aria-hidden="true">
            {icon === 'worldboss'
              ? <SkullIcon weight="fill" focusable="false" />
              : <Image src={selectorImages[icon]} alt="" width={144} height={144} loading="eager" />}
          </span>
          <div className={styles.copy}>
            <Heading id={headingId}>{title}</Heading>
            {action ? <div className={styles.action}>{action}</div> : null}
          </div>
        </div>

        {layout === 'balanced' ? (
          <dl className={styles.balancedMetrics} aria-live="polite" aria-atomic="true">
            {[primary, ...secondary].map((metric) => (
              <div className={styles.balancedMetric} key={metric.label} data-wide={String(metric.value).length > 7}>
                <dt>{metric.label}</dt>
                <dd><strong data-testid={metric.testId}>{metric.value}</strong></dd>
                {metric.detail ? <dd className={styles.balancedDetail}>{metric.detail}</dd> : null}
              </div>
            ))}
          </dl>
        ) : <div className={styles.metrics} aria-live="polite" aria-atomic="true">
          <div className={styles.primary}>
            <dl>
              <dt>{primary.label}</dt>
              <dd>
                <strong data-testid={primary.testId}>{primary.value}</strong>
                {primary.suffix ? <span className={styles.suffix}>{primary.suffix}</span> : null}
              </dd>
            </dl>
            {primary.detail ? <p className={styles.primaryDetail}>{primary.detail}</p> : null}
          </div>
          <dl className={styles.secondary}>
            {secondary.map((metric) => {
              const MetricIcon = metricIcons[metric.icon];
              return (
                <div className={styles.secondaryRow} key={metric.icon}>
                  <dt>
                    <span className={styles.metricIcon} aria-hidden="true">
                      <MetricIcon weight="duotone" focusable="false" />
                    </span>
                    <span>{metric.label}</span>
                  </dt>
                  <dd><strong data-testid={metric.testId}>{metric.value}</strong></dd>
                </div>
              );
            })}
          </dl>
        </div>}
      </header>
    </div>
  );
}
