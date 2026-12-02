/** Blank is unknown, zero is a real score, and undefined means invalid input. */
export function parsePvpScoreInput(raw: string): number | null | undefined {
  const value = raw.trim();
  if (value === '') return null;
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(value)) return undefined;
  const score = Number(value.replaceAll(',', ''));
  return Number.isSafeInteger(score) && score >= 0 ? score : undefined;
}

export function normalizePvpScore(value: unknown): number | null {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value >= 0 ? value : null;
  return typeof value === 'string' ? parsePvpScoreInput(value) ?? null : null;
}

export function adjustPvpScore(score: number | null, delta: -1 | 1): number {
  return Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, (score ?? 0) + delta));
}

const scoreFormatter = new Intl.NumberFormat('ko-KR');

export function formatPvpScore(score: number | null): string {
  return score === null ? '' : scoreFormatter.format(score);
}
