import { describe, expect, it } from 'vitest';
import { buildSavedScoreAnalysis, filterScoreDates, scoreAnalysisCsv, scoreModeSummary, scorePlotData } from './characterAnalysisRecords';
import { readAnalysisSource } from './characterAnalysis';
import { createMemoryStorage } from '../test/memoryStorage';
import { analysisCsv } from './analysisCsv';

const data = buildSavedScoreAnalysis([
  { date: '2026-10-01', scores: { ABX: 100, ABL: 0 }, combos: { ABX: ['a', 'b', 'c'] } },
  { date: '2026-10-03', scores: { ABX: 0, ABL: 200 } },
  { date: '2026-10-10', scores: { ABX: 300, ABL: null }, combos: { ABX: ['a', 'd'] } },
]);

describe('real saved score input analysis', () => {
  it('reads team ids saved by older versions as catalog ids', () => {
    const [row] = buildSavedScoreAnalysis([{ date: '2026-10-01', scores: { ABX: 1 }, combos: { ABX: ['luna-snow', 'phil-coulson', 'kang'] } }]).rows;
    expect(row.combos.ABX).toEqual(['lunasnow', 'philcoulson', 'kangtheconqueror']);
  });
  it('never invents today or default-zero rows when no records are saved', () => {
    expect(buildSavedScoreAnalysis(undefined).rows).toEqual([]);
    expect(buildSavedScoreAnalysis([]).rows).toEqual([]);
    expect(scoreModeSummary([], 'ABX')).toMatchObject({ count: 0, average: null, highest: null, latest: null });
  });

  it('preserves zero and missing as distinct observations and never adds modes together', () => {
    expect(data.rows[0].scores).toEqual({ ABX: 100, ABL: 0, 'Infinity Challenge': null });
    expect(scoreModeSummary(data.rows, 'ABX')).toMatchObject({ count: 2, zero: 1, missing: 0, highest: 300, lowest: 100, average: 200, median: 200, latest: 300, latestDate: '2026-10-10', completeTeams: 1, uniqueCharacters: 4 });
    expect(scoreModeSummary(data.rows, 'ABL')).toMatchObject({ count: 1, zero: 1, missing: 1, average: 200, highest: 200 });
  });

  it('uses positive input only for plot values and retains chronological spacing', () => {
    const plot = scorePlotData(data.rows, 'ABX');
    expect(plot.map(item => item.score)).toEqual([100, null, 300]);
    expect(plot[1].timestamp - plot[0].timestamp).toBe(2 * 86400000);
    expect(plot[2].timestamp - plot[1].timestamp).toBe(7 * 86400000);
  });

  it('finds the latest date independently of input order and rejects duplicate-member teams', () => {
    expect(scoreModeSummary([...data.rows].reverse(), 'ABX').latestDate).toBe('2026-10-10');
    const duplicate = buildSavedScoreAnalysis([{ date: '2026-10-17', scores: { ABX: 10 }, combos: { ABX: ['a', 'a', 'b'] } }]);
    expect(scoreModeSummary(duplicate.rows, 'ABX').completeTeams).toBe(0);
  });

  it('rejects impossible dates and malformed values rather than coercing them to zero', () => {
    const result = buildSavedScoreAnalysis([
      { date: '2026-02-30', scores: { ABX: 4 } }, { date: 'bad' }, null,
      { date: '2026-10-17', scores: { ABX: '', ABL: -1, 'Infinity Challenge': true } },
    ]);
    expect(result.invalidRows).toBe(3);
    expect(result.rows[0].scores).toEqual({ ABX: null, ABL: null, 'Infinity Challenge': null });
  });

  it('keeps the last saved row for each duplicate date and reports the exclusion', () => {
    const result = buildSavedScoreAnalysis([{ date: '2026-10-17', scores: { ABX: 100 } }, { date: '2026-10-17', scores: { ABX: 200 } }]);
    expect(result.duplicateDates).toBe(1);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].scores.ABX).toBe(200);
  });

  it('filters inclusive date ranges and rejects reversed or malformed ranges', () => {
    expect(filterScoreDates(data.rows, '2026-10-03', '2026-10-10').map(item => item.date)).toEqual(['2026-10-03', '2026-10-10']);
    expect(filterScoreDates(data.rows, '2026-10-10', '2026-10-01')).toEqual([]);
    expect(filterScoreDates(data.rows, 'bad', '')).toEqual([]);
    expect(filterScoreDates(data.rows, '', '')).toHaveLength(3);
  });

  it('exports all modes individually with zero/missing interpretation visible', () => {
    const csv = scoreAnalysisCsv(data.rows);
    expect(csv.split('\r\n')).toHaveLength(10);
    expect(csv).toContain('"2026-10-01","ABX","100","양수 입력"');
    expect(csv).toContain('"2026-10-01","ABL","0","0값 · 미입력 가능"');
    expect(csv).toContain('"2026-10-01","Infinity Challenge","","미입력"');
  });

  it('reads arrays from the explicit score key without a fallback source', () => {
    const storage = createMemoryStorage({ scores: JSON.stringify([{ date: '2026-10-17', scores: { ABX: 50 } }]) });
    expect(readAnalysisSource(storage, 'scores', 'array').status).toBe('ready');
    expect(readAnalysisSource(storage, 'scores', 'object').status).toBe('invalid');
    expect(storage.length).toBe(1);
  });

  it('neutralizes leading-space formulas, quotes and newlines in every export', () => {
    const csv = analysisCsv(['A'], [['  =1+1'], ['hello,"world"'], ['a\nb'], [null]]);
    expect(csv).toContain('"\'  =1+1"');
    expect(csv).toContain('"hello,""world"""');
    expect(csv).toContain('"a\nb"');
    expect(csv.endsWith('""')).toBe(true);
  });
});
