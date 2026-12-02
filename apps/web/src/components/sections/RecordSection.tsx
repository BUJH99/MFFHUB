'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { koreanCharacterNames } from '@mff-data-hub/data';
import { ArrowUpRight, CalendarDays, ClipboardList, Dna, Plus, RotateCcw, Search, ShieldHalf, Swords, Trash2, UsersRound } from 'lucide-react';
import { accountStorage, subscribeAccountData } from '@/lib/accountStorage';
import { getAllianceBattleRoundForDate, getKstDateKey, restrictionLabels } from '@/lib/allianceBattle';
import { getMffAttributeIcon } from '@/lib/mffAttributeIcons';
import { pveWeeklyModes } from '@/lib/scoreDisplay';
import { isScoreDate, matchesScoreRestrictions, scoreConditionFor, scoreConditionsForDate, scoreRestrictionGroups, type ScoreModeFilter, type ScoreRestrictionFilter } from '@/lib/scoreComparison';
import { createManualTeamSnapshot, createRecord, formatScore, getCharacterLabel, readStoredRecords, recordScoreStorageKey, withRecordTeamSnapshot, type ScoreRecord } from '@/lib/scoreRecords';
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

export function RecordSection({ onCompare }: { onCompare?: (date?: string) => void } = {}) {
  const today = getKstDateKey();
  const [records, setRecords] = useState<ScoreRecord[]>(() => [createRecord(today)]);
  const [loaded, setLoaded] = useState(false);
  const lastPersisted = useRef<string | null>(null);
  const [saveError, setSaveError] = useState(false);
  const [dateDraft, setDateDraft] = useState(today);
  const [query, setQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<ScoreModeFilter>('all');
  const [restrictions, setRestrictions] = useState<ScoreRestrictionFilter>({});
  const [confirmation, setConfirmation] = useState<string | null>(null);
  useEffect(() => {
    const hydrate = () => { const restored = readStoredRecords(today); lastPersisted.current = JSON.stringify(restored); setRecords(restored); setLoaded(true); };
    hydrate(); return subscribeAccountData([recordScoreStorageKey], hydrate);
  }, [today]);
  useEffect(() => {
    if (!loaded) return;
    const raw = JSON.stringify(records);
    if (raw === lastPersisted.current) return;
    try { accountStorage.setItem(recordScoreStorageKey, raw); lastPersisted.current = raw; setSaveError(false); }
    catch { setSaveError(true); }
  }, [records, loaded]);
  const sorted = useMemo(() => [...records].sort((a, b) => b.date.localeCompare(a.date)), [records]);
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
  }).filter((row) => row.matchesSearch && (row.modes.length || (row.legacy.length && modeFilter === 'all' && !activeFilter)));
  const updateRecord = (date: string, update: (record: ScoreRecord) => ScoreRecord) => setRecords((current) => current.map((record) => record.date === date ? update(record) : record));
  const addDate = () => {
    if (!isScoreDate(dateDraft)) return;
    setRecords((current) => current.some((record) => record.date === dateDraft) ? current : [...current, createRecord(dateDraft)]);
    setQuery(''); setModeFilter('all'); setRestrictions({});
  };
  const compare = (date?: string) => {
    try { const raw = JSON.stringify(records); accountStorage.setItem(recordScoreStorageKey, raw); lastPersisted.current = raw; setSaveError(false); onCompare?.(date); }
    catch { setSaveError(true); }
  };
  const confirmChange = () => {
    if (confirmation === 'reset') { setRecords([createRecord(today)]); setDateDraft(today); setQuery(''); }
    else setRecords((current) => { const next = current.filter((record) => record.date !== confirmation); return next.length ? next : [createRecord(today)]; });
  };

  return <section className={styles.page} data-testid="my-record-score-log">
    <header className={styles.heading}><div className={styles.titleGroup}><span className={styles.titleIcon}><ClipboardList size={25} /></span><div><h2>내 기록</h2></div></div><div className={styles.headingActions}>{saveError ? <span className={styles.saveState} role="alert" data-error>저장 실패</span> : null}{onCompare ? <button type="button" className={styles.secondaryButton} disabled={!loaded || saveError} onClick={() => compare()}>랭킹에서 비교<ArrowUpRight size={15} /></button> : null}</div></header>
    <div className={styles.summary}><div><span>점수를 기록한 날짜</span><strong>{records.filter((record) => pveWeeklyModes.some((mode) => record.scores[mode.content] > 0)).length}<small>일</small></strong></div><div><span>진행일 기준 누적 점수</span><strong>{formatScore(records.reduce((sum, record) => sum + eligibleTotal(record), 0))}</strong></div>{pveWeeklyModes.map((mode) => <div key={mode.content}><span>{mode.label}</span><strong>{formatScore(records.reduce((sum, record) => sum + (scoreConditionsForDate(record.date).some((condition) => condition.content === mode.content) ? record.scores[mode.content] : 0), 0))}</strong></div>)}</div>
    <div className={styles.toolbar}><label className={styles.dateField}><CalendarDays size={17} /><input type="date" aria-label="점수 기록 날짜" value={dateDraft} onChange={(event) => setDateDraft(event.target.value)} /></label><button type="button" className={styles.primaryButton} disabled={!loaded || !isScoreDate(dateDraft)} onClick={addDate}><Plus size={16} />기록 추가</button><label className={styles.search}><Search size={16} /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="날짜 또는 캐릭터 검색" aria-label="기록 검색" /></label><button type="button" className={styles.iconButton} aria-label="전체 기록 초기화" onClick={() => setConfirmation('reset')}><RotateCcw size={16} /></button></div>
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
      <header className={styles.recordHeader}><div><time dateTime={record.date}>{record.date}</time><span>{getAllianceBattleRoundForDate(record.date).round}회차</span>{record.date === today ? <small>오늘</small> : null}</div><div><span>일일 합계 <b>{formatScore(eligibleTotal(record))}</b></span>{onCompare ? <button type="button" disabled={!loaded || saveError} onClick={() => compare(record.date)} aria-label={`${record.date} 랭킹에서 비교`}>비교<ArrowUpRight size={14} /></button> : null}<button type="button" onClick={() => setConfirmation(record.date)} aria-label={`${record.date} 기록 삭제`}><Trash2 size={14} /></button></div></header>
      <div className={styles.datedModes}>{modes.map((mode) => <section key={mode.content} className={styles.recordMode} data-testid={`record-mode-${record.date}-${mode.content}`}>
        <div className={styles.recordCondition}><strong data-mode={mode.content}>{mode.label}</strong><ScoreConditionChips condition={scoreConditionFor(record.date, mode.content, record.teamSnapshots?.[mode.content])} /></div>
        <div className={styles.recordModeBody}><div className={styles.recordInputs}><label><span>점수</span><input inputMode="numeric" type="text" aria-label={`${record.date} ${mode.label} 점수`} placeholder="0" value={record.scores[mode.content] ? formatScore(record.scores[mode.content]) : ''} disabled={!loaded} onChange={(event) => { const value = Number(event.target.value.replace(/[^0-9]/g, '')); if (Number.isSafeInteger(value)) updateRecord(record.date, (old) => ({ ...old, scores: { ...old.scores, [mode.content]: value } })); }} /></label><label><span>메모</span><textarea rows={2} maxLength={1000} placeholder="플레이 메모" aria-label={`${record.date} ${mode.label} 메모`} value={record.memos?.[mode.content] ?? ''} disabled={!loaded} onChange={(event) => updateRecord(record.date, (old) => ({ ...old, memos: { ...old.memos, [mode.content]: event.target.value } }))} /></label></div>
        <div className={styles.recordTeam} data-testid={`record-combo-icons-${record.date}-${mode.content}`}><ScoreTeamControls date={record.date} content={mode.content} compact snapshot={record.teamSnapshots?.[mode.content]} characterIds={record.combos[mode.content]} disabled={!loaded} onChange={(snapshot) => updateRecord(record.date, (old) => withRecordTeamSnapshot(old, mode.content, snapshot))} /></div></div>
      </section>)}</div>
      {legacy.length ? <details className={styles.legacyRecords}><summary>기타 기록</summary>{legacy.map((mode) => <article key={mode.content}><div><strong>{mode.label}</strong><span>{formatScore(record.scores[mode.content])}점</span></div><ScoreTeamPreview compact snapshot={record.teamSnapshots?.[mode.content] ?? createManualTeamSnapshot(record.date, mode.content, record.combos[mode.content])} /></article>)}</details> : null}
    </article>)}</div>
    {!visible.length ? <div className={styles.empty}><Search size={27} /><strong>조건에 맞는 기록이 없습니다.</strong><button type="button" className={styles.secondaryButton} onClick={() => { setQuery(''); setModeFilter('all'); setRestrictions({}); }}>필터 초기화</button></div> : null}
    {confirmation ? <ConfirmDialog titleId="record-confirm-title" title={confirmation === 'reset' ? '전체 기록을 초기화할까요?' : `${confirmation} 기록을 삭제할까요?`} description="내 기록의 점수·메모·조합을 삭제합니다. 이미 랭킹에 저장한 점수는 사용자 랭킹에서 별도로 관리할 수 있습니다." confirmLabel={confirmation === 'reset' ? '초기화' : '삭제'} classNames={{ dialog: styles.confirm, actions: styles.confirmActions, cancel: styles.secondaryButton, confirm: styles.dangerButton, error: styles.error }} onConfirm={confirmChange} onClose={() => setConfirmation(null)} /> : null}
  </section>;
}
