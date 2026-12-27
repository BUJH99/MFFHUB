'use client';

import { ArchiveRestore, RotateCcw, Save } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { accountStorage, subscribeAccountData } from '@/lib/accountStorage';
import { getTeamBattleRows, moveTeamBattleRow, normalizeTeamBattlePreferences, teamBattlePreferenceKey, type TeamBattlePreferences, type TeamBattleRow } from '@/lib/teamBattleDeck';
import { teamBattleCostStore } from '@/lib/accountEditorStores';
import { findTeamBattleCostOverflow, formatTeamBattleCost, setTeamBattleCost, teamBattleCostKey } from '@/lib/teamBattleCost';
import { useStoredEditor } from '@/lib/useStoredEditor';
import { copyPvpTeam, isSamePvpTeam } from '@/lib/pvpTeamDraft';
import { useOwnedPvpOptions } from '@/lib/useOwnedPvpOptions';
import { usePvpCtp } from '@/lib/usePvpCtp';
import type { PvpCostControl } from './PvpCost';
import { PvpDeckBoard, type PvpBoardTeam } from './PvpDeckBoard';
import { PvpScoreField } from './PvpScoreField';
import { PvpTeamPicker, type PvpPickerScope } from './PvpTeamPicker';
import { PvpHeader, PvpIconButton, type PvpArenaProps } from './PvpWorkspace';
import styles from './PvpWorkspace.module.css';

type Props = PvpArenaProps & {
  rows: readonly TeamBattleRow[];
  bestRows: readonly TeamBattleRow[];
  onResetDeck: () => void;
};
type Picker = { board: 'lineup' | 'best'; teamKey: string; slotKey: string };

/** Position in the row order, with the player's own name under it; pressing it renames. */
function TeamName({ position, name, onRename }: { position: string; name?: string; onRename: (name: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const cancelled = useRef(false);
  if (draft === null) return <button type="button" className={styles.teamName} aria-label={`${position}${name ? ` ${name}` : ''} 이름 변경`} title="이름 변경" onClick={() => { cancelled.current = false; setDraft(name ?? ''); }}><b>{position}</b>{name ? <small>{name}</small> : null}</button>;
  return <input className={styles.rename} autoFocus maxLength={20} value={draft} placeholder={position} aria-label={`${position} 이름`} onChange={(event) => setDraft(event.target.value)}
    onBlur={() => { if (!cancelled.current && draft.trim() !== (name ?? '')) onRename(draft.trim()); setDraft(null); }}
    onKeyDown={(event) => {
      if (event.nativeEvent.isComposing) return;
      if (event.key === 'Escape') cancelled.current = true;
      if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur();
    }} />;
}

export function TeamBattleArena({ rows, bestRows, options, restrictions, restrictedIds, onSaveMembers, onResetDeck, onEditRestrictions, onRemoveRestriction }: Props) {
  const teams = useMemo(() => getTeamBattleRows(rows), [rows]);
  const [preferences, setPreferences] = useState(() => normalizeTeamBattlePreferences(null));
  const preferencesRef = useRef(preferences);
  const [picker, setPicker] = useState<Picker | null>(null);
  const [error, setError] = useState('');
  const ctp = usePvpCtp(options);
  const owned = useOwnedPvpOptions(options);
  const [costs, updateCosts] = useStoredEditor(teamBattleCostStore);
  const [costError, setCostError] = useState('');
  const cost: PvpCostControl = {
    valueFor: (member) => member ? costs[teamBattleCostKey(member, options)] : undefined,
    forCharacter: (catalogId) => costs[catalogId],
    set: (member, text) => { setCostError(''); updateCosts((current) => setTeamBattleCost(current, teamBattleCostKey(member, options), text)); },
  };

  useEffect(() => {
    const sync = () => {
      try {
        const next = normalizeTeamBattlePreferences(JSON.parse(accountStorage.getItem(teamBattlePreferenceKey) ?? 'null'));
        preferencesRef.current = next;
        setPreferences(next);
      } catch { /* Keep a usable default when an old preference is malformed. */ }
    };
    sync();
    return subscribeAccountData([teamBattlePreferenceKey], sync);
  }, []);

  const updatePreferences = (patch: Partial<TeamBattlePreferences>) => {
    const next = normalizeTeamBattlePreferences({ ...preferencesRef.current, ...patch });
    try { accountStorage.setItem(teamBattlePreferenceKey, JSON.stringify(next)); }
    catch { setError('화면 설정 저장 실패 · 브라우저 저장소 확인 필요'); return false; }
    preferencesRef.current = next;
    setPreferences(next);
    setError('');
    return true;
  };
  const rename = (key: string, name: string) => updatePreferences({ names: { ...preferencesRef.current.names, [key]: name } });

  /** Lineup rows in the player's order, each paired with the BEST team of the same identity. */
  const pairs = preferences.order.flatMap((key, index) => {
    const lineup = teams.find((team) => team.rowKey === key);
    const best = bestRows.find((team) => team.rowKey === key);
    return lineup && best ? [{ key, name: `${index + 1}팀`, lineup: lineup.members, best: best.members }] : [];
  });
  /** Every write goes through the cost limit: a swap or a copied BEST can overspend a team too. */
  const saveMembers: typeof onSaveMembers = (changes, notice) => {
    const teamsNow = pairs.flatMap(({ name, lineup, best }) => [{ name, slots: lineup }, { name: `BEST ${name}`, slots: best }]);
    const overflow = findTeamBattleCostOverflow(teamsNow, {}, changes, cost.valueFor);
    setCostError(overflow ? `${overflow.team.name} 코스트 초과 · ${formatTeamBattleCost(overflow.sum)} → 변경 안 함` : '');
    return overflow ? false : onSaveMembers(changes, notice);
  };
  const same = pairs.every(({ lineup, best }) => isSamePvpTeam(lineup, best));
  const copyAll = (from: 'lineup' | 'best', to: 'lineup' | 'best', notice: string) =>
    saveMembers(Object.assign({}, ...pairs.map((pair) => copyPvpTeam(pair[from], pair[to]))), notice);
  const boardTeams: PvpBoardTeam[] = pairs.map(({ key, name, lineup, best }) => ({
    key, name, slots: lineup, best, restrictedIds, strongest: key === preferences.strongestTeam,
    label: <TeamName position={name} name={preferences.names[key]} onRename={(next) => rename(key, next)} />,
  }));
  const scopes: PvpPickerScope[] = (['lineup', 'best'] as const).map((board) => ({
    key: board, label: board === 'best' ? 'BEST' : 'Lineup', unique: 'board', restrictedIds,
    teams: pairs.map((pair) => ({ key: pair.key, label: pair.name, slots: pair[board] })),
  }));

  return <section aria-label="Team Battle Arena" data-testid="tba-arena">
    <PvpHeader mode="Team Battle Arena" tier={preferences.tier} onTierChange={(tier) => updatePreferences({ tier })}
      score={<PvpScoreField score={preferences.score} onChange={(score) => updatePreferences({ score })} />}
      restrictions={restrictions} options={options} fielded={teams.flatMap((team) => team.members)} onEditRestrictions={onEditRestrictions} onRemoveRestriction={onRemoveRestriction} />
    {error || costError ? <p className={styles.error} role="alert">{error || costError}</p> : null}
    <div className={styles.board}>
      <header><h2>Lineup</h2><span>
        <button type="button" disabled={same} onClick={() => copyAll('best', 'lineup', 'BEST 불러옴')}><ArchiveRestore size={15} aria-hidden="true" />BEST 불러오기</button>
        <button type="button" disabled={same} onClick={() => copyAll('lineup', 'best', 'BEST 저장됨')}><Save size={15} aria-hidden="true" />BEST로 저장</button>
        <PvpIconButton label="Lineup 초기화" onClick={onResetDeck}><RotateCcw size={15} aria-hidden="true" /></PvpIconButton>
      </span></header>
      <PvpDeckBoard label="Lineup" teams={boardTeams} options={options} ctp={ctp} cost={cost} size="compact" leader swap="board"
        onSwap={(from, to) => saveMembers({ [from.slotKey]: to.member, [to.slotKey]: from.member })}
        onReorder={(source, target) => updatePreferences({ order: moveTeamBattleRow(preferencesRef.current.order, source, target) })}
        onStrongest={(strongestTeam) => updatePreferences({ strongestTeam })}
        onOpen={(team, slot) => setPicker({ board: 'lineup', teamKey: team.key, slotKey: slot.slotKey })}
        onOpenBest={(team, slot) => setPicker({ board: 'best', teamKey: team.key, slotKey: slot.slotKey })} />
    </div>
    {picker ? <PvpTeamPicker key={picker.slotKey} title="Team Battle Arena" scopes={scopes} initialScope={picker.board} initialTeam={picker.teamKey} initialSlotKey={picker.slotKey}
      options={options} owned={owned} cost={cost} leader onSave={(changes) => saveMembers(changes)} onClose={() => setPicker(null)} /> : null}
  </section>;
}
