import { toCatalogCharacterId } from './allianceBattleSheet';
import { isRecord } from './valueGuards';
import { analysisCsv } from './analysisCsv';
import { pveWeeklyModes, type PveWeeklyContent } from './scoreDisplay';

export const scoreAnalysisStorageKey = 'mff-data-hub:alliance-score-analysis:v1';
export type SavedScoreRow = { date: string; timestamp: number; scores: Record<PveWeeklyContent, number | null>; combos: Record<PveWeeklyContent, string[]> };
export type SavedScoreAnalysis = { rows: SavedScoreRow[]; invalidRows: number; duplicateDates: number };
export const emptyScoreAnalysis: SavedScoreAnalysis = { rows: [], invalidRows: 0, duplicateDates: 0 };
export function scoreAnalysisCsv(rows: readonly SavedScoreRow[]) {
  return analysisCsv(['날짜', '모드', '저장 점수', '값 상태', '조합 ID 1', '조합 ID 2', '조합 ID 3'], rows.flatMap(row => pveWeeklyModes.map(({ content }) => [
    row.date, content, row.scores[content], row.scores[content] === null ? '미입력' : row.scores[content] === 0 ? '0값 · 미입력 가능' : '양수 입력',
    row.combos[content][0], row.combos[content][1], row.combos[content][2],
  ])));
}

function dateTimestamp(value: unknown): number | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const timestamp = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value ? timestamp : null;
}
function scoreValue(value: unknown) {
  if (typeof value !== 'number' && (typeof value !== 'string' || value.trim() === '')) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 0 ? number : null;
}

/** Descriptive input history, not comparable-condition combat performance. */
export function buildSavedScoreAnalysis(value: unknown): SavedScoreAnalysis {
  if (!Array.isArray(value)) return { ...emptyScoreAnalysis, rows: [] };
  let invalidRows = 0, duplicateDates = 0;
  const byDate = new Map<string, SavedScoreRow>();
  for (const raw of value) {
    if (!isRecord(raw)) { invalidRows += 1; continue; }
    const timestamp = dateTimestamp(raw.date);
    if (timestamp === null) { invalidRows += 1; continue; }
    const sourceScores = isRecord(raw.scores) ? raw.scores : {};
    const sourceCombos = isRecord(raw.combos) ? raw.combos : {};
    const scores = {} as SavedScoreRow['scores'], combos = {} as SavedScoreRow['combos'];
    for (const { content } of pveWeeklyModes) {
      scores[content] = scoreValue(sourceScores[content]);
      const combo = sourceCombos[content];
      combos[content] = Array.isArray(combo) ? combo.slice(0, 3).filter((id): id is string => typeof id === 'string' && id.trim() !== '').map(id => toCatalogCharacterId(id) ?? id.trim()) : [];
    }
    const date = raw.date as string;
    if (byDate.has(date)) duplicateDates += 1;
    byDate.set(date, { date, timestamp, scores, combos });
  }
  return { rows: [...byDate.values()].sort((a, b) => a.timestamp - b.timestamp), invalidRows, duplicateDates };
}

export function filterScoreDates(rows: readonly SavedScoreRow[], from: string, to: string) {
  if ((from && dateTimestamp(from) === null) || (to && dateTimestamp(to) === null) || (from && to && from > to)) return [];
  return rows.filter(row => (!from || row.date >= from) && (!to || row.date <= to));
}
export function scoreModeSummary(rows: readonly SavedScoreRow[], mode: PveWeeklyContent) {
  const positive = rows.filter(row => row.scores[mode] !== null && row.scores[mode]! > 0);
  const values = positive.map(row => row.scores[mode]!).sort((a, b) => a - b);
  const count = values.length;
  const latest = positive.reduce<SavedScoreRow | undefined>((current, row) => !current || row.timestamp > current.timestamp ? row : current, undefined);
  return {
    mode, count, zero: rows.filter(row => row.scores[mode] === 0).length, missing: rows.filter(row => row.scores[mode] === null).length,
    highest: count ? values[count - 1] : null, lowest: count ? values[0] : null,
    average: count ? values.reduce((sum, value) => sum + value, 0) / count : null,
    median: count ? (values[Math.floor((count - 1) / 2)] + values[Math.ceil((count - 1) / 2)]) / 2 : null,
    latest: latest?.scores[mode] ?? null, latestDate: latest?.date ?? null,
    completeTeams: positive.filter(row => row.combos[mode].length === 3 && new Set(row.combos[mode]).size === 3).length,
    uniqueCharacters: new Set(positive.flatMap(row => row.combos[mode])).size,
  };
}
export function scorePlotData(rows: readonly SavedScoreRow[], mode: PveWeeklyContent) {
  return rows.map(row => ({ date: row.date, timestamp: row.timestamp, score: row.scores[mode] !== null && row.scores[mode]! > 0 ? row.scores[mode] : null }));
}
