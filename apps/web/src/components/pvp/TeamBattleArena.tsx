'use client';

import { accountStorage, subscribeAccountData } from '@/lib/accountStorage';

import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { closestCenter, DndContext, KeyboardSensor, MeasuringStrategy, MouseSensor, pointerWithin, TouchSensor, useSensor, useSensors } from '@dnd-kit/core';
import { defaultAnimateLayoutChanges, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowDown, ArrowUp, Bookmark, Check, GripVertical, PencilLine, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import type { CatalogUniform } from '@mff-data-hub/data';
import type { CatalogCharacterPickerOption } from '@/lib/catalogCharacterPicker';
import type { PvpRestrictionCharacter } from '@/lib/pvpRestrictions';
import { findPvpMemberOption, getPvpMemberType, isPvpMemberRestricted, isPvpOptionRestricted } from '@/lib/pvpSelection';
import { type PvpDeckSlot } from '@/lib/pvpDeckState';
import { getTeamBattleBestDiff, getTeamBattleRows, isTeamBattleOptionUsed, moveTeamBattleRow, normalizeTeamBattlePreferences, teamBattlePreferenceKey, type TeamBattlePreferences, type TeamBattleRow } from '@/lib/teamBattleDeck';

import { PvpCharacterPicker } from './PvpCharacterPicker';
import { PvpScoreField } from './PvpScoreField';
import { PvpHeaderMetric, PvpModeHeading, PvpResetButton, PvpRestrictionBar, PvpSlotCard, PvpTierSelect, pvpConfirmStyles } from './PvpWorkspace';
import styles from './PvpWorkspace.module.css';

type Props = {
  rows: readonly TeamBattleRow[];
  bestRows: readonly TeamBattleRow[];
  options: readonly CatalogCharacterPickerOption[];
  restrictions: readonly PvpRestrictionCharacter[];
  restrictedIds: ReadonlySet<string>;
  onSaveMember: (slotKey: string, option: CatalogCharacterPickerOption, uniform: CatalogUniform) => void;
  onResetDeck: () => void;
  onAddRestriction: (option: CatalogCharacterPickerOption) => boolean;
  onRemoveRestriction: (id: string) => void;
  onClearRestrictions: () => void;
};
type Board = 'lineup' | 'best';
type Picker = { mode: 'deck'; board: Board; teamKey: string; slotKey: string } | { mode: 'restriction' };
type TeamRenameDraft = { board: Board; teamKey: string; name: string };

function TeamReorderBoard({ order, onReorder, children }: {
  order: string[];
  onReorder: (source: string, target: string) => void;
  children: ReactNode;
}) {
  const id = useId();
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  return <DndContext id={id} sensors={sensors} measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
    collisionDetection={(args) => args.pointerCoordinates ? pointerWithin(args) : closestCenter(args)}
    onDragEnd={({ active, over }) => {
      if (over) onReorder(String(active.id), String(over.id));
    }}>
    <SortableContext items={order} strategy={verticalListSortingStrategy}>{children}</SortableContext>
  </DndContext>;
}

function TeamSortableRow({ as: Row, teamKey, name, index, count, onMove, children, ...rowProps }: {
  as: 'tr' | 'div';
  teamKey: string;
  name: string;
  index: number;
  count: number;
  onMove: (step: -1 | 1) => void;
  /** Receives the drag handle and the ↑↓ buttons separately so each board can place them. */
  children: (handle: ReactNode, arrows: ReactNode) => ReactNode;
  className?: string;
  'data-selected'?: boolean;
  'data-strongest'?: boolean;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging, isSorting } = useSortable({
    id: teamKey,
    // Use the same layout transition for arrow buttons when no drag is active.
    animateLayoutChanges: (args) => defaultAnimateLayoutChanges({ ...args, wasDragging: true }),
  });
  const handle = <button type="button" ref={setActivatorNodeRef} {...attributes} {...listeners} className={styles.dragHandle} title="드래그 또는 ↑↓ 키로 순서 변경"
    aria-label={`${name} 순서 변경, 위아래 방향키 사용`}
    onKeyDown={(event) => {
      if (!isSorting && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
        event.preventDefault();
        onMove(event.key === 'ArrowUp' ? -1 : 1);
      } else {
        listeners?.onKeyDown?.(event);
      }
    }}><GripVertical size={18} aria-hidden="true" /></button>;
  const arrows = <div className={styles.reorder}>
    <button type="button" aria-label={`${name} 위로 이동`} disabled={index === 0} onClick={() => onMove(-1)}><ArrowUp size={14} aria-hidden="true" /></button>
    <button type="button" aria-label={`${name} 아래로 이동`} disabled={index === count - 1} onClick={() => onMove(1)}><ArrowDown size={14} aria-hidden="true" /></button>
  </div>;
  return <Row {...rowProps} ref={setNodeRef} data-row-key={teamKey} data-dragging={isDragging || undefined}
    style={{ transform: CSS.Translate.toString(transform && { ...transform, x: 0 }), transition }}>
    {children(handle, arrows)}
  </Row>;
}

function ResetDialog({ kind, onConfirm, onClose }: { kind: 'deck' | 'restrictions'; onConfirm: () => void; onClose: () => void }) {
  return <ConfirmDialog titleId="tba-reset-title"
    title={kind === 'deck' ? 'Lineup을 초기화할까요?' : '제한 목록을 비울까요?'}
    description={kind === 'deck' ? 'Lineup의 5개 팀 캐릭터와 유니폼을 기본 편성으로 되돌립니다.' : '직접 등록한 팀배아 제한 캐릭터만 모두 해제합니다. 편성된 캐릭터는 유지됩니다.'}
    classNames={pvpConfirmStyles}
    onConfirm={onConfirm} onClose={onClose} />;
}

export function TeamBattleArena({ rows, bestRows, options, restrictions, restrictedIds, onSaveMember, onResetDeck, onAddRestriction, onRemoveRestriction, onClearRestrictions }: Props) {
  const teams = useMemo(() => getTeamBattleRows(rows), [rows]);
  const [preferences, setPreferences] = useState(() => normalizeTeamBattlePreferences(null));
  const preferencesRef = useRef(preferences);
  const [picker, setPicker] = useState<Picker | null>(null);
  const [confirm, setConfirm] = useState<'deck' | 'restrictions' | null>(null);
  const [renameDraft, setRenameDraft] = useState<TeamRenameDraft | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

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
    catch { setError('화면 설정을 저장하지 못했습니다. 브라우저 저장소를 확인해주세요.'); return false; }
    preferencesRef.current = next;
    setPreferences(next);
    setError('');
    return true;
  };
  const orderedTeams = preferences.order.map((key) => teams.find((team) => team.rowKey === key)!).filter(Boolean);
  const orderedBestTeams = preferences.bestOrder.map((key) => bestRows.find((team) => team.rowKey === key)!).filter(Boolean);
  const selected = teams.find((team) => team.rowKey === preferences.selectedTeam) ?? teams[0];
  const teamNumber = (key: string) => teams.findIndex((team) => team.rowKey === key) + 1;
  const teamName = (board: Board, key: string) => (board === 'best' ? preferences.bestNames : preferences.names)[key] ?? `${teamNumber(key)}팀`;
  const pickerTeams = picker?.mode === 'deck' && picker.board === 'best' ? bestRows : teams;
  const pickerTeam = picker?.mode === 'deck' ? pickerTeams.find((team) => team.rowKey === picker.teamKey) : undefined;
  const pickerSlots = pickerTeams.flatMap((team) => team.members);
  const chooseTeam = (key: string) => { updatePreferences({ selectedTeam: key }); setRenameDraft(null); };
  const openSlot = (board: Board, team: TeamBattleRow, slot: PvpDeckSlot) => { setError(''); setPicker({ mode: 'deck', board, teamKey: team.rowKey, slotKey: slot.slotKey }); };
  const orderFor = (board: Board) => board === 'best' ? preferencesRef.current.bestOrder : preferencesRef.current.order;
  const reorder = (board: Board, source: string, target: string) => {
    const current = orderFor(board);
    if (source === target || !current.includes(source) || !current.includes(target)) return;
    const order = moveTeamBattleRow(current, source, target);
    if (updatePreferences(board === 'best' ? { bestOrder: order } : { order })) setNotice(`${board === 'best' ? 'BEST' : 'Lineup'} ${teamName(board, source)} 순서를 변경했습니다.`);
  };
  const moveByStep = (board: Board, source: string, step: -1 | 1) => {
    const order = orderFor(board);
    const target = order[order.indexOf(source) + step];
    if (target) reorder(board, source, target);
  };
  const beginRename = (board: Board, key: string) => setRenameDraft({ board, teamKey: key, name: teamName(board, key) });
  const renderRename = (draft: TeamRenameDraft) => <form className={styles.rename} onSubmit={(event) => {
    event.preventDefault();
    const field = draft.board === 'best' ? 'bestNames' : 'names';
    if (updatePreferences({ [field]: { ...preferencesRef.current[field], [draft.teamKey]: draft.name } })) setRenameDraft(null);
  }}>
    <input aria-label="팀 이름" maxLength={20} value={draft.name} onChange={(event) => setRenameDraft({ ...draft, name: event.target.value })} autoFocus onKeyDown={(event) => { if (event.key === 'Escape') setRenameDraft(null); }} />
    <button type="submit" className={styles.iconButton} aria-label="팀 이름 저장"><Check size={16} /></button>
    <button type="button" className={styles.iconButton} aria-label="팀 이름 변경 취소" onClick={() => setRenameDraft(null)}><X size={16} /></button>
  </form>;
  const saveMember = (slotKey: string, option: CatalogCharacterPickerOption, uniform: CatalogUniform) => {
    if (isPvpOptionRestricted(option, restrictedIds)) throw new Error('제한 캐릭터는 편성할 수 없습니다.');
    if (isTeamBattleOptionUsed(option, pickerSlots, slotKey)) throw new Error('이미 다른 자리에 편성된 캐릭터입니다.');
    onSaveMember(slotKey, option, uniform);
    setNotice(`${option.displayName} · ${uniform.name}으로 편성을 변경했습니다.`);
  };
  const memberType = (slot: PvpDeckSlot) => getPvpMemberType(slot.member, findPvpMemberOption(options, slot.member));
  return <section aria-label="팀배아 팀 편성" data-testid="tba-arena" data-pvp-tier={preferences.tier}>
    <PvpModeHeading title="Team Battle Arena">
      <PvpHeaderMetric label="티어">
        <PvpTierSelect label="팀배아 티어 선택" value={preferences.tier} onChange={(tier) => updatePreferences({ tier })} />
      </PvpHeaderMetric>
      <PvpHeaderMetric label="점수">
        <PvpScoreField label="점수" hideLabel score={preferences.score} onChange={(score) => updatePreferences({ score })} />
      </PvpHeaderMetric>
    </PvpModeHeading>
    {error && <p className={styles.error} role="alert">{error}</p>}
    <div className={styles.workspace}>
      <PvpRestrictionBar restrictions={restrictions} options={options} onAdd={() => setPicker({ mode: 'restriction' })}
        onRemove={(restriction) => {
          try { onRemoveRestriction(restriction.id); setError(''); }
          catch { setError('제한 목록을 저장하지 못했습니다.'); }
        }}
        onReset={() => setConfirm('restrictions')} />
      <section className={`${styles.panel} ${styles.lineup}`} aria-labelledby="tba-composition-heading">
        <header className={styles.headingRow}>
          <h2 id="tba-composition-heading">Lineup</h2>
          {renameDraft?.board === 'lineup' ? renderRename(renameDraft)
            : <button type="button" className={styles.action} onClick={() => beginRename('lineup', selected.rowKey)}><PencilLine size={14} aria-hidden="true" />팀 이름 변경</button>}
          <PvpResetButton label="Lineup 초기화" onClick={() => setConfirm('deck')} />
        </header>
        <TeamReorderBoard order={preferences.order} onReorder={(source, target) => reorder('lineup', source, target)}>
        <table className={styles.teamBoard} aria-labelledby="tba-composition-heading">
          <colgroup><col className={styles.teamBoardLabel} /><col span={3} /><col className={styles.teamBoardMove} /></colgroup>
          <thead className="sr-only">
            <tr><th scope="col">팀</th><th scope="col">슬롯 1</th><th scope="col">슬롯 2</th><th scope="col">슬롯 3</th><th scope="col">순서</th></tr>
          </thead>
          <tbody>
            {orderedTeams.map((team, index) => {
              const name = preferences.names[team.rowKey] ?? `Team ${teamNumber(team.rowKey)}`;
              const active = team.rowKey === selected.rowKey;
              return <TeamSortableRow as="tr" key={team.rowKey} teamKey={team.rowKey} data-selected={active}
                name={name} index={index} count={orderedTeams.length} onMove={(step) => moveByStep('lineup', team.rowKey, step)}>
                {(handle, arrows) => <>
                  <th scope="row">
                    <div className={styles.teamRowControls}>
                      {handle}
                      <button type="button" className={styles.teamRowName} aria-pressed={active} title={name} onClick={() => chooseTeam(team.rowKey)}>{name}</button>
                    </div>
                  </th>
                  {team.members.map((slot) => <td key={slot.slotKey}>
                    <PvpSlotCard slot={slot} label={teamName('lineup', team.rowKey)} type={memberType(slot)}
                      fallbackUrl={findPvpMemberOption(options, slot.member)?.imageUrl}
                      restricted={isPvpMemberRestricted(slot.member, restrictedIds)} onOpen={() => openSlot('lineup', team, slot)} />
                  </td>)}
                  <td className={styles.teamMoveCell}>{arrows}</td>
                </>}
              </TeamSortableRow>;
            })}
          </tbody>
        </table>
        </TeamReorderBoard>
      </section>
      <aside className={`${styles.panel} ${styles.best}`} aria-labelledby="tba-best-title">
        <header className={styles.headingRow}>
          <h2 id="tba-best-title">BEST</h2>
          {renameDraft?.board === 'best' && renderRename(renameDraft)}
        </header>
        <TeamReorderBoard order={preferences.bestOrder} onReorder={(source, target) => reorder('best', source, target)}>
        <div className={styles.bestRows}>
          {orderedBestTeams.map((team, index) => {
            const name = teamName('best', team.rowKey);
            const strongest = team.rowKey === preferences.strongestTeam;
            const diff = getTeamBattleBestDiff(teams.find((lineupTeam) => lineupTeam.rowKey === team.rowKey), team);
            return <TeamSortableRow as="div" key={team.rowKey} teamKey={team.rowKey} className={styles.bestRow} data-strongest={strongest}
              name={name} index={index} count={orderedBestTeams.length} onMove={(step) => moveByStep('best', team.rowKey, step)}>
              {(handle, arrows) => <>
                {handle}
                <button type="button" className={styles.bestName} title={`${name} 이름 변경`} onClick={() => beginRename('best', team.rowKey)}>{name}</button>
                <div className={styles.bestMembers}>
                  {team.members.map((slot) => <PvpSlotCard key={slot.slotKey} slot={slot} label={`BEST ${name}`} compact
                    changed={diff.changedSlotKeys.has(slot.slotKey)}
                    fallbackUrl={findPvpMemberOption(options, slot.member)?.imageUrl}
                    restricted={isPvpMemberRestricted(slot.member, restrictedIds)} onOpen={() => openSlot('best', team, slot)} />)}
                </div>
                <span className={styles.bestStatus} data-same={diff.changedCount === 0}>
                  {diff.changedCount === 0 ? <><Check size={13} strokeWidth={2.5} aria-hidden="true" />동일</> : `${diff.changedCount}명 다름`}
                </span>
                {arrows}
                <button type="button" className={styles.bookmark} aria-label={`${name} 가장 강한 팀 지정`} title="가장 강한 팀 지정"
                  aria-pressed={strongest} onClick={() => {
                    if (updatePreferences({ strongestTeam: team.rowKey })) setNotice(`${name}을 가장 강한 팀으로 지정했습니다.`);
                  }}><Bookmark size={17} fill={strongest ? 'currentColor' : 'none'} /></button>
              </>}
            </TeamSortableRow>;
          })}
        </div>
        </TeamReorderBoard>
      </aside>
    </div>
    <p className="sr-only" role="status" aria-live="polite">{notice}</p>
    {picker?.mode === 'deck' && pickerTeam && <PvpCharacterPicker mode="deck" context={`${picker.board === 'best' ? 'BEST' : 'Lineup'} · ${teamName(picker.board, pickerTeam.rowKey)}`}
      slots={pickerTeam.members} initialSlotKey={picker.slotKey} options={options} restrictedIds={restrictedIds} typeFilter
      isUsed={(option, slotKey) => isTeamBattleOptionUsed(option, pickerSlots, slotKey)} onSave={saveMember} onClose={() => setPicker(null)} />}
    {picker?.mode === 'restriction' && <PvpCharacterPicker mode="restriction" context="Team Battle Arena" options={options}
      restrictedIds={restrictedIds} confirmSelection typeFilter onAdd={(option) => {
        const added = onAddRestriction(option);
        if (added) setNotice(`${option.displayName}을 제한 목록에 추가했습니다.`);
        return added;
      }} onClose={() => setPicker(null)} />}
    {confirm && <ResetDialog kind={confirm} onConfirm={confirm === 'deck' ? onResetDeck : onClearRestrictions} onClose={() => setConfirm(null)} />}
  </section>;
}
