'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownToLine, ChevronLeft, ChevronRight, Crown, RefreshCw, Search, Trophy, UserRound, X } from 'lucide-react';
import { getAccountScope, isCurrentAccountScope, accountStorage } from '@/lib/accountStorage';
import { getKstDateKey } from '@/lib/allianceBattle';
import { pveWeeklyModes, type PveWeeklyContent } from '@/lib/scoreDisplay';
import { formatScore, mergeEntries, type ScoreEntry } from '@/lib/userScores';
import { buildScoreRankings, formatScoreDifference, isScoreDate, recordsToScoreEntries, scoreConditionFor, scoreConditionKey, scoreConditionOptions, scoreConditionsForDate, scoreRangeError, scoreWeekRange, shiftScoreDate, type ScoreDateRange, type ScoreModeFilter, type ScoreRanking, type ScoreRankingView } from '@/lib/scoreComparison';
import { createManualTeamSnapshot, createRecord, readStoredRecords, recordScoreStorageKey, withRecordTeamSnapshot } from '@/lib/scoreRecords';
import { deleteScoreEntry, saveScoreEntry } from '@/lib/scoreData';
import { useScoreData } from '@/lib/useScoreData';
import { useModalDialog } from '@/lib/useModalDialog';
import { ScoreQuickEditor } from '@/components/ScoreQuickEditor';
import { ScoreConditionChips, ScoreTeamPreview } from '@/components/ScoreTeamControls';
import styles from './UserScoreSection.module.css';

export { scoreDraftForDate } from '@/components/ScoreQuickEditor';

function RankingDetail({ row, onClose }: { row: ScoreRanking; onClose: () => void }) {
  const dialogRef = useModalDialog();
  return <dialog ref={dialogRef} className={styles.detailDialog} aria-labelledby="score-ranking-detail-title" onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <header><div><p>{row.rank}위 · {formatScore(row.total)}점</p><h3 id="score-ranking-detail-title">{row.playerNickname}의 비교 기록</h3></div><button type="button" onClick={onClose} aria-label="랭킹 기록 닫기"><X size={21} /></button></header>
    <div className={styles.detailBody}>{row.entries.map((entry) => <article key={`${entry.scoreDate}-${entry.content}`}>
      <div className={styles.detailLine}><strong>{entry.scoreDate} · {pveWeeklyModes.find((mode) => mode.content === entry.content)?.label}</strong><b>{formatScore(entry.score)}점</b></div>
      <ScoreConditionChips condition={scoreConditionFor(entry.scoreDate, entry.content, entry.teamSnapshot)} />
      {entry.memo ? <p className={styles.detailMemo}>{entry.memo}</p> : null}
      {entry.teamSnapshot ? <ScoreTeamPreview snapshot={entry.teamSnapshot} compact /> : <p className={styles.note}>첨부한 팀 상세가 없습니다.</p>}
      {entry.teamSnapshot?.releaseVersion ? <p className={styles.note}>저장한 공용 기준 v{entry.teamSnapshot.releaseVersion}</p> : null}
    </article>)}</div>
  </dialog>;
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

export function UserScoreSection({ compareDate, onCompareHandled }: { compareDate?: string | null; onCompareHandled?: () => void } = {}) {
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
      if (active.current && isCurrentAccountScope(owner)) { setStatus(`${cloudSaved ? '서버에는 저장됐지만 내 기록을 갱신하지 못했습니다. ' : ''}${cause instanceof Error ? cause.message : '저장에 실패했습니다.'}`); setStatusError(true); }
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
      if (active.current && isCurrentAccountScope(owner)) { setStatus(cause instanceof Error ? cause.message : '삭제에 실패했습니다.'); setStatusError(true); }
      return false;
    }
  };
  const changeDate = (next: string) => { if (isScoreDate(next)) { setDate(next); setScoreDate(next); setPage(1); } };
  const shiftPeriod = (direction: number) => {
    if (view === 'date') { changeDate(shiftScoreDate(date, direction)); return; }
    if (invalidRange) return;
    const days = Math.round((Date.parse(range.end) - Date.parse(range.start)) / 86_400_000) + 1;
    setRange({ start: shiftScoreDate(range.start, direction * days), end: shiftScoreDate(range.end, direction * days) }); setPeriod('custom'); setPage(1);
  };

  return <section className={styles.page} data-testid="user-score-section">
    <div className={styles.workspace}>
      <section className={styles.ranking} data-testid="score-ranking-board" aria-label="사용자 점수 랭킹">
        <header className={styles.heading}><span className={styles.titleIcon}><Trophy size={25} /></span><div><h2>사용자 랭킹</h2></div></header>
        <div className={styles.viewTabs} aria-label="랭킹 구분">{([{ id: 'date', label: '날짜별' }, { id: 'condition', label: '조건별' }, { id: 'sum', label: '합산' }] as const).map((tab) => <button key={tab.id} type="button" aria-pressed={view === tab.id} onClick={() => chooseView(tab.id)}>{tab.label}</button>)}</div>
        <div className={styles.periodRow}>
          <button type="button" className={styles.iconButton} aria-label="이전 기간" onClick={() => shiftPeriod(-1)}><ChevronLeft size={17} /></button>
          {view === 'date' ? <input type="date" aria-label="랭킹 날짜" value={date} onChange={(event) => changeDate(event.target.value)} /> : <div className={styles.rangeInputs}><input type="date" aria-label="랭킹 시작일" value={range.start} onChange={(event) => { setRange({ ...range, start: event.target.value }); setPeriod('custom'); setPage(1); }} /><span>–</span><input type="date" aria-label="랭킹 종료일" value={range.end} onChange={(event) => { setRange({ ...range, end: event.target.value }); setPeriod('custom'); setPage(1); }} /></div>}
          <button type="button" className={styles.iconButton} aria-label="다음 기간" onClick={() => shiftPeriod(1)}><ChevronRight size={17} /></button>
          {view === 'date' ? <button type="button" className={styles.secondaryButton} onClick={() => changeDate(today)}>오늘</button> : <div className={styles.periodTabs}>{([{ id: 'week', label: '이번 주' }, { id: '28', label: '28일' }, { id: 'custom', label: '기간 선택' }] as const).map((tab) => <button type="button" key={tab.id} aria-pressed={period === tab.id} onClick={() => choosePeriod(tab.id)}>{tab.label}</button>)}</div>}
        </div>
        <div className={styles.filterRow}>
          <div className={styles.modeTabs} aria-label="랭킹 콘텐츠 필터">{view !== 'condition' ? <button type="button" aria-pressed={content === 'all'} onClick={() => { setContent('all'); setPage(1); }}>전체</button> : null}{pveWeeklyModes.map((mode) => <button type="button" key={mode.content} aria-pressed={content === mode.content} onClick={() => { setContent(mode.content); setConditionKey(''); setPage(1); }}>{mode.content === 'Infinity Challenge' ? '인피니티' : mode.label}</button>)}</div>
          <button type="button" className={styles.importButton} disabled={Boolean(invalidRange)} onClick={() => importRecords()}><ArrowDownToLine size={19} /><span>내 기록 불러오기</span><ChevronRight size={16} /></button>
        </div>
        {view === 'condition' ? <label className={styles.conditionSelect}><span>같은 조건의 개인 최고점</span><select aria-label="랭킹 참가 조건" value={selectedConditionKey} onChange={(event) => { setConditionKey(event.target.value); setPage(1); }}>{conditionOptions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label> : null}
        <div className={styles.myComparison}><span>내 순위 <b>{mine ? `${mine.rank}위` : '—'}</b></span><span>내 점수 <b>{mine ? formatScore(mine.total) : '—'}</b></span><span>1위와 차이 <b>{mine ? formatScore(rankings[0].total - mine.total) : '—'}{mine ? '점' : ''}</b></span></div>
        <div className={styles.tableToolbar}><span>{data.loading ? '랭킹을 불러오는 중…' : data.error ? '랭킹 조회 실패' : `총 ${rankings.length.toLocaleString('ko-KR')}명의 사용자`}</span><label className={styles.search}><Search size={14} /><input aria-label="랭킹 닉네임 검색" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="닉네임 검색" /></label><button type="button" className={styles.iconButton} onClick={data.refresh} disabled={data.loading} aria-label="랭킹 새로고침"><RefreshCw size={15} /></button></div>
        {data.error ? <p role="alert" className={styles.error}>{data.error}<button type="button" onClick={data.refresh}>다시 시도</button></p> : null}
        <div className={styles.tableScroll} tabIndex={0} aria-label="점수 랭킹 표, 가로로 스크롤 가능" aria-busy={data.loading}>
          <table className={styles.table}><thead><tr><th scope="col">순위</th><th scope="col">닉네임</th>{pveWeeklyModes.map((mode) => <th scope="col" key={mode.content}>{mode.content === 'Infinity Challenge' ? '인피니티' : mode.label}{view === 'sum' ? ' 합계' : ''}</th>)}<th scope="col">{view === 'condition' ? '최고점' : '총합'}</th><th scope="col">기록일</th><th scope="col" title="상대 점수에서 내 점수를 뺀 값">점수 차이</th></tr></thead>
          <tbody>{rows.map((row) => <tr key={row.userId} data-mine={row.isMine}><td className={styles.rankNumber}>{row.rank <= 3 ? <Crown size={18} data-rank={row.rank} aria-label={`${row.rank}위`} /> : row.rank}</td><th scope="row"><button type="button" className={styles.playerButton} onClick={() => setDetail(row)}><UserRound size={23} /><span>{row.playerNickname}{row.isMine ? <small> · 나</small> : null}</span></button></th>{pveWeeklyModes.map((mode) => <td key={mode.content} data-muted={row.scores[mode.content] === 0}>{row.scores[mode.content] ? formatScore(row.scores[mode.content]) : '—'}</td>)}<td className={styles.total}>{formatScore(row.total)}</td><td className={styles.recordDate}><span>{row.lastDate.slice(5).replace('-', '.')}</span><small>{row.recordDays}일 기록</small></td><td className={styles.difference} data-sign={row.difference && row.difference > 0 ? 'positive' : row.difference && row.difference < 0 ? 'negative' : 'zero'}>{formatScoreDifference(row.difference)}</td></tr>)}</tbody></table>
        </div>
        {!rows.length && !data.loading && !data.error ? <div className={styles.empty}><Trophy size={29} /><strong>{query ? '검색한 닉네임이 없습니다.' : '아직 비교할 점수가 없습니다.'}</strong></div> : null}
        {pageCount > 1 ? <div className={styles.tableFooter}><nav className={styles.pagination} aria-label="랭킹 페이지"><button type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} aria-label="랭킹 이전 페이지"><ChevronLeft size={15} /></button><span>{currentPage} / {pageCount}</span><button type="button" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)} aria-label="랭킹 다음 페이지"><ChevronRight size={15} /></button></nav></div> : null}
        {status ? <p role={statusError ? "alert" : "status"} className={styles.status} data-error={statusError}>{status}</p> : null}
      </section>
      <ScoreQuickEditor key={scoreDate} date={scoreDate} today={today} entries={data.ownDateEntries} loading={data.editorLoading} error={data.editorError} userId={data.owner.userId} nickname={nickname} imported={editorImport} onDateChange={(value) => { setScoreDate(value); if (view === 'date') setDate(value); }} onSave={save} onDelete={remove} onRetry={data.refresh} />
    </div>
    {detail ? <RankingDetail row={detail} onClose={() => setDetail(null)} /> : null}
  </section>;
}
