'use client';

import { Copy, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import Image from '@/components/ui/MffImage';
import { otherworldDeckGroupLabels, otherworldLeagues, type OtherworldDeckRow } from '@/lib/otherworldDeck';
import { copyPvpTeam, isSamePvpTeam } from '@/lib/pvpTeamDraft';
import { pvpTierIconUrl } from '@/lib/pvpTiers';
import { useOtherworldSettings } from '@/lib/useOtherworldSettings';
import { useOwnedPvpOptions } from '@/lib/useOwnedPvpOptions';
import { usePvpCtp } from '@/lib/usePvpCtp';
import { PvpDeckBoard, type PvpBoardTeam } from './PvpDeckBoard';
import { PvpScoreField } from './PvpScoreField';
import { PvpTeamPicker, type PvpPickerScope } from './PvpTeamPicker';
import { PvpHeader, PvpIconButton, type PvpArenaProps } from './PvpWorkspace';
import styles from './PvpWorkspace.module.css';

type Props = PvpArenaProps & { rows: readonly OtherworldDeckRow[]; onResetRow: (rowIndex: 0 | 1) => void };
const noRestrictions: ReadonlySet<string> = new Set();
const leagueIcon = (rowIndex: number) => pvpTierIconUrl(rowIndex === 0 ? 'bronze' : 'vibranium');

export function OtherworldArena({ rows, options, restrictions, restrictedIds, onSaveMembers, onResetRow, onEditRestrictions, onRemoveRestriction }: Props) {
  const { settings, ready, storageError, updateSettings } = useOtherworldSettings();
  const [picker, setPicker] = useState<{ rowKey: string; slotKey: string } | null>(null);
  const ctp = usePvpCtp(options);
  const owned = useOwnedPvpOptions(options);
  const activeRow = otherworldLeagues.find((item) => item.id === settings.league)?.rowIndex ?? 1;
  const decks = rows.slice(0, 2);
  // Restrictions apply only to the Vibranium–Challenger deck.
  const restrictedFor = (rowIndex: number) => rowIndex === 1 ? restrictedIds : noRestrictions;

  const teams: PvpBoardTeam[] = decks.map((row, rowIndex) => {
    const name = otherworldDeckGroupLabels[rowIndex];
    const other = decks[rowIndex ? 0 : 1];
    return {
      key: row.rowKey, name, slots: row.members, restrictedIds: restrictedFor(rowIndex), current: rowIndex === activeRow,
      label: <span className={styles.league}><Image src={leagueIcon(rowIndex)} alt="" width={32} height={32} unoptimized /><span><b>{name}</b>{rowIndex === activeRow ? <small>현재 리그</small> : null}</span></span>,
      side: <>
        <PvpIconButton label={`${otherworldDeckGroupLabels[rowIndex ? 0 : 1]} 덱 가져오기`} disabled={!other || isSamePvpTeam(row.members, other.members)}
          onClick={() => onSaveMembers(copyPvpTeam(other.members, row.members), '덱 가져옴')}><Copy size={15} aria-hidden="true" /></PvpIconButton>
        <PvpIconButton label={`${name} 덱 초기화`} onClick={() => onResetRow(rowIndex === 0 ? 0 : 1)}><RotateCcw size={15} aria-hidden="true" /></PvpIconButton>
      </>,
    };
  });
  const scopes: PvpPickerScope[] = decks.map((row, rowIndex) => ({
    key: row.rowKey, label: otherworldDeckGroupLabels[rowIndex], iconUrl: leagueIcon(rowIndex), unique: 'team', restrictedIds: restrictedFor(rowIndex),
    teams: [{ key: row.rowKey, label: otherworldDeckGroupLabels[rowIndex], slots: row.members }],
  }));

  return <section aria-label="Otherworld" data-testid="otherworld-arena">
    <PvpHeader mode="Otherworld" tier={settings.league} ready={ready} onTierChange={(league) => updateSettings({ league })}
      score={<PvpScoreField score={settings.score} disabled={!ready} onChange={(score) => { updateSettings({ score }); }} />}
      restrictions={restrictions} options={options} fielded={rows[1]?.members ?? []} onEditRestrictions={onEditRestrictions} onRemoveRestriction={onRemoveRestriction} />
    {storageError ? <p className={styles.error} role="alert">{storageError}</p> : null}
    <div className={styles.board}>
      <PvpDeckBoard label="리그별 덱" teams={teams} options={options} ctp={ctp} size="large" swap="team"
        onSwap={(from, to) => onSaveMembers({ [from.slotKey]: to.member, [to.slotKey]: from.member })}
        onOpen={(team, slot) => setPicker({ rowKey: team.key, slotKey: slot.slotKey })} />
    </div>
    {picker ? <PvpTeamPicker key={picker.slotKey} mode="Otherworld" scopes={scopes} initialScope={picker.rowKey} initialTeam={picker.rowKey} initialSlotKey={picker.slotKey}
      options={options} owned={owned} leader={false} includeSavedUniform={false} onSave={(changes) => onSaveMembers(changes)} onClose={() => setPicker(null)} /> : null}
  </section>;
}
