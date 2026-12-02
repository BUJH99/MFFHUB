'use client';

import Image from '@/components/ui/MffImage';
import { useState, type ReactNode } from 'react';
import { AlertCircle, Bolt, Check, Flame, Grid2X2, Link2, Plus, RotateCcw, Sparkles, Square, SquareCheck, Trash2, VolumeX, Zap } from 'lucide-react';
import { cancelEffectLabels, restrictionIconSrc, restrictionLabels, type AllianceBattleRestriction } from '@/lib/allianceBattle';
import { usageTeamKinds, usageTeamLabels, type ScheduleContent, type TeamKind } from '@/lib/allianceBattleSheet';
import { CardSelect } from '@/components/ui/CardSelect';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import styles from './AllianceBattleEditor.module.css';

const rounds = Array.from({ length: 28 }, (_, index) => index + 1);
const effectIcons = { silence: VolumeX, paralyze: Zap, burn: Flame, snare: Link2, shock: Bolt, fracture: Sparkles };
const groups: Array<{ label: string; values: AllianceBattleRestriction[] }> = [
  { label: '타입', values: ['Combat', 'Blast', 'Speed', 'Universal'] },
  { label: '진영', values: ['Hero', 'Villain', 'Neutral'] },
  { label: '성별', values: ['Male', 'Female', 'Other'] },
  { label: '종족', values: ['Human', 'Alien', 'Mutant', 'Inhuman'] },
];
const dialogClasses = { dialog: styles.dialog, actions: styles.dialogActions, cancel: styles.secondary, confirm: styles.primary, error: styles.error };

type Props = {
  content: ScheduleContent; today: string; round: number; onRoundChange: (round: number) => void;
  teamKind: TeamKind; onTeamKindChange: (kind: TeamKind) => void;
  restrictions: AllianceBattleRestriction[]; effects: string[];
  onRestrictionsChange: (values: AllianceBattleRestriction[]) => void; onEffectsChange: (values: string[]) => void;
  dirty: boolean; disabled: boolean; hasCondition: boolean; hasTeam: boolean; hasTeamsInRound: boolean;
  onApply: () => void; onReset: () => void; onAddTeam: () => void; onDeleteTeam: () => void; onDeleteCondition: () => void;
  roundIssueCounts: Record<number, number>; children: ReactNode;
};

export function AllianceBattleEditor({ content, today, round, onRoundChange, teamKind, onTeamKindChange, restrictions, effects, onRestrictionsChange, onEffectsChange, dirty, disabled, hasCondition, hasTeam, hasTeamsInRound, onApply, onReset, onAddTeam, onDeleteTeam, onDeleteCondition, roundIssueCounts, children }: Props) {
  const [pendingRound, setPendingRound] = useState<number | null>(null);
  const [deletion, setDeletion] = useState<'team' | 'condition' | null>(null);
  const selectRound = (next: number) => {
    if (next === round) return;
    if (dirty) setPendingRound(next); else onRoundChange(next);
  };
  const selectRestriction = (values: AllianceBattleRestriction[], selected?: AllianceBattleRestriction) => onRestrictionsChange([...restrictions.filter((value) => !values.includes(value)), ...(selected ? [selected] : [])]);
  return <section className={styles.editor} aria-label={`${content} 회차 편집 작업실`} data-testid="alliance-editor-workspace">
    <nav className={styles.roundNav} aria-label="편집할 회차">
      <h2>회차 선택</h2>
      <div className={styles.mobileRound}><CardSelect label="편집할 회차" value={String(round)} options={rounds.map((value) => ({ value: String(value), label: `${value}회차`, meta: roundIssueCounts[value] ? `확인 ${roundIssueCounts[value]}` : undefined }))} onChange={(value) => selectRound(Number(value))} variant="filter" searchable menuTitle="회차" /></div>
      <div className={styles.roundList}>{rounds.map((value) => <button type="button" key={value} data-round={value} aria-label={`${value}회차`} aria-pressed={value === round} onClick={() => selectRound(value)} onKeyDown={(event) => {
        if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === 'Home' ? 1 : event.key === 'End' ? 28 : Math.max(1, Math.min(28, value + (event.key === 'ArrowDown' ? 1 : -1)));
        selectRound(next);
        if (!dirty) event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-round="${next}"]`)?.focus();
      }}><span>{value}회차</span>{roundIssueCounts[value] ? <AlertCircle size={12} className={styles.roundWarning} aria-label={`확인할 캐릭터 ${roundIssueCounts[value]}명`} /> : null}</button>)}</div>
    </nav>
    <div className={styles.main}>
      <header className={styles.header}><div className={styles.title}><h2>{content} <span>편집</span></h2><span className={styles.roundBadge}>{round}회차</span><time>{today}</time></div><div className={styles.teamSwitch} aria-label="편집할 조합 방식">{usageTeamKinds.map((kind) => <button type="button" key={kind} aria-pressed={teamKind === kind} onClick={() => onTeamKindChange(kind)}>{usageTeamLabels[kind]}</button>)}</div></header>
      <section className={styles.conditions} aria-label="회차 조건 설정">
        <div className={styles.sectionTitle}><span>1</span><h3>회차 조건 설정</h3>{dirty ? <small>적용 전</small> : null}</div>
        <div className={styles.conditionGroups}>{groups.map((group) => <div className={styles.group} role="group" aria-label={group.label} key={group.label}><strong>{group.label}</strong><div className={styles.choices}>
          <button type="button" disabled={disabled} aria-label={`${group.label} 전체`} aria-pressed={!restrictions.some((value) => group.values.includes(value))} onClick={() => selectRestriction(group.values)}><Grid2X2 size={19} aria-hidden="true" />전체</button>
          {group.values.map((value) => <button type="button" key={value} disabled={disabled} aria-label={`${group.label} ${restrictionLabels[value]}`} aria-pressed={restrictions.includes(value)} onClick={() => selectRestriction(group.values, value)}><Image src={restrictionIconSrc[value]} alt="" width={21} height={21} unoptimized />{restrictionLabels[value]}</button>)}
        </div></div>)}</div>
        <div className={styles.effectsRow}><strong>해제 효과</strong><div className={styles.effects} role="group" aria-label="해제 효과">{Object.entries(cancelEffectLabels).map(([value, label]) => { const Icon = effectIcons[value as keyof typeof effectIcons]; return <button type="button" key={value} disabled={disabled} aria-label={`해제 효과 ${label}`} aria-pressed={effects.includes(value)} onClick={() => onEffectsChange(effects.includes(value) ? effects.filter((effect) => effect !== value) : [...effects, value])}>{effects.includes(value) ? <SquareCheck size={16} aria-hidden="true" /> : <Square size={16} aria-hidden="true" />}<Icon size={18} aria-hidden="true" />{label}</button>; })}</div>
        <div className={styles.formActions}>{dirty ? <button type="button" className={styles.secondary} disabled={disabled} onClick={onReset}><RotateCcw size={14} />되돌리기</button> : null}<button type="button" className={styles.primary} disabled={disabled || (hasCondition && !dirty)} onClick={onApply}><Check size={16} />조건 적용</button></div></div>
      </section>
      <section className={styles.teamSection} aria-label={`${round}회차 ${usageTeamLabels[teamKind]} 조합 편집`}>
        <div className={styles.sectionTitle}><span>2</span><h3>조합 편집</h3><small>{usageTeamLabels[teamKind]}</small></div>
        {hasTeam ? children : <div className={styles.emptyTeam}><p>{hasCondition ? '등록된 조합이 없습니다.' : '회차 조건을 적용한 뒤 조합을 추가할 수 있습니다.'}</p><button type="button" className={styles.primary} disabled={disabled || !hasCondition} onClick={onAddTeam}><Plus size={16} />3인 조합 추가</button></div>}
        <footer className={styles.maintenance}>{hasTeam ? <button type="button" disabled={disabled} onClick={() => setDeletion('team')}><Trash2 size={13} />이 조합 삭제</button> : null}<button type="button" disabled={disabled || !hasCondition || hasTeamsInRound} title={hasTeamsInRound ? '이 회차의 태그플·솔딜 조합을 모두 삭제하면 조건도 삭제할 수 있습니다.' : undefined} onClick={() => setDeletion('condition')}>비어 있는 회차 조건 삭제</button></footer>
      </section>
    </div>
    {pendingRound !== null ? <ConfirmDialog titleId="alliance-round-change-title" title="적용 전 변경이 있습니다" description={`조건 변경을 취소하고 ${pendingRound}회차로 이동합니다.`} confirmLabel="변경 취소 후 이동" onClose={() => setPendingRound(null)} onConfirm={() => onRoundChange(pendingRound)} classNames={dialogClasses} /> : null}
    {deletion ? <ConfirmDialog titleId="alliance-editor-delete-title" title={deletion === 'team' ? `${round}회차 ${usageTeamLabels[teamKind]} 조합 삭제` : `${round}회차 조건 삭제`} description={deletion === 'team' ? '선택한 3인 조합을 공동 초안에서 삭제합니다.' : '조합이 없는 이 회차의 입장 조건과 해제 효과를 공동 초안에서 삭제합니다.'} confirmLabel="초안에서 삭제" onClose={() => setDeletion(null)} onConfirm={deletion === 'team' ? onDeleteTeam : onDeleteCondition} classNames={dialogClasses} /> : null}
  </section>;
}
