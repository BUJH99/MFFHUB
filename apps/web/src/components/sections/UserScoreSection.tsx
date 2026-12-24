'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ArrowDownToLine, ChevronLeft, ChevronRight, FilePenLine, MessageSquareText, RefreshCw, Search, Trophy, X } from 'lucide-react';
import { CardSelect } from '@/components/ui/CardSelect';
import Image from '@/components/ui/MffImage';
import { getAccountScope, isCurrentAccountScope, accountStorage } from '@/lib/accountStorage';
import { getKstDateKey, getRestrictionIcons } from '@/lib/allianceBattle';
import { pveWeeklyModes, type PveWeeklyContent } from '@/lib/scoreDisplay';
import { formatScore, mergeEntries, type ScoreEntry } from '@/lib/userScores';
import { buildScoreRankings, formatScoreDifference, isScoreDate, recordsToScoreEntries, scoreConditionFor, scoreConditionKey, scoreConditionOptions, scoreConditionsForDate, scoreRangeError, scoreWeekRange, shiftScoreDate, type ScoreDateRange, type ScoreModeFilter, type ScoreRanking, type ScoreRankingView } from '@/lib/scoreComparison';
import { createManualTeamSnapshot, createRecord, readStoredRecords, recordScoreStorageKey, withRecordTeamSnapshot } from '@/lib/scoreRecords';
import { deleteScoreEntry, saveScoreEntry } from '@/lib/scoreData';
import { useScoreData } from '@/lib/useScoreData';
import { isDialogBackdropClick, useModalDialog } from '@/lib/useModalDialog';
import { ScoreQuickEditor } from '@/components/ScoreQuickEditor';
import { PageHero } from '@/components/ui/PageHero';
import styles from './UserScoreSection.module.css';

const avatarTones = ['blue', 'violet', 'green', 'orange', 'rose', 'slate'] as const;
const avatarTone = (name: string) => avatarTones[[...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % avatarTones.length];

export { scoreDraftForDate } from '@/components/ScoreQuickEditor';

const modeTone: Record<PveWeeklyContent, string> = { ABX: 'abx', ABL: 'abl', 'Infinity Challenge': 'ic' };
const modeName = (content: PveWeeklyContent) => content === 'Infinity Challenge' ? '인피니티' : pveWeeklyModes.find((mode) => mode.content === content)?.label ?? content;
const weekdayOf = (value: string) => ['일', '월', '화', '수', '목', '금', '토'][new Date(`${value}T00:00:00Z`).getUTCDay()];
const shortDate = (value: string) => `${value.slice(5).replace('-', '.')} ${weekdayOf(value)}`;
const friendlyError = (message: string) => /failed to fetch|network|load failed/i.test(message) ? '랭킹 서버 연결 실패' : message;

function RankBadge({ rank }: { rank: number }) {
  return rank <= 3 ? <span className={styles.medal} data-rank={rank} aria-label={`${rank}위`}>{rank}</span> : <span className={styles.rankNo}>{rank}위</span>;
}

function DetailHead({ row, titleId, onClose }: { row: ScoreRanking; titleId: string; onClose: () => void }) {
  return <header className={styles.detailHead}>
    <span className={styles.avatar} data-size="lg" data-tone={avatarTone(row.playerNickname)} aria-hidden="true">{row.playerNickname.trim().charAt(0).toUpperCase() || '?'}</span>
    <div><h3 id={titleId}>{row.playerNickname}{row.isMine ? <small>나</small> : null}</h3><span><RankBadge rank={row.rank} /><strong>{formatScore(row.total)}</strong></span></div>
    <button type="button" className={styles.ghostIcon} aria-label="랭킹 기록 닫기" onClick={onClose}><X size={18} /></button>
  </header>;
}

function DetailEntry({ entry, showDate, showScore, onApply }: { entry: ScoreEntry; showDate?: boolean; showScore?: boolean; onApply?: (entry: ScoreEntry) => void }) {
  const content = entry.content as PveWeeklyContent;
  const members = (entry.teamSnapshot?.members ?? []).filter((member): member is NonNullable<typeof member> => Boolean(member));
  const condition = scoreConditionFor(entry.scoreDate, content, entry.teamSnapshot);
  return <section className={styles.detailEntry}>
    <div className={styles.detailMeta}>
      <span className={styles.modeBadge} data-mode={modeTone[content]}>{modeName(content)}</span>
      {condition ? <span className={styles.condIcons}>{getRestrictionIcons(condition).map((icon) => <Image key={`${icon.kind}-${icon.key}`} src={icon.src} alt={icon.label} title={icon.label} width={22} height={22} unoptimized />)}</span> : null}
      {showDate ? <span className={styles.detailDate}>{shortDate(entry.scoreDate)}</span> : null}
      {showScore ? <strong className={styles.detailScore}>{formatScore(entry.score)}</strong>
        : entry.teamSnapshot?.releaseVersion ? <span className={styles.metaChip}>공용 v{entry.teamSnapshot.releaseVersion} 기준</span> : null}
    </div>
    {members.length ? <ul className={styles.detailTeam}>{members.map((member, index) => <li key={`${member.characterId}-${index}`}>
      <Image src={member.portraitUrl} alt="" width={56} height={56} unoptimized /><span>{member.characterName}</span>
    </li>)}</ul> : <p className={styles.detailEmpty}>팀 상세 없음</p>}
    {entry.memo ? <p className={styles.detailMemo}><MessageSquareText size={15} aria-hidden="true" />{entry.memo}</p> : null}
    {onApply && members.length ? <button className={styles.applyTeam} type="button" onClick={() => onApply(entry)}><ArrowDownToLine size={16} aria-hidden="true" />이 팀 → 내 기록에 적용</button> : null}
  </section>;
}

function RankingDetail({ row, onClose }: { row: ScoreRanking; onClose: () => void }) {
  const dialogRef = useModalDialog();
  const entries = [...row.entries].sort((a, b) => b.scoreDate.localeCompare(a.scoreDate) || a.content.localeCompare(b.content));
  return <dialog ref={dialogRef} className={styles.detailDialog} aria-labelledby="score-ranking-detail-title" onCancel={(event) => { event.preventDefault(); onClose(); }}
    onClick={(event) => { if (isDialogBackdropClick(event)) onClose(); }}>
    <DetailHead row={row} titleId="score-ranking-detail-title" onClose={onClose} />
    <div className={styles.detailBody}>{entries.map((entry) => <DetailEntry key={`${entry.scoreDate}-${entry.content}`} entry={entry} showDate showScore />)}</div>
  </dialog>;
}

function RankingTeam({ entry }: { entry?: ScoreEntry }) {
  const members = entry?.teamSnapshot?.members ?? [];
  return members.some(Boolean) ? <span className={styles.rankTeam} title={entry?.content}>{members.map((member, index) => (
    member ? <Image key={index} src={member.portraitUrl} alt={member.characterName} title={member.characterName} width={36} height={36} unoptimized /> : null
  ))}</span> : <span className={styles.rankMissing}>—</span>;
}

function RankingDayDetail({ row, mine, onClose, onApply }: { row: ScoreRanking; mine?: ScoreRanking; onClose: () => void; onApply: (entry: ScoreEntry) => void }) {
  const detail = useRef<HTMLElement>(null);
  useEffect(() => { if (window.matchMedia('(max-width: 920px)').matches) detail.current?.focus(); }, [row.userId]);
  const difference = mine ? mine.total - row.total : undefined;
  return <aside ref={detail} tabIndex={-1} className={styles.dayDetail} aria-labelledby="score-day-detail-title">
    <DetailHead row={row} titleId="score-day-detail-title" onClose={onClose} />
    {row.entries.map((entry) => <DetailEntry key={`${entry.scoreDate}-${entry.content}`} entry={entry} showScore={row.entries.length > 1} onApply={row.isMine ? undefined : onApply} />)}
    {!row.isMine ? <dl className={styles.detailComparison}><div><dt>내 점수</dt><dd>{mine ? formatScore(mine.total) : '—'}</dd></div>
      <div><dt>차이</dt><dd data-sign={difference === undefined || difference === 0 ? undefined : difference > 0 ? 'up' : 'down'}>{difference === undefined ? '—' : formatScoreDifference(difference)}</dd></div></dl> : null}
  </aside>;
}

function writeEntryToRecord(entry: ScoreEntry, remove = false) {
  const records = readStoredRecords(entry.scoreDate);
  let record = records.find((value) => value.date === entry.scoreDate) ?? createRecord(entry.scoreDate);
  record = { ...record, scores: { ...record.scores, [entry.content]: remove ? 0 : entry.score }, memos: { ...record.memos, [entry.content]: remove ? '' : entry.memo } };
  if (remove) {
    const snapshots = { ...record.teamSnapshots }; delete snapshots[entry.content];
    record = { ...record, combos: { ...record.combos, [entry.content]: ['', '', ''] }, teamSnapshots: snapshots };
  } else if (entry.teamSnapshot) record = withRecordTeamSnapshot(record, entry.content, entry.teamSnapshot);
  accountStorage.setItem(recordScoreStorageKey, JSON.stringify([...records.filter((value) => value.date !== record.date), record]));
}

export function UserScoreSection({ compareDate, onCompareHandled, onTeamApplied }: { compareDate?: string | null; onCompareHandled?: () => void; onTeamApplied?: (date: string) => void } = {}) {
  const today = getKstDateKey();
  const [view, setView] = useState<ScoreRankingView>(compareDate ? 'date' : 'sum');
  const [date, setDate] = useState(compareDate && isScoreDate(compareDate) ? compareDate : today);
  const [scoreDate, setScoreDate] = useState(date);
  const [range, setRange] = useState<ScoreDateRange>(() => scoreWeekRange(today));
  const [period, setPeriod] = useState<'week' | '28' | 'custom'>('week');
  const [content, setContent] = useState<ScoreModeFilter>('all');
  const [conditionKey, setConditionKey] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [imported, setImported] = useState<{ entries: ScoreEntry[]; revision: number } | null>(null);
  const [editorImport, setEditorImport] = useState<{ entries: ScoreEntry[]; revision: number } | null>(null);
  const [status, setStatus] = useState('');
  const [statusError, setStatusError] = useState(false);
  const [detail, setDetail] = useState<ScoreRanking | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const editorRef = useRef<HTMLDialogElement>(null);
  const openEditor = () => { const dialog = editorRef.current; if (dialog && !dialog.open) dialog.showModal(); };
  const closeEditor = () => editorRef.current?.close();
  const pickerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!pickerOpen) return;
    const close = (event: PointerEvent) => { if (!pickerRef.current?.contains(event.target as Node)) setPickerOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [pickerOpen]);
  const handledCompare = useRef(false);
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const effectiveRange = useMemo(() => view === 'date' ? { start: date, end: date } : range, [view, date, range]);
  const data = useScoreData(effectiveRange, scoreDate);
  const userId = data.owner.userId ?? 'local-user';
  const nickname = data.profile?.nickname ?? data.localNickname;
  const selectedConditionContent = content === 'all' ? 'ABX' : content;
  const combined = useMemo(() => mergeEntries(data.rankingEntries, imported?.entries ?? []), [data.rankingEntries, imported]);
  const conditionOptions = useMemo(() => scoreConditionOptions(selectedConditionContent, combined), [combined, selectedConditionContent]);
  const selectedConditionKey = conditionOptions.some((item) => item.value === conditionKey) ? conditionKey : conditionOptions[0]?.value;
  const rankings = useMemo(() => data.loading || data.error ? [] : buildScoreRankings(combined, { ...effectiveRange, view, content: view === 'condition' ? selectedConditionContent : content, conditionKey: selectedConditionKey }, userId), [combined, effectiveRange, view, content, selectedConditionContent, selectedConditionKey, userId, data.loading, data.error]);
  const mine = rankings.find((row) => row.isMine);
  const filtered = rankings.filter((row) => !query.trim() || row.playerNickname.toLowerCase().includes(query.trim().toLowerCase()));
  const pageCount = Math.max(1, Math.ceil(filtered.length / 12));
  const currentPage = Math.min(page, pageCount);
  const rows = filtered.slice((currentPage - 1) * 12, currentPage * 12);
  const dayLayout = view === 'date' || view === 'condition';
  const activeDetail = detail ? rankings.find((row) => row.userId === detail.userId) : undefined;
  const displayModes = pveWeeklyModes.filter((mode) => content === 'all' || mode.content === content);
  const invalidRange = scoreRangeError(effectiveRange);
  const chooseView = (next: ScoreRankingView) => {
    setView(next); setPage(1); setDetail(null);
    if (next === 'condition') {
      const nextContent = content === 'all' ? (scoreConditionsForDate(date)[0]?.content ?? 'ABX') as PveWeeklyContent : content;
      setContent(nextContent);
      const condition = scoreConditionFor(date, nextContent);
      setConditionKey(condition ? scoreConditionKey(condition) : '');
      setRange({ start: shiftScoreDate(date, -27), end: date }); setPeriod('28');
    }
  };
  const choosePeriod = (next: typeof period) => {
    setPeriod(next); setPage(1);
    if (next === 'week') setRange(scoreWeekRange(today));
    if (next === '28') setRange({ start: shiftScoreDate(today, -27), end: today });
  };
  const importRecords = (targetRange = effectiveRange) => {
    if (scoreRangeError(targetRange)) return;
    const values = recordsToScoreEntries(readStoredRecords(today), userId, nickname, targetRange);
    setImported((current) => ({ entries: mergeEntries(current?.entries ?? [], values), revision: (current?.revision ?? 0) + 1 }));
    setEditorImport((current) => ({ entries: values, revision: (current?.revision ?? 0) + 1 }));
    const days = new Set(values.map((entry) => entry.scoreDate)).size;
    setStatus(days ? '' : '불러올 기록 없음');
    setStatusError(false); setPage(1);
  };
  useEffect(() => {
    if (!compareDate || handledCompare.current) return;
    handledCompare.current = true;
    importRecords({ start: compareDate, end: compareDate }); onCompareHandled?.();
    // A navigation request is consumed once; background profile loads must not re-import it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compareDate]);
  const save = async (entry: ScoreEntry) => {
    const owner = getAccountScope();
    let cloudSaved = false;
    try {
      const snapshot = entry.teamSnapshot ?? createManualTeamSnapshot(entry.scoreDate, entry.content, []);
      const condition = scoreConditionFor(entry.scoreDate, entry.content, snapshot);
      const saved = { ...entry, teamSnapshot: snapshot.condition || !condition ? snapshot : { ...snapshot, condition: structuredClone(condition) as unknown as Record<string, unknown> } };
      await saveScoreEntry(saved, owner); cloudSaved = Boolean(owner.userId);
      if (!active.current || !isCurrentAccountScope(owner)) return false;
      writeEntryToRecord(saved);
      setEditorImport((current) => current ? { ...current, entries: current.entries.filter((value) => value.scoreDate !== saved.scoreDate || value.content !== saved.content) } : null);
      setImported((current) => ({ entries: mergeEntries(current?.entries ?? [], [saved]), revision: (current?.revision ?? 0) + 1 }));
      setStatus(''); setStatusError(false);
      data.refresh(); return true;
    } catch (cause) {
      if (active.current && isCurrentAccountScope(owner)) { setStatus(`${cloudSaved ? '서버에는 저장됐지만 내 기록 갱신 실패 ' : ''}${cause instanceof Error ? cause.message : '저장 실패'}`); setStatusError(true); }
      return false;
    }
  };
  const remove = async (mode: PveWeeklyContent) => {
    const owner = getAccountScope();
    try {
      await deleteScoreEntry(scoreDate, mode, owner);
      if (!active.current || !isCurrentAccountScope(owner)) return false;
      writeEntryToRecord({ userId, playerNickname: nickname, scoreDate, content: mode, score: 0, memo: '', isPublic: false, updatedAt: '' }, true);
      setEditorImport((current) => current ? { ...current, entries: current.entries.filter((value) => value.scoreDate !== scoreDate || value.content !== mode) } : null);
      setImported((current) => current ? { entries: current.entries.filter((entry) => entry.scoreDate !== scoreDate || entry.content !== mode), revision: current.revision + 1 } : null);
      data.refresh(); setStatus(''); setStatusError(false); return true;
    } catch (cause) {
      if (active.current && isCurrentAccountScope(owner)) { setStatus(cause instanceof Error ? cause.message : '삭제 실패'); setStatusError(true); }
      return false;
    }
  };
  const changeDate = (next: string) => { if (isScoreDate(next)) { setDate(next); setScoreDate(next); setPage(1); } };
  const applyTeam = (entry: ScoreEntry) => {
    if (!entry.teamSnapshot?.members.some(Boolean)) return;
    try {
      const records = readStoredRecords(today);
      const existing = records.find((record) => record.date === entry.scoreDate) ?? createRecord(entry.scoreDate);
      const updated = withRecordTeamSnapshot(existing, entry.content, entry.teamSnapshot);
      if (updated === existing) return;
      accountStorage.setItem(recordScoreStorageKey, JSON.stringify([...records.filter((record) => record.date !== entry.scoreDate), updated]));
      setStatus('팀을 내 기록에 적용 완료'); setStatusError(false);
      onTeamApplied?.(entry.scoreDate);
    } catch (cause) {
      setStatus(cause instanceof Error ? cause.message : '팀을 내 기록에 적용 실패'); setStatusError(true);
    }
  };
  const shiftPeriod = (direction: number) => {
    if (view === 'date') { changeDate(shiftScoreDate(date, direction)); return; }
    if (invalidRange) return;
    const days = Math.round((Date.parse(range.end) - Date.parse(range.start)) / 86_400_000) + 1;
    setRange({ start: shiftScoreDate(range.start, direction * days), end: shiftScoreDate(range.end, direction * days) }); setPeriod('custom'); setPage(1);
  };

  const ahead = mine && mine.rank > 1 ? [...rankings].reverse().find((row) => row.total > mine.total) : undefined;
  const rangeDays = Math.round((Date.parse(effectiveRange.end) - Date.parse(effectiveRange.start)) / 86_400_000) + 1;
  const periodLabel = view === 'date' ? shortDate(date) : `${range.start.slice(5).replace('-', '.')} – ${range.end.slice(5).replace('-', '.')}`;
  const columnStyle = { '--rank-cols': dayLayout ? '56px minmax(0, 1.2fr) 150px 120px 40px'
    : `56px minmax(0, 1.3fr) ${displayModes.map(() => 'minmax(0, .9fr)').join(' ')} minmax(0, 1.5fr) 110px` } as CSSProperties;
  return <section className={styles.page} data-testid="user-score-section">
    <div className={styles.workspace}>
      <section className={styles.ranking} data-testid="score-ranking-board" aria-label="사용자 점수 랭킹">
        <PageHero icon={<Trophy />} title="사용자 랭킹" titleId="ranking-title" metrics={[
          { label: '내 순위', value: mine ? `${mine.rank}위` : '—', unit: mine ? `/ ${rankings.length}` : undefined },
          { label: '내 점수', value: mine ? formatScore(mine.total) : '—' },
          { label: ahead ? `${ahead.rank}위까지` : '다음 순위', value: ahead && mine ? `+${formatScore(ahead.total - mine.total)}` : '—', tone: ahead ? 'accent' : undefined },
          { label: '1위와 차이', value: mine && rankings[0] ? formatScore(rankings[0].total - mine.total) : '—' },
        ]} />
        <div className={styles.rankToolbar}>
          <div className={styles.rankTools}>
            <div className={styles.segment} role="group" aria-label="기간">
              <button type="button" aria-pressed={dayLayout} onClick={() => chooseView('date')}>일간</button>
              <button type="button" aria-pressed={view === 'sum' && period !== '28'} onClick={() => { chooseView('sum'); choosePeriod('week'); }}>주간</button>
              <button type="button" aria-pressed={view === 'sum' && period === '28'} onClick={() => { chooseView('sum'); choosePeriod('28'); }}>28일</button>
            </div>
            <div className={styles.periodMove} role="group" aria-label="기간 이동" ref={pickerRef}>
              <button type="button" aria-label="이전 기간" onClick={() => shiftPeriod(-1)}><ChevronLeft size={18} aria-hidden="true" /></button>
              <button type="button" className={styles.periodLabel} aria-haspopup="dialog" aria-expanded={pickerOpen} title="기간 선택" onClick={() => setPickerOpen((value) => !value)}>{periodLabel}</button>
              <button type="button" aria-label="다음 기간" onClick={() => shiftPeriod(1)}><ChevronRight size={18} aria-hidden="true" /></button>
              {pickerOpen ? <div className={styles.periodPicker} role="dialog" aria-label="기간 선택">
                {view === 'date' ? <input type="date" aria-label="랭킹 날짜" value={date} onChange={(event) => { changeDate(event.target.value); setPickerOpen(false); }} />
                  : <><input type="date" aria-label="랭킹 시작일" value={range.start} onChange={(event) => { setRange({ ...range, start: event.target.value }); setPeriod('custom'); setPage(1); }} /><span>–</span>
                    <input type="date" aria-label="랭킹 종료일" value={range.end} onChange={(event) => { setRange({ ...range, end: event.target.value }); setPeriod('custom'); setPage(1); }} /></>}
              </div> : null}
            </div>
            {view === 'date' ? date !== today ? <button type="button" className={styles.textButton} onClick={() => changeDate(today)}>오늘</button> : null
              : period !== 'week' ? <button type="button" className={styles.textButton} onClick={() => choosePeriod('week')}>이번 주</button> : null}
            <div className={styles.segment} role="group" aria-label="콘텐츠">
              {view !== 'condition' ? <button type="button" aria-pressed={content === 'all'} onClick={() => { setContent('all'); setPage(1); }}>합계</button> : null}
              {pveWeeklyModes.map((mode) => <button type="button" key={mode.content} aria-pressed={content === mode.content} onClick={() => { setContent(mode.content); setConditionKey(''); setPage(1); }}>{mode.content === 'Infinity Challenge' ? '인피니티' : mode.label}</button>)}
            </div>
          </div>
          <div className={styles.rankTools}>
            <label className={styles.rankSearch}><Search size={16} aria-hidden="true" /><input type="search" aria-label="닉네임 검색" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="닉네임 검색" /></label>
            <button type="button" className={styles.outlineButton} aria-haspopup="dialog" onClick={openEditor}><FilePenLine size={15} aria-hidden="true" />점수 입력</button>
          </div>
        </div>
        <div className={styles.subBar}>
          <span role="status">{data.loading ? '불러오는 중' : data.error ? '랭킹 조회 실패' : `${rankings.length.toLocaleString('ko-KR')}명`}</span>
          {dayLayout ? <button type="button" role="switch" aria-checked={view === 'condition'} className={styles.switchChip} onClick={() => chooseView(view === 'condition' ? 'date' : 'condition')}><span aria-hidden="true" />같은 조건 28일</button> : null}
          <button type="button" className={styles.linkButton} disabled={Boolean(invalidRange)} onClick={() => importRecords()}><ArrowDownToLine size={15} aria-hidden="true" />내 기록 불러오기</button>
          <button type="button" className={styles.ghostIcon} onClick={data.refresh} disabled={data.loading} aria-label="랭킹 새로고침" title="새로고침"><RefreshCw size={15} aria-hidden="true" /></button>
        </div>
        {view === 'condition' ? <div className={styles.conditionSelect}><span>같은 조건의 개인 최고점</span><CardSelect variant="box" label="랭킹 참가 조건" placeholder="조건 없음" value={selectedConditionKey ?? ''} options={conditionOptions.map((item) => ({ value: item.value, label: item.label }))} onChange={(value) => { setConditionKey(value); setPage(1); }} /></div> : null}
        <div className={styles.rankingBody} data-detail={dayLayout && Boolean(activeDetail) || undefined}>
        <div className={styles.rankingRows}>
        {data.error ? <p role="alert" className={styles.error}>{friendlyError(data.error)}<button type="button" onClick={data.refresh}>다시 시도</button></p> : null}
        <section className={styles.rankList} aria-label={dayLayout ? `${content === 'all' ? '합계' : content} 일간 랭킹` : `${period === '28' ? '28일' : '주간'} 합계 랭킹`} aria-busy={data.loading} data-day={dayLayout || undefined} style={columnStyle}>
          <div className={styles.rankHead} aria-hidden="true"><span>순위</span><span>닉네임</span>
            {dayLayout ? <span>팀</span> : displayModes.map((mode) => <span key={mode.content} data-num>{mode.content === 'Infinity Challenge' ? '인피니티' : mode.label}</span>)}
            <span data-num={dayLayout || undefined}>{view === 'condition' ? '최고점' : dayLayout ? '점수' : '합계'}</span><span>{dayLayout ? '' : '기록일'}</span></div>
          <ol className={styles.rankRows}>{rows.map((row) => {
            const memo = row.entries.some((entry) => entry.memo.trim());
            return <li key={row.userId}><button type="button" className={styles.rankRow} data-mine={row.isMine || undefined} aria-pressed={dayLayout ? activeDetail?.userId === row.userId : undefined}
              aria-label={`${row.playerNickname} 기록 보기`} onClick={() => setDetail(row)}>
              <span className={styles.rankCell}>{row.rank <= 3 ? <span className={styles.medal} data-rank={row.rank} aria-label={`${row.rank}위`}>{row.rank}</span> : <span className={styles.rankNo}>{row.rank}</span>}</span>
              <span className={styles.player}><span className={styles.avatar} data-tone={avatarTone(row.playerNickname)} aria-hidden="true">{row.playerNickname.trim().charAt(0).toUpperCase() || '?'}</span><strong>{row.playerNickname}</strong>{row.isMine ? <small>나</small> : null}</span>
              {dayLayout ? <RankingTeam entry={row.entries.find((entry) => entry.teamSnapshot?.members.some(Boolean))} />
                : displayModes.map((mode) => <span key={mode.content} className={styles.modeScore} data-muted={row.scores[mode.content] === 0 || undefined}>{row.scores[mode.content] ? formatScore(row.scores[mode.content]) : '—'}</span>)}
              {dayLayout ? <strong className={styles.dayScore}>{formatScore(row.total)}</strong>
                : <span className={styles.totalCell}><strong>{formatScore(row.total)}</strong><span className={styles.rankBar} aria-hidden="true"><span style={{ width: `${row.total / Math.max(1, rankings[0]?.total ?? 1) * 100}%` }} /></span></span>}
              {dayLayout ? <span className={styles.memoMark} title={memo ? '메모 있음' : undefined} aria-label={memo ? '메모 있음' : undefined}>{memo ? <MessageSquareText size={16} aria-hidden="true" /> : null}</span>
                : rangeDays <= 7 ? <span className={styles.dayDots} aria-label={`${row.recordDays}일 기록`} title={`${row.recordDays}일 기록`}>{Array.from({ length: rangeDays }, (_, index) => <i key={index} data-on={index < row.recordDays || undefined} />)}</span>
                : <span className={styles.dayCount}>{row.recordDays}일</span>}
            </button></li>;
          })}</ol>
          {data.loading && !rows.length ? <div className={styles.loadingRows} aria-hidden="true">{Array.from({ length: 5 }, (_, index) => <span key={index} />)}</div> : null}
          {!rows.length && !data.loading && !data.error ? <div className={styles.empty}><Trophy size={29} /><strong>{query ? '검색 결과 없음' : '비교할 점수 없음'}</strong></div> : null}
        </section>
        {pageCount > 1 ? <div className={styles.tableFooter}><nav className={styles.pagination} aria-label="랭킹 페이지"><button type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} aria-label="랭킹 이전 페이지"><ChevronLeft size={15} /></button><span>{currentPage} / {pageCount}</span><button type="button" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)} aria-label="랭킹 다음 페이지"><ChevronRight size={15} /></button></nav></div> : null}
        </div>
        {dayLayout && activeDetail ? <RankingDayDetail row={activeDetail} mine={mine} onClose={() => setDetail(null)} onApply={applyTeam} /> : null}
        </div>
        {status ? <p role={statusError ? "alert" : "status"} className={styles.status} data-error={statusError}>{status}</p> : null}
      </section>
      <dialog ref={editorRef} className={styles.editorDialog} aria-labelledby="score-editor-title" onClick={(event) => { if (isDialogBackdropClick(event)) closeEditor(); }}>
        <header><h3 id="score-editor-title"><FilePenLine size={18} aria-hidden="true" />점수 입력</h3><button type="button" className={styles.ghostIcon} aria-label="점수 입력 닫기" onClick={closeEditor}><X size={18} /></button></header>
        <ScoreQuickEditor key={scoreDate} date={scoreDate} today={today} entries={data.ownDateEntries} loading={data.editorLoading} error={data.editorError} userId={data.owner.userId} nickname={nickname} imported={editorImport} onDateChange={(value) => { setScoreDate(value); if (view === 'date') setDate(value); }}
          onSave={async (entry) => { const ok = await save(entry); if (ok) closeEditor(); return ok; }} onDelete={remove} onRetry={data.refresh} />
      </dialog>
    </div>
    {!dayLayout && activeDetail ? <RankingDetail row={activeDetail} onClose={() => setDetail(null)} /> : null}
  </section>;
}
