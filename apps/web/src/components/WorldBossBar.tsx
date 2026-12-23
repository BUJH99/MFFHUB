'use client';

import Image from '@/components/ui/MffImage';
import { getWorldBossName } from '@/lib/worldBossView';
import type { WorldBoss } from '@mff-data-hub/data';
import { Minus, Plus } from 'lucide-react';
import type { KeyboardEvent } from 'react';
import styles from './WorldBossBar.module.css';

export type BossProgress = { currentStage: string; conquestLevel: string };
export type BossProgressField = keyof BossProgress;
export const emptyBossProgress: BossProgress = { currentStage: '', conquestLevel: '' };

export function BossButton({ boss, active, divided, progress, onClick }: { boss: WorldBoss; active: boolean; divided?: boolean; progress: BossProgress; onClick: () => void }) {
  const name = getWorldBossName(boss);
  const floor = progress.currentStage ? `도전 ${progress.currentStage}층` : '도전 미입력';
  const label = `${name} · ${floor}${progress.conquestLevel ? ` · 정복 Lv ${progress.conquestLevel}` : ''}`;
  return <button type="button" role="radio" aria-checked={active} tabIndex={active ? 0 : -1} aria-label={label} title={label} className={styles.boss} data-divided={divided || undefined} onClick={onClick}>
    <Image src={boss.portraitUrl} alt="" width={60} height={60} unoptimized />
    {progress.conquestLevel ? <span className={styles.level} aria-hidden="true">Lv{progress.conquestLevel}</span> : null}
    {progress.currentStage ? <span className={styles.floor} aria-hidden="true" data-testid={`world-boss-current-stage-${boss.id}`}>{progress.currentStage}층</span> : null}
  </button>;
}

const digits = (value: string) => value.replace(/\D/g, '').slice(0, 3);
export const stepProgressValue = (value: string, delta: number) => String(Math.min(999, Math.max(0, (Number(digits(value)) || 0) + delta)));

function ProgressStepper({ label, inputLabel, value, onChange }: { label: string; inputLabel: string; value: string; onChange: (value: string) => void }) {
  return <div className={styles.step}>
    <span>{label}</span>
    <span className={styles.stepper}>
      <button type="button" aria-label={`${label} 감소`} onClick={() => onChange(stepProgressValue(value, -1))}><Minus size={13} aria-hidden="true" /></button>
      <input type="text" inputMode="numeric" value={value} placeholder="—" aria-label={inputLabel} onChange={(event) => onChange(event.target.value)} />
      <button type="button" aria-label={`${label} 증가`} onClick={() => onChange(stepProgressValue(value, 1))}><Plus size={13} aria-hidden="true" /></button>
    </span>
  </div>;
}

/** Boss portraits carrying the challenged floor and conquest level, plus the steppers for the chosen boss. */
export function WorldBossBar({ bosses, selected, progress, onSelect, onProgressChange }: {
  bosses: readonly WorldBoss[];
  selected: WorldBoss;
  progress: Record<string, BossProgress>;
  onSelect: (bossId: string) => void;
  onProgressChange: (bossId: string, field: BossProgressField, value: string) => void;
}) {
  const current = progress[selected.id] ?? emptyBossProgress;
  const moveFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    const direction = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    if (!direction) return;
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="radio"]'));
    const index = items.indexOf(event.target as HTMLButtonElement);
    if (index < 0) return;
    event.preventDefault();
    const next = items[(index + direction + items.length) % items.length];
    next.focus();
    next.click();
  };
  return <section className={styles.bar} aria-label="보스 선택">
    <div className={styles.bosses} role="radiogroup" aria-label="보스" onKeyDown={moveFocus}>
      {bosses.map((boss, index) => <BossButton key={boss.id} boss={boss} active={boss.id === selected.id} divided={index > 0 && bosses[index - 1].mode !== boss.mode}
        progress={progress[boss.id] ?? emptyBossProgress} onClick={() => onSelect(boss.id)} />)}
    </div>
    <div className={styles.steps}>
      <ProgressStepper label="도전 층" inputLabel={`${getWorldBossName(selected)} 도전 층`} value={current.currentStage} onChange={(value) => onProgressChange(selected.id, 'currentStage', value)} />
      <ProgressStepper label="정복 Lv" inputLabel={`${getWorldBossName(selected)} 정복 레벨`} value={current.conquestLevel} onChange={(value) => onProgressChange(selected.id, 'conquestLevel', value)} />
    </div>
  </section>;
}
