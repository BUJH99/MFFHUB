import type { PvpScoreContent } from './scoreDisplay';

export type PvpDeckMember = {
  id: string;
  catalogId?: string;
  name: string;
  portraitUrl: string;
  uniformName?: string;
  uniformImageUrl?: string;
};

export type PvpDeckSlot = {
  slotKey: string;
  slotIndex: number;
  member: PvpDeckMember | null;
};

export type PvpTeamSlot = PvpDeckSlot & { teamIndex: number };
export type PvpDeckRow = { rowKey: string; rowLabel?: string; members: PvpTeamSlot[] };
export type PvpDeckOverrides = Record<string, PvpDeckMember | null>;
export type PvpDeckOverrideStore = Partial<Record<PvpScoreContent, PvpDeckOverrides>>;

export const pvpDeckStorageKey = 'mff-data-hub:pvp-deck-customizations:v1';
export const pvpDeckUpdatedEvent = 'mff-data-hub:pvp-deck-customizations-updated';

export function parsePvpDeckOverrideStore(raw: string | null): PvpDeckOverrideStore {
  try {
    const value: unknown = JSON.parse(raw ?? '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value as PvpDeckOverrideStore : {};
  } catch {
    return {};
  }
}

/** A missing override uses the preset; an explicit null is an intentionally empty slot. */
export function resolvePvpDeckMember<T>(
  overrides: Readonly<Record<string, T | null>>,
  slotKey: string,
  fallback: T | null,
): T | null {
  return Object.prototype.hasOwnProperty.call(overrides, slotKey) ? overrides[slotKey] ?? null : fallback;
}

/** Undo one write: only the slots it changed go back, later edits elsewhere stay. */
export function revertPvpDeckChanges(current: PvpDeckOverrides, before: PvpDeckOverrides, after: PvpDeckOverrides): PvpDeckOverrides {
  const next = { ...current };
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (key in before) {
      if (before[key] !== after[key]) next[key] = before[key];
    } else delete next[key];
  }
  return next;
}
