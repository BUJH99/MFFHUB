'use client';

import React, { type CSSProperties, type ReactNode } from 'react';
import { AccountSectionHeader } from '@/components/AccountSectionHeader';
import accountPage from '@/components/AccountPage.module.css';
import { shieldArchiveStore } from '@/lib/accountEditorStores';
import { parseShieldArchiveInput, shieldArchiveStats, summarizeShieldArchive, type ShieldArchiveSide, type ShieldArchiveStatId } from '@/lib/shieldArchive';
import { useStoredEditor } from '@/lib/useStoredEditor';
import styles from './ShieldArchiveSection.module.css';

const sides: { id: ShieldArchiveSide; label: string; tone: string }[] = [
  { id: 'offense', label: '공격', tone: '#ff6b6b' },
  { id: 'defense', label: '방어', tone: '#4fe06a' },
];

const sword = <path d="M24 4l3 5v21h5v3h-6v8h-4v-8h-6v-3h5V9z" />;
const shield = <path d="M24 6c5 4 10 4 14 4v13c0 10-6 16-14 20-8-4-14-10-14-20V10c4 0 9 0 14-4z" />;
const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
/** Simple redraws of the in-game glyphs on a 48 × 48 grid. */
const glyphs: Record<ShieldArchiveStatId, ReactNode> = {
  attack: <><g transform="rotate(45 24 24)">{sword}</g><g transform="rotate(-45 24 24)">{sword}</g></>,
  accuracy: <g {...line}><circle cx="24" cy="24" r="14" /><circle cx="24" cy="24" r="6" /><path d="M24 4v12M24 32v12M4 24h12M32 24h12" /></g>,
  criticalRate: <>{sword}<path d="M18 9L6 27l12-7zM30 9l12 18-12-7z" /></>,
  criticalDamage: <path d="M24 5l4 11 9-7-2 11 10-1-7 8 6 7-10-1 1 9-8-6-3 8-3-8-8 6 1-9-10 1 6-7-7-8 10 1-2-11 9 7z" />,
  defense: shield,
  dodge: <><path d="M8 7h13l9 17-9 17H8l9-17z" /><path {...line} d="M28 12h13M33 20h10M33 28h10M28 36h13" /></>,
  criticalDefense: <>{shield}<path className={styles.cut} d="M2 21h16v-6l11 9-11 9v-6H2z" /></>,
  criticalDamageReduction: <><g transform="translate(5 5) scale(.79)">{shield}</g><path className={styles.cut} d="M24 14l8 9h-4v9h-8v-9h-4z" /><path {...line} d="M7 13l-4 4 4 4-4 4 4 4M41 13l4 4-4 4 4 4-4 4" /></>,
};

export function ShieldArchiveSection() {
  const [archive, updateArchive] = useStoredEditor(shieldArchiveStore);
  const summary = summarizeShieldArchive(archive);

  return <section className={accountPage.surface} aria-labelledby="shield-archive-title" data-testid="shield-archive">
    <AccountSectionHeader headingId="shield-archive-title" headingLevel={1} icon="shield" title="쉴드 아카이브"
      primary={{ label: '평균 달성률', value: `${summary.total}%`, testId: 'shield-archive-total' }}
      secondary={[{ label: '공격', value: `${summary.offense}%` }, { label: '방어', value: `${summary.defense}%` }, { label: '최대 도달', value: summary.full, suffix: `/ ${shieldArchiveStats.length}` }]} />
    {sides.map(({ id: side, label: sideLabel, tone }) => <section key={side} className={accountPage.panel} aria-labelledby={`shield-archive-${side}`} style={{ '--tone': tone } as CSSProperties}>
      <div className={accountPage.panelHeading}><h2 id={`shield-archive-${side}`}>{sideLabel}</h2></div>
      <ul className={styles.stats}>{shieldArchiveStats.filter((stat) => stat.side === side).map(({ id, label, max }) => <li key={id}>
        <h3>{label}</h3>
        <svg className={styles.gauge} viewBox="0 0 100 100" aria-hidden="true">
          <circle className={styles.disc} cx="50" cy="50" r="39" />
          <circle className={styles.track} cx="50" cy="50" r="45" />
          {archive[id] ? <circle className={styles.value} cx="50" cy="50" r="45" pathLength={100} strokeDasharray={archive[id] < max ? `${archive[id] / max * 100} 100` : undefined} transform="rotate(-90 50 50)" data-testid={`shield-archive-gauge-${id}`} /> : null}
          <svg className={styles.glyph} x="26" y="26" width="48" height="48" viewBox="0 0 48 48">{glyphs[id]}</svg>
        </svg>
        <label className={styles.amount}><input aria-label={`${label} 현재값 (최대 ${max})`} inputMode="numeric" autoComplete="off" value={archive[id]} onFocus={(event) => event.target.select()}
          onChange={(event) => { const next = parseShieldArchiveInput(event.target.value, max); if (next !== null) updateArchive((current) => ({ ...current, [id]: next })); }} /><span aria-hidden="true">/ {max}</span></label>
      </li>)}</ul>
    </section>)}
    <p className={accountPage.notice}>보유 중인 모든 영웅에게 적용</p>
  </section>;
}
