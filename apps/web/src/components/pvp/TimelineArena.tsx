'use client';

import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { CalendarDays, Copy, Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { accountStorage, subscribeAccountData } from '@/lib/accountStorage';
import type { CatalogCharacterPickerOption } from '@/lib/catalogCharacterPicker';
import type { PvpRestrictionCharacter } from '@/lib/pvpRestrictions';
import { formatTimelineDate, parseTimelineTier, timelineTierStorageKey, type TimelineDeckTarget } from '@/lib/timelineDeck';
import { isPvpMemberRestricted, isPvpOptionRestricted } from '@/lib/pvpSelection';
import type { PvpDeckMember, PvpDeckSlot } from '@/lib/pvpDeckState';
import { defaultPvpTier, type PvpTierId } from '@/lib/pvpTiers';
import { usePvpCtp } from '@/lib/usePvpCtp';
import { PvpCharacterPicker } from './PvpCharacterPicker';
import { PvpDeckCard, PvpDeckColumn, pvpDeckStyles as deck } from './PvpDeckCard';
import { PvpTeamPicker, type PvpPickerScope } from './PvpTeamPicker';
import { PvpHeaderMetric, PvpModeHeading, PvpResetButton, PvpRestrictionBar, PvpTierSelect, pvpConfirmStyles } from './PvpWorkspace';
import styles from './PvpWorkspace.module.css';

type Props = {
  slots: readonly PvpDeckSlot[];
  bestSlots: readonly PvpDeckSlot[];
  options: readonly CatalogCharacterPickerOption[];
  restrictions: readonly PvpRestrictionCharacter[];
  restrictedIds: ReadonlySet<string>;
  /** Changed main or BEST slots; an emptied slot is an explicit null. */
  onSaveMembers: (changes: Record<string, PvpDeckMember | null>) => void;
  onResetDeck: () => void;
  onResetBestDeck: () => void;
  onCopyLineupToBest: () => void;
  onAddRestriction: (option: CatalogCharacterPickerOption) => boolean;
  onRemoveRestriction: (id: string) => void;
};

type Picker = { mode: 'deck'; target: TimelineDeckTarget; slotKey: string } | { mode: 'restriction' };
type Confirmation = { kind: 'deck' | 'best' };

function TimelineConfirmDialog({ confirmation, onConfirm, onClose }: { confirmation: Confirmation; onConfirm: () => void; onClose: () => void }) {
  const deck = confirmation.kind === 'deck';
  return <ConfirmDialog titleId="timeline-confirm-title" title={deck ? '타임라인 덱 초기화' : 'BEST 덱 초기화'}
    description={deck ? '메인 덱 → 기본 캐릭터·유니폼 복원 · BEST 덱·제한 목록 유지' : 'BEST 세 자리 비우기 · 메인 덱·제한 목록 유지'}
    confirmLabel="초기화"
    classNames={pvpConfirmStyles}
    onConfirm={onConfirm} onClose={onClose} />;
}

export function TimelineArena({ slots, bestSlots, options, restrictions, restrictedIds, onSaveMembers, onResetDeck, onResetBestDeck, onCopyLineupToBest, onAddRestriction, onRemoveRestriction }: Props) {
  const [picker, setPicker] = useState<Picker | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [dateLabel, setDateLabel] = useState('');
  const [tier, setTier] = useState<PvpTierId>(defaultPvpTier);
  const deckSlots = useMemo(() => Array.from({ length: 3 }, (_, index) => slots[index] ?? { slotKey: `Timeline Battle:0:${index}`, slotIndex: index, member: null }), [slots]);
  const bestDeckSlots = useMemo(() => Array.from({ length: 3 }, (_, index) => bestSlots[index] ?? { slotKey: `Timeline Battle:best:${index}`, slotIndex: index, member: null }), [bestSlots]);
  const pickerScopes: PvpPickerScope[] = [
    { key: 'main', label: '편성', unique: 'team', restrictedIds, teams: [{ key: 'main', label: '편성', short: '편성', slots: deckSlots }] },
    { key: 'best', label: 'BEST', unique: 'team', restrictedIds, teams: [{ key: 'best', label: 'BEST', short: 'BEST', slots: bestDeckSlots }] },
  ];
  const bestEmpty = !bestDeckSlots.some((slot) => slot.member);
  const ctp = usePvpCtp(options);
  const isRestricted = (slot: PvpDeckSlot) => isPvpMemberRestricted(slot.member, restrictedIds);

  useEffect(() => {
    setDateLabel(formatTimelineDate());
    const syncTier = () => {
      try { setTier(parseTimelineTier(accountStorage.getItem(timelineTierStorageKey))); }
      catch { setError('타임라인 티어 불러오기 실패'); }
    };
    syncTier();
    return subscribeAccountData([timelineTierStorageKey], syncTier);
  }, []);

  const changeTier = (tier: PvpTierId) => {
    try {
      accountStorage.setItem(timelineTierStorageKey, JSON.stringify(tier));
      setTier(tier);
      setError('');
    } catch {
      setError('타임라인 티어 저장 실패');
    }
  };

  const openDeckPicker = (slotKey: string, target: TimelineDeckTarget = 'main') => { setError(''); setPicker({ mode: 'deck', target, slotKey }); };
  const openRestrictionPicker = () => { setError(''); setPicker({ mode: 'restriction' }); };
  const saveMembers = (changes: Record<string, PvpDeckMember | null>) => {
    onSaveMembers(changes);
    setError('');
    setNotice(`${Object.keys(changes).length}개 슬롯 편성 변경 완료`);
  };
  const addRestriction = (option: CatalogCharacterPickerOption) => {
    if (isPvpOptionRestricted(option, restrictedIds)) return false;
    const saved = onAddRestriction(option);
    if (saved) { setError(''); setNotice(`${option.displayName}을 제한 목록에 추가 완료`); }
    return saved;
  };
  const removeRestriction = (restriction: PvpRestrictionCharacter) => {
    try {
      onRemoveRestriction(restriction.id);
      setError('');
      setNotice(`${restriction.name}의 제한 해제 완료`);
      window.requestAnimationFrame(() => document.getElementById('timeline-restriction-add')?.focus());
    }
    catch { setError('제한 목록 저장 실패 · 브라우저 저장소 확인 필요'); }
  };

  return <section aria-label="타임라인 편성 관리" data-testid="timeline-arena" data-pvp-tier={tier}>
    <PvpModeHeading title="Timeline Battle">
      <PvpHeaderMetric label="티어">
        <PvpTierSelect label="타임라인 티어 선택" value={tier} onChange={changeTier} />
      </PvpHeaderMetric>
      <PvpHeaderMetric label="기준일" hideLabel>
        <span className={styles.date}><CalendarDays size={20} aria-hidden="true" />{dateLabel && <time>{dateLabel}</time>}</span>
      </PvpHeaderMetric>
    </PvpModeHeading>
    {error && <p className={styles.error} role="alert">{error}</p>}
    <PvpRestrictionBar addId="timeline-restriction-add" restrictions={restrictions}
      options={options} onAdd={openRestrictionPicker} onRemove={removeRestriction} />
    <div className={deck.columns}>
      <PvpDeckColumn titleId="timeline-lineup-title" title="Lineup" actions={<PvpResetButton label="타임라인 덱 초기화" onClick={() => setConfirmation({ kind: 'deck' })} />}>
        <PvpDeckCard cardKey="main" label="타임라인" heading="편성" slots={deckSlots} options={options} ctp={ctp} leader isRestricted={isRestricted}
          slotId={(slot) => `timeline-slot-${slot.slotIndex}`} onOpenSlot={(slot) => openDeckPicker(slot.slotKey)} />
      </PvpDeckColumn>
      <PvpDeckColumn titleId="timeline-best-title" title="BEST" actions={<PvpResetButton label="타임라인 BEST 덱 초기화" disabled={bestEmpty} onClick={() => setConfirmation({ kind: 'best' })} />}>
        {bestEmpty ? <div className={styles.bestEmpty}>
          <h3>BEST 조합 없음</h3>
          <div className={styles.bestEmptyActions}>
            <button type="button" className={styles.primary} disabled={!deckSlots.some((slot) => slot.member)} onClick={() => {
              onCopyLineupToBest();
              setNotice('메인 덱을 BEST 덱으로 복사 완료');
            }}><Copy size={16} aria-hidden="true" />Lineup 복사</button>
            <button id="timeline-best-pick" type="button" className={styles.action} onClick={() => openDeckPicker(bestDeckSlots[0].slotKey, 'best')}><Plus size={16} aria-hidden="true" />직접 선택</button>
          </div>
        </div> : <PvpDeckCard cardKey="best" label="타임라인 BEST" heading="BEST" slots={bestDeckSlots} options={options} ctp={ctp} leader isRestricted={isRestricted}
          slotId={(slot) => `timeline-best-slot-${slot.slotIndex}`} onOpenSlot={(slot) => openDeckPicker(slot.slotKey, 'best')} />}
      </PvpDeckColumn>
    </div>
    {picker?.mode === 'deck' && <PvpTeamPicker key={`${picker.target}:${picker.slotKey}`} mode="Timeline Battle" scopes={pickerScopes}
      initialScope={picker.target} initialTeam={picker.target} initialSlotKey={picker.slotKey} options={options} restrictions={restrictions} leader
      onSave={saveMembers} onClose={() => setPicker(null)} />}
    {picker?.mode === 'restriction' && <PvpCharacterPicker mode="restriction" context="Timeline Battle" options={options}
      restrictedIds={restrictedIds} onAdd={addRestriction} onClose={() => setPicker(null)} />}
    {confirmation ? <TimelineConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} onConfirm={() => {
      if (confirmation.kind === 'deck') { onResetDeck(); setNotice('타임라인 덱을 기본 구성으로 되돌림'); }
      else if (confirmation.kind === 'best') {
        onResetBestDeck();
        window.requestAnimationFrame(() => document.getElementById('timeline-best-pick')?.focus());
        setNotice('타임라인 BEST 덱 비움');
      }
      setError('');
    }} /> : null}
    <span className="sr-only" role="status" aria-live="polite">{notice}</span>
  </section>;
}
