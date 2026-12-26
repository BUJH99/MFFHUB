'use client';

import { ArchiveRestore, CalendarDays, Check, RotateCcw, Save, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { accountStorage, subscribeAccountData } from '@/lib/accountStorage';
import type { PvpDeckSlot } from '@/lib/pvpDeckState';
import { copyPvpTeam, isSamePvpTeam } from '@/lib/pvpTeamDraft';
import { defaultPvpTier, type PvpTierId } from '@/lib/pvpTiers';
import { formatTimelineDate, parseTimelineTier, timelineTierStorageKey } from '@/lib/timelineDeck';
import { useOwnedPvpOptions } from '@/lib/useOwnedPvpOptions';
import { usePvpCtp } from '@/lib/usePvpCtp';
import { PvpDeckBoard, type PvpBoardTeam } from './PvpDeckBoard';
import { PvpTeamPicker, type PvpPickerScope } from './PvpTeamPicker';
import { PvpHeader, PvpIconButton, type PvpArenaProps } from './PvpWorkspace';
import styles from './PvpWorkspace.module.css';

type Props = PvpArenaProps & {
  slots: readonly PvpDeckSlot[];
  bestSlots: readonly PvpDeckSlot[];
  onResetDeck: () => void;
  onResetBestDeck: () => void;
};

export function TimelineArena({ slots, bestSlots, options, restrictions, restrictedIds, onSaveMembers, onResetDeck, onResetBestDeck, onEditRestrictions, onRemoveRestriction }: Props) {
  const [picker, setPicker] = useState<{ team: string; slotKey: string } | null>(null);
  const [error, setError] = useState('');
  const [dateLabel, setDateLabel] = useState('');
  const [tier, setTier] = useState<PvpTierId>(defaultPvpTier);
  const ctp = usePvpCtp(options);
  const owned = useOwnedPvpOptions(options);

  useEffect(() => {
    setDateLabel(formatTimelineDate().replace(/^\d+년 /, ''));
    const syncTier = () => {
      try { setTier(parseTimelineTier(accountStorage.getItem(timelineTierStorageKey))); }
      catch { setError('티어 불러오기 실패'); }
    };
    syncTier();
    return subscribeAccountData([timelineTierStorageKey], syncTier);
  }, []);

  const changeTier = (next: PvpTierId) => {
    try {
      accountStorage.setItem(timelineTierStorageKey, JSON.stringify(next));
      setTier(next);
      setError('');
    } catch {
      setError('티어 저장 실패');
    }
  };

  const same = isSamePvpTeam(slots, bestSlots);
  const bestEmpty = !bestSlots.some((slot) => slot.member);
  const teams: PvpBoardTeam[] = [{
    key: 'main', name: 'Lineup', slots, restrictedIds,
    label: <span className={styles.league}><b data-big="">Lineup</b></span>,
    side: <>
      <button type="button" className={styles.action} disabled={same} onClick={() => onSaveMembers(copyPvpTeam(slots, bestSlots), 'BEST 저장됨')}><Save size={15} aria-hidden="true" />BEST로 저장</button>
      <PvpIconButton label="Lineup 초기화" onClick={onResetDeck}><RotateCcw size={15} aria-hidden="true" /></PvpIconButton>
    </>,
  }, {
    key: 'best', name: 'BEST', slots: bestSlots, restrictedIds, compareWith: slots,
    label: <span className={styles.league}><span><b data-big="">BEST</b>{same ? <small data-same=""><Check size={12} strokeWidth={2.8} aria-hidden="true" />Lineup과 동일</small> : null}</span></span>,
    side: <>
      <button type="button" className={styles.action} disabled={same || bestEmpty} onClick={() => onSaveMembers(copyPvpTeam(bestSlots, slots), 'BEST 불러옴')}><ArchiveRestore size={15} aria-hidden="true" />불러오기</button>
      <PvpIconButton label="BEST 비우기" disabled={bestEmpty} onClick={onResetBestDeck}><X size={16} aria-hidden="true" /></PvpIconButton>
    </>,
  }];
  const scopes: PvpPickerScope[] = teams.map(({ key, name, slots: members }) => ({ key, label: name, unique: 'team', restrictedIds, teams: [{ key, label: name, slots: members }] }));

  return <section aria-label="Timeline Battle" data-testid="timeline-arena">
    <PvpHeader mode="Timeline Battle" tier={tier} onTierChange={changeTier} detail={<time><CalendarDays size={13} aria-hidden="true" />{dateLabel}</time>}
      restrictions={restrictions} options={options} fielded={slots} onEditRestrictions={onEditRestrictions} onRemoveRestriction={onRemoveRestriction} />
    {error ? <p className={styles.error} role="alert">{error}</p> : null}
    <div className={styles.board}>
      <PvpDeckBoard label="Lineup · BEST" teams={teams} options={options} ctp={ctp} size="large" leader swap="team"
        onSwap={(from, to) => onSaveMembers({ [from.slotKey]: to.member, [to.slotKey]: from.member })}
        onOpen={(team, slot) => setPicker({ team: team.key, slotKey: slot.slotKey })} />
    </div>
    {picker ? <PvpTeamPicker key={picker.slotKey} title="Timeline Battle" scopes={scopes} initialScope={picker.team} initialTeam={picker.team} initialSlotKey={picker.slotKey}
      options={options} owned={owned} leader onSave={(changes) => onSaveMembers(changes)} onClose={() => setPicker(null)} /> : null}
  </section>;
}
