'use client';

import { Hexagon } from 'lucide-react';
import type { SyntheticEvent } from 'react';
import { formatTeamBattleCost, type TeamBattleCostSum } from '@/lib/teamBattleCost';
import type { PvpDeckMember } from '@/lib/pvpDeckState';
import styles from './PvpCost.module.css';

export type PvpCostControl = {
  valueFor: (member: PvpDeckMember | null) => number | undefined;
  /** The same by catalog id, for the character list. */
  forCharacter: (catalogId: string) => number | undefined;
  /** Text as typed; an empty field clears the cost. */
  set: (member: PvpDeckMember, text: string) => void;
};

// The field sits inside a draggable member: pressing or typing in it must not pick the member up.
const keep = (event: SyntheticEvent) => event.stopPropagation();

export function PvpCostField({ member, cost }: { member: PvpDeckMember; cost: PvpCostControl }) {
  const value = cost.valueFor(member);
  return <label className={styles.field} data-empty={value === undefined || undefined} title="코스트" onMouseDown={keep} onTouchStart={keep} onKeyDown={keep}>
    <Hexagon size={13} strokeWidth={2.6} aria-hidden="true" />
    <input aria-label={`${member.name} 코스트`} inputMode="numeric" autoComplete="off" maxLength={3} placeholder="입력" value={value ?? ''} onFocus={(event) => event.target.select()} onChange={(event) => cost.set(member, event.target.value)} />
  </label>;
}

export function PvpCostTotal({ sum, label }: { sum: TeamBattleCostSum; /** Spelled out where nothing else says what the numbers are. */ label?: boolean }) {
  const text = formatTeamBattleCost(sum);
  const title = `코스트 ${text}${sum.missing ? ` · 미입력 ${sum.missing}명` : ''}${sum.over ? ' · 초과' : ''}`;
  return <span className={styles.total} data-over={sum.over || undefined} title={title} role="img" aria-label={title}><Hexagon size={13} strokeWidth={2.6} aria-hidden="true" />{label ? <span>코스트</span> : null}{text}{label && sum.missing ? <small>미입력 {sum.missing}명</small> : null}</span>;
}
