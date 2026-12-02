import { allianceBattleRotation, cancelEffectLabels, getAllianceBattleRoundForDate, restrictionLabels, type AllianceBattleCondition } from './allianceBattle';
import { pveWeeklyModes, type PveWeeklyContent } from './scoreDisplay';
import { createManualTeamSnapshot, type ScoreRecord, type ScoreTeamSnapshot } from './scoreRecords';
import { type ScoreEntry } from './userScores';

export type ScoreRankingView = 'date' | 'condition' | 'sum';
export type ScoreModeFilter = PveWeeklyContent | 'all';
export type ScoreDateRange = { start: string; end: string };
export type ScoreRankingFilter = ScoreDateRange & { view: ScoreRankingView; content: ScoreModeFilter; conditionKey?: string };
export type ScoreRanking = {
  userId: string; playerNickname: string; rank: number; total: number;
  scores: Record<PveWeeklyContent, number>; recordDays: number; lastDate: string;
  isMine: boolean; privateComparison: boolean; difference: number | null; entries: ScoreEntry[];
};

export function isScoreDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T00:00:00Z`))
    && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}
export function shiftScoreDate(value: string, days: number) {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
export function scoreWeekRange(date: string): ScoreDateRange {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  const start = shiftScoreDate(date, -((day + 6) % 7));
  return { start, end: shiftScoreDate(start, 6) };
}
export function scoreRangeError(range: ScoreDateRange) {
  if (!isScoreDate(range.start) || !isScoreDate(range.end)) return '시작일과 종료일을 선택하세요.';
  if (range.start > range.end) return '종료일은 시작일 이후로 선택하세요.';
  if ((Date.parse(range.end) - Date.parse(range.start)) / 86_400_000 > 365) return '한 번에 최대 366일을 비교할 수 있습니다.';
  return null;
}

export function scoreConditionsForDate(date: string): AllianceBattleCondition[] {
  return isScoreDate(date) ? getAllianceBattleRoundForDate(date).conditions.filter((condition) => condition.content !== 'AB') : [];
}
export function scoreConditionFor(date: string, content: PveWeeklyContent, snapshot?: ScoreTeamSnapshot): AllianceBattleCondition | undefined {
  const scheduled = scoreConditionsForDate(date).find((condition) => condition.content === content);
  const saved = snapshot?.recordDate === date && snapshot.content === content ? snapshot.condition : undefined;
  if (!saved || saved.content !== content || !Array.isArray(saved.restrictions) || !Array.isArray(saved.cancelEffects)) return scheduled;
  if (!saved.restrictions.every((item) => typeof item === 'string' && item in restrictionLabels)
    || !saved.cancelEffects.every((item) => typeof item === 'string')) return scheduled;
  // A stored condition is a historical fact; only fill display fields from the current schedule.
  return { ...(scheduled ?? { mode: content === 'ABL' ? 'Legend' : content === 'ABX' ? 'Extreme' : 'Infinite Challenge', recommendedType: 'Any', requiredAlignment: 'Any', requiredGender: 'Any', requiredTags: [], label: '' }),
    ...saved, content, restrictions: [...saved.restrictions], cancelEffects: [...saved.cancelEffects] } as AllianceBattleCondition;
}
export function scoreConditionKey(condition: AllianceBattleCondition) {
  return [condition.content, [...condition.restrictions].filter((value) => value !== 'No Restrictions').sort().join(','), [...condition.cancelEffects].sort().join(',')].join('|');
}
export function scoreConditionLabel(condition?: AllianceBattleCondition, includeCancels = false) {
  if (!condition) return '해당 날짜 미진행';
  const restrictions = condition.restrictions.map((item) => restrictionLabels[item] ?? item).join(' · ') || '제한 없음';
  return includeCancels && condition.cancelEffects.length ? `${restrictions} / ${condition.cancelEffects.map((item) => cancelEffectLabels[item] ?? item).join('·')}` : restrictions;
}
export function scoreConditionOptions(content: PveWeeklyContent, entries: ScoreEntry[] = []) {
  const conditions = new Map<string, AllianceBattleCondition>();
  for (const round of allianceBattleRotation) for (const condition of round.conditions) if (condition.content === content) conditions.set(scoreConditionKey(condition), condition);
  for (const entry of entries) {
    if (entry.content !== content) continue;
    const condition = scoreConditionFor(entry.scoreDate, content, entry.teamSnapshot);
    if (condition) conditions.set(scoreConditionKey(condition), condition);
  }
  return [...conditions].map(([value, condition]) => ({ value, label: scoreConditionLabel(condition, true), condition }));
}

export const scoreRestrictionGroups = [
  { id: 'type', label: '타입', options: ['Combat', 'Blast', 'Speed', 'Universal'] },
  { id: 'alignment', label: '성향', options: ['Hero', 'Villain', 'Neutral'] },
  { id: 'gender', label: '성별', options: ['Male', 'Female', 'Other'] },
  { id: 'race', label: '종족', options: ['Human', 'Alien', 'Mutant', 'Inhuman'] },
] as const;
export type ScoreRestrictionFilter = Partial<Record<(typeof scoreRestrictionGroups)[number]['id'], string>>;
export function matchesScoreRestrictions(condition: AllianceBattleCondition | undefined, filter: ScoreRestrictionFilter) {
  const selected = Object.values(filter).filter(Boolean);
  return selected.every((value) => condition?.restrictions.includes(value as AllianceBattleCondition['restrictions'][number]));
}

/** No upload: records become private, owner-scoped comparison values only. */
export function recordsToScoreEntries(records: ScoreRecord[], userId: string, nickname: string, range: ScoreDateRange): ScoreEntry[] {
  return records.filter((record) => record.date >= range.start && record.date <= range.end).flatMap((record) =>
    pveWeeklyModes.filter((mode) => record.scores[mode.content] > 0 && scoreConditionsForDate(record.date).some((condition) => condition.content === mode.content)).map((mode) => {
      const snapshot = record.teamSnapshots?.[mode.content] ?? createManualTeamSnapshot(record.date, mode.content, record.combos[mode.content]);
      return { userId, playerNickname: nickname, scoreDate: record.date, content: mode.content, score: record.scores[mode.content],
        memo: record.memos?.[mode.content] ?? '', isPublic: false, updatedAt: snapshot.capturedAt, teamSnapshot: structuredClone(snapshot) };
    }));
}

export function buildScoreRankings(entries: ScoreEntry[], filter: ScoreRankingFilter, currentUserId: string): ScoreRanking[] {
  if (scoreRangeError(filter)) return [];
  // Callers merge explicit local overrides first. The same user/date/mode never counts twice.
  const unique = new Map(entries.map((entry) => [`${entry.userId}:${entry.scoreDate}:${entry.content}`, entry]));
  const grouped = new Map<string, ScoreEntry[]>();
  for (const entry of unique.values()) {
    if (!entry.isPublic && entry.userId !== currentUserId) continue;
    if (!Number.isSafeInteger(entry.score) || entry.score <= 0 || entry.scoreDate < filter.start || entry.scoreDate > filter.end) continue;
    if (filter.content !== 'all' && filter.content !== entry.content) continue;
    if (!scoreConditionsForDate(entry.scoreDate).some((condition) => condition.content === entry.content)) continue;
    if (filter.view === 'condition') {
      const condition = scoreConditionFor(entry.scoreDate, entry.content, entry.teamSnapshot);
      if (!condition || scoreConditionKey(condition) !== filter.conditionKey) continue;
    }
    grouped.set(entry.userId, [...(grouped.get(entry.userId) ?? []), entry]);
  }
  const rows = [...grouped].map(([userId, values]): ScoreRanking => {
    const sorted = values.sort((a, b) => b.scoreDate.localeCompare(a.scoreDate) || b.updatedAt.localeCompare(a.updatedAt));
    const counted = filter.view === 'condition' ? [sorted.reduce((best, entry) => entry.score > best.score ? entry : best)] : sorted;
    const scores = { ABX: 0, ABL: 0, 'Infinity Challenge': 0 };
    for (const entry of counted) scores[entry.content] += entry.score;
    return { userId, playerNickname: sorted[0].playerNickname, rank: 0, total: counted.reduce((sum, entry) => sum + entry.score, 0),
      scores, recordDays: new Set(counted.map((entry) => entry.scoreDate)).size, lastDate: counted[0].scoreDate,
      isMine: userId === currentUserId, privateComparison: userId === currentUserId && counted.some((entry) => !entry.isPublic), difference: null, entries: counted };
  }).sort((a, b) => b.total - a.total || a.playerNickname.localeCompare(b.playerNickname, 'ko') || a.userId.localeCompare(b.userId));
  const mine = rows.find((row) => row.isMine);
  for (let index = 0; index < rows.length; index += 1) {
    rows[index].rank = index > 0 && rows[index].total === rows[index - 1].total ? rows[index - 1].rank : index + 1;
    rows[index].difference = mine ? rows[index].total - mine.total : null;
  }
  return rows;
}

export function formatScoreDifference(value: number | null) {
  return value === null ? '—' : value === 0 ? '0' : `${value > 0 ? '+' : '−'}${Math.abs(value).toLocaleString('ko-KR')}`;
}
