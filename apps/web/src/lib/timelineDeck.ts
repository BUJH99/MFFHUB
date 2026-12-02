import type { PvpDeckMember, PvpDeckSlot } from './pvpDeckState';
import { defaultPvpTier, normalizePvpTier } from './pvpTiers';

export type TimelineDeckTarget = 'main' | 'best';
export const timelineTierStorageKey = 'mff-data-hub:timeline-tier:v1';

export function parseTimelineTier(raw: string | null) {
  try { return normalizePvpTier(raw === null ? null : JSON.parse(raw)); }
  catch { return defaultPvpTier; }
}

export function getTimelineBestSlots(overrides: Readonly<Record<string, PvpDeckMember | null>>): PvpDeckSlot[] {
  return Array.from({ length: 3 }, (_, slotIndex) => {
    const slotKey = `Timeline Battle:best:${slotIndex}`;
    // BEST starts empty and never falls back to a main-deck member.
    return { slotKey, slotIndex, member: overrides[slotKey] ?? null };
  });
}

export function resetTimelineDeckOverrides<T>(overrides: Readonly<Record<string, T | null>>, target: TimelineDeckTarget): Record<string, T | null> {
  const keys = new Set(Array.from({ length: 3 }, (_, index) => `Timeline Battle:${target === 'best' ? 'best' : '0'}:${index}`));
  return Object.fromEntries(Object.entries(overrides).filter(([key]) => !keys.has(key)));
}

/** Fill BEST with the current main-deck members; empty main slots stay empty in BEST. */
export function copyTimelineLineupToBest<T>(overrides: Readonly<Record<string, T | null>>, mainSlots: readonly { slotIndex: number; member: T | null }[]): Record<string, T | null> {
  const next: Record<string, T | null> = { ...overrides };
  for (let slotIndex = 0; slotIndex < 3; slotIndex += 1) {
    next[`Timeline Battle:best:${slotIndex}`] = mainSlots.find((slot) => slot.slotIndex === slotIndex)?.member ?? null;
  }
  return next;
}

const timelineDateFormatter = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short' });

export function formatTimelineDate(date = new Date()): string {
  const parts = timelineDateFormatter.formatToParts(date);
  const value = (type: 'year' | 'month' | 'day' | 'weekday') => parts.find((part) => part.type === type)?.value ?? '';
  return `${value('year')}년 ${value('month')}월 ${value('day')}일 (${value('weekday')})`;
}
