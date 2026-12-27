import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { newGame } from './game';
import { MAX_SEED, makeRng, shuffle } from './rng';
import { arbSeed } from './testing';

describe('rng', () => {
  it('shuffles without losing anything, and repeatably', () => {
    fc.assert(
      fc.property(arbSeed, fc.array(fc.integer()), (seed, items) => {
        const out = shuffle(makeRng(seed), items);
        expect([...out].sort()).toEqual([...items].sort());
        expect(shuffle(makeRng(seed), items)).toEqual(out);
      }),
    );
  });

  it('rejects anything that is not a seed', () => {
    for (const bad of [-1, 1.5, NaN, MAX_SEED + 1])
      expect(() => makeRng(bad)).toThrow();
  });

  it('gives neighbouring seeds unrelated games', () => {
    // How often consecutive seeds deal player 0 the same green tile: 1 in 12 if unrelated.
    const green = Array.from({ length: 6000 }, (_, seed) =>
      newGame(seed, { players: 2, first: 0 }).hands[0]!.find((n) => n % 5 === 1),
    );
    const repeats = green.filter((n, i) => i > 0 && n === green[i - 1]).length / green.length;
    expect(repeats).toBeCloseTo(1 / 12, 1);
    expect(new Set(green).size).toBe(12);
  });

  it('keeps dealing the same tiles for a seed', () => {
    // If this fails, saved games and shared links no longer replay. Bump the save version.
    expect(newGame(2026, { players: 3, first: 'random' })).toMatchInlineSnapshot(`
      {
        "clues": [
          [],
          [],
          [],
        ],
        "eliminated": [],
        "hands": [
          [
            4,
            8,
            17,
            20,
            21,
          ],
          [
            34,
            37,
            40,
            41,
            48,
          ],
          [
            12,
            15,
            16,
            23,
            24,
          ],
        ],
        "phase": "reveal",
        "pool": [
          1,
          27,
          18,
          59,
          25,
        ],
        "supply": [
          [
            46,
            36,
            11,
            56,
            6,
            51,
            31,
            26,
          ],
          [
            2,
            52,
            22,
            57,
            7,
            32,
            42,
            47,
          ],
          [
            13,
            33,
            28,
            3,
            53,
            43,
            38,
            58,
          ],
          [
            44,
            19,
            29,
            39,
            14,
            49,
            54,
            9,
          ],
          [
            60,
            45,
            50,
            30,
            35,
            10,
            5,
            55,
          ],
        ],
        "toAct": 1,
        "winner": null,
        "wrongGuesses": [],
      }
    `);
  });
});
