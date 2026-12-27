import { describe, expect, it } from 'vitest';
import { handPuzzleView } from '../ui/store';
import { candidatesFor, enumerateHands, handAt } from './candidates';
import { explainHand, handLevel, neighborPasses } from './puzzles';
import { ALL_TILES, color } from './tiles';
import type { Clue, PlayerView } from './types';

/** Slots are green, pink, blue, red, orange. Nothing is visible except what the clues used. */
const position = (clues: readonly Clue[]): PlayerView => ({
  me: 0,
  phase: 'reveal',
  toAct: null,
  myColors: [0, 1, 2, 3, 4],
  others: [],
  clues: { 0: clues },
  pool: [],
  supplyCounts: [11, 11, 11, 11, 11],
  eliminated: [],
  wrongGuesses: [],
  myHand: null,
  winner: null,
});

const below = (tile: number, notch: 0 | 1 | 2 | 3 | 4 | 5): Clue => ({ kind: 'categorize', tile, notch });

describe('neighborPasses', () => {
  it('is zero when every tile is settled by its own clues', () => {
    // 1, 7, 13, 19, 25
    const view = position([below(6, 1), below(12, 2), below(18, 3), below(24, 4), below(30, 5)]);
    expect(neighborPasses(view)).toBe(0);
    expect(handLevel(view)).toBe('easy');
  });

  it('counts how far one tile has to be carried to the others', () => {
    // Every number is below 10, so the tiles are 1 or 6, 2 or 7, 3 or 8, 4 or 9, and 5. The 5
    // settles tile 4, which settles tile 3, and so on.
    const view = position([below(10, 5)]);
    expect(neighborPasses(view)).toBe(4);
    expect(handLevel(view)).toBe('hard');
    expect(handAt(candidatesFor(view), 0)).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('explainHand', () => {
  it('covers all twelve numbers of each color, with clues that really rule them out', () => {
    for (let seed = 0; seed < 60; seed++) {
      const view = handPuzzleView(seed);
      const hand = handAt(candidatesFor(view), 0);
      const tiles = explainHand(view);
      expect(tiles.map((t) => t.tile)).toEqual(hand);
      for (const { slot, tile, visible, ruledOut } of tiles) {
        const numbers = [tile, ...visible, ...ruledOut.flatMap((group) => group.tiles)];
        expect(numbers.sort((a, b) => a - b)).toEqual(
          ALL_TILES.filter((n) => color(n) === view.myColors[slot]),
        );
        const seen = new Set(tiles.flatMap((t) => t.visible));
        for (const { clues, tiles: out } of ruledOut) {
          const fitting = enumerateHands(view.myColors, seen, clues);
          for (const n of out)
            expect(fitting.data.includes(n)).toBe(false);
        }
      }
    }
  });

  it('refuses a position with more than one hand', () => {
    expect(() => explainHand(position([]))).toThrow();
  });
});
