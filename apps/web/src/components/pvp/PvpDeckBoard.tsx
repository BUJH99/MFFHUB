'use client';

import { closestCenter, DndContext, KeyboardSensor, MouseSensor, TouchSensor, useSensor, useSensors, type CollisionDetection, type Modifier } from '@dnd-kit/core';
import { defaultAnimateLayoutChanges, rectSwappingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy, type AnimateLayoutChanges } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowDown, ArrowDownUp, ArrowUp, Ban, Bookmark, Check, Crown, GripVertical, Plus } from 'lucide-react';
import { useId, useState, type CSSProperties, type ReactNode } from 'react';
import { EffectChips, TargetTag, TriggerTag } from '@/components/ui/EffectIcons';
import Image from '@/components/ui/MffImage';
import type { CatalogCharacterPickerOption } from '@/lib/catalogCharacterPicker';
import { portraitFallback } from '@/lib/imageFallback';
import { getMffAttributeIcon } from '@/lib/mffAttributeIcons';
import { ctpBaseValueFor, ctpOptionForValue } from '@/lib/myCharacterBuild';
import type { PvpDeckMember, PvpDeckSlot } from '@/lib/pvpDeckState';
import { findPvpMemberOption, getPvpMemberType, isPvpMemberRestricted } from '@/lib/pvpSelection';
import { getPvpTeamEffects } from '@/lib/pvpTeamEffects';
import { hasPvpMember, isSamePvpTeam } from '@/lib/pvpTeamDraft';
import type { PvpCtpControl } from '@/lib/usePvpCtp';
import { useSlotIds } from '@/lib/useSlotIds';
import { sumTeamBattleCost } from '@/lib/teamBattleCost';
import type { TeamEffectGroup } from '@/lib/worldBossTeamEffects';
import { PvpCostField, PvpCostTotal, type PvpCostControl } from './PvpCost';
import { ctpLabel, noCtp, PvpCtpPicker } from './PvpCtpPicker';
import styles from './PvpDeckBoard.module.css';

/** Spoken and shown wherever a 5% hero appears. */
export const pvpDebuffTitle = '5% 디버프 · 공격력·방어력·HP 5%만 적용';
export type PvpMemberMark = { tone: 'good' | 'bad' | 'mixed'; title: string };
const markIcons = { good: ArrowUp, bad: ArrowDown, mixed: ArrowDownUp };
const markLabels = { good: '전장 효과 유리', bad: '전장 효과 불리', mixed: '전장 효과 유리·불리' };

export type PvpBoardTeam = {
  key: string;
  /** Spoken name, e.g. `1팀`. */
  name: string;
  label: ReactNode;
  slots: readonly PvpDeckSlot[];
  restrictedIds: ReadonlySet<string>;
  /** Otherworld: members that fight with 5% of their stats but may still be fielded. */
  debuffedIds?: ReadonlySet<string>;
  /** How a battlefield effect treats a member, shown on the face. */
  markFor?: (member: PvpDeckMember | null) => PvpMemberMark | null;
  /** The row the current league uses. */
  current?: boolean;
  /** Members missing from this team get an outline. */
  compareWith?: readonly PvpDeckSlot[];
  best?: readonly PvpDeckSlot[];
  /** Actions of a BEST that sits on its own line under the team instead of in a column. */
  bestSide?: ReactNode;
  strongest?: boolean;
  side?: ReactNode;
};

type Props = {
  label: string;
  teams: readonly PvpBoardTeam[];
  options: readonly CatalogCharacterPickerOption[];
  ctp: PvpCtpControl;
  /** Team Battle Arena: each member's cost and the team total against the limit. */
  cost?: PvpCostControl;
  /** `large` gives each member a bigger face and the uniform name. */
  size: 'compact' | 'large';
  /** Slot 1 leads the team. */
  leader?: boolean;
  /** Spoken slot names for a mode whose slots differ in role; `1번` otherwise. */
  slotNames?: readonly string[];
  /** Members trade places across every row, or only inside their own. */
  swap: 'board' | 'team';
  onSwap: (from: PvpDeckSlot, to: PvpDeckSlot) => void;
  onReorder?: (teamKey: string, targetKey: string) => void;
  onStrongest?: (teamKey: string) => void;
  onOpen: (team: PvpBoardTeam, slot: PvpDeckSlot) => void;
  onOpenBest?: (team: PvpBoardTeam, slot: PvpDeckSlot) => void;
};

type DragData = { kind: 'row' | 'slot'; team: string } | undefined;
type Shown = { slotKey: string; member: PvpDeckMember | null };

const animateLayoutChanges: AnimateLayoutChanges = (args) => defaultAnimateLayoutChanges({ ...args, wasDragging: true });
const rowsOnlyVertical: Modifier = ({ active, transform }) => (active?.data.current as DragData)?.kind === 'row' ? { ...transform, x: 0 } : transform;

function EffectGroups({ groups, lead }: { groups: TeamEffectGroup[]; lead?: boolean }) {
  return <>{groups.map((group) => <span key={group.key} className={styles.effect}>
    {lead ? <Crown size={12} className={styles.effectCrown} aria-label="리더 효과" /> : null}
    <TargetTag target={group.target} />{group.trigger ? <TriggerTag trigger={group.trigger} /> : null}
    <EffectChips effects={group.effects} size="sm" />
  </span>)}</>;
}

function MemberCell({ id, team, slot, place, board }: { id: string; team: PvpBoardTeam; slot: PvpDeckSlot; /** Slot number the drag preview puts this member in. */ place: number; board: Props }) {
  const { member } = slot;
  const { ctp, options, size, leader, cost } = board;
  const { setNodeRef, listeners, attributes, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id, data: { kind: 'slot', team: team.key }, disabled: { draggable: !member, droppable: false }, animateLayoutChanges,
  });
  const option = findPvpMemberOption(options, member);
  const type = member ? getMffAttributeIcon(getPvpMemberType(member, option), 'type') : undefined;
  const value = ctp.valueFor(member);
  const bare = value === null || ctpBaseValueFor(value) === noCtp;
  const restricted = isPvpMemberRestricted(member, team.restrictedIds, option);
  const debuffed = Boolean(team.debuffedIds && isPvpMemberRestricted(member, team.debuffedIds, option));
  const differs = Boolean(member && team.compareWith && !hasPvpMember(team.compareWith, member));
  const mark = team.markFor?.(member);
  const MarkIcon = mark && markIcons[mark.tone];
  const open = () => board.onOpen(team, slot);
  return <li ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} {...(member ? listeners : {})} className={styles.member}
    data-slot-key={slot.slotKey} data-empty={!member || undefined} data-restricted={restricted || undefined} data-debuffed={debuffed || undefined} data-fresh={differs || undefined} data-dragging={isDragging || undefined}>
    <span className={styles.face}>
      <button {...(member ? { ref: setActivatorNodeRef, ...attributes, 'aria-roledescription': '이동 핸들' } : {})} type="button" className={styles.portrait} aria-haspopup="dialog" onClick={open}
        aria-label={`${team.name} ${board.slotNames?.[slot.slotIndex] ?? `${slot.slotIndex + 1}번`} · ${member ? `${member.name} 편집` : '빈 슬롯 편성'}${restricted ? ' · 제한 캐릭터' : ''}${debuffed ? ' · 5% 디버프' : ''}${differs ? ' · Lineup과 다름' : ''}${mark ? ` · ${markLabels[mark.tone]}` : ''}`}
        title={member ? [member.name, member.uniformName, restricted ? '제한' : '', debuffed ? '5% 디버프' : ''].filter(Boolean).join(' · ') : '캐릭터 선택'}>
        {member ? <Image key={member.uniformImageUrl ?? member.portraitUrl} src={member.uniformImageUrl ?? member.portraitUrl} data-fallback={option?.imageUrl ?? member.portraitUrl} alt="" width={96} height={96} unoptimized draggable={false} onError={portraitFallback} /> : <Plus size={20} aria-hidden="true" />}
      </button>
      {member && leader && place === 0 ? <i className={styles.crown} title="리더"><Crown size={11} strokeWidth={2.6} aria-hidden="true" /></i> : null}
      {mark && MarkIcon ? <i className={styles.fieldMark} data-tone={mark.tone} title={mark.title}><MarkIcon size={13} strokeWidth={3} aria-hidden="true" /></i> : null}
      {type ? <Image className={styles.type} src={type.src} alt={type.label} title={type.label} width={20} height={20} unoptimized draggable={false} /> : null}
      {restricted ? <i className={styles.ban} title="제한 캐릭터"><Ban size={13} strokeWidth={2.8} aria-hidden="true" /></i> : null}
      {debuffed ? <i className={styles.debuff} title={pvpDebuffTitle}>5%</i> : null}
      {member && value !== null ? <button type="button" className={styles.ctp} data-bare={bare || undefined} aria-expanded={ctp.openKey === slot.slotKey}
        aria-label={`${member.name} CTP 변경 · ${ctpLabel(value)}`} title={ctpLabel(value)} onClick={() => ctp.toggle(slot.slotKey)}>
        {bare ? <Plus size={11} strokeWidth={3} aria-hidden="true" /> : <Image src={ctpOptionForValue(value).iconSrc} alt="" width={19} height={19} unoptimized draggable={false} />}
      </button> : null}
    </span>
    <span className={styles.info}><button type="button" className={styles.name} tabIndex={-1} aria-hidden="true" onClick={open}><b>{member?.name ?? '빈 슬롯'}</b>{size === 'large' && member?.uniformName ? <small>{member.uniformName}</small> : null}</button>
      {member && cost ? <PvpCostField member={member} cost={cost} /> : null}</span>
  </li>;
}

function BestCell({ team, shown, options, onOpen }: { team: PvpBoardTeam; shown: readonly Shown[]; options: Props['options']; onOpen: (slot: PvpDeckSlot) => void }) {
  const best = team.best!;
  if (isSamePvpTeam(shown, best)) return <button type="button" className={styles.same} aria-label={`${team.name} BEST와 동일 · BEST 편집`} title="BEST 편집" onClick={() => onOpen(best[0])}><Check size={13} strokeWidth={2.6} aria-hidden="true" />동일</button>;
  return <span className={styles.best}>{best.map((slot) => {
    const { member } = slot;
    return <button key={slot.slotKey} type="button" data-slot-key={slot.slotKey} data-same={hasPvpMember(shown, member) || undefined} onClick={() => onOpen(slot)}
      aria-label={`${team.name} BEST ${slot.slotIndex + 1}번 · ${member?.name ?? '빈 슬롯'}`} title={member ? ['BEST', member.name, member.uniformName].filter(Boolean).join(' · ') : 'BEST 빈 슬롯'}>
      {member ? <Image src={member.uniformImageUrl ?? member.portraitUrl} data-fallback={findPvpMemberOption(options, member)?.imageUrl ?? member.portraitUrl} alt="" width={38} height={38} unoptimized onError={portraitFallback} /> : <Plus size={14} aria-hidden="true" />}
    </button>;
  })}</span>;
}

function TeamRow({ team, shown, slotIds, idOf, placeOf, board }: {
  team: PvpBoardTeam;
  /** Members as the current drag would leave them. */
  shown: readonly Shown[];
  /** Every slot of the board, so a swap across rows moves both ends. */
  slotIds: string[]; idOf: (slotKey: string) => string; placeOf: (id: string) => number; board: Props;
}) {
  const { ctp, cost, options, leader = false, onReorder, onStrongest, onOpenBest } = board;
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({ id: team.key, data: { kind: 'row', team: team.key }, disabled: !onReorder, animateLayoutChanges });
  const effects = getPvpTeamEffects(options, shown.map((slot) => slot.member), leader);
  const picking = team.slots.find((slot) => slot.member && ctp.openKey === slot.slotKey);
  const value = picking ? ctp.valueFor(picking.member) : null;
  const best = team.best && onOpenBest ? <><small>BEST</small><BestCell team={team} shown={shown} options={options} onOpen={(slot) => onOpenBest(team, slot)} /></> : null;
  return <li ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className={styles.row} aria-label={team.name} data-row-key={team.key}
    data-dragging={isDragging || undefined} data-current={team.current || undefined} data-grid={team.best && !team.bestSide ? 'best' : 'wide'}>
    <div className={styles.team}>
      {onReorder ? <button type="button" ref={setActivatorNodeRef} {...attributes} {...listeners} aria-roledescription="이동 핸들" className={styles.grip} aria-label={`${team.name} 순서 이동`} title="끌어서 순서 변경"><GripVertical size={16} aria-hidden="true" /></button> : null}
      {cost ? <span className={styles.teamInfo}>{team.label}{shown.some((slot) => slot.member) ? <PvpCostTotal sum={sumTeamBattleCost(shown.map((slot) => slot.member), cost.valueFor)} /> : null}</span> : team.label}
      {onStrongest ? <button type="button" className={styles.mark} aria-pressed={team.strongest} aria-label={`${team.name} 가장 강한 팀`} title="가장 강한 팀" onClick={() => onStrongest(team.key)}><Bookmark size={15} fill={team.strongest ? 'currentColor' : 'none'} aria-hidden="true" /></button> : null}
    </div>
    <ol className={styles.members} data-n={team.slots.length} style={{ '--n': team.slots.length } as CSSProperties}>
      <SortableContext items={slotIds} strategy={rectSwappingStrategy}>{team.slots.map((slot) => {
        const id = idOf(slot.slotKey);
        return <MemberCell key={id} id={id} team={team} slot={slot} place={placeOf(id)} board={board} />;
      })}</SortableContext>
    </ol>
    <div className={styles.effects}>
      <EffectGroups groups={effects.leader} lead /><EffectGroups groups={effects.passive} />
      {!effects.leader.length && !effects.passive.length && shown.some((slot) => slot.member) ? <span className={styles.none}>팀 효과 없음</span> : null}
    </div>
    {best && !team.bestSide ? <div className={styles.bestCell}>{best}</div> : null}
    {team.side ? <div className={styles.side}>{team.side}</div> : null}
    {best && team.bestSide ? <div className={styles.bestLine}>{best}<div className={styles.bestActions}>{team.bestSide}</div></div> : null}
    {picking?.member && value !== null ? <div className={styles.ctpPanel}><PvpCtpPicker member={picking.member} fallbackUrl={findPvpMemberOption(options, picking.member)?.imageUrl}
      value={value} ready={ctp.ready} onChange={(next) => ctp.set(picking.member!, next)} onClose={ctp.close} /></div> : null}
  </li>;
}

/** Every team of one PvP mode: members trade places by dragging, rows by their handle. */
export function PvpDeckBoard(props: Props) {
  const { teams, swap, label, onSwap, onReorder } = props;
  const contextId = useId();
  const [drag, setDrag] = useState<{ from: string; to: string } | null>(null);
  const slotIds = useSlotIds();
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates, keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] } }),
  );
  const slots = teams.flatMap((team) => team.slots);
  const ids = slots.map((slot) => slotIds.idOf(slot.slotKey));
  const slotOf = (id: string) => slots[ids.indexOf(id)];
  const from = drag ? slotOf(drag.from) : undefined;
  const to = drag ? slotOf(drag.to) : undefined;
  const shownMember = (slot: PvpDeckSlot) => !from || !to ? slot.member : slot === from ? to.member : slot === to ? from.member : slot.member;
  const placeOf = (id: string) => {
    const slot = slotOf(id);
    return (slot === from && to ? to : slot === to && from ? from : slot).slotIndex;
  };
  // A row lands on rows, a member on members; outside one board a member stays in its own team.
  const sameKind: CollisionDetection = (args) => closestCenter({ ...args, droppableContainers: args.droppableContainers.filter((entry) => {
    const source = args.active.data.current as DragData;
    const target = entry.data.current as DragData;
    return source?.kind === target?.kind && (source?.kind === 'row' || swap === 'board' || source?.team === target?.team);
  }) });
  const nameOf = (value: string | number) => {
    const id = String(value);
    const team = teams.find((entry) => entry.key === id) ?? teams.find((entry) => entry.slots.some((slot) => slotIds.idOf(slot.slotKey) === id));
    const slot = slotOf(id);
    return slot ? `${team?.name} ${slot.slotIndex + 1}번` : team?.name ?? '';
  };
  return <DndContext id={contextId} sensors={sensors} collisionDetection={sameKind} modifiers={[rowsOnlyVertical]}
    accessibility={{
      announcements: {
        onDragStart: ({ active }) => `${nameOf(active.id)} 집음`,
        onDragOver: ({ active, over }) => over && over.id !== active.id ? `${nameOf(over.id)} 위` : `${nameOf(active.id)} 제자리`,
        onDragEnd: ({ active, over }) => over && over.id !== active.id ? `${nameOf(active.id)} → ${nameOf(over.id)}` : '이동 안 함',
        onDragCancel: () => '이동 취소',
      },
      screenReaderInstructions: { draggable: '스페이스로 집기 → 방향키로 이동 → 스페이스로 놓기 · Esc 취소' },
    }}
    onDragCancel={() => setDrag(null)}
    onDragOver={({ active, over }) => setDrag(over && over.id !== active.id ? { from: String(active.id), to: String(over.id) } : null)}
    onDragEnd={({ active, over }) => {
      setDrag(null);
      if (!over || over.id === active.id) return;
      const source = slotOf(String(active.id));
      const target = slotOf(String(over.id));
      if (source && target) {
        slotIds.swap(source.slotKey, target.slotKey);
        onSwap(source, target);
      } else onReorder?.(String(active.id), String(over.id));
    }}>
    <SortableContext items={teams.map((team) => team.key)} strategy={verticalListSortingStrategy}>
      {teams[0]?.best && !teams[0].bestSide ? <div className={styles.columns} aria-hidden="true"><span /><span /><span>팀 효과</span><span>BEST</span></div> : null}
      <ol className={styles.rows} data-size={props.size} aria-label={label}>{teams.map((team) => <TeamRow key={team.key} team={team} board={props} slotIds={ids} idOf={slotIds.idOf} placeOf={placeOf}
        shown={team.slots.map((slot) => ({ slotKey: slot.slotKey, member: shownMember(slot) }))} />)}</ol>
    </SortableContext>
  </DndContext>;
}
