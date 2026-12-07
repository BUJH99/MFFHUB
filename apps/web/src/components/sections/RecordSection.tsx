'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { koreanCharacterNames } from '@mff-data-hub/data';
import { ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, ClipboardList, Globe, Save, Search, Trash2, Trophy, X } from 'lucide-react';
import Image from '@/components/ui/MffImage';
import { accountStorage, getAccountScope, isCurrentAccountScope, subscribeAccountData } from '@/lib/accountStorage';
import { readAppProfile } from '@/lib/auth';
import { readAccountProfile } from '@/lib/accountProfile';
import { getAllianceBattleRoundForDate, getKstDateKey, getRestrictionIcons } from '@/lib/allianceBattle';
import { pveWeeklyModes, type PveWeeklyContent } from '@/lib/scoreDisplay';
import { buildScoreRankings, isScoreDate, recordsToScoreEntries, scoreConditionFor, scoreConditionsForDate, type ScoreModeFilter } from '@/lib/scoreComparison';
import { createManualTeamSnapshot, createRecord, formatScore, getCharacterLabel, readStoredRecords, recordScoreStorageKey, withRecordTeamSnapshot, type ScoreRecord, type ScoreTeamSnapshot } from '@/lib/scoreRecords';
import { fetchScoreEntries, saveScoreEntry } from '@/lib/scoreData';
import type { ScoreEntry } from '@/lib/userScores';
import { ScoreTeamSlots } from '@/components/ScoreTeamControls';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { PageHero } from '@/components/ui/PageHero';
import styles from './RecordSection.module.css';

type Mode = (typeof pveWeeklyModes)[number];
const weekDays = ['월', '화', '수', '목', '금', '토', '일'];
const modeTone: Record<PveWeeklyContent, string> = { ABX: 'abx', ABL: 'abl', 'Infinity Challenge': 'ic' };
const modeName = (mode: Mode) => mode.content === 'Infinity Challenge' ? '인피니티' : mode.label;
const shiftDate = (date: string, days: number) => { const value = new Date(`${date}T00:00:00Z`); value.setUTCDate(value.getUTCDate() + days); return value.toISOString().slice(0, 10); };
const weekStartOf = (date: string) => shiftDate(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));
const shortDate = (date: string) => `${date.slice(5, 7)}.${date.slice(8, 10)}`;
const dayName = (date: string) => weekDays[(new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7];
const isOpen = (date: string, content: PveWeeklyContent) => scoreConditionsForDate(date).some((condition) => condition.content === content);
const nextOpenDate = (date: string, content: PveWeeklyContent) => {
  for (let offset = 1; offset <= 14; offset += 1) { const next = shiftDate(date, offset); if (isOpen(next, content)) return next; }
  return null;
};
const modeSum = (record: ScoreRecord | undefined, modes: readonly Mode[]) => record ? modes.reduce((sum, mode) => sum + (isOpen(record.date, mode.content) ? record.scores[mode.content] : 0), 0) : 0;
const teamOf = (record: ScoreRecord, content: PveWeeklyContent): ScoreTeamSnapshot | undefined =>
  record.teamSnapshots?.[content] ?? (record.combos[content].some(Boolean) ? createManualTeamSnapshot(record.date, content, record.combos[content]) : undefined);
const memberName = (name: string) => koreanCharacterNames[name] ?? name;

function ConditionIcons({ date, content, snapshot, size }: { date: string; content: PveWeeklyContent; snapshot?: ScoreTeamSnapshot; size: number }) {
  const condition = scoreConditionFor(date, content, snapshot);
  return <span className={styles.condIcons}>{condition ? getRestrictionIcons(condition).map((icon) =>
    <Image key={`${icon.kind}-${icon.key}`} src={icon.src} alt={icon.label} title={icon.label} width={size} height={size} unoptimized />) : null}</span>;
}

function TeamStack({ snapshot }: { snapshot?: ScoreTeamSnapshot }) {
  const members = snapshot?.members.filter((member): member is NonNullable<typeof member> => Boolean(member)) ?? [];
  if (!members.length) return null;
  return <span className={styles.stack}>{members.map((member, index) =>
    <Image key={index} src={member.portraitUrl} alt={memberName(member.characterName)} title={memberName(member.characterName)} width={26} height={26} unoptimized />)}</span>;
}

type Ranks = { week: { rank: number; total: number } | null; days: Record<string, number | null> } | null;

function WeekTable({ weekStart, records, modes, focusDate, today, ranks, onSelect }: {
  weekStart: string; records: ScoreRecord[]; modes: readonly Mode[]; focusDate: string; today: string; ranks: Ranks; onSelect: (date: string) => void;
}) {
  const days = weekDays.map((_, index) => shiftDate(weekStart, index));
  const byDate = new Map(records.map((record) => [record.date, record]));
  const columns = { '--week-cols': `112px ${modes.map((mode) => mode.content === 'Infinity Challenge' ? 'minmax(0, .7fr)' : 'minmax(0, 1.25fr)').join(' ')} 120px 76px`, '--week-modes': modes.length } as CSSProperties;
  const weekTotal = days.reduce((sum, date) => sum + modeSum(byDate.get(date), modes), 0);
  return <section className={styles.week} aria-label="주간 기록" data-testid="record-week-table" style={columns}>
    <div className={styles.weekHead} aria-hidden="true"><span>날짜</span>{modes.map((mode) => <span key={mode.content}>{modeName(mode)}</span>)}<span>합계</span><span>순위</span></div>
    <ol className={styles.weekRows}>{days.map((date) => {
      const record = byDate.get(date);
      const total = modeSum(record, modes);
      const rank = ranks?.days[date];
      return <li key={date}><button type="button" className={styles.weekRow} aria-pressed={date === focusDate} aria-current={date === today ? 'date' : undefined}
        data-future={date > today || undefined} aria-label={`${shortDate(date)} ${dayName(date)} 기록 열기`} onClick={() => onSelect(date)}>
        <span className={styles.weekDate}><strong>{shortDate(date)}</strong><span>{dayName(date)}</span><small>R{getAllianceBattleRoundForDate(date).round}</small></span>
        {modes.map((mode) => {
          if (!isOpen(date, mode.content)) return <span key={mode.content} className={styles.weekCell}><i className={styles.dot}>·</i></span>;
          const score = record?.scores[mode.content] ?? 0;
          const snapshot = record ? teamOf(record, mode.content) : undefined;
          return <span key={mode.content} className={styles.weekCell}>
            <ConditionIcons date={date} content={mode.content} snapshot={snapshot} size={20} />
            {score ? <><strong>{formatScore(score)}</strong><TeamStack snapshot={snapshot} /></> : date <= today ? <span className={styles.pending} data-today={date === today || undefined}>입력 전</span> : null}
          </span>;
        })}
        <strong className={styles.weekTotal}>{total ? formatScore(total) : date > today ? '' : '·'}</strong>
        <span className={styles.weekRank}>{rank ? `${rank}위` : ''}</span>
      </button></li>;
    })}</ol>
    <div className={styles.weekFoot}>
      <strong>주간 합계</strong>
      {modes.map((mode) => { const sum = days.reduce((value, date) => value + modeSum(byDate.get(date), [mode]), 0); return sum ? <strong key={mode.content}>{formatScore(sum)}</strong> : <i key={mode.content} className={styles.dot}>·</i>; })}
      <strong className={styles.weekTotal} data-accent>{formatScore(weekTotal)}</strong>
      <span className={styles.weekRank} data-accent>{ranks?.week ? `${ranks.week.rank}위` : '—'}</span>
    </div>
  </section>;
}

export function RecordSection({ onCompare, initialDate }: { onCompare?: (date?: string) => void; initialDate?: string } = {}) {
  const today = getKstDateKey();
  const [records, setRecords] = useState<ScoreRecord[]>(() => [createRecord(today)]);
  const [loaded, setLoaded] = useState(false);
  const lastPersisted = useRef<string | null>(null);
  const dateInput = useRef<HTMLInputElement>(null);
  const [saveError, setSaveError] = useState(false);
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [modeFilter, setModeFilter] = useState<ScoreModeFilter>('all');
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [focusDate, setFocusDate] = useState(initialDate && isScoreDate(initialDate) ? initialDate : today);
  const [savedNotice, setSavedNotice] = useState('');
  const [owner] = useState(getAccountScope);
  const [publishedDay, setPublishedDay] = useState<{ date: string; entries: ScoreEntry[]; error?: string }>();
  const [publicWeek, setPublicWeek] = useState<{ start: string; entries: ScoreEntry[]; error?: boolean }>();
  const [visibility, setVisibility] = useState<Record<string, Partial<Record<PveWeeklyContent, boolean>>>>({});
  const [publishing, setPublishing] = useState(false);
  const weekStart = weekStartOf(focusDate);
  const weekEnd = shiftDate(weekStart, 6);
  const focusDay = (date: string) => { setFocusDate(date); setSavedNotice(''); };
  const modes = modeFilter === 'all' ? pveWeeklyModes : pveWeeklyModes.filter((mode) => mode.content === modeFilter);

  useEffect(() => {
    const hydrate = () => { const restored = readStoredRecords(today); lastPersisted.current = JSON.stringify(restored); setRecords(restored); setLoaded(true); };
    hydrate(); return subscribeAccountData([recordScoreStorageKey], hydrate);
  }, [today]);
  useEffect(() => {
    if (!owner.userId) return;
    const request = new AbortController();
    void fetchScoreEntries({ start: focusDate, end: focusDate }, 'own', owner, request.signal).then((entries) => {
      if (!request.signal.aborted) setPublishedDay({ date: focusDate, entries });
    }).catch(() => {
      if (!request.signal.aborted) setPublishedDay({ date: focusDate, entries: [], error: '랭킹 공개 상태 불러오기 실패' });
    });
    return () => request.abort();
  }, [focusDate, owner]);
  useEffect(() => {
    const request = new AbortController();
    void fetchScoreEntries({ start: weekStart, end: weekEnd }, 'public', owner, request.signal).then((entries) => {
      if (!request.signal.aborted) setPublicWeek({ start: weekStart, entries });
    }).catch(() => {
      if (!request.signal.aborted) setPublicWeek({ start: weekStart, entries: [], error: true });
    });
    return () => request.abort();
  }, [weekStart, weekEnd, owner]);
  useEffect(() => {
    if (!loaded) return;
    const raw = JSON.stringify(records);
    if (raw === lastPersisted.current) return;
    try { accountStorage.setItem(recordScoreStorageKey, raw); lastPersisted.current = raw; setSaveError(false); }
    catch { setSaveError(true); }
  }, [records, loaded]);

  const focusRecord = useMemo(() => records.find((record) => record.date === focusDate) ?? createRecord(focusDate), [records, focusDate]);
  const ranks = useMemo<Ranks>(() => {
    if (publicWeek?.start !== weekStart || publicWeek.error) return null;
    const myId = owner.userId ?? 'local-record';
    const entries = [...recordsToScoreEntries(records, myId, '나', { start: weekStart, end: weekEnd }), ...publicWeek.entries.filter((entry) => entry.userId !== myId)];
    const rankOf = (start: string, end: string) => {
      const rows = buildScoreRankings(entries, { start, end, view: 'sum', content: modeFilter }, myId);
      const mine = rows.find((row) => row.isMine);
      return mine ? { rank: mine.rank, total: rows.length } : null;
    };
    return { week: rankOf(weekStart, weekEnd), days: Object.fromEntries(weekDays.map((_, index) => { const date = shiftDate(weekStart, index); return [date, rankOf(date, date)?.rank ?? null]; })) };
  }, [publicWeek, weekStart, weekEnd, records, owner.userId, modeFilter]);
  const stats = useMemo(() => {
    const best = records.flatMap((record) => pveWeeklyModes.map((mode) => ({ mode, score: record.scores[mode.content] }))).sort((a, b) => b.score - a.score)[0];
    return {
      days: records.filter((record) => pveWeeklyModes.some((mode) => record.scores[mode.content] > 0)).length,
      week: records.filter((record) => record.date >= weekStart && record.date <= weekEnd).reduce((sum, record) => sum + modeSum(record, pveWeeklyModes), 0),
      best,
    };
  }, [records, weekStart, weekEnd]);
  const search = query.trim().toLowerCase();
  const matches = useMemo(() => !search ? [] : [...records].sort((a, b) => b.date.localeCompare(a.date)).flatMap((record) => modes.flatMap((mode) => {
    const snapshot = teamOf(record, mode.content);
    const names = snapshot?.members.map((member) => member?.characterName ?? '') ?? record.combos[mode.content].map(getCharacterLabel);
    return record.scores[mode.content] > 0 && names.some((name) => `${name} ${koreanCharacterNames[name] ?? ''}`.toLowerCase().includes(search)) ? [{ record, mode, snapshot }] : [];
  })).slice(0, 12), [records, modes, search]);

  const updateRecord = (date: string, update: (record: ScoreRecord) => ScoreRecord) => {
    setSavedNotice('');
    setRecords((current) => current.some((record) => record.date === date)
      ? current.map((record) => record.date === date ? update(record) : record)
      : [...current, update(createRecord(date))]);
  };
  const saveNow = () => {
    try { const raw = JSON.stringify(records); accountStorage.setItem(recordScoreStorageKey, raw); lastPersisted.current = raw; setSaveError(false); return true; }
    catch { setSaveError(true); return false; }
  };
  const compare = (date?: string) => { if (saveNow()) onCompare?.(date); };
  const saveDay = async () => {
    if (publishing || !saveNow()) return;
    setSavedNotice('저장됨');
    const record = records.find((item) => item.date === focusDate);
    if (!owner.userId || !record || publishedDay?.date !== focusDate || publishedDay.error) return;
    const userId = owner.userId;
    const previous = new Map(publishedDay.entries.map((entry) => [entry.content, entry]));
    const dateVisibility = visibility[focusDate] ?? {};
    const changes = scoreConditionsForDate(focusDate).flatMap<Omit<ScoreEntry, 'updatedAt'>>(({ content: mode }) => {
      const content = mode as PveWeeklyContent;
      const current = previous.get(content);
      const isPublic = dateVisibility[content] ?? current?.isPublic ?? false;
      if (!isPublic) return current?.isPublic ? [{ ...current, isPublic: false }] : [];
      if (!record.scores[content]) return [];
      const memo = record.memos?.[content] ?? '';
      const snapshot = record.teamSnapshots?.[content] ?? (record.combos[content].some(Boolean)
        ? createManualTeamSnapshot(focusDate, content, record.combos[content], current?.teamSnapshot?.capturedAt) : undefined);
      if (current?.isPublic && current.score === record.scores[content] && current.memo === memo &&
        JSON.stringify(current.teamSnapshot) === JSON.stringify(snapshot)) return [];
      return [{ userId, playerNickname: current?.playerNickname ?? '', scoreDate: focusDate, content, isPublic, score: record.scores[content], memo, teamSnapshot: snapshot }];
    });
    if (!changes.length) return;
    setPublishing(true);
    try {
      const profile = changes.some((entry) => !entry.playerNickname) ? await readAppProfile(userId) : null;
      const completed = await Promise.allSettled(changes.map((entry) => saveScoreEntry({ ...entry,
        playerNickname: entry.playerNickname || profile?.nickname || readAccountProfile().agentName,
        updatedAt: new Date().toISOString(),
      }, owner)));
      if (!isCurrentAccountScope(owner)) return;
      const saved = completed.flatMap((result) => result.status === 'fulfilled' ? [result.value] : []);
      setPublishedDay((day) => day?.date === focusDate ? { ...day, entries: [...day.entries.filter((entry) => !saved.some((item) => item.content === entry.content)), ...saved] } : day);
      setPublicWeek((week) => week && week.start === weekStart ? { ...week, entries: [...week.entries.filter((entry) => !(entry.userId === userId && entry.scoreDate === focusDate)), ...saved.filter((entry) => entry.isPublic)] } : week);
      setSavedNotice(saved.length === changes.length ? '저장 · 랭킹 반영 완료' : '저장됨 · 랭킹 반영 실패');
    } catch {
      if (isCurrentAccountScope(owner)) setSavedNotice('저장됨 · 랭킹 반영 실패');
    } finally { if (isCurrentAccountScope(owner)) setPublishing(false); }
  };
  const deleteDay = () => {
    setRecords((current) => { const next = current.filter((record) => record.date !== confirmation); return next.length ? next : [createRecord(today)]; });
  };

  const record = focusRecord;
  const openModes = modes.filter((mode) => isOpen(focusDate, mode.content));
  const closedModes = modes.filter((mode) => !isOpen(focusDate, mode.content));
  const legacy = closedModes.filter((mode) => record.scores[mode.content] > 0);
  const status = saveError ? '저장 실패' : savedNotice;
  const publicReady = Boolean(owner.userId) && publishedDay?.date === focusDate && !publishedDay.error;
  const publicTitle = !owner.userId ? '로그인 필요' : publishedDay?.date === focusDate && publishedDay.error ? publishedDay.error : '랭킹 공개';
  const saveLabel = publishing ? '저장 중' : '저장';

  return <section className={styles.page} data-testid="my-record-score-log">
    <PageHero icon={<ClipboardList />} title="내 기록" titleId="record-title" primary={1}
      metrics={[
        { label: '기록일', value: stats.days, unit: '일' },
        { label: '이번 주', value: formatScore(stats.week) },
        { label: '주간 순위', value: ranks?.week ? `${ranks.week.rank}위` : '—', unit: ranks?.week ? `/ ${ranks.week.total}` : undefined },
        { label: '최고 점수', value: stats.best?.score ? formatScore(stats.best.score) : '—', unit: stats.best?.score ? modeName(stats.best.mode) : undefined },
      ]}
      actions={onCompare ? <button type="button" className={styles.heroAction} aria-label="사용자 랭킹" title="사용자 랭킹" disabled={!loaded || saveError} onClick={() => compare(focusDate)}><Trophy size={18} aria-hidden="true" /></button> : null} />

    <nav className={styles.dayStrip} aria-label="날짜 선택">{weekDays.map((day, index) => {
      const date = shiftDate(weekStart, index);
      const has = records.some((item) => item.date === date && pveWeeklyModes.some((mode) => item.scores[mode.content] > 0));
      return <button key={day} type="button" aria-pressed={focusDate === date} aria-current={date === today ? 'date' : undefined} data-future={date > today || undefined}
        aria-label={`${shortDate(date)} ${day}`} onClick={() => focusDay(date)}>
        <span>{day}</span><strong>{Number(date.slice(8))}</strong><i data-on={has || undefined} />
      </button>;
    })}</nav>

    <div className={styles.toolbar}>
      <div className={styles.toolGroup}>
        <div className={styles.weekMove} role="group" aria-label="주 이동">
          <button type="button" aria-label="이전 주" onClick={() => focusDay(shiftDate(focusDate, -7))}><ChevronLeft size={18} aria-hidden="true" /></button>
          <button type="button" className={styles.weekRange} title="날짜 이동" onClick={() => { try { dateInput.current?.showPicker(); } catch { dateInput.current?.focus(); } }}>{shortDate(weekStart)} – {shortDate(weekEnd)}</button>
          <input ref={dateInput} className={styles.dateInput} type="date" aria-label="날짜 이동" value={focusDate} onChange={(event) => { if (isScoreDate(event.target.value)) focusDay(event.target.value); }} />
          <button type="button" aria-label="다음 주" onClick={() => focusDay(shiftDate(focusDate, 7))}><ChevronRight size={18} aria-hidden="true" /></button>
        </div>
        {weekStart !== weekStartOf(today) ? <button type="button" className={styles.textButton} onClick={() => focusDay(today)}>이번 주</button> : null}
        <div className={styles.segment} role="group" aria-label="모드 필터">
          <button type="button" aria-pressed={modeFilter === 'all'} onClick={() => setModeFilter('all')}>전체</button>
          {pveWeeklyModes.map((mode) => <button type="button" key={mode.content} aria-pressed={modeFilter === mode.content} onClick={() => setModeFilter(mode.content)}>{modeName(mode)}</button>)}
        </div>
      </div>
      <div className={styles.toolGroup}>
        {searchOpen ? <label className={styles.search}><Search size={16} aria-hidden="true" />
          <input type="search" autoFocus value={query} placeholder="캐릭터 검색" aria-label="캐릭터 검색" onChange={(event) => setQuery(event.target.value)} />
          <button type="button" aria-label="검색 닫기" onClick={() => { setQuery(''); setSearchOpen(false); }}><X size={15} aria-hidden="true" /></button>
        </label> : <button type="button" className={styles.iconButton} aria-label="캐릭터 검색" title="캐릭터 검색" onClick={() => setSearchOpen(true)}><Search size={17} aria-hidden="true" /></button>}
        {onCompare ? <button type="button" className={styles.outlineButton} disabled={!loaded || saveError} onClick={() => compare(focusDate)}>랭킹 비교<ArrowUpRight size={15} aria-hidden="true" /></button> : null}
      </div>
    </div>

    {search ? <section className={styles.results} aria-label="검색 결과">
      {matches.length ? <ul>{matches.map(({ record: item, mode, snapshot }) => <li key={`${item.date}:${mode.content}`}>
        <button type="button" onClick={() => { focusDay(item.date); setQuery(''); setSearchOpen(false); }}>
          <span className={styles.weekDate}><strong>{shortDate(item.date)}</strong><span>{dayName(item.date)}</span></span>
          <span className={styles.modeBadge} data-mode={modeTone[mode.content]}>{modeName(mode)}</span>
          <TeamStack snapshot={snapshot} />
          <strong>{formatScore(item.scores[mode.content])}</strong>
        </button>
      </li>)}</ul> : <p>검색 결과 없음</p>}
    </section> : null}

    <section className={styles.editor} aria-labelledby="record-day-title">
      <header className={styles.editorHead}>
        <span className={styles.editorIcon} aria-hidden="true"><CalendarDays size={18} /></span>
        <h2 id="record-day-title">{shortDate(focusDate)} {dayName(focusDate)}</h2>
        <span className={styles.chip}>{getAllianceBattleRoundForDate(focusDate).round}회차</span>
        {focusDate === today ? <span className={styles.chip} data-accent>오늘</span> : null}
        <span className={styles.publicNote} role="status" data-error={saveError || undefined}>{status || <><Globe size={14} aria-hidden="true" />공개 기록 → 랭킹 자동 반영</>}</span>
        {records.some((item) => item.date === focusDate) ? <button type="button" className={styles.iconButton} data-subtle aria-label={`${focusDate} 기록 삭제`} title="기록 삭제" onClick={() => setConfirmation(focusDate)}><Trash2 size={16} aria-hidden="true" /></button> : null}
        <button type="button" className={styles.saveButton} disabled={!loaded || publishing} onClick={() => void saveDay()}><Save size={17} aria-hidden="true" />{saveLabel}</button>
      </header>
      {openModes.map((mode) => {
        const content = mode.content;
        const name = modeName(mode);
        const published = publishedDay?.date === focusDate && publishedDay.entries.some((entry) => entry.content === content && entry.isPublic);
        const checked = visibility[focusDate]?.[content] ?? published;
        const lockSwitch = !publicReady || publishing || (!record.scores[content] && !published);
        return <div key={content} role="group" aria-label={`${name} 기록`} className={styles.modeRow} data-testid={`record-mode-${focusDate}-${content}`}>
          <span className={styles.modeBadge} data-mode={modeTone[content]}>{name}</span>
          <ConditionIcons date={focusDate} content={content} snapshot={record.teamSnapshots?.[content]} size={26} />
          <label className={styles.scoreField}>
            <input inputMode="numeric" type="text" aria-label={`${name} 점수`} placeholder="점수" disabled={!loaded} value={record.scores[content] ? formatScore(record.scores[content]) : ''}
              onChange={(event) => { const value = Number(event.target.value.replace(/[^0-9]/g, '')); if (Number.isSafeInteger(value)) updateRecord(focusDate, (old) => ({ ...old, scores: { ...old.scores, [content]: value } })); }} />
            <span>점</span>
          </label>
          <div className={styles.team} data-testid={`record-combo-icons-${focusDate}-${content}`}>
            <ScoreTeamSlots date={focusDate} content={content} snapshot={record.teamSnapshots?.[content]} characterIds={record.combos[content]} disabled={!loaded}
              onChange={(snapshot) => updateRecord(focusDate, (old) => withRecordTeamSnapshot(old, content, snapshot))} />
          </div>
          <input className={styles.memo} aria-label={`${name} 메모`} placeholder="메모" maxLength={1000} disabled={!loaded} value={record.memos?.[content] ?? ''}
            onChange={(event) => updateRecord(focusDate, (old) => ({ ...old, memos: { ...old.memos, [content]: event.target.value } }))} />
          <button type="button" role="switch" className={styles.publicSwitch} aria-checked={checked} aria-label={`${name} 랭킹 공개`} title={publicTitle} disabled={lockSwitch}
            onClick={() => { setVisibility((current) => ({ ...current, [focusDate]: { ...current[focusDate], [content]: !checked } })); setSavedNotice(''); }}>
            <Globe size={15} aria-hidden="true" /><span className={styles.track}><span /></span>
          </button>
        </div>;
      })}
      {closedModes.filter((mode) => !legacy.includes(mode)).map((mode) => {
        const next = nextOpenDate(focusDate, mode.content);
        return <div key={mode.content} className={styles.closedRow}>
          <span className={styles.modeBadge} data-mode={modeTone[mode.content]}>{modeName(mode)}</span>
          <span>{next ? `${shortDate(next)} ${dayName(next)} 진행` : '진행 일정 없음'}</span>
        </div>;
      })}
      {legacy.map((mode) => <div key={mode.content} className={styles.closedRow} data-legacy>
        <span className={styles.modeBadge} data-mode={modeTone[mode.content]}>{modeName(mode)}</span>
        <span>기타 기록 · {formatScore(record.scores[mode.content])}점</span>
        <TeamStack snapshot={teamOf(record, mode.content)} />
      </div>)}
    </section>

    <WeekTable weekStart={weekStart} records={records} modes={modes} focusDate={focusDate} today={today} ranks={ranks} onSelect={focusDay} />

    <div className={styles.mobileSave}>
      {status ? <span role="status">{status}</span> : null}
      <button type="button" disabled={!loaded || publishing} onClick={() => void saveDay()}><Save size={18} aria-hidden="true" />{saveLabel}</button>
    </div>

    {confirmation ? <ConfirmDialog titleId="record-confirm-title" title={`${shortDate(confirmation)} 기록 삭제`} description="점수·메모·조합 삭제 · 랭킹에 올린 점수는 유지" confirmLabel="삭제"
      classNames={{ dialog: styles.confirm, actions: styles.confirmActions, cancel: styles.secondaryButton, confirm: styles.dangerButton, error: styles.error }}
      onConfirm={deleteDay} onClose={() => setConfirmation(null)} /> : null}
  </section>;
}
