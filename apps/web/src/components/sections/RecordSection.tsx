'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { koreanCharacterNames } from '@mff-data-hub/data';
import { ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, ClipboardList, Dna, Plus, RotateCcw, Save, Search, ShieldHalf, Swords, Trash2, UsersRound } from 'lucide-react';
import { accountStorage, getAccountScope, isCurrentAccountScope, subscribeAccountData } from '@/lib/accountStorage';
import { readAppProfile } from '@/lib/auth';
import { readAccountProfile } from '@/lib/accountProfile';
import { getAllianceBattleRoundForDate, getKstDateKey, restrictionLabels } from '@/lib/allianceBattle';
import { getMffAttributeIcon } from '@/lib/mffAttributeIcons';
import { pveWeeklyModes, type PveWeeklyContent } from '@/lib/scoreDisplay';
import { isScoreDate, matchesScoreRestrictions, scoreConditionFor, scoreConditionsForDate, scoreRestrictionGroups, type ScoreModeFilter, type ScoreRestrictionFilter } from '@/lib/scoreComparison';
import { createManualTeamSnapshot, createRecord, formatScore, getCharacterLabel, readStoredRecords, recordScoreStorageKey, withRecordTeamSnapshot, type ScoreRecord } from '@/lib/scoreRecords';
import { fetchScoreEntries, saveScoreEntry } from '@/lib/scoreData';
import type { ScoreEntry } from '@/lib/userScores';
import { ScoreConditionChips, ScoreTeamControls, ScoreTeamPreview } from '@/components/ScoreTeamControls';
import { CardSelect } from '@/components/ui/CardSelect';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import styles from './RecordSection.module.css';

const eligibleTotal = (record: ScoreRecord) => scoreConditionsForDate(record.date).reduce((total, condition) => total + record.scores[condition.content as keyof ScoreRecord['scores']], 0);

const restrictionIcons = {
  type: { Icon: Swords, attribute: 'type' },
  alignment: { Icon: ShieldHalf, attribute: 'side' },
  gender: { Icon: UsersRound, attribute: 'gender' },
  race: { Icon: Dna, attribute: 'species' },
} as const;

const restrictionFilters = scoreRestrictionGroups.map(({ id, label, options }) => ({
  id,
  label,
  Icon: restrictionIcons[id].Icon,
  options: [
    { value: '', label: '전체' },
    ...options.map((value) => ({
      value,
      label: restrictionLabels[value],
      iconSrc: getMffAttributeIcon(value === 'Other' ? 'Neutral' : value, restrictionIcons[id].attribute)?.src,
    })),
  ],
}));

const weekDays = ['월', '화', '수', '목', '금', '토', '일'];
const shiftDate = (date: string, days: number) => { const value = new Date(`${date}T00:00:00Z`); value.setUTCDate(value.getUTCDate() + days); return value.toISOString().slice(0, 10); };
const weekStartOf = (date: string) => shiftDate(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));
const shortDate = (date: string) => `${date.slice(5, 7)}.${date.slice(8, 10)}`;

function WeekTable({ weekStart, records, selected, today, onSelect }: { weekStart: string; records: ScoreRecord[]; selected: string; today: string; onSelect: (date: string) => void }) {
  const days = weekDays.map((label, index) => ({ label, date: shiftDate(weekStart, index) }));
  const byDate = new Map(records.map((record) => [record.date, record]));
  const modeTotal = (content: (typeof pveWeeklyModes)[number]['content']) => days.reduce((sum, day) => sum + (byDate.get(day.date)?.scores[content] ?? 0), 0);
  return <section className={styles.weekTable} aria-label="주간 기록" data-testid="record-week-table">
    <table>
      <thead><tr><th scope="col">날짜</th>{pveWeeklyModes.map((mode) => <th scope="col" key={mode.content}>{mode.shortLabel === 'IC' ? '인피니티' : mode.label}</th>)}<th scope="col">합계</th></tr></thead>
      <tbody>{days.map((day) => {
        const record = byDate.get(day.date);
        const available = scoreConditionsForDate(day.date);
        return <tr key={day.date} aria-selected={day.date === selected} data-today={day.date === today || undefined} onClick={() => onSelect(day.date)}>
          <th scope="row"><button type="button" onClick={(event) => { event.stopPropagation(); onSelect(day.date); }}>{shortDate(day.date)} {day.label}<small>R{getAllianceBattleRoundForDate(day.date).round}</small></button></th>
          {pveWeeklyModes.map((mode) => {
            const open = available.some((condition) => condition.content === mode.content);
            const score = record?.scores[mode.content] ?? 0;
            return <td key={mode.content} data-closed={!open || undefined}>{!open ? '·' : score ? <span className={styles.weekScore}>{formatScore(score)}{record?.teamSnapshots?.[mode.content] ? <ScoreTeamPreview compact snapshot={record.teamSnapshots[mode.content]} /> : null}</span> : day.date <= today ? <span className={styles.weekEmpty}>입력 전</span> : ''}</td>;
          })}
          <td className={styles.weekTotal}>{record && eligibleTotal(record) ? formatScore(eligibleTotal(record)) : '·'}</td>
        </tr>;
      })}</tbody>
      <tfoot><tr><th scope="row">주간 합계</th>{pveWeeklyModes.map((mode) => <td key={mode.content}>{modeTotal(mode.content) ? formatScore(modeTotal(mode.content)) : '·'}</td>)}<td className={styles.weekTotal}>{formatScore(days.reduce((sum, day) => { const record = byDate.get(day.date); return sum + (record ? eligibleTotal(record) : 0); }, 0))}</td></tr></tfoot>
    </table>
  </section>;
}

export function RecordSection({ onCompare, initialDate }: { onCompare?: (date?: string) => void; initialDate?: string } = {}) {
  const today = getKstDateKey();
  const [records, setRecords] = useState<ScoreRecord[]>(() => [createRecord(today)]);
  const [loaded, setLoaded] = useState(false);
  const lastPersisted = useRef<string | null>(null);
  const [saveError, setSaveError] = useState(false);
  const [dateDraft, setDateDraft] = useState(initialDate ?? today);
  const [query, setQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<ScoreModeFilter>('all');
  const [restrictions, setRestrictions] = useState<ScoreRestrictionFilter>({});
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [focusDate, setFocusDate] = useState(initialDate ?? today);
  const [showAll, setShowAll] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [owner] = useState(getAccountScope);
  const [publishedDay, setPublishedDay] = useState<{ date: string; entries: ScoreEntry[]; error?: string }>();
  const [visibility, setVisibility] = useState<Record<string, Partial<Record<PveWeeklyContent, boolean>>>>({});
  const [publishing, setPublishing] = useState(false);
  const weekStart = weekStartOf(focusDate);
  const focusDay = (date: string) => { setFocusDate(date); setShowAll(false); setSavedNotice(''); };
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
      if (!request.signal.aborted) setPublishedDay({ date: focusDate, entries: [], error: '랭킹 공개 상태를 불러오지 못했습니다.' });
    });
    return () => request.abort();
  }, [focusDate, owner]);
  useEffect(() => {
    if (!loaded) return;
    const raw = JSON.stringify(records);
    if (raw === lastPersisted.current) return;
    try { accountStorage.setItem(recordScoreStorageKey, raw); lastPersisted.current = raw; setSaveError(false); }
    catch { setSaveError(true); }
  }, [records, loaded]);
  const sorted = useMemo(() => {
    const source = records.some((record) => record.date === focusDate) ? records : [...records, createRecord(focusDate)];
    return [...source].sort((a, b) => b.date.localeCompare(a.date));
  }, [records, focusDate]);
  const activeFilter = Object.values(restrictions).some(Boolean);
  const visible = sorted.map((record) => {
    const available = scoreConditionsForDate(record.date);
    const modes = pveWeeklyModes.filter((mode) => (modeFilter === 'all' || modeFilter === mode.content)
      && available.some((condition) => condition.content === mode.content)
      && matchesScoreRestrictions(scoreConditionFor(record.date, mode.content, record.teamSnapshots?.[mode.content]), restrictions));
    const legacy = pveWeeklyModes.filter((mode) => !available.some((condition) => condition.content === mode.content)
      && (record.scores[mode.content] > 0 || record.combos[mode.content].some(Boolean) || record.teamSnapshots?.[mode.content]));
    const search = query.trim().toLowerCase();
    const matchesSearch = !search || record.date.includes(search) || modes.some((mode) => {
      const names = record.teamSnapshots?.[mode.content]?.members.map((member) => member?.characterName ?? '') ?? record.combos[mode.content].map(getCharacterLabel);
      return names.some((name) => `${name} ${koreanCharacterNames[name] ?? ''}`.toLowerCase().includes(search));
    });
    return { record, modes, legacy, matchesSearch };
  }).filter((row) => (showAll || row.record.date === focusDate) && row.matchesSearch && (row.modes.length || (row.legacy.length && modeFilter === 'all' && !activeFilter)));
  const updateRecord = (date: string, update: (record: ScoreRecord) => ScoreRecord) => {
    setSavedNotice('');
    setRecords((current) => current.some((record) => record.date === date)
      ? current.map((record) => record.date === date ? update(record) : record)
      : [...current, update(createRecord(date))]);
  };
  const addDate = () => {
    if (!isScoreDate(dateDraft)) return;
    setRecords((current) => current.some((record) => record.date === dateDraft) ? current : [...current, createRecord(dateDraft)]);
    setQuery(''); setModeFilter('all'); setRestrictions({});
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
      setSavedNotice(saved.length === changes.length ? '저장 및 랭킹 반영 완료' : '내 기록 저장됨 · 랭킹 반영 실패');
    } catch {
      if (isCurrentAccountScope(owner)) setSavedNotice('내 기록 저장됨 · 랭킹 반영 실패');
    } finally { if (isCurrentAccountScope(owner)) setPublishing(false); }
  };
  const confirmChange = () => {
    if (confirmation === 'reset') { setRecords([createRecord(today)]); setDateDraft(today); setQuery(''); }
    else setRecords((current) => { const next = current.filter((record) => record.date !== confirmation); return next.length ? next : [createRecord(today)]; });
  };

  return <section className={styles.page} data-testid="my-record-score-log">
    <header className={styles.heading}><div className={styles.titleGroup}><span className={styles.titleIcon}><ClipboardList size={25} /></span><div><h2>내 기록</h2></div></div><div className={styles.headingActions}>{saveError ? <span className={styles.saveState} role="alert" data-error>저장 실패</span> : null}{onCompare ? <button type="button" className={styles.secondaryButton} disabled={!loaded || saveError} onClick={() => compare()}>랭킹에서 비교<ArrowUpRight size={15} /></button> : null}</div></header>
    <div className={styles.summary}>{(() => {
      const weekRecords = records.filter((record) => record.date >= weekStart && record.date <= shiftDate(weekStart, 6));
      const best = records.flatMap((record) => pveWeeklyModes.map((mode) => ({ mode, score: record.scores[mode.content] }))).sort((a, b) => b.score - a.score)[0];
      return <>
        <div><span>기록일</span><strong>{records.filter((record) => pveWeeklyModes.some((mode) => record.scores[mode.content] > 0)).length}<small>일</small></strong></div>
        <div><span>이번 주</span><strong>{formatScore(weekRecords.reduce((sum, record) => sum + eligibleTotal(record), 0))}</strong></div>
        <div><span>누적</span><strong>{formatScore(records.reduce((sum, record) => sum + eligibleTotal(record), 0))}</strong></div>
        <div><span>최고 점수</span><strong>{best?.score ? formatScore(best.score) : '·'}{best?.score ? <small>{best.mode.label}</small> : null}</strong></div>
      </>;
    })()}</div>
    <div className={styles.weekNav}>
      <button type="button" aria-label="이전 주" onClick={() => focusDay(shiftDate(weekStart, -7))}><ChevronLeft size={16} /></button>
      <strong>{shortDate(weekStart)} – {shortDate(shiftDate(weekStart, 6))}</strong>
      <button type="button" aria-label="다음 주" onClick={() => focusDay(shiftDate(weekStart, 7))}><ChevronRight size={16} /></button>
      {weekStart !== weekStartOf(today) ? <button type="button" className={styles.secondaryButton} onClick={() => focusDay(today)}>이번 주</button> : null}
      <button type="button" className={styles.secondaryButton} aria-pressed={showAll} onClick={() => setShowAll((value) => !value)}>{showAll ? '선택한 날만' : '전체 기록'}</button>
    </div>
    <nav className={styles.weekDays} aria-label="날짜 선택">{weekDays.map((day, index) => {
      const date = shiftDate(weekStart, index);
      return <button key={day} type="button" aria-pressed={focusDate === date} aria-current={date === today ? 'date' : undefined} aria-label={`${shortDate(date)} ${day}`} onClick={() => focusDay(date)}>
        <span>{day}</span><strong>{Number(date.slice(8))}</strong>
      </button>;
    })}</nav>
    <div className={styles.toolbar}><label className={styles.dateField}><CalendarDays size={17} /><input type="date" aria-label="점수 기록 날짜" value={dateDraft} onChange={(event) => setDateDraft(event.target.value)} /></label><button type="button" className={styles.primaryButton} disabled={!loaded || !isScoreDate(dateDraft)} onClick={() => { addDate(); focusDay(dateDraft); }}><Plus size={16} />기록 추가</button><label className={styles.search}><Search size={16} /><input type="search" value={query} onChange={(event) => { setQuery(event.target.value); if (event.target.value) setShowAll(true); }} placeholder="날짜 또는 캐릭터 검색" aria-label="기록 검색" /></label><button type="button" className={styles.iconButton} aria-label="전체 기록 초기화" onClick={() => setConfirmation('reset')}><RotateCcw size={16} /></button></div>
    <div className={styles.recordFilters}>
      <div className={styles.modeFilters} aria-label="기록 모드 필터"><button type="button" aria-pressed={modeFilter === 'all'} onClick={() => setModeFilter('all')}>전체</button>{pveWeeklyModes.map((mode) => <button type="button" key={mode.content} aria-pressed={modeFilter === mode.content} onClick={() => setModeFilter(mode.content)}>{mode.content === 'Infinity Challenge' ? '인피니티' : mode.label}</button>)}</div>
      <div className={styles.restrictionFilters} role="group" aria-label="기록 입장 조건 필터">
        {restrictionFilters.map(({ id, label, Icon, options }) => (
          <CardSelect key={id} label={`기록 ${label} 필터`} value={restrictions[id] ?? ''} options={options}
            onChange={(value) => setRestrictions((current) => ({ ...current, [id]: value }))}
            variant="icon" fallbackIcon={<Icon size={22} strokeWidth={1.8} aria-hidden="true" />} menuTitle={label} />
        ))}
        {activeFilter ? <button type="button" className={styles.resetRestrictions} aria-label="조건 초기화" title="조건 초기화" onClick={() => setRestrictions({})}><RotateCcw size={16} aria-hidden="true" /></button> : null}
      </div>
    </div>
    <div className={styles.recordList}>{visible.map(({ record, modes, legacy }) => <article key={record.date} className={styles.datedRecord}>
      <header className={styles.recordHeader}><div><time dateTime={record.date}>{shortDate(record.date)} {weekDays[(new Date(`${record.date}T00:00:00Z`).getUTCDay() + 6) % 7]}</time><span>{getAllianceBattleRoundForDate(record.date).round}회차</span>{record.date === today ? <small>오늘</small> : null}</div><div><span>일일 합계 <b>{formatScore(eligibleTotal(record))}</b></span>{onCompare ? <button type="button" disabled={!loaded || saveError} onClick={() => compare(record.date)} aria-label={`${record.date} 랭킹에서 비교`}>비교<ArrowUpRight size={14} /></button> : null}<button type="button" onClick={() => setConfirmation(record.date)} aria-label={`${record.date} 기록 삭제`}><Trash2 size={14} /></button></div></header>
      <div className={styles.datedModes}>{modes.map((mode) => <section key={mode.content} className={styles.recordMode} data-testid={`record-mode-${record.date}-${mode.content}`}>
        <div className={styles.recordCondition}><strong data-mode={mode.content}>{mode.label}</strong><ScoreConditionChips condition={scoreConditionFor(record.date, mode.content, record.teamSnapshots?.[mode.content])} /></div>
        <div className={styles.recordModeBody}><div className={styles.recordInputs}><label><span>점수</span><input inputMode="numeric" type="text" aria-label={`${record.date} ${mode.label} 점수`} placeholder="0" value={record.scores[mode.content] ? formatScore(record.scores[mode.content]) : ''} disabled={!loaded} onChange={(event) => { const value = Number(event.target.value.replace(/[^0-9]/g, '')); if (Number.isSafeInteger(value)) updateRecord(record.date, (old) => ({ ...old, scores: { ...old.scores, [mode.content]: value } })); }} /></label><label><span>메모</span><textarea rows={2} maxLength={1000} placeholder="플레이 메모" aria-label={`${record.date} ${mode.label} 메모`} value={record.memos?.[mode.content] ?? ''} disabled={!loaded} onChange={(event) => updateRecord(record.date, (old) => ({ ...old, memos: { ...old.memos, [mode.content]: event.target.value } }))} /></label></div>
        <div className={styles.recordTeam} data-testid={`record-combo-icons-${record.date}-${mode.content}`}><ScoreTeamControls date={record.date} content={mode.content} compact snapshot={record.teamSnapshots?.[mode.content]} characterIds={record.combos[mode.content]} disabled={!loaded} onChange={(snapshot) => updateRecord(record.date, (old) => withRecordTeamSnapshot(old, mode.content, snapshot))} /></div></div>
        {record.date === focusDate ? <label className={styles.rankingVisibility} title={!owner.userId ? '로그인 필요' : publishedDay?.error}>
          <input type="checkbox" role="switch" aria-label={`${mode.label} 랭킹 공개`}
            checked={visibility[record.date]?.[mode.content] ?? (publishedDay?.date === record.date && publishedDay.entries.some((entry) => entry.content === mode.content && entry.isPublic))}
            disabled={!owner.userId || publishedDay?.date !== record.date || Boolean(publishedDay.error) || publishing || (!record.scores[mode.content] && !publishedDay.entries.some((entry) => entry.content === mode.content && entry.isPublic))}
            onChange={(event) => { const value = event.currentTarget.checked; setVisibility((current) => ({ ...current, [record.date]: { ...current[record.date], [mode.content]: value } })); setSavedNotice(''); }} />랭킹 공개
        </label> : null}
      </section>)}</div>
      {legacy.length ? <details className={styles.legacyRecords}><summary>기타 기록</summary>{legacy.map((mode) => <article key={mode.content}><div><strong>{mode.label}</strong><span>{formatScore(record.scores[mode.content])}점</span></div><ScoreTeamPreview compact snapshot={record.teamSnapshots?.[mode.content] ?? createManualTeamSnapshot(record.date, mode.content, record.combos[mode.content])} /></article>)}</details> : null}
    </article>)}</div>
    {!visible.length ? <div className={styles.empty}><Search size={27} /><strong>조건에 맞는 기록이 없습니다.</strong><button type="button" className={styles.secondaryButton} onClick={() => { setQuery(''); setModeFilter('all'); setRestrictions({}); }}>필터 초기화</button></div> : null}
    <WeekTable weekStart={weekStart} records={records} selected={focusDate} today={today} onSelect={focusDay} />
    <div className={styles.recordSaveBar}><span role="status">{saveError ? '저장 실패' : savedNotice || (publishedDay?.date === focusDate ? publishedDay.error : '')}</span><button type="button" onClick={() => void saveDay()} disabled={!loaded || publishing}><Save size={17} aria-hidden="true" />{publishing ? '저장 중' : '저장'}</button></div>
    {confirmation ? <ConfirmDialog titleId="record-confirm-title" title={confirmation === 'reset' ? '전체 기록을 초기화할까요?' : `${confirmation} 기록을 삭제할까요?`} description="내 기록의 점수·메모·조합을 삭제합니다. 이미 랭킹에 저장한 점수는 사용자 랭킹에서 별도로 관리할 수 있습니다." confirmLabel={confirmation === 'reset' ? '초기화' : '삭제'} classNames={{ dialog: styles.confirm, actions: styles.confirmActions, cancel: styles.secondaryButton, confirm: styles.dangerButton, error: styles.error }} onConfirm={confirmChange} onClose={() => setConfirmation(null)} /> : null}
  </section>;
}
