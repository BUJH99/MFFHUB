import { describe, expect, it } from 'vitest';
import type { PvpDeckMember } from './pvpDeckState';
import type { PvpRestrictionCharacter } from './pvpRestrictions';
import {
  applyZombieSlots, emptyZombieStore, formatZombieRemaining, nearestZombieTeam, normalizeZombieStore, parseZombieStore, setZombieCleared, setZombieConditions, setZombieTeam,
  zombieConditionsOf, zombieStageConditions, zombieStages, zombieTeamSlots, zombieWeekAt,
} from './zombieSurvival';

const member = (id: string): PvpDeckMember => ({ id, catalogId: id, name: id, portraitUrl: `/${id}.webp` });
const ban: PvpRestrictionCharacter = { id: 'app-hela', catalogId: 'hela', name: '헬라', kind: 'custom-banned', note: '' };
const weekKey = '2027-01-03';

describe('zombie survival week', () => {
  it('turns over on Sunday 00:00 KST', () => {
    expect(zombieWeekAt(Date.UTC(2026, 11, 26, 14, 59, 59)).key).toBe('2026-12-20');
    const week = zombieWeekAt(Date.UTC(2026, 11, 26, 15));
    expect(week).toEqual({ key: '2026-12-27', previousKey: '2026-12-20', endsAt: Date.UTC(2027, 0, 2, 15) });
  });

  it('matches the countdown the game showed on 2026-12-27 02:15 KST', () => {
    const now = Date.UTC(2026, 11, 26, 17, 15);
    expect(formatZombieRemaining(zombieWeekAt(now).endsAt - now)).toBe('6일 21시간');
    expect(formatZombieRemaining(3 * 3_600_000 + 5 * 60_000)).toBe('3시간 5분');
    expect(formatZombieRemaining(-1)).toBe('0분');
  });
});

describe('zombie survival conditions', () => {
  it('knows the captured week and leaves other weeks unfilled', () => {
    expect(zombieConditionsOf(emptyZombieStore(), weekKey)).toBeUndefined();
    const known = zombieConditionsOf(emptyZombieStore(), '2026-12-27')!;
    expect(known.lockedSkills).toEqual([4]);
    expect([5, 6].map((stage) => zombieStageConditions(known, stage).hazard)).toEqual(['', '폭탄']);
    expect([zombieStages[0], zombieStages[9]]).toEqual([{ stage: 1, attack: 0, defense: 0, hp: 0 }, { stage: 10, attack: 1980, defense: 10940, hp: 10940 }]);
  });

  it('applies a ban only from its stage, under both character ids', () => {
    const conditions = zombieConditionsOf(setZombieConditions(emptyZombieStore(), weekKey, { bans: [ban], bansFrom: 4 }), weekKey)!;
    expect(zombieStageConditions(conditions, 3).restrictedIds.size).toBe(0);
    expect([...zombieStageConditions(conditions, 4).restrictedIds]).toEqual(['app-hela', 'hela']);
  });

  it('keeps the cleared stage when conditions change and the other way round', () => {
    const store = setZombieCleared(setZombieConditions(setZombieCleared(emptyZombieStore(), weekKey, 2), weekKey, { lockedSkills: [1] }), weekKey, 3);
    expect(store.weeks[weekKey].cleared).toBe(3);
    expect(store.weeks[weekKey].conditions?.lockedSkills).toEqual([1]);
    expect(setZombieConditions(store, weekKey, { hazard: '독' }).weeks[weekKey].cleared).toBe(3);
  });
});

describe('zombie survival teams', () => {
  it('saves changed slots in place and drops a team that became empty', () => {
    const store = applyZombieSlots(emptyZombieStore(), 5, { 'zombie:5:0': member('a'), 'zombie:5:4': member('b') });
    expect(zombieTeamSlots(store, 5).map((slot) => slot.member?.id ?? null)).toEqual(['a', null, null, null, 'b']);
    expect(applyZombieSlots(store, 5, { 'zombie:5:0': null, 'zombie:5:4': null }).teams).toEqual({});
  });

  it('offers the closest lower team, then the closest higher one', () => {
    const store = [2, 4, 8].reduce((current, stage) => setZombieTeam(current, stage, [member('a')]), emptyZombieStore());
    expect([1, 4, 7, 10].map((stage) => nearestZombieTeam(store, stage))).toEqual([2, 2, 4, 8]);
    expect(nearestZombieTeam(emptyZombieStore(), 3)).toBeUndefined();
  });

  it('round-trips a saved store and drops malformed values', () => {
    const store = setZombieCleared(setZombieTeam(setZombieConditions(emptyZombieStore(), weekKey, { bans: [ban], hazard: '폭탄', hazardFrom: 6 }), 1, [member('a'), null, null, null, null]), weekKey, 1);
    expect(parseZombieStore(JSON.stringify(store))).toEqual(store);
    expect(parseZombieStore('{')).toEqual(emptyZombieStore());
    expect(normalizeZombieStore({ teams: { 1: [{ id: 'x' }], 11: [member('a')], z: 1 }, weeks: { bad: {}, [weekKey]: { conditions: { lockedSkills: [9, 2, 2], hazardFrom: 44 }, cleared: 12 } } }))
      .toEqual({ teams: {}, weeks: { [weekKey]: { conditions: { lockedSkills: [2], bans: [], bansFrom: 1, hazard: '', hazardFrom: 1 }, cleared: 0 } } });
  });
});
