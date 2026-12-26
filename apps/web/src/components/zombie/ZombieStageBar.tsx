'use client';

import { Ban, Check } from 'lucide-react';
import type { KeyboardEvent } from 'react';
import { formatZombieBoost, zombieLastStage, zombieStages, type zombieStageConditions } from '@/lib/zombieSurvival';
import { HazardIcon } from './ZombieIcons';
import styles from './ZombieStageBar.module.css';

type Props = { stage: number; cleared: number; conditionsAt: (stage: number) => ReturnType<typeof zombieStageConditions> | undefined; onSelect: (stage: number) => void };

/** Stage picker in the ABX · ABL toggle style; every stage up to the cleared one carries a check. */
export function ZombieStageBar({ stage, cleared, conditionsAt, onSelect }: Props) {
  const moveFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = event.key === 'Home' ? 1 : event.key === 'End' ? zombieLastStage
      : event.key === 'ArrowRight' || event.key === 'ArrowDown' ? Math.min(zombieLastStage, stage + 1)
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? Math.max(1, stage - 1) : 0;
    if (!next) return;
    event.preventDefault();
    event.currentTarget.querySelectorAll<HTMLButtonElement>('button')[next - 1]?.focus();
    onSelect(next);
  };
  return <div className={styles.stages} role="radiogroup" aria-label="단계" onKeyDown={moveFocus}>
    {zombieStages.map(({ stage: at, defense }) => {
      const done = at <= cleared;
      const conditions = conditionsAt(at);
      const label = [`${at}단계`, done && '클리어', `방어력·생명력 ${formatZombieBoost(defense)}`, conditions?.hazard && `위험 요소 ${conditions.hazard}`, conditions?.bans.length && `금지 영웅 ${conditions.bans.length}`].filter(Boolean).join(' · ');
      return <button key={at} type="button" role="radio" aria-checked={at === stage} tabIndex={at === stage ? 0 : -1} aria-label={label} title={label} data-cleared={done || undefined} onClick={() => onSelect(at)}>
        <span aria-hidden="true"><b>{at}</b>{done ? <i className={styles.check}><Check size={11} strokeWidth={4} /></i> : null}
          {conditions?.hazard ? <HazardIcon name={conditions.hazard} size={17} /> : null}{conditions?.bans.length ? <i className={styles.ban}><Ban size={12} strokeWidth={3} /></i> : null}</span>
        <small aria-hidden="true">{formatZombieBoost(defense)}</small>
      </button>;
    })}
  </div>;
}
