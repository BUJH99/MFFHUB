'use client';

import type { CatalogCharacterPickerOption } from '@/lib/catalogCharacterPicker';
import { pvpDecks, pvpModeRules } from '@/lib/data';
import { resetOtherworldRowOverrides } from '@/lib/otherworldDeck';
import { getPvpDeckRows, pvpCatalogOptions, restrictionFromSelection } from '@/lib/pvpDeck';
import type { PvpDeckMember } from '@/lib/pvpDeckState';
import { usePvpRestrictionOverrides } from '@/lib/pvpRestrictions';
import type { Section } from '@/lib/navigation';
import type { PvpScoreContent } from '@/lib/scoreDisplay';
import { getTeamBattleBestRows, getTeamBattleRows, snapshotTeamBattleBest } from '@/lib/teamBattleDeck';
import { copyTimelineLineupToBest, getTimelineBestSlots, resetTimelineDeckOverrides } from '@/lib/timelineDeck';
import { usePvpDeckOverrides } from '@/lib/usePvpDeckOverrides';
import { OtherworldArena } from '../pvp/OtherworldArena';
import { TeamBattleArena } from '../pvp/TeamBattleArena';
import { TimelineArena } from '../pvp/TimelineArena';
import { pvpModeIcons } from '../pvp/PvpWorkspace';
import styles from '../pvp/PvpWorkspace.module.css';

const modes = [
  { content: 'Team Battle Arena', section: 'teamBattleArena', label: '팀배틀아레나' },
  { content: 'Otherworld', section: 'otherworld', label: '아더월드' },
  { content: 'Timeline Battle', section: 'timeline', label: '타임라인' },
] as const;

type Props = { content: PvpScoreContent; onSelectCharacter: (id: string) => void; onNavigate?: (section: Section) => void };

export function PvpModeSection({ content, onSelectCharacter, onNavigate }: Props) {
  const rule = pvpModeRules.find((item) => item.content === content)!;
  const deck = pvpDecks.find((item) => item.content === content);
  const { restrictions, restrictedIds, addRestriction, removeRestriction, clearRestrictions } = usePvpRestrictionOverrides(content, rule.restrictionCharacters);
  const { overrides, updateOverrides } = usePvpDeckOverrides(content);
  const rows = deck ? getPvpDeckRows(deck, overrides) : [];

  /** Follow the last placed app character, as a single-slot save used to. */
  const selectLastPlaced = (changes: Record<string, PvpDeckMember | null>) => {
    const last = Object.values(changes).filter((member): member is PvpDeckMember => Boolean(member)).at(-1);
    if (last && !last.id.startsWith('catalog-')) onSelectCharacter(last.id);
  };
  const shared = {
    options: pvpCatalogOptions,
    restrictions,
    restrictedIds,
    onSaveMembers: (changes: Record<string, PvpDeckMember | null>) => {
      updateOverrides((current) => ({ ...current, ...changes }));
      selectLastPlaced(changes);
    },
    onAddRestriction: (option: CatalogCharacterPickerOption) => addRestriction(restrictionFromSelection(content, option)),
    onRemoveRestriction: removeRestriction,
  };

  return <div className={styles.surface}>
    {onNavigate && <nav className={styles.tabs} aria-label="PvP 모드">
      {modes.map((mode) => {
        const Icon = pvpModeIcons[mode.content];
        return <button key={mode.content} type="button" aria-current={mode.content === content ? 'page' : undefined}
          onClick={() => onNavigate(mode.section)}><Icon size={15} aria-hidden="true" />{mode.label}</button>;
      })}
    </nav>}
    {content === 'Otherworld' ? <OtherworldArena
        {...shared}
        rows={rows}
        onClearRestrictions={clearRestrictions}
        onResetRow={(rowIndex) => updateOverrides((current) => resetOtherworldRowOverrides(current, rowIndex))}
      /> : content === 'Timeline Battle' ? <TimelineArena
        {...shared}
        slots={rows[0]?.members ?? []}
        bestSlots={getTimelineBestSlots(overrides)}
        onResetDeck={() => updateOverrides((current) => resetTimelineDeckOverrides(current, 'main'))}
        onResetBestDeck={() => updateOverrides((current) => resetTimelineDeckOverrides(current, 'best'))}
        onCopyLineupToBest={() => updateOverrides((current) => copyTimelineLineupToBest(current, deck ? getPvpDeckRows(deck, current)[0]?.members ?? [] : []))}
      /> : <TeamBattleArena
        {...shared}
        rows={rows}
        bestRows={getTeamBattleBestRows(rows, overrides)}
        onSaveMembers={(changes) => {
          updateOverrides((current) => {
            const lineup = deck ? getPvpDeckRows(deck, current) : [];
            return { ...snapshotTeamBattleBest(lineup, current), ...changes };
          });
          selectLastPlaced(changes);
        }}
        onResetDeck={() => updateOverrides((current) => {
          const lineup = getTeamBattleRows(deck ? getPvpDeckRows(deck, current) : []);
          const next = snapshotTeamBattleBest(lineup, current);
          for (const row of lineup) {
            for (const slot of row.members) delete next[slot.slotKey];
          }
          return next;
        })}
        onClearRestrictions={clearRestrictions}
      />}
  </div>;
}
