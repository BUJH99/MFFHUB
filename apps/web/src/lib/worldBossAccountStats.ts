export const worldBossAccountStatsStorageKey = 'mff-data-hub:world-boss-account-stats:v1';

export type WorldBossAccountStats = {
  raidLevel: string;
  valor: string;
};

// Input/storage safety ceiling only, not a claimed in-game level/stat limit.
const maximumAccountValue = 999_999_999;

export function createEmptyWorldBossAccountStats(): WorldBossAccountStats {
  return { raidLevel: '', valor: '' };
}

function readNonnegativeInteger(value: unknown): number | undefined {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^\d+$/.test(trimmed)) return undefined;
    const number = Number(trimmed);
    return Number.isSafeInteger(number) && number >= 0 ? number : undefined;
  }
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

/** Reject invalid/out-of-range input as blank; never strip, round, or clamp it. */
export function sanitizeWorldBossAccountValue(value: string): string {
  const number = readNonnegativeInteger(value);
  return number !== undefined && number <= maximumAccountValue ? String(number) : '';
}

export function parseWorldBossAccountStats(raw: string | null): WorldBossAccountStats {
  if (raw === null) return createEmptyWorldBossAccountStats();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return createEmptyWorldBossAccountStats();
    const stored = parsed as Record<string, unknown>;
    const normalize = (value: unknown) => {
      const number = readNonnegativeInteger(value);
      return number !== undefined && number <= maximumAccountValue ? String(number) : '';
    };
    return { raidLevel: normalize(stored.raidLevel), valor: normalize(stored.valor) };
  } catch {
    return createEmptyWorldBossAccountStats();
  }
}

export function getWorldBossConquestSummary(
  bossIds: readonly string[],
  progress: Readonly<Record<string, { conquestLevel?: unknown }>>,
): { total: number | null; recorded: number; bossCount: number } {
  const uniqueBossIds = new Set(bossIds);
  let total = 0n;
  let recorded = 0;

  for (const bossId of uniqueBossIds) {
    if (!Object.prototype.hasOwnProperty.call(progress, bossId)) continue;
    const row = progress[bossId];
    if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
    const value = readNonnegativeInteger(row.conquestLevel);
    if (value === undefined) continue;
    total += BigInt(value);
    recorded += 1;
  }

  // Current UI entries are at most 999, but corrupted/imported snapshots must
  // not produce a rounded total if their aggregate exceeds JS safe integers.
  return {
    total: recorded > 0 && total <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(total) : null,
    recorded,
    bossCount: uniqueBossIds.size,
  };
}
