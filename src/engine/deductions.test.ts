import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { candidatesFor, enumerateHands, excludedTiles } from './candidates';
import { ASSIST, autoCrossed } from './coach';
import { groupByClues, missedDeductions, smallestClueSet } from './deductions';
import { type ArbGame, active, arbGame, playRandomly } from './testing';
import { ALL_TILES } from './tiles';
import type { Clue, PlayerView, Tile } from './types';
import { viewFor } from './view';

const arbCrossed = fc.uniqueArray(fc.integer({ min: 1, max: 60 }));

/** What each player still in can see after random play, wrong guesses included. */
function finalViews(g: ArbGame): PlayerView[] {
  const s = playRandomly(g, 0.08).states.at(-1)!;
  return active(s).map((p) => viewFor(s, p));
}

/** The numbers these clues leave possible, found by listing every hand. */
const possibleWith = (view: PlayerView, clues: readonly Clue[]): Set<Tile> =>
  new Set(enumerateHands(view.myColors, excludedTiles(view), clues).data);

/** Every way to choose this many clues. */
function choose(clues: readonly Clue[], size: number): Clue[][] {
  if (size === 0)
    return [[]];
  return clues.flatMap((clue, i) =>
    choose(clues.slice(i + 1), size - 1).map((rest) => [clue, ...rest]),
  );
}

/** Tries every smaller set of clues for every deduction, and returns the sizes that came up. */
function checkNoSmallerSet(g: ArbGame): number[] {
  // At most seven clues each, so that every smaller set can be tried.
  const steps = Math.min(g.steps, g.config.players * 14);
  return finalViews({ ...g, steps }).flatMap((view) => {
    const all = view.clues[view.me]!;
    const possibleBySize = all.map((_, size) =>
      choose(all, size).map((clues) => possibleWith(view, clues)),
    );
    return missedDeductions(view, []).map(({ tile, clues }) => {
      // Adding a clue never makes a number possible again, so one size down is enough.
      for (const possible of possibleBySize[clues.length - 1] ?? [])
        expect(possible.has(tile)).toBe(true);
      return clues.length;
    });
  });
}

// Colors by slot: blue, orange, pink, red, green.
const example: PlayerView = {
  me: 0,
  phase: 'reveal',
  toAct: 0,
  myColors: [2, 4, 1, 3, 0],
  others: [{ id: 1, hand: [17, 23, 29, 35, 46] }],
  clues: { 0: [], 1: [] },
  pool: [19, 21, 28, 37, 50],
  supplyCounts: [9, 9, 9, 9, 9],
  eliminated: [],
  wrongGuesses: [],
  myHand: null,
  winner: null,
};

describe('smallestClueSet', () => {
  it('needs no clue for a number the order of the colors rules out', () => {
    // Four higher numbers must follow the blue tile, so it cannot be 58.
    expect(smallestClueSet(example, 58)).toEqual([]);
    expect(smallestClueSet(example, 3)).toBeNull();
  });

  it('needs no clue for a number that is visible or was named in a wrong guess', () => {
    expect(smallestClueSet(example, 37)).toEqual([]);
    expect(smallestClueSet(example, 13)).toBeNull();
    const guessed: PlayerView = {
      ...example,
      wrongGuesses: [{ player: 1, numbers: [13, 25, 27, 34, 36] }],
    };
    expect(smallestClueSet(guessed, 13)).toEqual([]);
  });

  it('leaves out clues that do not help', () => {
    const useless: Clue = { kind: 'categorize', tile: 60, notch: 5 };
    const helpful: Clue = { kind: 'categorize', tile: 28, notch: 0 };
    const view = { ...example, clues: { 0: [useless, helpful], 1: [] } };
    expect(smallestClueSet(view, 3)).toEqual([helpful]);
  });

  it('combines clues when no single one is enough', () => {
    // The first tile is above 5 and has one dot, so it is at least 18, which leaves no room for 14.
    const above: Clue = { kind: 'categorize', tile: 5, notch: 0 };
    const oneDot: Clue = { kind: 'compare', tile: 1, slot: 0, same: true };
    const view = { ...example, clues: { 0: [above, oneDot], 1: [] } };
    expect(smallestClueSet(view, 14)).toEqual([above, oneDot]);
  });

  it('finds a set exactly when the number is impossible, and the set rules it out', () => {
    fc.assert(
      fc.property(arbGame, (g) => {
        for (const view of finalViews(g)) {
          const possible = possibleWith(view, view.clues[view.me]!);
          for (const n of ALL_TILES) {
            const clues = smallestClueSet(view, n);
            expect(clues === null).toBe(possible.has(n));
            if (!clues)
              continue;
            for (const clue of clues)
              expect(view.clues[view.me]).toContain(clue);
            expect(possibleWith(view, clues).has(n)).toBe(false);
          }
        }
      }),
      { numRuns: 60 },
    );
  });

  it('returns a set that no smaller one could replace', () => {
    fc.assert(
      fc.property(arbGame, (g) => {
        checkNoSmallerSet(g);
      }),
      { numRuns: 40 },
    );
  });

  it('returns a set that no smaller one could replace when several clues combine', () => {
    // Combining clues is rare in random play, so these games are fixed ones that are known to.
    const sizes = new Set<number>();
    for (let seed = 0; seed < 60; seed++) {
      const g: ArbGame = { seed, playSeed: 1000 + seed, steps: 16, config: { players: 2, first: 0 } };
      for (const size of checkNoSmallerSet(g))
        sizes.add(size);
    }
    expect([...sizes]).toEqual(expect.arrayContaining([0, 1, 2, 3]));
  });
});

describe('missedDeductions', () => {
  it('leaves out numbers named in someone else\'s wrong guess', () => {
    const guessed: PlayerView = {
      ...example,
      wrongGuesses: [{ player: 1, numbers: [13, 25, 27, 34, 36] }],
    };
    const missed = missedDeductions(guessed, []).map((d) => d.tile);
    expect(missed).toContain(58);
    for (const n of [13, 25, 27, 34, 36])
      expect(missed).not.toContain(n);
  });

  it('lists exactly what Deductions would add to the excluded and crossed numbers', () => {
    fc.assert(
      fc.property(arbGame, arbCrossed, (g, crossed) => {
        for (const view of finalViews(g)) {
          const excluded = excludedTiles(view);
          const missed = missedDeductions(view, crossed);
          const expected = [...autoCrossed(view, ASSIST.deductions, candidatesFor(view))].filter(
            (n) => !excluded.has(n) && !crossed.includes(n),
          );
          expect(missed.map((d) => d.tile).sort((a, b) => a - b)).toEqual(expected);
          for (const { tile, clues } of missed)
            expect(clues).toEqual(smallestClueSet(view, tile));
        }
      }),
      { numRuns: 60 },
    );
  });

  it('puts the fewest clues first, then the lowest number', () => {
    fc.assert(
      fc.property(arbGame, (g) => {
        for (const view of finalViews(g)) {
          const missed = missedDeductions(view, []);
          missed.slice(1).forEach((next, i) => {
            const before = missed[i]!;
            const harder = next.clues.length - before.clues.length;
            expect(harder > 0 || (harder === 0 && next.tile > before.tile)).toBe(true);
          });
        }
      }),
      { numRuns: 60 },
    );
  });
});

describe('groupByClues', () => {
  it('puts every deduction in one group, easiest first, with clues that rule it out', () => {
    fc.assert(
      fc.property(arbGame, (g) => {
        for (const view of finalViews(g)) {
          const missed = missedDeductions(view, []);
          const groups = groupByClues(missed);
          expect(new Set(groups.map((group) => group.key)).size).toBe(groups.length);
          expect(groups.flatMap((group) => group.tiles).sort((a, b) => a - b)).toEqual(
            missed.map((d) => d.tile).sort((a, b) => a - b),
          );
          const sizes = groups.map((group) => group.clues.length);
          expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
          for (const { clues, tiles } of groups) {
            const possible = possibleWith(view, clues);
            for (const n of tiles)
              expect(possible.has(n)).toBe(false);
          }
        }
      }),
      { numRuns: 60 },
    );
  });
});
