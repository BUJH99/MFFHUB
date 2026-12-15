'use client';

import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import Image from '@/components/ui/MffImage';
import { useState } from 'react';
import type { CatalogCharacterPickerOption } from '@/lib/catalogCharacterPicker';
import { isOtherworldSlotRestricted, otherworldDeckGroupLabels, otherworldLeagues, type OtherworldDeckRow, type OtherworldDeckSlot, type OtherworldLeagueId } from '@/lib/otherworldDeck';
import type { PvpDeckMember } from '@/lib/pvpDeckState';
import type { PvpRestrictionCharacter } from '@/lib/pvpRestrictions';
import { pvpTierIconUrl } from '@/lib/pvpTiers';
import { usePvpCtp } from '@/lib/usePvpCtp';
import { useOtherworldSettings } from '@/lib/useOtherworldSettings';
import { OtherworldControls } from './OtherworldControls';
import { PvpCharacterPicker } from './PvpCharacterPicker';
import { PvpDeckCard, PvpDeckColumn, pvpDeckStyles as deck } from './PvpDeckCard';
import { PvpTeamPicker, type PvpPickerScope } from './PvpTeamPicker';
import { PvpModeHeading, PvpResetButton, PvpRestrictionBar, pvpConfirmStyles } from './PvpWorkspace';
import styles from './PvpWorkspace.module.css';

type Props = {
  rows: OtherworldDeckRow[];
  options: readonly CatalogCharacterPickerOption[];
  restrictions: PvpRestrictionCharacter[];
  restrictedIds: ReadonlySet<string>;
  /** Changed slots of either league deck; an emptied slot is an explicit null. */
  onSaveMembers: (changes: Record<string, PvpDeckMember | null>) => void;
  onAddRestriction: (option: CatalogCharacterPickerOption) => boolean;
  onRemoveRestriction: (id: string) => void;
  onClearRestrictions: () => void;
  onResetRow: (rowIndex: 0 | 1) => void;
};

type Picker = { mode: 'deck'; rowIndex: 0 | 1; slotKey: string } | { mode: 'restriction' };
type Confirmation = { kind: 'row'; rowIndex: 0 | 1; label: string } | { kind: 'restrictions' };
const noRestrictions: ReadonlySet<string> = new Set();

export function OtherworldArena({ rows, options, restrictions, restrictedIds, onSaveMembers, onAddRestriction, onRemoveRestriction, onClearRestrictions, onResetRow }: Props) {
  const { settings, ready, storageError, updateSettings } = useOtherworldSettings();
  const [picker, setPicker] = useState<Picker | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const activeRowIndex = otherworldLeagues.find((item) => item.id === settings.league)?.rowIndex ?? 1;
  const activeRow = rows[activeRowIndex];
  const activeGroupLabel = otherworldDeckGroupLabels[activeRowIndex];
  const pickerScopes: PvpPickerScope[] = rows.slice(0, 2).map((row, rowIndex) => {
    const label = otherworldDeckGroupLabels[rowIndex] ?? row.rowLabel ?? `${rowIndex + 1}번 덱`;
    return {
      key: String(rowIndex),
      label,
      iconUrl: pvpTierIconUrl(rowIndex === 0 ? 'bronze' : 'vibranium'),
      unique: 'team',
      // Restrictions apply only to the Vibranium–Challenger deck.
      restrictedIds: rowIndex === 1 ? restrictedIds : noRestrictions,
      teams: [{ key: row.rowKey, label, short: label, slots: row.members }],
    };
  });
  const selectLeague = (league: OtherworldLeagueId) => updateSettings({ league });
  const openSlot = (slot: OtherworldDeckSlot) => {
    const rowIndex = slot.teamIndex === 0 ? 0 : 1;
    if (rowIndex !== activeRowIndex) selectLeague(rowIndex === 0 ? 'bronze' : 'vibranium');
    setPicker({ mode: 'deck', rowIndex, slotKey: slot.slotKey });
  };
  const ctp = usePvpCtp(options);
  const isRestricted = (slot: OtherworldDeckSlot) => isOtherworldSlotRestricted(slot, restrictedIds);
  const leagueIcon = (rowIndex: number) => pvpTierIconUrl(rowIndex === 0 ? 'bronze' : 'vibranium');
  const removeRestriction = (restriction: PvpRestrictionCharacter) => {
    try {
      onRemoveRestriction(restriction.id);
      setError('');
    } catch {
      setError('제한 목록 저장 실패');
    }
  };
  const addRestriction = (option: CatalogCharacterPickerOption) => {
    const added = onAddRestriction(option);
    if (added) {
      setError('');
      setNotice(`${option.displayName}을 제한 목록에 추가 완료`);
    }
    return added;
  };

  return <section aria-label="아더월드 덱 편집" data-testid="otherworld-arena" data-pvp-tier={settings.league}>
    <PvpModeHeading title="Otherworld">
      <OtherworldControls score={settings.score} league={settings.league} ready={ready} storageError={storageError}
        onScoreChange={(score) => updateSettings({ score })} onLeagueChange={selectLeague} />
    </PvpModeHeading>
    {error && <p className={styles.error} role="alert">{error}</p>}
    <PvpRestrictionBar restrictions={restrictions} options={options} onAdd={() => setPicker({ mode: 'restriction' })}
      onRemove={removeRestriction} onReset={() => setConfirmation({ kind: 'restrictions' })} />
    <div className={deck.columns}>
      <PvpDeckColumn titleId="otherworld-deck-title" title="Lineup"
        sub={<><Image src={leagueIcon(activeRowIndex)} alt="" width={20} height={20} unoptimized />{activeGroupLabel}</>}
        actions={activeRow && <PvpResetButton label={`${activeGroupLabel} 덱 초기화`}
          onClick={() => setConfirmation({ kind: 'row', rowIndex: activeRowIndex, label: activeGroupLabel })} />}>
        {activeRow ? <PvpDeckCard cardKey="lineup" label={activeGroupLabel} heading="편성" icon={leagueIcon(activeRowIndex)} slots={activeRow.members}
          options={options} ctp={ctp} isRestricted={isRestricted} listTestId="otherworld-active-deck" onOpenSlot={openSlot} /> : <p>등록된 덱 없음</p>}
      </PvpDeckColumn>
      <PvpDeckColumn titleId="otherworld-best-title" title="BEST">
        {rows.map((row, rowIndex) => {
          const label = otherworldDeckGroupLabels[rowIndex] ?? row.rowLabel ?? `${rowIndex + 1}번 덱`;
          const active = rowIndex === activeRowIndex;
          return <PvpDeckCard key={row.rowKey} cardKey={`best:${row.rowKey}`} label={`BEST ${label}`} heading={label} icon={leagueIcon(rowIndex)}
            active={active} badge={active ? <span className={deck.current}>현재 리그</span> : null}
            slots={row.members} options={options} ctp={ctp} isRestricted={isRestricted} onOpenSlot={openSlot} />;
        })}
      </PvpDeckColumn>
    </div>
    {picker?.mode === 'deck' && rows[picker.rowIndex] && <PvpTeamPicker key={`${picker.rowIndex}:${picker.slotKey}`} mode="Otherworld" scopes={pickerScopes}
      initialScope={String(picker.rowIndex)} initialTeam={rows[picker.rowIndex].rowKey} initialSlotKey={picker.slotKey} options={options} restrictions={restrictions}
      leader={false} includeSavedUniform={false} onClose={() => setPicker(null)}
      onSave={(changes) => {
        onSaveMembers(changes);
        setNotice(`${Object.keys(changes).length}개 슬롯 편성 변경 완료`);
      }} />}
    {picker?.mode === 'restriction' && <PvpCharacterPicker mode="restriction" context="Otherworld" options={options}
      restrictedIds={restrictedIds} onAdd={addRestriction} onClose={() => setPicker(null)} />}
    {confirmation && <ConfirmDialog titleId="otherworld-confirm-title" dismissOnBackdrop
      title={confirmation.kind === 'row' ? '덱 초기화' : '제한 목록 비우기'}
      description={confirmation.kind === 'row' ? `${confirmation.label} 기본 구성으로 복원` : '등록한 제한 캐릭터 모두 해제'}
      confirmLabel={confirmation.kind === 'row' ? '초기화' : '전체 해제'} classNames={pvpConfirmStyles}
      onClose={() => setConfirmation(null)} onConfirm={() => {
        if (confirmation.kind === 'row') onResetRow(confirmation.rowIndex);
        else onClearRestrictions();
      }} />}
    <span className="sr-only" role="status" aria-live="polite">{notice}</span>
  </section>;
}
