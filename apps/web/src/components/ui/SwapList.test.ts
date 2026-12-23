import { describe, expect, it } from 'vitest';
import { swapOrder } from './SwapList';

describe('swapOrder', () => {
  const ids = ['a', 'b', 'c'];
  it('trades two places and leaves the rest', () => {
    expect(swapOrder(ids, 'a', 'c')).toEqual(['c', 'b', 'a']);
    expect(ids).toEqual(['a', 'b', 'c']);
  });
  it('returns the same order for an unknown or equal id', () => {
    expect(swapOrder(ids, 'a', 'a')).toBe(ids);
    expect(swapOrder(ids, 'a', 'x')).toBe(ids);
  });
});
