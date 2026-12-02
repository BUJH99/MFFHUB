'use client';

import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { CalendarDays, Copy, Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { CatalogUniform } from '@mff-data-hub/data';
import { accountStorage, subscribeAccountData } from '@/lib/accountStorage';
import type { CatalogCharacterPickerOption } from '@/lib/catalogCharacterPicker';
import type { PvpRestrictionCharacter } from '@/lib/pvpRestrictions';
import { formatTimelineDate, parseTimelineTier, timelineTierStorageKey, type TimelineDeckTarget } from '@/lib/timelineDeck';
import { findPvpMemberOption, getPvpMemberType, isPvpMemberRestricted, isPvpOptionRestricted } from '@/lib/pvpSelection';
import type { PvpDeckSlot } from '@/lib/pvpDeckState';
import { defaultPvpTier, type PvpTierId } from '@/lib/pvpTiers';
import { PvpCharacterPicker } from './PvpCharacterPicker';
import { PvpHeaderMetric, PvpModeHeading, PvpResetButton, PvpRestrictionBar, PvpSlotCard, PvpTierSelect, pvpConfirmStyles } from './PvpWorkspace';
import styles from './PvpWorkspace.module.css';

type Props = {
  slots: readonly PvpDeckSlot[];
  bestSlots: readonly PvpDeckSlot[];
  options: readonly CatalogCharacterPickerOption[];
  restrictions: readonly PvpRestrictionCharacter[];
  restrictedIds: ReadonlySet<string>;
  onSaveMember: (slotKey: string, option: CatalogCharacterPickerOption, uniform: CatalogUniform) => void;
  onRemoveMember: (slotKey: string) => void;
  onResetDeck: () => void;
  onSaveBestMember: (slotKey: string, option: CatalogCharacterPickerOption, uniform: CatalogUniform) => void;
  onResetBestDeck: () => void;
  onCopyLineupToBest: () => void;
  onAddRestriction: (option: CatalogCharacterPickerOption) => boolean;
  onRemoveRestriction: (id: string) => void;
};

type Picker = { mode: 'deck'; target: TimelineDeckTarget; slotKey: string } | { mode: 'restriction' };
type Confirmation = { kind: 'slot'; slot: PvpDeckSlot } | { kind: 'deck' | 'best' };

function TimelineConfirmDialog({ confirmation, onConfirm, onClose }: { confirmation: Confirmation; onConfirm: () => void; onClose: () => void }) {
  const title = confirmation.kind === 'slot' ? `${confirmation.slot.slotIndex + 1}번 자리를 비울까요?` : confirmation.kind === 'deck' ? '타임라인 덱을 초기화할까요?' : 'BEST 덱을 초기화할까요?';
  const description = confirmation.kind === 'slot' ? `${confirmation.slot.member?.name ?? '캐릭터'}를 현재 편성에서 제외합니다.` : confirmation.kind === 'deck' ? '메인 덱을 기본 캐릭터와 유니폼으로 되돌립니다. BEST 덱과 제한 목록은 유지됩니다.' : 'BEST 세 자리를 비웁니다. 메인 덱과 제한 목록은 유지됩니다.';
  return <ConfirmDialog titleId="timeline-confirm-title" title={title} description={description}
    confirmLabel={confirmation.kind === 'slot' ? '비우기' : '초기화'}
    classNames={pvpConfirmStyles}
    onConfirm={onConfirm} onClose={onClose} />;
}

export function TimelineArena({ slots, bestSlots, options, restrictions, restrictedIds, onSaveMember, onRemoveMember, onResetDeck, onSaveBestMember, onResetBestDeck, onCopyLineupToBest, onAddRestriction, onRemoveRestriction }: Props) {
  const [picker, setPicker] = useState<Picker | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [dateLabel, setDateLabel] = useState('');
  const [tier, setTier] = useState<PvpTierId>(defaultPvpTier);
  const deckSlots = useMemo(() => Array.from({ length: 3 }, (_, index) => slots[index] ?? { slotKey: `Timeline Battle:0:${index}`, slotIndex: index, member: null }), [slots]);
  const bestDeckSlots = useMemo(() => Array.from({ length: 3 }, (_, index) => bestSlots[index] ?? { slotKey: `Timeline Battle:best:${index}`, slotIndex: index, member: null }), [bestSlots]);
  const pickerTarget = picker?.mode === 'deck' ? picker.target : 'main';
  const pickerSlots = pickerTarget === 'best' ? bestDeckSlots : deckSlots;
  const bestEmpty = !bestDeckSlots.some((slot) => slot.member);
  const memberType = (slot: PvpDeckSlot) => getPvpMemberType(slot.member, findPvpMemberOption(options, slot.member));

  useEffect(() => {
    setDateLabel(formatTimelineDate());
    const syncTier = () => {
      try { setTier(parseTimelineTier(accountStorage.getItem(timelineTierStorageKey))); }
      catch { setError('타임라인 티어를 불러오지 못했습니다.'); }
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
      setError('타임라인 티어를 저장하지 못했습니다.');
    }
  };

  const openDeckPicker = (slotKey: string, target: TimelineDeckTarget = 'main') => { setError(''); setPicker({ mode: 'deck', target, slotKey }); };
  const openRestrictionPicker = () => { setError(''); setPicker({ mode: 'restriction' }); };
  const saveMember = (slotKey: string, option: CatalogCharacterPickerOption, uniform: CatalogUniform, target: TimelineDeckTarget = 'main') => {
    if (isPvpOptionRestricted(option, restrictedIds)) throw new Error('이번 주 제한 캐릭터는 선택할 수 없습니다.');
    (target === 'best' ? onSaveBestMember : onSaveMember)(slotKey, option, uniform);
    setError('');
    setNotice(`${target === 'best' ? 'BEST 덱' : '메인 덱'}을 ${option.displayName}, ${uniform.name}으로 변경했습니다.`);
  };
  const addRestriction = (option: CatalogCharacterPickerOption) => {
    if (isPvpOptionRestricted(option, restrictedIds)) return false;
    const saved = onAddRestriction(option);
    if (saved) { setError(''); setNotice(`${option.displayName}을 제한 목록에 추가했습니다.`); }
    return saved;
  };
  const removeRestriction = (restriction: PvpRestrictionCharacter) => {
    try {
      onRemoveRestriction(restriction.id);
      setError('');
      setNotice(`${restriction.name}의 제한을 해제했습니다.`);
      window.requestAnimationFrame(() => document.getElementById('timeline-restriction-add')?.focus());
    }
    catch { setError('제한 목록을 저장하지 못했습니다. 브라우저 저장소를 확인해주세요.'); }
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
    <div className={styles.workspace}>
      <PvpRestrictionBar addId="timeline-restriction-add" restrictions={restrictions}
        options={options} onAdd={openRestrictionPicker} onRemove={removeRestriction} />
      <section className={`${styles.panel} ${styles.lineup}`} aria-labelledby="timeline-lineup-title">
        <header className={styles.headingRow}>
          <h2 id="timeline-lineup-title">Lineup</h2>
          <PvpResetButton label="타임라인 덱 초기화" onClick={() => setConfirmation({ kind: 'deck' })} />
        </header>
        <div className={`${styles.slotGrid} ${styles.timelineSlots}`}>
          {deckSlots.map((slot) => <PvpSlotCard key={slot.slotKey} slot={slot} label="타임라인" id={`timeline-slot-${slot.slotIndex}`} type={memberType(slot)} showSlotNumber
            fallbackUrl={findPvpMemberOption(options, slot.member)?.imageUrl} restricted={isPvpMemberRestricted(slot.member, restrictedIds)}
            onOpen={() => openDeckPicker(slot.slotKey)} onRemove={() => setConfirmation({ kind: 'slot', slot })} />)}
        </div>
      </section>
      <aside className={`${styles.panel} ${styles.best}`} aria-labelledby="timeline-best-title">
        <header className={styles.headingRow}>
          <h2 id="timeline-best-title">BEST</h2>
          <PvpResetButton label="타임라인 BEST 덱 초기화" disabled={bestEmpty} onClick={() => setConfirmation({ kind: 'best' })} />
        </header>
        {bestEmpty && <div className={styles.bestEmpty}>
          <h3>아직 BEST 조합이 없어요</h3>
          <div className={styles.bestEmptyActions}>
            <button type="button" className={styles.primary} disabled={!deckSlots.some((slot) => slot.member)} onClick={() => {
              onCopyLineupToBest();
              setNotice('메인 덱을 BEST 덱으로 복사했습니다.');
            }}><Copy size={16} aria-hidden="true" />Lineup 복사</button>
            <button id="timeline-best-pick" type="button" className={styles.action} onClick={() => openDeckPicker(bestDeckSlots[0].slotKey, 'best')}><Plus size={16} aria-hidden="true" />직접 선택</button>
          </div>
        </div>}
        {!bestEmpty && <div className={styles.slotList}>
          {bestDeckSlots.map((slot) => <PvpSlotCard key={slot.slotKey} slot={slot} label="타임라인 BEST" id={`timeline-best-slot-${slot.slotIndex}`}
            layout="row" showSlotNumber type={memberType(slot)}
            fallbackUrl={findPvpMemberOption(options, slot.member)?.imageUrl} restricted={isPvpMemberRestricted(slot.member, restrictedIds)}
            onOpen={() => openDeckPicker(slot.slotKey, 'best')} />)}
        </div>}
      </aside>
    </div>
    {picker?.mode === 'deck' && <PvpCharacterPicker mode="deck" context={`Timeline Battle · ${pickerTarget === 'best' ? 'BEST' : '편성'}`}
      slots={pickerSlots} initialSlotKey={picker.slotKey} options={options} restrictedIds={restrictedIds}
      onSave={(slotKey, option, uniform) => saveMember(slotKey, option, uniform, pickerTarget)} onClose={() => setPicker(null)} />}
    {picker?.mode === 'restriction' && <PvpCharacterPicker mode="restriction" context="Timeline Battle" options={options}
      restrictedIds={restrictedIds} onAdd={addRestriction} onClose={() => setPicker(null)} />}
    {confirmation ? <TimelineConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} onConfirm={() => {
      if (confirmation.kind === 'slot') {
        onRemoveMember(confirmation.slot.slotKey);
        const index = confirmation.slot.slotIndex;
        window.requestAnimationFrame(() => document.getElementById(`timeline-slot-${index}`)?.focus());
        setNotice(`${index + 1}번 자리를 비웠습니다.`);
      } else if (confirmation.kind === 'deck') { onResetDeck(); setNotice('타임라인 덱을 기본 구성으로 되돌렸습니다.'); }
      else if (confirmation.kind === 'best') {
        onResetBestDeck();
        window.requestAnimationFrame(() => document.getElementById('timeline-best-pick')?.focus());
        setNotice('타임라인 BEST 덱을 비웠습니다.');
      }
      setError('');
    }} /> : null}
    <span className="sr-only" role="status" aria-live="polite">{notice}</span>
  </section>;
}
