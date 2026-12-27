import { describe, expect, it } from 'vitest';
import type { PvpDeckMember, PvpDeckSlot } from './pvpDeckState';
import { findTeamBattleCostOverflow, formatTeamBattleCost, normalizeTeamBattleCosts, setTeamBattleCost, sumTeamBattleCost, teamBattleCostKey } from './teamBattleCost';

const member = (id: string): PvpDeckMember => ({ id: `catalog-${id}`, catalogId: id, name: id, portraitUrl: `/${id}.webp` });
const team = (key: string, ...ids: (string | null)[]) => ({ key, slots: ids.map((id, slotIndex): PvpDeckSlot => ({ slotKey: `${key}:${slotIndex}`, slotIndex, member: id ? member(id) : null })) });
const costs = { a: 25, b: 35, c: 45, d: 20 };
const costOf = (entry: PvpDeckMember | null) => entry ? (costs as Record<string, number>)[teamBattleCostKey(entry, [])] : undefined;

describe('Team Battle costs', () => {
  it('keeps whole positive costs up to the limit and clears the rest', () => {
    expect(normalizeTeamBattleCosts({ a: 25.9, b: '35', c: 0, d: -5, e: 'x', f: 400 })).toEqual({ a: 25, b: 35, f: 100 });
    expect(normalizeTeamBattleCosts([1])).toEqual({});
    expect(setTeamBattleCost({ a: 25 }, 'b', '3 5')).toEqual({ a: 25, b: 35 });
    expect(setTeamBattleCost({ a: 25 }, 'a', '')).toEqual({});
  });

  it('counts missing costs instead of treating them as free', () => {
    expect(sumTeamBattleCost([member('a'), member('unknown'), null], costOf)).toEqual({ total: 25, missing: 1, over: false });
    expect(formatTeamBattleCost({ total: 25, missing: 1, over: false })).toBe('25+/100');
    expect(formatTeamBattleCost(sumTeamBattleCost([member('a'), member('b'), member('c')], costOf))).toBe('105/100');
  });

  it('allows exactly 100 and finds the team a change pushes over it', () => {
    const teams = [team('t1', 'b', 'c', 'd'), team('t2', 'a', 'b', null)];
    expect(findTeamBattleCostOverflow(teams, {}, {}, costOf)).toBeUndefined();
    // Trading d (20) for a (25) breaks the first team only.
    expect(findTeamBattleCostOverflow(teams, {}, { 't1:2': member('a'), 't2:0': member('d') }, costOf)).toMatchObject({ team: { key: 't1' }, sum: { total: 105 } });
  });

  it('lets a team that is already over get cheaper, never dearer', () => {
    const teams = [team('t1', 'c', 'c', 'c')];
    expect(findTeamBattleCostOverflow(teams, {}, { 't1:0': member('b') }, costOf)).toBeUndefined();
    expect(findTeamBattleCostOverflow(teams, { 't1:0': member('b') }, { 't1:0': member('c') }, costOf)).toBeDefined();
  });
});
