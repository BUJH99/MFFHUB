'use client';

import Image from '@/components/ui/MffImage';
import { useEffect, useMemo, useRef, useState } from 'react';
import { koreanCharacterNames } from '@mff-data-hub/data';
import { RefreshCw, SlidersHorizontal, Users } from 'lucide-react';
import { getAccountScope, isCurrentAccountScope } from '@/lib/accountStorage';
import { ctpDefinitions, ctpGradeLabels, parseCtpName } from '@/lib/ctpInventory';
import { getCancelEffectIcons, getRestrictionIcons, type AllianceBattleCondition } from '@/lib/allianceBattle';
import { type TeamKind } from '@/lib/allianceBattleSheet';
import { createManualTeamSnapshot, loadAllianceScoreSnapshot, type ScoreTeamSnapshot } from '@/lib/scoreRecords';
import type { PveWeeklyContent } from '@/lib/scoreDisplay';
import { RecordTeamSnapshotDialog } from './RecordTeamSnapshotDialog';
import styles from './ScoreTeamControls.module.css';

export function ScoreConditionChips({ condition }: { condition?: AllianceBattleCondition }) {
  if (!condition) return <span className={styles.unavailable}>해당 날짜 미진행</span>;
  return <span className={styles.conditions}>{getRestrictionIcons(condition).map((icon) => <span key={icon.key}><Image src={icon.src} alt="" width={18} height={18} unoptimized />{icon.label}</span>)}{getCancelEffectIcons(condition).length ? <span className={styles.cancels} title={`중단: ${getCancelEffectIcons(condition).map((icon) => icon.label).join(' · ')}`}>{getCancelEffectIcons(condition).map((icon) => <Image key={icon.key} src={icon.src} alt={icon.label} width={18} height={18} unoptimized />)}</span> : null}</span>;
}

export function ScoreTeamPreview({ snapshot, compact = false, showAppearance = false, onEdit }: { snapshot?: ScoreTeamSnapshot; compact?: boolean; showAppearance?: boolean; onEdit?: () => void }) {
  if (!snapshot?.members.some(Boolean)) return <div className={styles.emptyTeam}><Users size={20} /><span>저장된 조합이 없습니다.</span></div>;
  return <div className={styles.team} data-compact={compact}>
    {snapshot.members.map((member, index) => {
      const definition = ctpDefinitions.find((item) => item.id === parseCtpName(member?.ctpId ?? '')?.ctpId);
      const label = member ? koreanCharacterNames[member.characterName] ?? member.characterName : '빈 슬롯';
      const title = member ? `${label} · ${member.appearanceName ?? '유니폼 미기록'} · ${definition?.koreanName ?? member.ctpId ?? 'CTP 미기록'} · ${ctpGradeLabels[member.ctpGrade ?? 'normal']}` : '빈 슬롯';
      const portrait = member ? <Image src={member.portraitUrl} alt={label} width={78} height={78} unoptimized /> : <Users size={22} />;
      return <div key={index} className={styles.member} title={title}>
        {onEdit ? <button className={styles.portrait} type="button" onClick={onEdit} aria-label={`${index + 1}번 ${label} 팀 상세 편집`}>{portrait}</button> : <span className={styles.portrait}>{portrait}</span>}
        <strong>{label}</strong>{member?.role ? <small className={styles.role} data-role={member.role}>{member.role === 'dealer' ? '딜러' : '버퍼'}</small> : null}
        {showAppearance && member?.appearanceName ? <small className={styles.appearance}>{member.appearanceName}</small> : null}
        <span className={styles.ctp}>{definition?.koreanName ?? member?.ctpId ?? '장비 미기록'}{member?.ctpGrade && member.ctpGrade !== 'normal' ? <small>{ctpGradeLabels[member.ctpGrade]}</small> : null}</span>
      </div>;
    })}
  </div>;
}

export function ScoreTeamControls({ date, content, snapshot, characterIds = [], disabled = false, compact = false, onChange }: {
  date: string; content: PveWeeklyContent; snapshot?: ScoreTeamSnapshot; characterIds?: string[]; disabled?: boolean; compact?: boolean;
  onChange: (snapshot: ScoreTeamSnapshot) => void;
}) {
  const displaySnapshot = useMemo(() => snapshot ?? (characterIds.some(Boolean) ? createManualTeamSnapshot(date, content, characterIds) : undefined), [snapshot, characterIds, date, content]);
  const [kind, setKind] = useState<TeamKind | 'custom'>(snapshot?.source === 'manual' ? 'custom' : snapshot?.teamKind ?? 'tagPlay');
  const [source, setSource] = useState<'published' | 'personal'>(snapshot?.source === 'personal' ? 'personal' : 'published');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const active = useRef(true);
  const savedSource = displaySnapshot?.members.some(Boolean) ? displaySnapshot.source : undefined;
  const savedKind = displaySnapshot?.teamKind;
  const savedAt = displaySnapshot?.capturedAt;
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  useEffect(() => {
    if (!savedSource) return;
    setKind(savedSource === 'manual' ? 'custom' : savedKind ?? 'tagPlay');
    setSource(savedSource === 'personal' ? 'personal' : 'published');
  }, [savedSource, savedKind, savedAt]);
  const load = async () => {
    if (kind === 'custom') { setEditing(true); return; }
    const owner = getAccountScope();
    setBusy(true); setError('');
    try {
      const value = await loadAllianceScoreSnapshot(date, content, kind, source);
      if (active.current && isCurrentAccountScope(owner)) onChange(value);
    } catch (cause) { if (active.current && isCurrentAccountScope(owner)) setError(cause instanceof Error ? cause.message : '추천 조합을 불러오지 못했습니다.'); }
    finally { if (active.current && isCurrentAccountScope(owner)) setBusy(false); }
  };
  return <div className={styles.controls} data-compact={compact}>
    <div className={styles.kind} aria-label={`${content} 조합 방식`}>
      {([{ id: 'soloDeal', label: '솔딜' }, { id: 'tagPlay', label: '태그' }, { id: 'custom', label: '커스텀' }] as const).map((item) => <button key={item.id} type="button" disabled={disabled || busy} aria-pressed={kind === item.id} onClick={() => { setKind(item.id); if (item.id === 'custom') setEditing(true); }}>{item.label}</button>)}
    </div>
    <div className={styles.actions}>
      <select aria-label={`${content} 추천 조합 출처`} value={source} onChange={(event) => setSource(event.target.value as typeof source)} disabled={disabled || busy || kind === 'custom'}><option value="published">공용 추천</option><option value="personal">나의 조합</option></select>
      <button type="button" disabled={disabled || busy} onClick={() => void load()}>{kind === 'custom' ? <SlidersHorizontal size={14} /> : <RefreshCw size={14} />}{busy ? '불러오는 중…' : kind === 'custom' ? '조합 직접 편집' : '추천 조합 불러오기'}</button>
    </div>
    <ScoreTeamPreview snapshot={displaySnapshot} compact={compact} onEdit={!disabled && !busy ? () => setEditing(true) : undefined} />
    {displaySnapshot ? <div className={styles.source}><button type="button" disabled={disabled || busy} onClick={() => setEditing(true)}>팀 상세</button></div> : null}
    {error ? <p role="alert" className={styles.error}>{error}</p> : null}
    {editing ? <RecordTeamSnapshotDialog date={date} content={content} characterIds={characterIds} snapshot={displaySnapshot} onClose={() => setEditing(false)} onSave={(value) => { onChange(value); setKind(value.source === 'manual' ? 'custom' : value.teamKind ?? 'tagPlay'); setEditing(false); }} /> : null}
  </div>;
}
