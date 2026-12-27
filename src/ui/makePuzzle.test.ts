import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { LEVELS } from '../engine/bots';
import { candidatesFor, handAt } from '../engine/candidates';
import { MAX_SEED } from '../engine/rng';
import { visibleTiles } from '../engine/rules';
import { arbSeed } from '../engine/testing';
import { findPuzzle, makePuzzle, parsePuzzleSeed, puzzleUrl } from './makePuzzle';

/** Every tile number a view holds. */
const tilesIn = (view: ReturnType<typeof makePuzzle>['view']): number[] => [
  ...view.pool,
  ...view.others.flatMap((o) => o.hand),
  ...Object.values(view.clues).flatMap((clues) => clues.map((c) => c.tile)),
  ...view.wrongGuesses.flatMap((g) => g.numbers),
  ...(view.myHand ?? []),
];

describe('a puzzle', () => {
  it('has exactly one hand that fits, and never contains it', () => {
    fc.assert(
      fc.property(arbSeed, (seed) => {
        const { view } = makePuzzle(seed);
        const candidates = candidatesFor(view);
        expect(candidates.count).toBe(1);
        expect(view.myHand).toBeNull();
        const shown = tilesIn(view);
        for (const n of handAt(candidates, 0))
          expect(shown).not.toContain(n);
        // Every tile in the view is one the player may see, and nothing else is stored there.
        expect(new Set(shown)).toEqual(visibleTiles(view));
        expect(Object.keys(view).sort()).toEqual([
          'clues', 'eliminated', 'me', 'myColors', 'myHand', 'others', 'phase', 'pool',
          'supplyCounts', 'toAct', 'winner', 'wrongGuesses',
        ]);
      }),
      { numRuns: 300 },
    );
  });

  it('is always the same for the same link', () => {
    fc.assert(
      fc.property(arbSeed, (seed) => {
        expect(makePuzzle(seed)).toEqual(makePuzzle(seed));
      }),
      { numRuns: 50 },
    );
  });

  // If this fails, links that people have already shared now open different puzzles.
  it('has not changed since links were first shared', () => {
    const summary = (seed: number) => {
      const { view, level } = makePuzzle(seed);
      const hand = handAt(candidatesFor(view), 0);
      const clues = view.clues[0]?.map((c) => c.tile).join(' ');
      return `${level}: ${hand.join(' ')}; pool ${view.pool.join(' ')}; clues ${clues}`;
    };
    expect([0, 1, 2, 99, MAX_SEED].map(summary)).toMatchInlineSnapshot(`
      [
        "easy: 25 31 42 53 59; pool 35 11 54 44 19; clues 51 36 8 16 39 58",
        "medium: 2 18 41 50 54; pool 40 39 42 22 6; clues 37 28 33 27 57 31 34 3",
        "medium: 4 47 48 56 60; pool 9 59 51 49 55; clues 24 43 6 13 18 16",
        "easy: 2 3 30 49 51; pool 16 6 4 34 56; clues 50 37 31 45 60 11 42 21 5",
        "easy: 1 33 40 47 49; pool 43 13 3 46 51 18; clues 29 50 19 15 52 39 4",
      ]
    `);
  });

  it('can be found at every level, from any seed', async () => {
    for (const level of LEVELS) {
      for (const from of [0, 11, MAX_SEED]) {
        const puzzle = await findPuzzle(level, from);
        expect(puzzle.level).toBe(level);
        expect(makePuzzle(puzzle.seed)).toEqual(puzzle);
      }
    }
  });
});

describe('puzzle links', () => {
  it('round-trip every seed', () => {
    fc.assert(
      fc.property(arbSeed, (seed) => {
        const url = puzzleUrl(seed, 'https://example.com/play/?x=1#old');
        expect(url.startsWith('https://example.com/play/#')).toBe(true);
        expect(parsePuzzleSeed(new URL(url).hash)).toBe(seed);
      }),
    );
  });

  it('are told apart from other links and damaged ones', () => {
    for (const none of ['', '#deal=5&bots=1', '#seed=5'])
      expect(parsePuzzleSeed(none)).toBeNull();
    for (const bad of ['#puzzle=hand', '#puzzle=hand&seed=', '#puzzle=hand&seed=x', '#puzzle=other&seed=5', '#puzzle=hand&seed=4294967296'])
      expect(parsePuzzleSeed(bad)).toBe('bad');
  });
});
