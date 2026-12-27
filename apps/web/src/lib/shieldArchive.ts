/** 쉴드 아카이브 효과: account-wide instinct points that apply to every owned hero.
    The maximums were read from the in-game screen. The game shows bare points there, so what a point is worth
    (for example as a percentage) is unknown and the values feed no other calculation. */
export const shieldArchiveStats = [
  { id: 'attack', label: '천성 공격력 증가', max: 4950, side: 'offense' },
  { id: 'accuracy', label: '천성 추가 명중 증가', max: 1100, side: 'offense' },
  { id: 'criticalRate', label: '천성 치명타율 증가', max: 1100, side: 'offense' },
  { id: 'criticalDamage', label: '천성 치명타 피해율 증가', max: 1295, side: 'offense' },
  { id: 'defense', label: '천성 방어력 증가', max: 5000, side: 'defense' },
  { id: 'dodge', label: '천성 회피율 증가', max: 1100, side: 'defense' },
  { id: 'criticalDefense', label: '천성 치명타 방어 증가', max: 1150, side: 'defense' },
  { id: 'criticalDamageReduction', label: '천성 치명타 피해 감소율 증가', max: 1280, side: 'defense' },
] as const;

export type ShieldArchiveStat = (typeof shieldArchiveStats)[number];
export type ShieldArchiveStatId = ShieldArchiveStat['id'];
export type ShieldArchiveSide = ShieldArchiveStat['side'];
export type ShieldArchive = Record<ShieldArchiveStatId, number>;

const clampTo = (value: number, max: number) => Math.min(max, Math.max(0, Math.trunc(value)));

export function normalizeShieldArchive(value: unknown): ShieldArchive {
  const saved = value && typeof value === 'object' ? value as Partial<Record<ShieldArchiveStatId, unknown>> : {};
  return Object.fromEntries(shieldArchiveStats.map(({ id, max }) => {
    const number = Number(saved[id]);
    return [id, Number.isFinite(number) ? clampTo(number, max) : 0];
  })) as ShieldArchive;
}

export const createDefaultShieldArchive = () => normalizeShieldArchive(null);

/** Typed text → a value inside 0…max; null means the text is not a usable number and the saved value stays. */
export function parseShieldArchiveInput(text: string, max: number): number | null {
  const compact = text.replace(/[\s,]/g, '');
  if (!compact) return 0;
  return /^\d+(\.\d*)?$/.test(compact) ? clampTo(Number(compact), max) : null;
}

/** Whole percent that reaches 100 only at the maximum. */
export const shieldArchivePercent = (ratio: number) => ratio >= 1 ? 100 : Math.min(99, Math.round(ratio * 100));

export function summarizeShieldArchive(archive: ShieldArchive) {
  // Every stat has its own scale, so the averages are taken over ratios, never over points.
  const average = (stats: readonly ShieldArchiveStat[]) => shieldArchivePercent(stats.reduce((sum, { id, max }) => sum + archive[id] / max, 0) / stats.length);
  return {
    total: average(shieldArchiveStats),
    offense: average(shieldArchiveStats.filter(({ side }) => side === 'offense')),
    defense: average(shieldArchiveStats.filter(({ side }) => side === 'defense')),
    full: shieldArchiveStats.filter(({ id, max }) => archive[id] >= max).length,
  };
}
