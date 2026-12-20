import { describe, expect, it } from 'vitest';
import { uruSlotIndexes, type UruSlotValue } from './myCharacterBuild';
import { canPlaceUru, fillEmptyUru, layoutUruPreset, uruLineOf, uruRuleViolations } from './uruRules';

const empty = (): UruSlotValue[] => uruSlotIndexes.map(() => 'none');
const energy: UruSlotValue = 'normal:energy-attack';
const magic: UruSlotValue = 'odin:magic';

describe('uru gear line rules', () => {
  it('groups slots 1–5, 6–10, 11–15 and 16–20 into one line each', () => {
    expect([0, 4, 5, 9, 10, 19].map(uruLineOf)).toEqual([0, 0, 1, 1, 2, 3]);
  });

  it('allows the same normal uru twice and the same blessing once per line', () => {
    const slots = empty();
    slots[0] = energy; slots[1] = energy; slots[2] = magic;
    expect(canPlaceUru(slots, 3, energy)).toBe(false);
    expect(canPlaceUru(slots, 3, magic)).toBe(false);
    expect(canPlaceUru(slots, 3, 'odin:amplify')).toBe(true);
    expect(canPlaceUru(slots, 5, energy)).toBe(true);
    expect(canPlaceUru(slots, 1, energy)).toBe(true);
    expect(canPlaceUru(slots, 3, 'none')).toBe(true);
  });

  it('flags every slot of a value that overflows its line', () => {
    const slots = empty();
    slots[0] = energy; slots[1] = energy; slots[2] = energy; slots[5] = magic; slots[6] = magic; slots[10] = energy;
    expect([...uruRuleViolations(slots)]).toEqual([0, 1, 2, 5, 6]);
  });

  it('fills empty slots only where the line has room', () => {
    const filled = fillEmptyUru(empty(), energy);
    expect(filled.filter((slot) => slot === energy)).toHaveLength(8);
    expect(uruRuleViolations(filled).size).toBe(0);
    expect(fillEmptyUru(empty(), magic).filter((slot) => slot === magic)).toHaveLength(4);
  });

  it('lays out a full preset within the line limits', () => {
    const slots = layoutUruPreset([[energy, 8], ['normal:critical-damage', 6], ['normal:ignore-defense', 2], [magic, 2], ['odin:amplify', 2]]);
    expect(slots.filter((slot) => slot !== 'none')).toHaveLength(20);
    expect(uruRuleViolations(slots).size).toBe(0);
    expect(slots.slice(0, 2)).toEqual([energy, energy]);
  });
});
