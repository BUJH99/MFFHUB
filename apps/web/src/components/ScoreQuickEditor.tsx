'use client';

import { useEffect, useRef, useState } from 'react';
import { CalendarDays, Check, Save, Trash2 } from 'lucide-react';
import { getAllianceBattleRoundForDate, getKoreanDayName } from '@/lib/allianceBattle';
import { pveWeeklyModes, type PveWeeklyContent } from '@/lib/scoreDisplay';
import { scoreConditionFor, scoreConditionsForDate } from '@/lib/scoreComparison';
import { emptyDraft, formatScore, type ScoreDraft, type ScoreEntry } from '@/lib/userScores';
import { ScoreConditionChips, ScoreTeamControls } from './ScoreTeamControls';
import { ConfirmDialog } from './ui/ConfirmDialog';
import styles from './sections/UserScoreSection.module.css';

export function scoreDraftForDate(entries: ScoreEntry[], scoreDate: string): ScoreDraft {
  const next = emptyDraft();
  for (const entry of entries) if (entry.scoreDate === scoreDate) next[entry.content] = {
    score: String(entry.score), memo: entry.memo, isPublic: entry.isPublic,
    ...(entry.teamSnapshot ? { teamSnapshot: structuredClone(entry.teamSnapshot) } : {}),
    ...(entry.legacyTeam ? { legacyTeam: structuredClone(entry.legacyTeam) } : {}),
  };
  return next;
}

export function ScoreQuickEditor({ date, today, entries, loading, error, userId, nickname, imported, onDateChange, onSave, onDelete, onRetry }: {
  date: string; today: string; entries: ScoreEntry[]; loading: boolean; error: string; userId: string | null; nickname: string;
  imported: { entries: ScoreEntry[]; revision: number } | null; onDateChange: (date: string) => void;
  onSave: (entry: ScoreEntry) => Promise<boolean>; onDelete: (content: PveWeeklyContent) => Promise<boolean>; onRetry: () => void;
}) {
  const available = scoreConditionsForDate(date);
  const [content, setContent] = useState<PveWeeklyContent>((available[0]?.content ?? 'ABX') as PveWeeklyContent);
  const [draft, setDraft] = useState(() => scoreDraftForDate(entries, date));
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [validation, setValidation] = useState('');
  const [saved, setSaved] = useState(false);
  const [editingScore, setEditingScore] = useState(false);
  const dirty = useRef(false);
  useEffect(() => { if (!dirty.current && !loading) setDraft(scoreDraftForDate(entries, date)); }, [date, entries, loading]);
  useEffect(() => {
    const values = imported?.entries.filter((entry) => entry.scoreDate === date);
    if (values?.length) {
      setDraft((current) => { const next = { ...current }; for (const entry of values) next[entry.content] = scoreDraftForDate([entry], date)[entry.content]; return next; });
      dirty.current = true; setSaved(false);
    }
  }, [imported, date]);
  const field = draft[content];
  const mode = pveWeeklyModes.find((item) => item.content === content)!;
  const condition = scoreConditionFor(date, content, field.teamSnapshot);
  const locked = loading || busy || Boolean(error);
  const update = (patch: Partial<typeof field>) => {
    dirty.current = true; setSaved(false); setValidation('');
    setDraft((current) => ({ ...current, [content]: { ...current[content], ...patch } }));
  };
  const submit = async () => {
    if (locked) return;
    const score = Number(field.score.replace(/,/g, '').trim());
    if (!field.score.trim() || !Number.isSafeInteger(score) || score < 0) { setValidation('0 이상의 정수 점수를 입력하세요.'); return; }
    setBusy(true); setValidation('');
    try {
      const complete = await onSave({ userId: userId ?? 'local-user', playerNickname: nickname, scoreDate: date, content, score,
        memo: field.memo.trim(), isPublic: Boolean(userId && field.isPublic), updatedAt: new Date().toISOString(),
        ...(field.teamSnapshot ? { teamSnapshot: field.teamSnapshot } : {}), ...(field.legacyTeam ? { legacyTeam: field.legacyTeam } : {}) });
      if (complete) { dirty.current = false; setSaved(true); }
    } finally { setBusy(false); }
  };
  return <aside className={styles.editor} aria-label="간단 점수 입력">
    <div className={styles.editorHeading}><h3><CalendarDays size={19} />{date === today ? '오늘의 기록' : '선택한 날짜의 기록'}</h3>{saved ? <span><Check size={13} />저장됨</span> : imported?.entries.some((entry) => entry.scoreDate === date) ? <span><Check size={13} />내 기록에서 가져옴</span> : null}</div>
    <label className={styles.editorDate}><input type="date" aria-label="점수 기록 날짜" value={date} disabled={busy} onChange={(event) => { if (event.target.value) onDateChange(event.target.value); }} /><span>({getKoreanDayName(date)}) · {getAllianceBattleRoundForDate(date).round}회차</span><button type="button" disabled={busy} onClick={() => onDateChange(today)}>오늘</button></label>
    <div className={styles.modeCards}>
      {pveWeeklyModes.map((item) => {
        const enabled = available.some((rule) => rule.content === item.content);
        return <button key={item.content} type="button" disabled={!enabled || busy} aria-pressed={enabled && content === item.content} onClick={() => { setContent(item.content); setValidation(''); setSaved(false); }} className={styles.modeCard} data-active={enabled && content === item.content}>
          <strong>{item.label}</strong><small data-available={enabled}>{enabled ? '진행 가능' : '미진행'}</small>{enabled ? <span>{draft[item.content].score ? `${formatScore(Number(draft[item.content].score.replace(/,/g, '')) || 0)}점` : '점수 입력'}</span> : null}
        </button>;
      })}
    </div>
    <form id="score-entry-form" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      <div className={styles.currentCondition}><ScoreConditionChips condition={condition} /></div>
      <label className={styles.scoreField}><span>{mode.label} 점수</span><div><input inputMode="numeric" type="text" value={editingScore ? field.score : field.score.replace(/,/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',')} onFocus={() => setEditingScore(true)} onBlur={() => setEditingScore(false)} onChange={(event) => update({ score: event.target.value.replace(/[^0-9,]/g, '') })} placeholder="0" aria-label={`${mode.label} 점수`} disabled={locked} autoComplete="off" /><small>점</small></div></label>
      <label className={styles.memoField}><span>메모 <small>(선택)</small></span><textarea rows={2} maxLength={1000} value={field.memo} onChange={(event) => update({ memo: event.target.value })} disabled={locked} aria-label={`${mode.label} 메모`} placeholder="조합, 빌드, 플레이 메모" /></label>
      <ScoreTeamControls key={`${date}-${content}`} date={date} content={content} snapshot={field.teamSnapshot} disabled={locked} onChange={(snapshot) => update({ teamSnapshot: snapshot, legacyTeam: undefined })} />
      <button className={styles.saveButton} type="submit" disabled={locked}><Save size={16} />{busy ? '저장하는 중…' : '저장하고 비교'}</button>
      <label className={styles.publicField} title={!userId ? '로그인 필요' : undefined}><span>랭킹에 공개</span><input type="checkbox" role="switch" checked={field.isPublic} disabled={locked || !userId} onChange={(event) => update({ isPublic: event.target.checked })} aria-label={`${mode.label} 점수 공개`} /></label>
      {entries.some((entry) => entry.content === content) ? <button type="button" className={styles.deleteButton} disabled={locked} onClick={() => setConfirmDelete(true)}><Trash2 size={12} />이 점수 삭제</button> : null}
      {validation ? <p role="alert" className={styles.error}>{validation}</p> : null}
      {error ? <p role="alert" className={styles.error}>{error}<button type="button" onClick={onRetry}>다시 불러오기</button></p> : null}
    </form>
    {confirmDelete ? <ConfirmDialog titleId="score-delete-title" title={`${date} ${mode.label} 점수를 삭제할까요?`} description="해당 모드의 저장 점수와 팀 기록이 삭제됩니다. 다른 모드의 기록은 유지됩니다." confirmLabel="삭제" classNames={{ dialog: styles.confirm, actions: styles.confirmActions, cancel: styles.secondaryButton, confirm: styles.dangerButton, error: styles.error }} onConfirm={async () => { setBusy(true); const done = await onDelete(content); setBusy(false); if (done) { dirty.current = false; update({ score: '', memo: '', isPublic: false, teamSnapshot: undefined, legacyTeam: undefined }); setConfirmDelete(false); } }} onClose={() => { if (!busy) setConfirmDelete(false); }} /> : null}
  </aside>;
}
