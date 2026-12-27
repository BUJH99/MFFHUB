'use client';

import { Check, CircleAlert, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { pvpDecks, pvpModeRules } from '@/lib/data';
import type { Section } from '@/lib/navigation';
import { clearOtherworldBestOverrides, getOtherworldBestRows, resetOtherworldRowOverrides } from '@/lib/otherworldDeck';
import { getPvpDeckRows, pvpCatalogOptions, restrictionFromSelection } from '@/lib/pvpDeck';
import { revertPvpDeckChanges, type PvpDeckMember, type PvpDeckOverrides } from '@/lib/pvpDeckState';
import { usePvpRestrictionOverrides } from '@/lib/pvpRestrictions';
import { pvpTraitRestriction } from '@/lib/pvpTraitRestrictions';
import type { PvpScoreContent } from '@/lib/scoreDisplay';
import { getTeamBattleBestRows, getTeamBattleRows, snapshotTeamBattleBest } from '@/lib/teamBattleDeck';
import { getTimelineBestSlots, resetTimelineDeckOverrides } from '@/lib/timelineDeck';
import { usePvpDeckOverrides } from '@/lib/usePvpDeckOverrides';
import { OtherworldArena } from '../pvp/OtherworldArena';
import { PvpRestrictionDialog } from '../pvp/PvpRestrictionDialog';
import type { PvpArenaProps } from '../pvp/PvpWorkspace';
import styles from '../pvp/PvpWorkspace.module.css';
import { TeamBattleArena } from '../pvp/TeamBattleArena';
import { TimelineArena } from '../pvp/TimelineArena';

const modes = [
  { content: 'Team Battle Arena', section: 'teamBattleArena', label: 'Team Battle Arena' },
  { content: 'Otherworld', section: 'otherworld', label: '아더월드' },
  { content: 'Timeline Battle', section: 'timeline', label: '타임라인' },
] as const;
const toastMs = 6000;

type Props = { content: PvpScoreContent; onSelectCharacter: (id: string) => void; onNavigate?: (section: Section) => void };
type Toast = { text: string; undo?: { before: PvpDeckOverrides; after: PvpDeckOverrides } };
type Changes = Record<string, PvpDeckMember | null>;

export function PvpModeSection({ content, onSelectCharacter, onNavigate }: Props) {
  const rule = pvpModeRules.find((item) => item.content === content)!;
  const deck = pvpDecks.find((item) => item.content === content);
  const { restrictions, restrictedIds, addRestriction, removeRestriction, clearRestrictions } = usePvpRestrictionOverrides(content, rule.restrictionCharacters);
  const { overrides, updateOverrides } = usePvpDeckOverrides(content);
  const [restricting, setRestricting] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const rowsFor = (current: PvpDeckOverrides) => deck ? getPvpDeckRows(deck, current) : [];
  const rows = rowsFor(overrides);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), toastMs);
    return () => window.clearTimeout(timer);
  }, [toast]);

  /** Write the deck once; a notice comes with an undo of exactly this write. */
  const commit = (update: (current: PvpDeckOverrides) => PvpDeckOverrides, notice?: string) => {
    let undo: Toast['undo'];
    try {
      updateOverrides((current) => {
        const next = update(current);
        undo = { before: current, after: next };
        return next;
      });
    } catch {
      setToast({ text: '저장 실패 · 다시 시도' });
      return false;
    }
    setToast(notice ? { text: notice, undo } : null);
    return true;
  };
  const undoLast = () => {
    const undo = toast?.undo;
    if (undo) commit((current) => revertPvpDeckChanges(current, undo.before, undo.after));
  };
  const saveMembers = (changes: Changes, notice?: string) => {
    // Older saves share one Team Battle deck, so BEST is fixed before the first Lineup write.
    const saved = commit((current) => ({ ...(content === 'Team Battle Arena' ? snapshotTeamBattleBest(rowsFor(current), current) : current), ...changes }), notice);
    // Follow the last placed app character.
    const last = Object.values(changes).filter((member): member is PvpDeckMember => Boolean(member)).at(-1);
    if (saved && last && !last.id.startsWith('catalog-')) onSelectCharacter(last.id);
    return saved;
  };
  const shared: PvpArenaProps = {
    options: pvpCatalogOptions,
    restrictions,
    restrictedIds,
    onSaveMembers: saveMembers,
    onEditRestrictions: () => setRestricting(true),
    onRemoveRestriction: (id) => {
      try { removeRestriction(id); }
      catch { setToast({ text: '저장 실패 · 다시 시도' }); }
    },
  };

  return <div className={styles.surface}>
    {onNavigate ? <nav className={styles.tabs} aria-label="PvP 모드">{modes.map((mode) => <button key={mode.content} type="button" aria-current={mode.content === content ? 'page' : undefined}
      onClick={() => onNavigate(mode.section)}>{mode.label}</button>)}</nav> : null}
    {content === 'Otherworld' ? <OtherworldArena {...shared} rows={rows} bestRows={getOtherworldBestRows(rows, overrides)}
      onResetRow={(rowIndex) => commit((current) => resetOtherworldRowOverrides(current, rowIndex), '덱 초기화됨')}
      onClearBest={(rowIndex) => commit((current) => clearOtherworldBestOverrides(current, rowIndex), 'BEST 비움')} />
      : content === 'Timeline Battle' ? <TimelineArena {...shared} slots={rows[0]?.members ?? []} bestSlots={getTimelineBestSlots(overrides)}
        onResetDeck={() => commit((current) => resetTimelineDeckOverrides(current, 'main'), 'Lineup 초기화됨')}
        onResetBestDeck={() => commit((current) => resetTimelineDeckOverrides(current, 'best'), 'BEST 비움')} />
        : <TeamBattleArena {...shared} rows={rows} bestRows={getTeamBattleBestRows(rows, overrides)} onResetDeck={() => commit((current) => {
          const lineup = getTeamBattleRows(rowsFor(current));
          const next = snapshotTeamBattleBest(lineup, current);
          for (const slot of lineup.flatMap((row) => row.members)) delete next[slot.slotKey];
          return next;
        }, 'Lineup 초기화됨')} />}
    {restricting ? <PvpRestrictionDialog options={pvpCatalogOptions} restrictions={restrictions} onAdd={(option) => addRestriction(restrictionFromSelection(content, option))}
      onAddTrait={content === 'Team Battle Arena' ? (icon) => addRestriction(pvpTraitRestriction(icon)) : undefined} debuff={content === 'Otherworld'}
      onRemove={removeRestriction} onClear={clearRestrictions} onClose={() => setRestricting(false)} /> : null}
    {toast ? <div className={styles.toast} role="status" data-error={toast.undo ? undefined : true}>
      {toast.undo ? <Check size={15} aria-hidden="true" /> : <CircleAlert size={15} aria-hidden="true" />}<span>{toast.text}</span>
      {toast.undo ? <button type="button" onClick={undoLast}><RotateCcw size={13} aria-hidden="true" />되돌리기</button> : null}
    </div> : null}
  </div>;
}
