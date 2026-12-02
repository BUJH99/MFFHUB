'use client';

import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import Image from '@/components/ui/MffImage';
import { useState } from 'react';
import type { CatalogUniform } from '@mff-data-hub/data';
import type { CatalogCharacterPickerOption } from '@/lib/catalogCharacterPicker';
import { isOtherworldSlotRestricted, otherworldDeckGroupLabels, otherworldLeagues, type OtherworldDeckRow, type OtherworldDeckSlot, type OtherworldLeagueId } from '@/lib/otherworldDeck';
import type { PvpDeckSlot } from '@/lib/pvpDeckState';
import type { PvpRestrictionCharacter } from '@/lib/pvpRestrictions';
import { findPvpMemberOption, getPvpMemberType, isPvpOptionRestricted } from '@/lib/pvpSelection';
import { pvpTierIconUrl } from '@/lib/pvpTiers';
import { useOtherworldSettings } from '@/lib/useOtherworldSettings';
import { OtherworldControls } from './OtherworldControls';
import { PvpCharacterPicker } from './PvpCharacterPicker';
import { PvpModeHeading, PvpResetButton, PvpRestrictionBar, PvpSlotCard, pvpConfirmStyles } from './PvpWorkspace';
import styles from './PvpWorkspace.module.css';

type Props = {
  rows: OtherworldDeckRow[];
  options: readonly CatalogCharacterPickerOption[];
  restrictions: PvpRestrictionCharacter[];
  restrictedIds: ReadonlySet<string>;
  onSaveMember: (slotKey: string, option: CatalogCharacterPickerOption, uniform: CatalogUniform) => void;
  onAddRestriction: (option: CatalogCharacterPickerOption) => boolean;
  onRemoveRestriction: (id: string) => void;
  onClearRestrictions: () => void;
  onResetRow: (rowIndex: 0 | 1) => void;
};

type Picker = { mode: 'deck'; rowIndex: 0 | 1; slotKey: string } | { mode: 'restriction' };
type Confirmation = { kind: 'row'; rowIndex: 0 | 1; label: string } | { kind: 'restrictions' };
const noRestrictions: ReadonlySet<string> = new Set();

export function OtherworldArena({ rows, options, restrictions, restrictedIds, onSaveMember, onAddRestriction, onRemoveRestriction, onClearRestrictions, onResetRow }: Props) {
  const { settings, ready, storageError, updateSettings } = useOtherworldSettings();
  const [picker, setPicker] = useState<Picker | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const activeRowIndex = otherworldLeagues.find((item) => item.id === settings.league)?.rowIndex ?? 1;
  const activeRow = rows[activeRowIndex];
  const activeGroupLabel = otherworldDeckGroupLabels[activeRowIndex];
  const pickerRow = picker?.mode === 'deck' ? rows[picker.rowIndex] : undefined;
  const selectLeague = (league: OtherworldLeagueId) => updateSettings({ league });
  const openSlot = (slot: OtherworldDeckSlot) => {
    const rowIndex = slot.teamIndex === 0 ? 0 : 1;
    if (rowIndex !== activeRowIndex) selectLeague(rowIndex === 0 ? 'bronze' : 'vibranium');
    setPicker({ mode: 'deck', rowIndex, slotKey: slot.slotKey });
  };
  const memberType = (slot: PvpDeckSlot) => getPvpMemberType(slot.member, findPvpMemberOption(options, slot.member));
  const removeRestriction = (restriction: PvpRestrictionCharacter) => {
    try {
      onRemoveRestriction(restriction.id);
      setError('');
    } catch {
      setError('제한 목록을 저장하지 못했습니다.');
    }
  };
  const addRestriction = (option: CatalogCharacterPickerOption) => {
    const added = onAddRestriction(option);
    if (added) {
      setError('');
      setNotice(`${option.displayName}을 제한 목록에 추가했습니다.`);
    }
    return added;
  };

  return <section aria-label="아더월드 덱 편집" data-testid="otherworld-arena" data-pvp-tier={settings.league}>
    <PvpModeHeading title="Otherworld">
      <OtherworldControls score={settings.score} league={settings.league} ready={ready} storageError={storageError}
        onScoreChange={(score) => updateSettings({ score })} onLeagueChange={selectLeague} />
    </PvpModeHeading>
    {error && <p className={styles.error} role="alert">{error}</p>}
    <div className={styles.workspace} data-five-slots="true">
      <PvpRestrictionBar restrictions={restrictions} options={options} onAdd={() => setPicker({ mode: 'restriction' })}
        onRemove={removeRestriction} onReset={() => setConfirmation({ kind: 'restrictions' })} />
      <section className={`${styles.panel} ${styles.lineup}`} aria-labelledby="otherworld-deck-title">
        <header className={styles.headingRow}>
          <h2 id="otherworld-deck-title">Lineup <span>{activeGroupLabel}</span></h2>
          {activeRow && <PvpResetButton label={`${activeGroupLabel} 덱 초기화`}
            onClick={() => setConfirmation({ kind: 'row', rowIndex: activeRowIndex, label: activeGroupLabel })} />}
        </header>
        {activeRow ? <div className={`${styles.slotGrid} ${styles.fiveSlots}`} aria-label={activeGroupLabel} data-testid="otherworld-active-deck">
          {activeRow.members.map((slot) => <PvpSlotCard key={slot.slotKey} slot={slot} label={activeGroupLabel} type={memberType(slot)} showSlotNumber
            fallbackUrl={findPvpMemberOption(options, slot.member)?.imageUrl} restricted={isOtherworldSlotRestricted(slot, restrictedIds)} onOpen={() => openSlot(slot)} />)}
        </div> : <p>등록된 덱이 없습니다.</p>}
      </section>
      <aside className={`${styles.panel} ${styles.best}`} aria-labelledby="otherworld-best-title">
        <header className={styles.headingRow}><h2 id="otherworld-best-title">BEST</h2></header>
        <div className={styles.leagueRows}>
          {rows.map((row, rowIndex) => {
            const label = otherworldDeckGroupLabels[rowIndex] ?? row.rowLabel ?? `${rowIndex + 1}번 덱`;
            return <section key={row.rowKey} className={styles.leagueRow} data-active={rowIndex === activeRowIndex} aria-label={`BEST ${label}`}>
              <h3><Image src={pvpTierIconUrl(rowIndex === 0 ? 'bronze' : 'vibranium')} width={22} height={22} alt="" unoptimized />{label}
                {rowIndex === activeRowIndex && <span className={styles.currentBadge}>현재 리그</span>}</h3>
              <div className={`${styles.slotGrid} ${styles.fiveSlots}`}>
                {row.members.map((slot) => <PvpSlotCard key={slot.slotKey} slot={slot} label={`BEST ${label}`} compact
                  fallbackUrl={findPvpMemberOption(options, slot.member)?.imageUrl} restricted={isOtherworldSlotRestricted(slot, restrictedIds)} onOpen={() => openSlot(slot)} />)}
              </div>
            </section>;
          })}
        </div>
      </aside>
    </div>
    {picker?.mode === 'deck' && pickerRow && <PvpCharacterPicker mode="deck" context={`Otherworld · ${otherworldDeckGroupLabels[picker.rowIndex]}`}
      slots={pickerRow.members} initialSlotKey={picker.slotKey} options={options} includeSavedUniform={false}
      restrictedIds={picker.rowIndex === 1 ? restrictedIds : noRestrictions} onClose={() => setPicker(null)}
      onSave={(slotKey, option, uniform) => {
        if (picker.rowIndex === 1 && isPvpOptionRestricted(option, restrictedIds)) throw new Error('제한 캐릭터는 편성할 수 없습니다.');
        onSaveMember(slotKey, option, uniform);
        setNotice(`${option.displayName} · ${uniform.name}으로 편성을 변경했습니다.`);
      }} />}
    {picker?.mode === 'restriction' && <PvpCharacterPicker mode="restriction" context="Otherworld" options={options}
      restrictedIds={restrictedIds} onAdd={addRestriction} onClose={() => setPicker(null)} />}
    {confirmation && <ConfirmDialog titleId="otherworld-confirm-title" dismissOnBackdrop
      title={confirmation.kind === 'row' ? '덱을 초기화할까요?' : '제한 목록을 비울까요?'}
      description={confirmation.kind === 'row' ? `${confirmation.label}을 기본 구성으로 되돌립니다.` : '등록한 제한 캐릭터를 모두 해제합니다.'}
      confirmLabel={confirmation.kind === 'row' ? '초기화' : '전체 해제'} classNames={pvpConfirmStyles}
      onClose={() => setConfirmation(null)} onConfirm={() => {
        if (confirmation.kind === 'row') onResetRow(confirmation.rowIndex);
        else onClearRestrictions();
      }} />}
    <span className="sr-only" role="status" aria-live="polite">{notice}</span>
  </section>;
}
