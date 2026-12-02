import type { OtherworldLeagueId } from './otherworldDeck';
import { normalizePvpScore } from './pvpScoreInput';
import { defaultPvpTier, normalizePvpTier } from './pvpTiers';

export const otherworldSettingsStorageKey = 'mff-data-hub:otherworld-settings:v1';
export const otherworldSettingsUpdatedEvent = 'mff-data-hub:otherworld-settings-updated';

export type OtherworldSettings = {
  score: number | null;
  league: OtherworldLeagueId;
};

export function createEmptyOtherworldSettings(): OtherworldSettings {
  return { score: null, league: defaultPvpTier };
}

export function parseOtherworldSettings(raw: string | null): OtherworldSettings {
  const empty = createEmptyOtherworldSettings();
  if (raw === null) return empty;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return empty;
    const value = parsed as Record<string, unknown>;
    const score = normalizePvpScore(value.score);
    const league = normalizePvpTier(value.league);
    return { score, league };
  } catch {
    return empty;
  }
}

