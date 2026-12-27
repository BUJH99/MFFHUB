'use client';

import { ArchiveRestore, Copy, RotateCcw, Save, X } from 'lucide-react';
import { useState } from 'react';
import Image from '@/components/ui/MffImage';
import { otherworldEffectStore } from '@/lib/accountEditorStores';
import { otherworldDeckGroupLabels, otherworldLeagues, type OtherworldDeckRow } from '@/lib/otherworldDeck';
import { getOtherworldEffectMark } from '@/lib/otherworldEffects';
import { copyPvpTeam, isSamePvpTeam } from '@/lib/pvpTeamDraft';
import { pvpTierIconUrl } from '@/lib/pvpTiers';
import { useOtherworldSettings } from '@/lib/useOtherworldSettings';
import { useOwnedPvpOptions } from '@/lib/useOwnedPvpOptions';
import { useStoredEditor } from '@/lib/useStoredEditor';
import { usePvpCtp } from '@/lib/usePvpCtp';
import { OtherworldEffects } from './OtherworldEffects';
import { PvpDeckBoard, type PvpBoardTeam } from './PvpDeckBoard';
import { PvpScoreField } from './PvpScoreField';
import { PvpTeamPicker, type PvpPickerScope } from './PvpTeamPicker';
import { PvpHeader, PvpIconButton, type PvpArenaProps } from './PvpWorkspace';
import styles from './PvpWorkspace.module.css';

type Props = PvpArenaProps & {
  rows: readonly OtherworldDeckRow[];
  /** BEST of each league deck, in the same order as `rows`. */
  bestRows: readonly OtherworldDeckRow[];
  onResetRow: (rowIndex: 0 | 1) => void;
  onClearBest: (rowIndex: 0 | 1) => void;
};
const noRestrictions: ReadonlySet<string> = new Set();
const leagueIcon = (rowIndex: number) => pvpTierIconUrl(rowIndex === 0 ? 'bronze' : 'vibranium');

export function OtherworldArena({ rows, bestRows, options, restrictions, restrictedIds, onSaveMembers, onResetRow, onClearBest, onEditRestrictions, onRemoveRestriction }: Props) {
  const { settings, ready, storageError, updateSettings } = useOtherworldSettings();
  const [effects, updateEffects] = useStoredEditor(otherworldEffectStore);
  const [picker, setPicker] = useState<{ board: 'lineup' | 'best'; rowKey: string; slotKey: string } | null>(null);
  const ctp = usePvpCtp(options);
  const owned = useOwnedPvpOptions(options);
  const activeRow = otherworldLeagues.find((item) => item.id === settings.league)?.rowIndex ?? 1;
  const decks = rows.slice(0, 2);
  // The 5% debuff applies only from Vibranium up. Nobody is banned: a debuffed hero can still be fielded.
  const debuffedFor = (rowIndex: number) => rowIndex === 1 ? restrictedIds : noRestrictions;

  const teams: PvpBoardTeam[] = decks.map((row, rowIndex) => {
    const name = otherworldDeckGroupLabels[rowIndex];
    const other = decks[rowIndex ? 0 : 1];
    const best = bestRows[rowIndex]?.members ?? [];
    const same = isSamePvpTeam(row.members, best);
    const bestEmpty = !best.some((slot) => slot.member);
    return {
      key: row.rowKey, name, slots: row.members, restrictedIds: noRestrictions, debuffedIds: debuffedFor(rowIndex), current: rowIndex === activeRow, markFor: (member) => getOtherworldEffectMark(effects, member, options),
      label: <span className={styles.league}><Image src={leagueIcon(rowIndex)} alt="" width={32} height={32} unoptimized /><span><b>{name}</b>{rowIndex === activeRow ? <small>현재 리그</small> : null}</span></span>,
      side: <>
        <PvpIconButton label={`${otherworldDeckGroupLabels[rowIndex ? 0 : 1]} 덱 가져오기`} disabled={!other || isSamePvpTeam(row.members, other.members)}
          onClick={() => onSaveMembers(copyPvpTeam(other.members, row.members), '덱 가져옴')}><Copy size={15} aria-hidden="true" /></PvpIconButton>
        <PvpIconButton label={`${name} 덱 초기화`} onClick={() => onResetRow(rowIndex === 0 ? 0 : 1)}><RotateCcw size={15} aria-hidden="true" /></PvpIconButton>
      </>,
      best,
      bestSide: <>
        <button type="button" className={styles.action} aria-label={`${name} BEST 불러오기`} disabled={same || bestEmpty} onClick={() => onSaveMembers(copyPvpTeam(best, row.members), 'BEST 불러옴')}><ArchiveRestore size={15} aria-hidden="true" />불러오기</button>
        <button type="button" className={styles.action} aria-label={`${name} BEST로 저장`} disabled={same} onClick={() => onSaveMembers(copyPvpTeam(row.members, best), 'BEST 저장됨')}><Save size={15} aria-hidden="true" />BEST로 저장</button>
        <PvpIconButton label={`${name} BEST 비우기`} disabled={bestEmpty} onClick={() => onClearBest(rowIndex === 0 ? 0 : 1)}><X size={16} aria-hidden="true" /></PvpIconButton>
      </>,
    };
  });
  // One picker session edits the opened board (Lineup or BEST) and switches between its two leagues.
  const scopes: PvpPickerScope[] = (picker?.board === 'best' ? bestRows : decks).map((row, rowIndex) => ({
    key: row.rowKey, label: `${picker?.board === 'best' ? 'BEST ' : ''}${otherworldDeckGroupLabels[rowIndex]}`, iconUrl: leagueIcon(rowIndex), unique: 'team', restrictedIds: noRestrictions, debuffedIds: debuffedFor(rowIndex),
    teams: [{ key: row.rowKey, label: otherworldDeckGroupLabels[rowIndex], slots: row.members }],
  }));

  return <section aria-label="Otherworld" data-testid="otherworld-arena">
    <PvpHeader mode="Otherworld" tier={settings.league} ready={ready} onTierChange={(league) => updateSettings({ league })}
      score={<PvpScoreField score={settings.score} disabled={!ready} onChange={(score) => { updateSettings({ score }); }} />}
      restrictions={restrictions} options={options} fielded={rows[1]?.members ?? []} onEditRestrictions={onEditRestrictions} onRemoveRestriction={onRemoveRestriction} />
    {storageError ? <p className={styles.error} role="alert">{storageError}</p> : null}
    <OtherworldEffects effects={effects} slots={decks[activeRow]?.members ?? []} options={options} onChange={updateEffects} />
    <div className={styles.board}>
      <PvpDeckBoard label="리그별 덱" teams={teams} options={options} ctp={ctp} size="large" swap="team"
        onSwap={(from, to) => onSaveMembers({ [from.slotKey]: to.member, [to.slotKey]: from.member })}
        onOpen={(team, slot) => setPicker({ board: 'lineup', rowKey: team.key, slotKey: slot.slotKey })}
        onOpenBest={(team, slot) => setPicker({ board: 'best', rowKey: team.key, slotKey: slot.slotKey })} />
    </div>
    {picker ? <PvpTeamPicker key={picker.slotKey} title="Otherworld" scopes={scopes} initialScope={picker.rowKey} initialTeam={picker.rowKey} initialSlotKey={picker.slotKey}
      options={options} owned={owned} leader={false} includeSavedUniform={false} onSave={(changes) => onSaveMembers(changes)} onClose={() => setPicker(null)} /> : null}
  </section>;
}
