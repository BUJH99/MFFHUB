import { describe, expect, it } from 'vitest';
import { buildScoreRankings, formatScoreDifference, isScoreDate, matchesScoreRestrictions, recordsToScoreEntries, scoreConditionFor, scoreConditionKey, scoreConditionsForDate, scoreRangeError, scoreWeekRange } from './scoreComparison';
import { createManualTeamSnapshot, createRecord, withRecordTeamSnapshot } from './scoreRecords';
import type { ScoreEntry } from './userScores';

const entry = (patch: Partial<ScoreEntry> = {}): ScoreEntry => ({ userId: 'other', playerNickname: 'Other', scoreDate: '2026-10-17', content: 'ABX', score: 100, memo: '', isPublic: true, updatedAt: '2026-10-17T03:00:00Z', ...patch });
const range = { start: '2026-10-12', end: '2026-10-18' };

describe('score dates and conditions', () => {
  it('maps October 18 to round 17 Infinity only and preserves the preceding two-mode days', () => {
    expect(scoreConditionsForDate('2026-10-18').map((rule) => rule.content)).toEqual(['Infinity Challenge']);
    expect(scoreConditionsForDate('2026-10-17').map((rule) => rule.content)).toEqual(['ABX', 'ABL']);
    expect(scoreConditionFor('2026-10-16', 'ABX')?.restrictions).toEqual(['Universal', 'Villain']);
    expect(scoreConditionFor('2026-10-16', 'ABL')?.restrictions).toEqual(['Speed', 'Villain']);
  });
  it('rejects invalid calendars and reversed or oversized comparisons', () => {
    expect(isScoreDate('2026-02-30')).toBe(false);
    expect(isScoreDate('2024-02-29')).toBe(true);
    expect(scoreConditionsForDate('')).toEqual([]);
    expect(scoreRangeError({ start: '2026-10-18', end: '2026-10-17' })).toBeTruthy();
    expect(scoreRangeError({ start: '2025-01-01', end: '2026-10-18' })).toBeTruthy();
    expect(scoreWeekRange('2026-10-18')).toEqual(range);
  });
  it('matches each selected restriction, including no-restriction and unavailable days', () => {
    const condition = scoreConditionFor('2026-10-16', 'ABX');
    expect(matchesScoreRestrictions(condition, { type: 'Universal', alignment: 'Villain' })).toBe(true);
    expect(matchesScoreRestrictions(condition, { gender: 'Female' })).toBe(false);
    expect(matchesScoreRestrictions(scoreConditionFor('2026-10-17', 'ABX'), { type: 'Universal' })).toBe(false);
    expect(matchesScoreRestrictions(undefined, {})).toBe(true);
  });
  it('keeps the saved condition and compares sets without depending on display order', () => {
    const snapshot = createManualTeamSnapshot('2026-10-17', 'ABX', []);
    snapshot.condition = { ...scoreConditionFor('2026-10-16', 'ABX')!, restrictions: ['Villain', 'Universal'] };
    const historical = scoreConditionFor('2026-10-17', 'ABX', snapshot)!;
    expect(scoreConditionKey(historical)).toBe(scoreConditionKey(scoreConditionFor('2026-10-16', 'ABX')!));
    expect(scoreConditionKey({ ...historical, cancelEffects: ['burn'] })).not.toBe(scoreConditionKey(historical));
  });
});

describe('community score comparison', () => {
  it('counts each user/date/mode once and calculates signed differences against all my modes', () => {
    const rows = buildScoreRankings([entry(), entry({ score: 200 }), entry({ userId: 'me', score: 120, isPublic: false }), entry({ userId: 'me', content: 'ABL', score: 50, isPublic: false })], { ...range, view: 'sum', content: 'all' }, 'me');
    expect(rows.map((row) => [row.userId, row.total, row.difference, row.rank])).toEqual([['other', 200, 30, 1], ['me', 170, 0, 2]]);
    expect(rows[1]).toMatchObject({ recordDays: 1, privateComparison: true });
  });
  it('never includes another user’s private row or an unavailable mode, even for an admin-shaped input', () => {
    const rows = buildScoreRankings([entry({ isPublic: false }), entry({ scoreDate: '2026-10-18' }), entry({ userId: 'mine', score: 40, isPublic: false })], { ...range, view: 'sum', content: 'all' }, 'mine');
    expect(rows.map((row) => row.userId)).toEqual(['mine']);
  });
  it('uses competition ranking for ties and does not cap or truncate the user population', () => {
    const values = Array.from({ length: 44 }, (_, index) => entry({ userId: `user-${index}`, score: index < 2 ? 100 : 99 - index }));
    const rows = buildScoreRankings(values, { ...range, view: 'sum', content: 'ABX' }, 'missing');
    expect(rows).toHaveLength(44);
    expect(rows.slice(0, 3).map((row) => row.rank)).toEqual([1, 1, 3]);
    expect(rows.every((row) => row.difference === null)).toBe(true);
  });
  it('uses only one personal best for identical conditions, never a sum across dates or modes', () => {
    const key = scoreConditionKey(scoreConditionFor('2026-10-17', 'ABX')!);
    const rows = buildScoreRankings([entry({ scoreDate: '2026-10-10', score: 350 }), entry({ score: 200 }), entry({ content: 'ABL', score: 1000 }), entry({ scoreDate: '2026-10-16', score: 900 })], { start: '2026-10-01', end: '2026-10-18', view: 'condition', content: 'ABX', conditionKey: key }, 'me');
    expect(rows[0]).toMatchObject({ total: 350, recordDays: 1, lastDate: '2026-10-10' });
    expect(rows[0].entries).toHaveLength(1);
  });
  it('applies date range, content filter and each day of a period before totals', () => {
    const values = [entry(), entry({ scoreDate: '2026-10-16', score: 150 }), entry({ content: 'ABL', score: 50 }), entry({ content: 'Infinity Challenge', scoreDate: '2026-10-18', score: 75 }), entry({ scoreDate: '2026-10-09', score: 999 })];
    expect(buildScoreRankings(values, { ...range, view: 'sum', content: 'all' }, 'me')[0].total).toBe(375);
    expect(buildScoreRankings(values, { start: '2026-10-17', end: '2026-10-17', view: 'date', content: 'all' }, 'me')[0].total).toBe(150);
    expect(buildScoreRankings(values, { ...range, view: 'sum', content: 'ABX' }, 'me')[0].total).toBe(250);
  });
  it('formats numerical gaps with explicit signs, not achievement ratios', () => {
    expect([null, 0, 12800, -300].map(formatScoreDifference)).toEqual(['—', '0', '+12,800', '−300']);
  });
  it('imports scores, memos and frozen team facts privately without changing their source or release', () => {
    const snapshot = createManualTeamSnapshot('2026-10-17', 'ABX', []);
    snapshot.source = 'published'; snapshot.releaseId = 'release-old'; snapshot.releaseVersion = 4;
    snapshot.members[0] = { characterId: 'old-character', characterName: '당시 이름', appearanceId: 'old-uniform', appearanceName: '당시 유니폼', ctpId: 'rage', ctpGrade: 'brilliant', role: 'dealer', portraitUrl: '/old.png' };
    const record = withRecordTeamSnapshot({ ...createRecord('2026-10-17'), scores: { ABX: 700, ABL: 0, 'Infinity Challenge': 0 }, memos: { ABX: '기록 메모' } }, 'ABX', snapshot);
    const before = structuredClone(record);
    const imported = recordsToScoreEntries([record], 'me', '나', range);
    expect(imported).toHaveLength(1);
    expect(imported[0]).toMatchObject({ score: 700, memo: '기록 메모', isPublic: false, userId: 'me', teamSnapshot: snapshot });
    imported[0].teamSnapshot!.members[0]!.characterName = '다른 이름';
    expect(record).toEqual(before);
  });
  it('excludes empty, out-of-range and legacy unavailable records without deleting the originals', () => {
    const record = createRecord('2026-10-18'); record.scores.ABX = 99; record.scores['Infinity Challenge'] = 500;
    const before = structuredClone(record);
    expect(recordsToScoreEntries([record], 'me', '나', range).map((row) => row.content)).toEqual(['Infinity Challenge']);
    expect(recordsToScoreEntries([record], 'me', '나', { start: '2026-09-01', end: '2026-09-30' })).toEqual([]);
    expect(record).toEqual(before);
  });
});
