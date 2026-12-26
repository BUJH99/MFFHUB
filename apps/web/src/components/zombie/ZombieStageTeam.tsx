'use client';

import { Check, Copy, Heart, Shield, Swords, Trash2 } from 'lucide-react';
import { pvpCatalogOptions } from '@/lib/pvpDeck';
import type { PvpDeckSlot } from '@/lib/pvpDeckState';
import { usePvpCtp } from '@/lib/usePvpCtp';
import { formatZombieBoost, zombieSlotNames, zombieStages } from '@/lib/zombieSurvival';
import { PvpDeckBoard } from '../pvp/PvpDeckBoard';
import styles from './ZombieStageTeam.module.css';

type Props = {
  stage: number;
  slots: readonly PvpDeckSlot[];
  restrictedIds: ReadonlySet<string>;
  cleared: boolean;
  disabled: boolean;
  /** Stage whose team can be brought over. */
  copyFrom?: number;
  onOpen: (slotKey: string) => void;
  onSwap: (from: PvpDeckSlot, to: PvpDeckSlot) => void;
  onCopy: (stage: number) => void;
  onClear: () => void;
  onCleared: (cleared: boolean) => void;
};

/** The chosen stage: its boosts, the five heroes sent in, and whether it is beaten. */
export function ZombieStageTeam({ stage, slots, restrictedIds, cleared, disabled, copyFrom, onOpen, onSwap, onCopy, onClear, onCleared }: Props) {
  const ctp = usePvpCtp(pvpCatalogOptions);
  const { attack, defense, hp } = zombieStages[stage - 1];
  return <div className={styles.deck} inert={disabled}>
    <PvpDeckBoard label={`${stage}단계 편성`} options={pvpCatalogOptions} ctp={ctp} size="large" slotNames={zombieSlotNames} swap="team" onSwap={onSwap} onOpen={(_, slot) => onOpen(slot.slotKey)} teams={[{
      key: 'team', name: `${stage}단계`, slots, restrictedIds,
      label: <div className={styles.stage}>
        <h2>{stage}단계</h2>
        <dl>
          <div><dt><Swords size={14} aria-hidden="true" />공격력</dt><dd>{formatZombieBoost(attack)}</dd></div>
          <div><dt><Shield size={14} aria-hidden="true" />방어력</dt><dd>{formatZombieBoost(defense)}</dd></div>
          <div><dt><Heart size={14} aria-hidden="true" />생명력</dt><dd>{formatZombieBoost(hp)}</dd></div>
        </dl>
      </div>,
      side: <div className={styles.actions}>
        <button type="button" className={styles.clear} aria-pressed={cleared} onClick={() => onCleared(!cleared)}><Check size={16} strokeWidth={3} aria-hidden="true" />{cleared ? '클리어됨' : '클리어'}</button>
        {copyFrom ? <button type="button" onClick={() => onCopy(copyFrom)}><Copy size={14} aria-hidden="true" />{copyFrom}단계 팀 복사</button> : null}
        {slots.some((slot) => slot.member) ? <button type="button" onClick={onClear}><Trash2 size={14} aria-hidden="true" />비우기</button> : null}
      </div>,
    }]} />
  </div>;
}
