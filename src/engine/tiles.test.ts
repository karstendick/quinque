import { describe, expect, it } from 'vitest';
import { must } from './must';
import { nextPlayer, turnOrder } from './rules';
import { ALL_TILES, color, mapFive, playerIds, toFive, toHand } from './tiles';

describe('typed helpers', () => {
  it('sort five tiles into a hand, and refuse any other number of them', () => {
    expect(toHand([31, 2, 60, 14, 23])).toEqual([2, 14, 23, 31, 60]);
    for (const bad of [[], [1, 2, 3, 4], [1, 2, 3, 4, 5, 6]])
      expect(() => toHand(bad)).toThrow();
  });
  it('map five entries in order, and accept only five', () => {
    expect(mapFive([1, 2, 3, 4, 5], (n) => n * 2)).toEqual([2, 4, 6, 8, 10]);
    expect(toFive([1, 2, 3, 4, 5])).toEqual([1, 2, 3, 4, 5]);
    expect(toFive([1, 2, 3, 4])).toBeNull();
    expect(toFive([1, 2, 3, 4, 5, 6])).toBeNull();
  });
  it('give every tile one of five colors', () => {
    expect(new Set(ALL_TILES.map(color))).toEqual(new Set([0, 1, 2, 3, 4]));
  });
  it('list players in seat and turn order', () => {
    expect(playerIds(3)).toEqual([0, 1, 2]);
    expect(turnOrder(1, 4)).toEqual([1, 2, 3, 0]);
    expect(turnOrder(2, 3)).toEqual([2, 0, 1]);
    expect(nextPlayer(1, 4, [2, 3])).toBe(0);
    expect(nextPlayer(1, 2, [0])).toBe(1);
  });
  it('fail loudly on a missing value, but not on 0 or null', () => {
    expect(() => must(undefined)).toThrow();
    expect(must(0)).toBe(0);
    expect(must(null)).toBeNull();
  });
});
