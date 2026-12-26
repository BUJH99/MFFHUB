'use client';

import Image from '@/components/ui/MffImage';
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, ArrowRight, Check, ChevronLeft, ChevronRight, Grid2X2, GripHorizontal, Minus, MoreHorizontal, Plus, Trash2, Undo2 } from 'lucide-react';
import { cancelEffectIconSrc, cancelEffectLabels, restrictionIconSrc, restrictionLabels, type AllianceBattleCalendarDay, type AllianceBattleRestriction } from '@/lib/allianceBattle';
import { evaluateTeamReadiness, getSlotRole, makeSlotKey, usageTeamKinds, usageTeamLabels, type RoleOverrides, type ScheduleContent, type SheetMember, type TeamKind } from '@/lib/allianceBattleSheet';
import { allianceChangeItems, allianceChangeLine, linkedAllianceChangeItems, type AllianceChangeItem } from '@/lib/allianceChanges';
import { allianceTeamKey, type AllianceSlotIssues, type AllianceTeams } from '@/lib/collabAlliance';
import { allianceUsageEquipmentIcon, allianceUsageEquipmentLabel } from '@/lib/allianceUsage';
import { allianceCancelEffectOrder, allianceConditionValues, allianceRestrictionGroups, findWorkshopPlacements, workshopCalendarOffset } from '@/lib/allianceWorkshop';
import type { ContentEntity } from '@/lib/collaborationTypes';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { SearchBox } from '@/components/ui/Controls';
import { RoleIcon } from './AllianceBattleBoard';
import { WorkshopTeam, type WorkshopTeamActions } from './AllianceWorkshopTeam';
import styles from './AllianceWorkshop.module.css';

type PipState = 'done' | 'changed' | 'issue' | 'empty';
type RailFilter = 'all' | 'issue' | 'changed';
const weekdays = ['월', '화', '수', '목', '금', '토', '일'];
const pipLabels: Record<PipState, string> = { done: '완료', changed: '바뀜', issue: '확인', empty: '빈 조합' };
const kindShort: Record<TeamKind, string> = { tagPlay: '태', soloDeal: '솔' };
const dialogClasses = { dialog: styles.dialog, actions: styles.dialogActions, cancel: '', confirm: '', error: styles.error };

export type WorkshopActions = WorkshopTeamActions & {
  setCondition: (restrictions: AllianceBattleRestriction[], effects: string[]) => void;
  addTeam: () => void; deleteTeam: () => void; deleteCondition: () => void;
  revert: (items: AllianceChangeItem[]) => void;
};

type Props = {
  content: ScheduleContent; calendar: AllianceBattleCalendarDay[]; round: number; onRoundChange: (round: number) => void;
  teamKind: TeamKind; onTeamKindChange: (kind: TeamKind) => void;
  teamsByKey: AllianceTeams; roleOverrides: RoleOverrides; slotIssues: AllianceSlotIssues;
  entities: ContentEntity[]; baseline: { entities: ContentEntity[]; version: number | null } | null;
  disabled: boolean; hasCondition: boolean; hasTeam: boolean; hasTeamsInRound: boolean;
  characterCtp: (member: SheetMember) => string | undefined; ctpApplyBlocked?: string; actions: WorkshopActions;
};

function Token({ kind = 'portrait', src, label, from, to, children }: { kind?: string; src?: string; label?: string; from?: boolean; to?: boolean; children?: ReactNode }) {
  return <span className={styles.token} data-kind={kind} data-from={from || undefined} data-to={to || undefined} title={label}>
    {src ? <Image src={src} alt="" width={28} height={28} draggable={false} unoptimized /> : children}
  </span>;
}

function memberToken(member: SheetMember | null | undefined, side: 'from' | 'to' | 'lead') {
  return member ? <Token src={member.portraitUrl} label={`${member.name}${member.uniformName ? ` · ${member.uniformName}` : ''}`} from={side === 'from'} to={side === 'to'} />
    : <Token kind="empty" label="빈 슬롯" from={side === 'from'} />;
}

/** Icon-first rendering of one change: portraits, CTP, role, restriction and effect icons. */
function ChangeTokens({ item }: { item: AllianceChangeItem }) {
  const arrow = <ArrowRight size={13} strokeWidth={2.4} aria-hidden="true" />;
  if (item.kind === 'condition') {
    const before = item.restrictionsBefore ?? []; const after = item.restrictionsAfter ?? [];
    const added = (item.cancelAfter ?? []).filter((value) => !item.cancelBefore?.includes(value));
    const removed = (item.cancelBefore ?? []).filter((value) => !item.cancelAfter?.includes(value));
    const icon = (value: string, side?: 'from' | 'to') => <Token key={`${side}-${value}`} kind="icon" src={restrictionIconSrc[value]} label={restrictionLabels[value]} from={side === 'from'} />;
    const effect = (value: string, side?: 'from') => <Token key={`e-${side}-${value}`} kind="icon" src={cancelEffectIconSrc[value]} label={cancelEffectLabels[value]} from={side === 'from'} />;
    return <span className={styles.tokens}>
      {before.join() !== after.join() ? <>{before.length ? before.map((value) => icon(value, 'from')) : <span className={styles.tokenText}>제한 없음</span>}{arrow}{after.length ? after.map((value) => icon(value, 'to')) : <span className={styles.tokenText}>제한 없음</span>}</> : null}
      {before.join() !== after.join() && (added.length || removed.length) ? <span className={styles.divider} /> : null}
      {added.length ? <><Token kind="plus"><Plus size={11} strokeWidth={3.4} aria-hidden="true" /></Token>{added.map((value) => effect(value))}</> : null}
      {removed.length ? <><Token kind="minus"><Minus size={11} strokeWidth={3.4} aria-hidden="true" /></Token>{removed.map((value) => effect(value, 'from'))}</> : null}
    </span>;
  }
  const slot = item.slot ?? 0;
  if (item.kind === 'team') {
    const members = (item.toText === '삭제' ? item.before : item.after).filter(Boolean);
    return <span className={styles.tokens}><span className={styles.tokenText}>{item.toText === '팀 추가' ? '조합 추가' : item.toText === '삭제' ? '조합 삭제' : '조합 변경'}</span>{members.map((member, index) => <span key={index}>{memberToken(member, item.toText === '삭제' ? 'from' : 'lead')}</span>)}</span>;
  }
  if (item.kind === 'character') return <span className={styles.tokens}>{memberToken(item.before[slot], 'from')}{arrow}{memberToken(item.after[slot], 'to')}</span>;
  const lead = memberToken(item.after[slot] ?? item.before[slot], 'lead');
  if (item.kind === 'ctp') {
    const ctp = (member: SheetMember | null | undefined, to: boolean) => member ? <Token kind="ctp" src={allianceUsageEquipmentIcon(member.ctp)} label={item[to ? 'toText' : 'fromText']} from={!to} to={to} /> : null;
    return <span className={styles.tokens}>{lead}<span className={styles.divider} />{ctp(item.before[slot], false)}{arrow}{ctp(item.after[slot], true)}</span>;
  }
  const role = (text: string, to: boolean) => { const value = text === '딜러' ? 'dealer' : 'buffer'; return <Token kind={value} label={text} from={!to} to={to}><RoleIcon role={value} size={12} /></Token>; };
  return <span className={styles.tokens}>{lead}<span className={styles.divider} />{role(item.fromText, false)}{arrow}{role(item.toText, true)}</span>;
}

export function AllianceWorkshop({ content, calendar, round, onRoundChange, teamKind, onTeamKindChange, teamsByKey, roleOverrides, slotIssues, entities, baseline, disabled, hasCondition, hasTeam, hasTeamsInRound, characterCtp, ctpApplyBlocked, actions }: Props) {
  const titleId = useId();
  const [filter, setFilter] = useState<RailFilter>('all');
  const [query, setQuery] = useState('');
  const [picker, setPicker] = useState<number | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [deletion, setDeletion] = useState<'team' | 'condition' | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const pendingPicker = useRef<number | null>(null);
  useEffect(() => { setPicker(pendingPicker.current); pendingPicker.current = null; setMenuOpen(false); }, [round, teamKind]);
  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: Event) => { if (!(event instanceof KeyboardEvent ? event.key === 'Escape' : !menuRef.current?.contains(event.target as Node))) return; setMenuOpen(false); };
    document.addEventListener('pointerdown', close); document.addEventListener('keydown', close);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close); };
  }, [menuOpen]);

  const searching = Boolean(query.trim());
  const placements = useMemo(() => findWorkshopPlacements(content, calendar, teamsByKey, query), [content, calendar, teamsByKey, query]);
  const placedRounds = new Set(placements.map((item) => item.round));
  const changes = useMemo(() => baseline ? allianceChangeItems(baseline.entities, entities) : [], [baseline, entities]);
  const versionLabel = baseline?.version != null ? `공용 v${baseline.version}` : '공용';
  const dayOf = (value: number) => calendar.find((day) => day.round === value);
  const day = dayOf(round);
  const condition = day?.conditions[0];
  const conditionValues = allianceConditionValues(condition);
  const effects = condition?.cancelEffects ?? [];
  const teamOf = (value: number, kind: TeamKind) => teamsByKey[allianceTeamKey(content, value, kind)];
  const teamReasons = (value: number, kind: TeamKind) => { const members = teamOf(value, kind); return members ? evaluateTeamReadiness(content, value, kind, members, roleOverrides).reasons : []; };
  const hasIssue = (value: number, kind: TeamKind) => teamReasons(value, kind).length > 0 || [0, 1, 2].some((index) => slotIssues[makeSlotKey(content, value, kind, index)]?.length);
  const isChanged = (value: number, kind?: TeamKind) => changes.some((item) => item.round === value && (!kind || item.kind === 'condition' || item.teamKind === kind));
  const pipOf = (value: number, kind: TeamKind): PipState => {
    const team = teamOf(value, kind);
    return hasIssue(value, kind) ? 'issue' : isChanged(value, kind) ? 'changed' : !team || team.every((member) => !member) ? 'empty' : 'done';
  };
  const issueRounds = new Set(calendar.filter((entry) => usageTeamKinds.some((kind) => hasIssue(entry.round, kind))).map((entry) => entry.round));
  const changedRounds = new Set(changes.map((item) => item.round));
  const issueItems = Object.entries(slotIssues).filter(([key, issues]) => key.startsWith(`${content}:`) && issues.length).map(([key, issues]) => {
    const [, roundText, kind, indexText] = key.split(':');
    return { key, round: Number(roundText), kind: kind as TeamKind, index: Number(indexText), labels: issues.map((issue) => issue.label), details: issues.map((issue) => issue.detail), member: teamOf(Number(roundText), kind as TeamKind)?.[Number(indexText)] };
  }).concat(calendar.flatMap((entry) => usageTeamKinds.map((kind) => ({ key: `${allianceTeamKey(content, entry.round, kind)}:team`, round: entry.round, kind, index: -1, labels: teamReasons(entry.round, kind), details: teamReasons(entry.round, kind), member: null })))
    .filter((item) => item.labels.length)).sort((a, b) => a.round - b.round || a.kind.localeCompare(b.kind) || a.index - b.index);
  const offset = workshopCalendarOffset(calendar);
  const cells = Array.from({ length: Math.ceil((offset + calendar.length) / 7) * 7 }, (_, index) => calendar[index - offset] ?? null);
  const roundChanges = changes.filter((item) => item.round === round);
  const conditionChanges = roundChanges.filter((item) => item.kind === 'condition');
  const team = teamOf(round, teamKind);
  const goTo = (value: number, kind?: TeamKind) => { onRoundChange(value); if (kind) onTeamKindChange(kind); };
  const revert = (items: AllianceChangeItem[]) => actions.revert(items.flatMap((item) => linkedAllianceChangeItems(item, changes, entities)));
  const pickRestriction = (values: AllianceBattleRestriction[], value?: AllianceBattleRestriction) => actions.setCondition([...conditionValues.filter((item) => !values.includes(item)), ...(value ? [value] : [])], effects);
  const toggleEffect = (value: string) => actions.setCondition(conditionValues, effects.includes(value) ? effects.filter((item) => item !== value) : [...effects, value]);
  const roundIssueCount = issueItems.filter((item) => item.round === round).length;
  const currentReasons = teamReasons(round, teamKind);

  return <div className={styles.workshop} data-testid="alliance-editor-workspace" aria-label={`${content} 회차 편집 작업실`}>
    <aside className={styles.rail} aria-label="회차 목록">
      <section className={styles.panel} aria-labelledby={`${titleId}-rounds`}>
        <div className={`${styles.panelHead} ${styles.calendarHead}`}>
          <h2 id={`${titleId}-rounds`}>회차</h2>
          <div role="group" aria-label="회차 표시" className={styles.segment}>
            {([['all', '전체', 0], ['issue', '확인', issueRounds.size], ['changed', '바뀜', changedRounds.size]] as const).map(([value, label, count]) => <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}{value !== 'all' ? <span>{count}</span> : null}</button>)}
          </div>
        </div>
        <div className={styles.finder}><SearchBox value={query} label="배치된 캐릭터 검색" placeholder="캐릭터 검색 → 배치 회차" onChange={setQuery} /></div>
        <div className={styles.weekdays} aria-hidden="true">{weekdays.map((name) => <span key={name}>{name}</span>)}</div>
        <ol className={styles.calendar} aria-label="편집할 회차">
          {cells.map((cell, index) => {
            if (!cell) return <li key={`pad-${index}`} aria-hidden="true" />;
            const rest = !cell.conditions.length && usageTeamKinds.every((kind) => !teamOf(cell.round, kind));
            const dim = searching && !placedRounds.has(cell.round) ? true : filter === 'issue' ? !issueRounds.has(cell.round) : filter === 'changed' ? !changedRounds.has(cell.round) : false;
            const states = usageTeamKinds.map((kind) => [kind, pipOf(cell.round, kind)] as const);
            return <li key={cell.round}>
              <button type="button" className={styles.cell} data-rest={rest || undefined} data-today={cell.isToday || undefined} data-dim={dim || undefined} aria-current={cell.round === round}
                aria-label={`${cell.round}회차 ${cell.dayName}${rest ? ' · 휴식' : states.map(([kind, state]) => ` · ${usageTeamLabels[kind]} ${pipLabels[state]}`).join('')}${cell.isToday ? ' · 오늘' : ''}`}
                onClick={() => { onRoundChange(cell.round); }}>
                <strong>{cell.round}</strong>
                {rest ? <small>휴식</small> : <span className={styles.pips}>{states.map(([kind, state]) => <span key={kind} className={styles.pip} data-state={state}>{kindShort[kind]}</span>)}</span>}
              </button>
            </li>;
          })}
        </ol>
        <ul className={styles.legend} aria-label="표시 안내">
          {(['done', 'changed', 'issue', 'empty'] as const).map((state) => <li key={state}><i data-state={state} />{pipLabels[state]}</li>)}
          <li><i data-state="today" />오늘</li>
        </ul>
        {searching ? <div className={styles.found}>
          <p role="status">{placements.length ? <>{placedRounds.size}개 회차<span> · {placements.length}자리</span></> : '배치된 회차 없음'}</p>
          {placements.length ? <ul aria-label="배치된 자리">
            {placements.map((item) => <li key={item.key}>
              <button type="button" aria-current={item.round === round && item.kind === teamKind} onClick={() => goTo(item.round, item.kind)}
                aria-label={`${item.round}회차 ${usageTeamLabels[item.kind]} ${item.index + 1}번 ${item.member.name}로 이동`}>
                <Token src={item.member.portraitUrl} label={item.member.uniformName} />
                <span><strong>{item.round}회차 · {usageTeamLabels[item.kind]} {item.index + 1}번</strong><span>{item.member.name}</span></span>
                <Token kind="ctp" src={allianceUsageEquipmentIcon(item.member.ctp)} label={allianceUsageEquipmentLabel(item.member.ctp)} />
              </button>
            </li>)}
          </ul> : null}
        </div> : null}
      </section>

      <section className={styles.panel} aria-labelledby={`${titleId}-issues`}>
        <div className={styles.panelHead}><h2 id={`${titleId}-issues`}>확인 필요</h2><span className={styles.count} data-tone="warn">{issueItems.length}</span></div>
        {!issueItems.length ? <p className={styles.panelEmpty}>조건 불일치 없음</p> : <ul className={styles.issues}>
          {issueItems.map((item) => <li key={item.key} className={styles.issue}>
            {item.member ? <Image src={item.member.portraitUrl} alt="" width={36} height={36} draggable={false} unoptimized /> : <span className={styles.issueEmpty} data-team={item.index < 0 || undefined}>{item.index < 0 ? <AlertTriangle size={16} aria-hidden="true" /> : null}</span>}
            <span><strong>{item.round}회차 · {usageTeamLabels[item.kind]}{item.index >= 0 ? ` ${item.index + 1}번` : ''}</strong><span title={item.details.join('\n')}>{item.member?.name ? `${item.member.name} · ` : ''}{item.labels.join(' · ')}</span></span>
            <button type="button" aria-label={`${item.round}회차 ${usageTeamLabels[item.kind]}${item.index >= 0 ? ` ${item.index + 1}번` : ''} 고치기`} onClick={() => {
              const next = disabled || item.index < 0 ? null : item.index;
              if (item.round === round && item.kind === teamKind) setPicker(next);
              else { pendingPicker.current = next; goTo(item.round, item.kind); }
            }}>고치기</button>
          </li>)}
        </ul>}
      </section>

      <section className={styles.panel} aria-labelledby={`${titleId}-changes`}>
        <div className={styles.panelHead}><h2 id={`${titleId}-changes`}>바뀐 곳</h2><span className={styles.count} data-tone="accent">{changes.length}</span>{baseline ? <small>{versionLabel} 대비</small> : null}</div>
        {!baseline ? <p className={styles.panelEmpty}>첫 공용 발행 전 · 비교 기준 없음</p> : !changes.length ? <p className={styles.panelEmpty}>{versionLabel}와 같음</p> : <ol className={styles.changes}>
          {changes.map((item) => {
            const where = item.kind === 'condition' ? `공통 · ${(item.restrictionsBefore ?? []).join() !== (item.restrictionsAfter ?? []).join() ? '입장 조건' : '해제 효과'}` : `${item.teamKind ? usageTeamLabels[item.teamKind] : ''} · ${item.slot != null ? `${item.slot + 1}번` : '조합'}`;
            const line = allianceChangeLine(item);
            return <li key={item.key} className={styles.change}>
              <button type="button" className={styles.changeRound} aria-label={`${item.round}회차로 이동`} onClick={() => goTo(item.round, item.teamKind)}>{item.round}회차</button>
              <span className={styles.changeBody} aria-label={line} title={line}><small>{where}</small><ChangeTokens item={item} /></span>
              <button type="button" className={styles.iconButton} disabled={disabled} aria-label={`${line} 되돌리기`} title="되돌리기" onClick={() => revert([item])}><Undo2 size={16} aria-hidden="true" /></button>
            </li>;
          })}
        </ol>}
      </section>
    </aside>

    <section className={styles.editor} aria-labelledby={titleId}>
      <div className={styles.editorHead}>
        <div role="group" aria-label="회차 이동" className={styles.stepper}>
          <button type="button" aria-label={`${round - 1}회차로 이동`} disabled={round <= 1} onClick={() => onRoundChange(round - 1)}><ChevronLeft size={18} aria-hidden="true" /></button>
          <button type="button" aria-label={`${round + 1}회차로 이동`} disabled={round >= calendar.length} onClick={() => onRoundChange(round + 1)}><ChevronRight size={18} aria-hidden="true" /></button>
        </div>
        <h2 id={titleId}>{round}회차<span>{day?.dayName}</span></h2>
        {day?.isToday ? <span className={styles.chip} data-tone="today">오늘</span> : null}
        {roundIssueCount ? <span className={styles.chip} data-tone="warn"><AlertTriangle size={12} aria-hidden="true" />확인 {roundIssueCount}</span> : null}
        {roundChanges.length ? <span className={styles.chip} data-tone="accent">바뀜</span> : null}
        <div className={styles.menuWrap} ref={menuRef}>
          <button type="button" className={styles.menuButton} aria-label="회차 메뉴" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((value) => !value)}><MoreHorizontal size={18} aria-hidden="true" /></button>
          {menuOpen ? <div role="menu" aria-label="회차 메뉴" className={styles.menu}>
            <button type="button" role="menuitem" disabled={disabled || !roundChanges.length} onClick={() => { setMenuOpen(false); revert(roundChanges); }}><Undo2 size={15} aria-hidden="true" />이 회차 {versionLabel}로</button>
            <button type="button" role="menuitem" data-danger disabled={disabled || !hasTeam} onClick={() => { setMenuOpen(false); setDeletion('team'); }}><Trash2 size={15} aria-hidden="true" />{usageTeamLabels[teamKind]} 조합 삭제</button>
            <hr />
            <button type="button" role="menuitem" data-danger disabled={disabled || !hasCondition || hasTeamsInRound} onClick={() => { setMenuOpen(false); setDeletion('condition'); }}><Trash2 size={15} aria-hidden="true" />회차 조건 삭제</button>
            {hasTeamsInRound ? <small>태그플·솔플 조합 삭제 후 가능</small> : null}
          </div> : null}
        </div>
      </div>

      <section className={styles.section} aria-labelledby={`${titleId}-condition`}>
        <div className={styles.sectionHead}>
          <h3 id={`${titleId}-condition`}>입장 조건</h3>
          <span className={styles.summary} aria-label={`조건 ${conditionValues.map((value) => restrictionLabels[value]).join(' · ') || '제한 없음'}${effects.length ? ` · 해제 ${effects.map((value) => cancelEffectLabels[value]).join(' · ')}` : ''}`}>
            {(conditionValues.length ? conditionValues : ['No Restrictions']).map((value) => <Image key={value} src={restrictionIconSrc[value]} alt="" title={restrictionLabels[value]} width={20} height={20} unoptimized />)}
            {effects.length ? <><span className={styles.divider} /><span data-cancel>{effects.map((value) => <Image key={value} src={cancelEffectIconSrc[value]} alt="" title={cancelEffectLabels[value]} width={16} height={16} unoptimized />)}</span></> : null}
          </span>
          <span className={styles.sectionMeta}>
            {!baseline ? null : conditionChanges.length ? <><span className={styles.chip} data-tone="accent">바뀜</span><button type="button" className={styles.ghost} disabled={disabled} onClick={() => revert(conditionChanges)}><Undo2 size={13} aria-hidden="true" />되돌리기</button></> : `${versionLabel}와 같음`}
          </span>
        </div>
        <div className={styles.conditionGrid}>
          {allianceRestrictionGroups.map((group) => {
            const active = conditionValues.find((value) => group.values.includes(value));
            return <fieldset key={group.label}>
              <legend>{group.label}</legend>
              <div className={styles.options} style={{ gridTemplateColumns: `repeat(${group.values.length + 1},minmax(0,1fr))` }}>
                <button type="button" disabled={disabled} aria-pressed={!active} aria-label={`${group.label} 전체`} onClick={() => pickRestriction(group.values)}><Grid2X2 size={20} aria-hidden="true" />전체</button>
                {group.values.map((value) => <button key={value} type="button" disabled={disabled} aria-pressed={active === value} aria-label={`${group.label} ${restrictionLabels[value]}`} onClick={() => pickRestriction(group.values, value)}>
                  <Image src={restrictionIconSrc[value]} alt="" width={22} height={22} unoptimized />{restrictionLabels[value]}
                </button>)}
              </div>
            </fieldset>;
          })}
          <fieldset data-wide>
            <legend>해제 효과 · 여러 개 선택</legend>
            <div className={styles.options} data-effects>
              {allianceCancelEffectOrder.map((value) => <button key={value} type="button" disabled={disabled} aria-pressed={effects.includes(value)} aria-label={`해제 효과 ${cancelEffectLabels[value]}`} onClick={() => toggleEffect(value)}>
                <Image src={cancelEffectIconSrc[value]} alt="" width={20} height={20} unoptimized />{cancelEffectLabels[value]}
                {effects.includes(value) ? <span className={styles.check}><Check size={9} strokeWidth={4} aria-hidden="true" /></span> : null}
              </button>)}
            </div>
          </fieldset>
        </div>
      </section>

      <section className={styles.section} aria-labelledby={`${titleId}-team`}>
        <div className={styles.sectionHead}>
          <h3 id={`${titleId}-team`}>조합</h3>
          <div role="group" aria-label="편집할 조합 방식" className={styles.segment}>
            {usageTeamKinds.map((kind) => {
              const tone = hasIssue(round, kind) ? 'warn' : isChanged(round, kind) ? 'accent' : null;
              return <button key={kind} type="button" aria-pressed={teamKind === kind} aria-label={`${usageTeamLabels[kind]}${tone === 'warn' ? ' · 확인 필요' : tone ? ' · 바뀜' : ''}`} onClick={() => onTeamKindChange(kind)}>
                {usageTeamLabels[kind]}{tone ? <i className={styles.kindDot} data-tone={tone} /> : null}
              </button>;
            })}
          </div>
          {currentReasons.length ? <span className={styles.chip} data-tone="warn" title={currentReasons.join('\n')}><AlertTriangle size={12} aria-hidden="true" />{currentReasons[0]}{currentReasons.length > 1 ? ` +${currentReasons.length - 1}` : ''}</span> : null}
          {team && !disabled ? <span className={styles.swapHint}><GripHorizontal size={14} aria-hidden="true" />끌어서 자리 교체</span> : null}
          {team ? (() => {
            const roles = team.map((member, index) => member ? getSlotRole(content, round, teamKind, index, roleOverrides, member) : null);
            const label = `역할 구성 딜러 ${roles.filter((role) => role === 'dealer').length} · 버퍼 ${roles.filter((role) => role === 'buffer').length}${roles.includes(null) ? ` · 빈 슬롯 ${roles.filter((role) => !role).length}` : ''}`;
            return <span className={styles.roleStrip} aria-label={label} title={label}>{roles.map((role, index) => <span key={index} className={styles.roleDot} data-role={role ?? 'empty'}>{role ? <RoleIcon role={role} size={12} /> : null}</span>)}</span>;
          })() : null}
        </div>
        {hasTeam ? <WorkshopTeam content={content} round={round} teamKind={teamKind} members={team} condition={condition} roleOverrides={roleOverrides} slotIssues={slotIssues} disabled={disabled}
          picker={picker} onPickerChange={setPicker} characterCtp={characterCtp} ctpApplyBlocked={ctpApplyBlocked} actions={actions} />
          : <div className={styles.emptyTeam}><p>{hasCondition ? `${usageTeamLabels[teamKind]} 조합 없음` : '입장 조건 먼저 선택'}</p><button type="button" className={styles.primary} disabled={disabled || !hasCondition} onClick={actions.addTeam}><Plus size={16} aria-hidden="true" />3인 조합 추가</button></div>}
      </section>
    </section>
    {deletion ? <ConfirmDialog titleId={`${titleId}-delete`} title={deletion === 'team' ? `${round}회차 ${usageTeamLabels[teamKind]} 조합 삭제` : `${round}회차 조건 삭제`}
      description={deletion === 'team' ? '3인 조합 → 공동 초안에서 삭제' : '입장 조건·해제 효과 → 공동 초안에서 삭제'} confirmLabel="초안에서 삭제"
      onClose={() => setDeletion(null)} onConfirm={deletion === 'team' ? actions.deleteTeam : actions.deleteCondition} classNames={dialogClasses} /> : null}
  </div>;
}
