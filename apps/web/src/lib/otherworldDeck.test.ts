import { describe, expect, it } from 'vitest';
import { isOtherworldSlotRestricted, otherworldLeagues, resetOtherworldRowOverrides, type OtherworldDeckSlot } from './otherworldDeck';

describe('Otherworld deck groups', () => {
  it('maps the six leagues to the two independent deck rows', () => {
    expect(otherworldLeagues.map(({ id, rowIndex }) => [id, rowIndex])).toEqual([
      ['bronze', 0], ['silver', 0], ['gold', 0], ['platinum', 0], ['vibranium', 1], ['challenger', 1],
    ]);
  });

  it('resets all five slots in only the requested row without mutating saved values', () => {
    const overrides = Object.fromEntries([0, 1].flatMap((row) => Array.from({ length: 5 }, (_, slot) => [`Otherworld:${row}:${slot}`, { id: `${row}-${slot}` }])));
    const before = structuredClone(overrides);
    const reset = resetOtherworldRowOverrides(overrides, 0);
    expect(Object.keys(reset)).toEqual(Array.from({ length: 5 }, (_, slot) => `Otherworld:1:${slot}`));
    expect(overrides).toEqual(before);
    expect(reset['Otherworld:1:4']).toBe(overrides['Otherworld:1:4']);
  });

  it('preserves the lower-league row, unrelated modes, and unknown future keys', () => {
    const overrides = { 'Otherworld:0:0': 'lower', 'Otherworld:1:0': 'upper', 'Timeline Battle:1:0': 'timeline', 'Otherworld:10:0': 'future' };
    expect(resetOtherworldRowOverrides(overrides, 1)).toEqual({ 'Otherworld:0:0': 'lower', 'Timeline Battle:1:0': 'timeline', 'Otherworld:10:0': 'future' });
  });

  it('handles an uncustomized row and repeated resets', () => {
    expect(resetOtherworldRowOverrides({}, 0)).toEqual({});
    const first = resetOtherworldRowOverrides({ 'Otherworld:1:1': 'saved' }, 1);
    expect(resetOtherworldRowOverrides(first, 1)).toEqual(first);
  });

  it('flags a restriction only in the Vibranium-Challenger deck', () => {
    const slot: OtherworldDeckSlot = { slotKey: 'Otherworld:1:0', teamIndex: 1, slotIndex: 0, member: { id: 'jean-grey', catalogId: 'jean', name: '진 그레이', portraitUrl: '/jean.webp' } };
    const restricted = new Set(['jean-grey']);
    expect(isOtherworldSlotRestricted(slot, restricted)).toBe(true);
    expect(isOtherworldSlotRestricted(slot, new Set(['catalog-jean']))).toBe(true);
    expect(isOtherworldSlotRestricted({ ...slot, teamIndex: 0 }, restricted)).toBe(false);
    expect(isOtherworldSlotRestricted(slot, new Set())).toBe(false);
    expect(isOtherworldSlotRestricted({ ...slot, member: null }, restricted)).toBe(false);
  });
});
