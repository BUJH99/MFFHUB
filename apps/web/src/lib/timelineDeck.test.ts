import { describe, expect, it } from 'vitest';
import type { PvpDeckMember } from './pvpDeckState';
import { copyTimelineLineupToBest, formatTimelineDate, getTimelineBestSlots, parseTimelineTier, resetTimelineDeckOverrides } from './timelineDeck';

const member: PvpDeckMember = { id: 'catalog-jean-grey', catalogId: 'jean-grey', name: '진 그레이', portraitUrl: '/jean.webp', uniformName: 'Marvel Girl' };

describe('Timeline independent main and BEST decks', () => {
  it('restores a separately saved tier and safely defaults for legacy data', () => {
    expect(parseTimelineTier(JSON.stringify('challenger'))).toBe('challenger');
    expect(parseTimelineTier(null)).toBe('vibranium');
    expect(parseTimelineTier('damaged')).toBe('vibranium');
    expect(parseTimelineTier(JSON.stringify('unknown'))).toBe('vibranium');
  });

  it('formats the visible day in Korea rather than the runtime timezone', () => {
    expect(formatTimelineDate(new Date('2026-10-16T14:59:00Z'))).toBe('2026년 10월 16일 (금)');
    expect(formatTimelineDate(new Date('2026-10-16T15:00:00Z'))).toBe('2026년 10월 17일 (토)');
  });

  it('starts BEST empty without mirroring stored main-deck slots', () => {
    const best = getTimelineBestSlots({ 'Timeline Battle:0:0': member });
    expect(best.map((value) => value.slotKey)).toEqual(['Timeline Battle:best:0', 'Timeline Battle:best:1', 'Timeline Battle:best:2']);
    expect(best.map((value) => value.member)).toEqual([null, null, null]);
  });

  it('reads only independent BEST slots and preserves them through a storage round trip', () => {
    const bestMember = { ...member, uniformName: 'Dark Phoenix' };
    const stored = { 'Timeline Battle:0:0': member, 'Timeline Battle:best:0': bestMember, 'Timeline Battle:best:2': null };
    const restored = JSON.parse(JSON.stringify(stored));
    expect(getTimelineBestSlots(restored).map((value) => value.member)).toEqual([bestMember, null, null]);
    restored['Timeline Battle:0:0'] = null;
    expect(getTimelineBestSlots(restored)[0].member).toEqual(bestMember);
    restored['Timeline Battle:best:0'] = member;
    expect(restored['Timeline Battle:0:0']).toBeNull();
  });

  it('resets the main deck without deleting BEST, unknown entries, or mutating the input', () => {
    const stored = { 'Timeline Battle:0:0': member, 'Timeline Battle:0:1': null, 'Timeline Battle:0:2': member, 'Timeline Battle:best:0': member, 'future-slot': member };
    const reset = resetTimelineDeckOverrides(stored, 'main');
    expect(reset).toEqual({ 'Timeline Battle:best:0': member, 'future-slot': member });
    expect(stored['Timeline Battle:0:0']).toBe(member);
  });

  it('resets only BEST and never refills cleared BEST slots from the main deck', () => {
    const stored = { 'Timeline Battle:0:0': member, 'Timeline Battle:best:0': member, 'Timeline Battle:best:1': member, 'Timeline Battle:best:2': null };
    const reset = resetTimelineDeckOverrides(stored, 'best');
    expect(reset).toEqual({ 'Timeline Battle:0:0': member });
    expect(getTimelineBestSlots(reset).every((value) => value.member === null)).toBe(true);
    expect(stored['Timeline Battle:best:0']).toBe(member);
  });

  it('copies the main deck into BEST without changing main slots or other entries', () => {
    const overrides = { 'Timeline Battle:0:0': member, other: null, 'Timeline Battle:best:2': member };
    const next = copyTimelineLineupToBest(overrides, [{ slotIndex: 0, member }, { slotIndex: 1, member: null }]);
    expect(getTimelineBestSlots(next).map((slot) => slot.member)).toEqual([member, null, null]);
    expect(next['Timeline Battle:0:0']).toBe(member);
    expect(next).toHaveProperty('other', null);
    expect(overrides['Timeline Battle:best:2']).toBe(member);
  });
});
