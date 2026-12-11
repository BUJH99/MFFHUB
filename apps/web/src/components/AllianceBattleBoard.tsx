'use client';

import Image from '@/components/ui/MffImage';
import { useId, type ReactNode } from 'react';
import { AlertTriangle, Check, CircleOff, GripHorizontal, Pencil, Shield, Swords, UserRoundPlus } from 'lucide-react';
import { cancelEffectIconSrc, getCancelEffectIcons, getRestrictionIcons, type AllianceBattleCalendarDay } from '@/lib/allianceBattle';
import { evaluateTeamReadiness, getSlotRole, makeSlotKey, usageTeamLabels, type PickerState, type RoleOverrides, type ScheduleContent, type SheetMember, type TeamKind } from '@/lib/allianceBattleSheet';
import { allianceNoCtpId, allianceTeamKey, type AllianceSlotIssues, type AllianceTeams } from '@/lib/collabAlliance';
import { allianceUsageEquipmentIcon, allianceUsageEquipmentLabel } from '@/lib/allianceUsage';
import { AllianceBattleSheetHeader } from './AllianceBattleSheetHeader';
import { SlotSwapProvider, SlotSwapTeam, useSlotSwap } from './AllianceSlotSwap';
import styles from './AllianceBattleBoard.module.css';

const emptyTeam: Array<SheetMember | null> = [null, null, null];
const noIssues: AllianceSlotIssues = {};

export function CtpIcon({ ctp, size = 18 }: { ctp: string; size?: number }) {
  return ctp === allianceNoCtpId ? <CircleOff size={size - 2} aria-hidden="true" /> : <Image src={allianceUsageEquipmentIcon(ctp)} alt="" width={size} height={size} unoptimized />;
}

export function RoleIcon({ role, size = 11 }: { role: 'dealer' | 'buffer'; size?: number }) {
  return role === 'dealer' ? <Swords size={size} strokeWidth={2.6} aria-hidden="true" /> : <Shield size={size} strokeWidth={2.6} aria-hidden="true" />;
}

/** Restriction icons + cancel-effect chip for one round. */
export function RoundCondition({ day, content, compact = false }: { day?: AllianceBattleCalendarDay; content: ScheduleContent; compact?: boolean }) {
  const condition = day ? content === 'ABX' ? day.abx : day.abl ?? day.infinite : undefined;
  if (!condition) return null;
  if (condition.content === 'Infinity Challenge') return <span className={styles.infinity}>인피니티 챌린지</span>;
  const cancels = getCancelEffectIcons(condition);
  return <>
    <span className={styles.condIcons} data-compact={compact || undefined}>{getRestrictionIcons(condition).map((icon) => <Image key={`${icon.kind}-${icon.key}`} src={icon.src} alt={icon.label} title={icon.label} width={compact ? 16 : 19} height={compact ? 16 : 19} unoptimized />)}</span>
    {!compact && cancels.length ? <span className={styles.cancelChip} title={`해제 효과: ${cancels.map((icon) => icon.label).join(' · ')}`} aria-label={`해제 효과: ${cancels.map((icon) => icon.label).join(' · ')}`}>
      {cancels.map((icon) => <Image key={icon.key} src={icon.src} alt="" width={12} height={12} unoptimized />)}
    </span> : null}
  </>;
}

type BoardProps = {
  calendar: AllianceBattleCalendarDay[]; content: ScheduleContent; teamKind: TeamKind; onTeamKindChange?: (kind: TeamKind) => void;
  roleOverrides: RoleOverrides; teamsByKey: AllianceTeams; slotIssues?: AllianceSlotIssues; readOnly?: boolean;
  onToggleRole?: (slotKey: string) => void; onOpenPicker?: (picker: PickerState) => void;
  /** Drag one member onto another slot of the same team. */
  onSwapSlots?: (fromSlotKey: string, toSlotKey: string) => void;
  /** Request mode: one column, ✎ per round instead of the state mark. */
  request?: { round: number | null; onSelect: (round: number) => void };
  actions?: ReactNode;
  exportDate?: string;
};

function BoardMember({ member, slotKey, role, label, readOnly, issues, swappable, onToggleRole, onCharacter, onCtp }: {
  member: SheetMember | null; slotKey: string; role: 'dealer' | 'buffer'; label: string; readOnly?: boolean; issues: Array<{ label: string; detail: string }>;
  swappable: boolean; onToggleRole?: () => void; onCharacter?: () => void; onCtp?: () => void;
}) {
  const roleName = role === 'dealer' ? '딜러' : '버퍼';
  const { nodeProps, handleProps } = useSlotSwap(slotKey, { draggable: swappable && Boolean(member), droppable: swappable });
  if (!member) return <li className={styles.member} data-alliance-member-slot={slotKey} {...nodeProps}>
    <span className={styles.memberArt}><button type="button" className={styles.portrait} data-empty disabled={readOnly} onClick={onCharacter} aria-label={`${label} 빈 슬롯에 캐릭터 추가`}>{readOnly ? null : <UserRoundPlus size={15} aria-hidden="true" />}</button></span>
    <span className={styles.memberName} data-empty>—</span>
  </li>;
  const ctpName = allianceUsageEquipmentLabel(member.ctp);
  return <li className={styles.member} data-alliance-member-slot={slotKey} data-swappable={swappable || undefined} {...nodeProps}>
    <span className={styles.memberArt}>
      <button type="button" className={styles.portrait} data-warn={issues.length > 0 || undefined} disabled={readOnly} onClick={onCharacter} aria-label={`${member.name} 캐릭터 교체`}>
        <Image src={member.portraitUrl} alt="" width={36} height={36} unoptimized />
      </button>
      <button type="button" className={styles.roleBadge} data-role={role} data-testid={`alliance-battle-toggle-role-${slotKey}`} aria-pressed={role === 'dealer'} disabled={readOnly} onClick={onToggleRole}
        title={roleName} aria-label={`${member.name} ${roleName} · ${role === 'dealer' ? '버퍼로 변경' : '딜러로 변경'}`}><RoleIcon role={role} size={9} /></button>
      <button type="button" className={styles.ctpBadge} disabled={readOnly} onClick={onCtp} title={ctpName} aria-label={`${member.name} CTP 교체 · ${ctpName}`}><CtpIcon ctp={member.ctp} size={14} /></button>
    </span>
    {issues.length
      ? <span className={styles.warnChip} title={issues.map((issue) => issue.detail).join('\n')} aria-label={`${member.name}: ${issues.map((issue) => issue.label).join(', ')}`} data-slot-warning={slotKey} {...handleProps}><AlertTriangle size={12} aria-hidden="true" />조건 확인</span>
      : <span className={styles.memberName} title={member.name} {...handleProps} {...(handleProps ? { 'aria-label': `${member.name} 위치 이동 · 같은 팀 슬롯과 교체` } : {})}>{member.name}</span>}
  </li>;
}

function RoundState({ content, round, teamKind, members, roleOverrides, slotIssues }: Pick<BoardProps, 'content' | 'teamKind' | 'roleOverrides'> & {
  round: number; members: Array<SheetMember | null>; slotIssues: AllianceSlotIssues;
}) {
  const memberIssues = members.flatMap((_, index) => slotIssues[makeSlotKey(content, round, teamKind, index)] ?? []);
  const readiness = evaluateTeamReadiness(content, round, teamKind, members, roleOverrides);
  const ready = readiness.ready && memberIssues.length === 0;
  const stateLabel = ready ? '조합 조건 완료' : `조합 조건 보완 필요 · ${[...readiness.reasons, ...new Set(memberIssues.map((issue) => issue.label))].join(' / ')}`;
  return <span role="img" className={styles.state} data-fix={!ready || undefined} aria-label={stateLabel} title={stateLabel}>{ready ? <Check size={13} strokeWidth={3} aria-hidden="true" /> : <AlertTriangle size={12} strokeWidth={2.6} aria-hidden="true" />}</span>;
}

function BoardRow({ day, content, teamKind, roleOverrides, teamsByKey, slotIssues = noIssues, readOnly, onToggleRole, onOpenPicker, onSwapSlots, request, exporting }: Omit<BoardProps, 'calendar' | 'onTeamKindChange' | 'actions' | 'exportDate'> & { day: AllianceBattleCalendarDay; exporting: boolean }) {
  const condition = content === 'ABX' ? day.abx : day.abl ?? day.infinite;
  const team = teamsByKey[allianceTeamKey(content, day.round, teamKind)];
  if (!condition && !team) return <li className={styles.rest} data-testid="alliance-battle-empty-combo">
    <span><strong>{day.round}</strong><span>{day.dayName}</span></span><span>전투 없음</span>
  </li>;
  const members = team ?? emptyTeam;
  const teamLabel = usageTeamLabels[teamKind];
  const highlightToday = day.isToday && !exporting;
  return <li className={styles.row} data-today={highlightToday || undefined} data-selected={request?.round === day.round || undefined}>
    <div className={styles.roundCell}><strong>{day.round}</strong><span>{day.dayName}</span>{highlightToday ? <span className={styles.todayBadge}>오늘</span> : null}</div>
    <div className={styles.condCell}><RoundCondition day={day} content={content} /></div>
    <SlotSwapTeam slotKeys={members.map((_, index) => makeSlotKey(content, day.round, teamKind, index))}><ol className={styles.team} aria-label={`${day.round}회차 ${teamLabel} 팀`}>
      {members.map((member, index) => {
        const slotKey = makeSlotKey(content, day.round, teamKind, index);
        const label = `${day.round}회차 ${teamLabel} ${index + 1}번`;
        const locked = readOnly || !team;
        return <BoardMember key={slotKey} member={member} slotKey={slotKey} label={label} readOnly={locked} issues={slotIssues[slotKey] ?? []} swappable={Boolean(onSwapSlots) && !locked && !exporting}
          role={getSlotRole(content, day.round, teamKind, index, roleOverrides, member)}
          onToggleRole={member && onToggleRole ? () => onToggleRole(slotKey) : undefined}
          onCharacter={onOpenPicker ? () => onOpenPicker({ kind: 'character', slotKey, member: member ?? { id: '', name: '빈 슬롯', portraitUrl: '/icon.svg', ctp: 'Rage' }, label, condition }) : undefined}
          onCtp={member && onOpenPicker ? () => onOpenPicker({ kind: 'ctp', slotKey, member, label }) : undefined} />;
      })}
    </ol></SlotSwapTeam>
    {request
      ? <button type="button" className={styles.requestButton} aria-pressed={request.round === day.round} aria-label={`${day.round}회차 ${teamLabel} 수정 요청`} title="수정 요청" onClick={() => request.onSelect(day.round)}><Pencil size={12} aria-hidden="true" /></button>
      : exporting ? null : <RoundState content={content} round={day.round} teamKind={teamKind} members={members} roleOverrides={roleOverrides} slotIssues={slotIssues} />}
  </li>;
}

/** 조합표: two 14-round columns of round cards (mockup layout). */
export function AllianceBattleBoard({ calendar, onTeamKindChange, actions, exportDate, ...rowProps }: BoardProps) {
  const titleId = useId();
  const { content, teamKind, request, onSwapSlots } = rowProps;
  const chunks = request ? [{ label: '', days: calendar.slice(0, 28) }] : [{ label: '1–14회', days: calendar.slice(0, 14) }, { label: '15–28회', days: calendar.slice(14, 28) }];
  const legend = <ul className={styles.legend} aria-label="표시 안내">
    <li><span className={styles.legendDot} data-role="dealer"><RoleIcon role="dealer" size={10} /></span>딜러</li>
    <li><span className={styles.legendDot} data-role="buffer"><RoleIcon role="buffer" size={10} /></span>버퍼</li>
    <li><span className={styles.legendDot} data-kind="ctp"><CtpIcon ctp="Rage" size={14} /></span>CTP</li>
    <li><span className={styles.legendCancel}><Image src={cancelEffectIconSrc.silence} alt="" width={12} height={12} unoptimized /></span>해제 효과</li>
  </ul>;
  return <section className={styles.board} aria-labelledby={titleId} data-export={exportDate ? '' : undefined}>
    {exportDate ? <AllianceBattleSheetHeader title={content} titleId={titleId} date={exportDate} teamKind={teamKind}>{legend}</AllianceBattleSheetHeader> : <header className={styles.boardHead}>
      <h2 id={titleId}>조합표</h2>
      {onTeamKindChange ? <div className={styles.segment} role="group" aria-label="조합 방식">
        {(['tagPlay', 'soloDeal'] as const).map((kind) => <button key={kind} type="button" data-testid={`alliance-battle-team-toggle-${kind}`} aria-pressed={teamKind === kind} onClick={() => onTeamKindChange(kind)}>{usageTeamLabels[kind]}</button>)}
      </div> : null}
      {actions}
      {onSwapSlots && !rowProps.readOnly && !request ? <span className={styles.swapHint}><GripHorizontal size={13} aria-hidden="true" />끌어서 자리 교체</span> : null}
      {request ? <span className={styles.hint}><Pencil size={12} aria-hidden="true" />칸을 눌러 바로 요청</span> : legend}
    </header>}
    <SlotSwapProvider onSwap={(from, to) => onSwapSlots?.(from, to)}><div className={styles.chunks} data-testid="alliance-battle-compact-table-layout" data-single={request ? '' : undefined}>
      {chunks.map((chunk) => <div key={chunk.label || 'all'} className={styles.chunk} data-testid={`alliance-battle-round-chunk-${chunk.label || 'all'}`}>
        <div className={styles.colHead} aria-hidden={!chunk.label || undefined}>
          {chunk.label ? <h3>{chunk.label}</h3> : null}
          <span>회차</span><span>조건 · 해제</span><span>팀</span>
          {exportDate ? null : <span className={styles.columnState}>{request ? '요청' : '상태'}</span>}
        </div>
        <ol className={styles.rows}>{chunk.days.map((day) => <BoardRow key={day.round} day={day} exporting={Boolean(exportDate)} {...rowProps} />)}</ol>
      </div>)}
    </div></SlotSwapProvider>
  </section>;
}
