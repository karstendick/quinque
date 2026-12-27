import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { type Candidates, candidatesFor, handAt, hasCandidate } from './candidates';
import { apply, legalActions, newGame } from './game';
import { entropy, expectedLeft, scoreQuestions, scoreReveals } from './questions';
import { makeRng, pick } from './rng';
import { questionsFor, visibleTiles } from './rules';
import { active, arbConfig, arbGame, arbSeed, playRandomly, wrongDeclaration } from './testing';
import { ALL_TILES, answer, color } from './tiles';
import type { Hand, PlayerId, PlayerView } from './types';
import { viewFor } from './view';

const last = <T>(xs: readonly T[]): T => xs[xs.length - 1] as T;
const hands = (c: Candidates): Hand[] => Array.from({ length: c.count }, (_, i) => handAt(c, i));

const example: PlayerView = {
  me: 0,
  phase: 'reveal',
  toAct: 0,
  myColors: [2, 4, 1, 3, 0],
  others: [
    { id: 1, hand: [17, 23, 29, 35, 46] },
    { id: 2, hand: [14, 31, 43, 45, 57] },
  ],
  clues: { 0: [], 1: [], 2: [] },
  pool: [19, 21, 28, 37, 50],
  supplyCounts: [8, 8, 8, 8, 8],
  eliminated: [],
  wrongGuesses: [],
  myHand: null,
  winner: null,
};

describe('worked example', () => {
  const c = candidatesFor(example);
  const after = candidatesFor({ ...example, phase: 'ask', pool: [...example.pool, 30] });
  const scored = scoreQuestions(after, [...example.pool, 30]);

  it('counts candidates', () => {
    expect(c.count).toBe(845);
    expect(after.count).toBe(761);
  });
  it('scores reveals', () => {
    const reveals = scoreReveals(c, example);
    expect(reveals[0]!.color).toBe(3);
    const byColor = [...reveals].sort((a, b) => a.color - b.color).map((r) => r.left.toFixed(4));
    expect(byColor).toEqual(['7.5186', '7.4984', '7.5037', '7.4897', '7.4965']);
  });
  it('scores questions', () => {
    expect(scored[0]).toMatchObject({
      question: { kind: 'categorize', tile: 37 },
      split: [9, 45, 126, 336, 171, 74],
    });
    expect(scored[0]!.bits).toBeCloseTo(2.0782, 4);
    const find = (kind: string, tile: number, slot?: number) =>
      scored.find(
        ({ question: q }) =>
          q.kind === kind && q.tile === tile && (q.kind !== 'compare' || q.slot === slot),
      )!;
    expect(find('categorize', 30).bits).toBeCloseTo(1.7983, 4);
    expect(find('compare', 37, 2).bits).toBeCloseTo(0.8571, 4);
    expect(find('compare', 37, 2).split).toEqual([547, 214]);
  });
});

describe('candidates', () => {
  it('always include the true hand, including after wrong guesses', () => {
    fc.assert(
      fc.property(arbGame, (g) => {
        for (const s of playRandomly(g, 0.1).states) {
          for (const p of active(s)) {
            expect(hasCandidate(candidatesFor(viewFor(s, p)), s.hands[p]!)).toBe(true);
          }
        }
      }),
      { numRuns: 40 },
    );
  });

  it('match a brute-force filter of every ascending hand', () => {
    fc.assert(
      fc.property(arbGame, (g) => {
        const s = last(playRandomly(g).states);
        for (const p of active(s)) {
          const view = viewFor(s, p);
          const out = visibleTiles(view);
          for (const w of view.wrongGuesses)
            for (const n of w.numbers)
              out.add(n);
          let all: number[][] = [[]];
          for (const k of view.myColors) {
            all = all.flatMap((h) =>
              ALL_TILES.filter((n) => color(n) === k && !out.has(n) && n > (last(h) ?? 0)).map(
                (n) => [...h, n],
              ),
            );
          }
          const fits = all.filter((h) =>
            view.clues[p]!.every(
              (clue) =>
                clue.kind !== 'unknown' &&
                JSON.stringify(answer(h as unknown as Hand, clue)) === JSON.stringify(clue),
            ),
          );
          expect(hands(candidatesFor(view))).toEqual(fits);
        }
      }),
      { numRuns: 40 },
    );
  });

  it('come down to one for everyone once the supply runs out', () => {
    fc.assert(
      fc.property(arbSeed, arbConfig, arbSeed, (seed, config, playSeed) => {
        const rng = makeRng(playSeed);
        let s = newGame(seed, config);
        // Some players may have dropped out along the way.
        const quitter = pick(rng, active(s));
        const numbers = config.players > 2 ? wrongDeclaration(s, quitter, rng) : null;
        if (numbers)
          s = apply(s, { type: 'declare', player: quitter, numbers });
        while (s.supply.some((pile) => pile.length > 0))
          s = apply(s, pick(rng, legalActions(s)));
        for (const p of active(s)) {
          const c = candidatesFor(viewFor(s, p));
          expect(c.count).toBe(1);
          expect(handAt(c, 0)).toEqual(s.hands[p]);
        }
      }),
      { numRuns: 30 },
    );
  });
});

describe('scoring', () => {
  it('matches brute force for every question', () => {
    fc.assert(
      fc.property(arbGame, (g) => {
        const s = last(playRandomly(g).states);
        for (const p of active(s)) {
          const list = candidatesFor(viewFor(s, p));
          const all = hands(list);
          for (const q of scoreQuestions(list, s.pool)) {
            const groups = new Map<string, number>();
            for (const h of all) {
              const key = JSON.stringify(answer(h, q.question));
              groups.set(key, (groups.get(key) ?? 0) + 1);
            }
            const sizes = [...groups.values()];
            expect(q.split.filter((n) => n > 0).sort()).toEqual(sizes.sort());
            expect(q.bits).toBeCloseTo(entropy(sizes, all.length), 9);
            // Average size of the list a hand ends up in, over all hands.
            const mean =
              all.reduce((sum, h) => sum + groups.get(JSON.stringify(answer(h, q.question)))!, 0) /
              all.length;
            expect(expectedLeft(q)).toBeCloseTo(mean, 6);
          }
        }
      }),
      { numRuns: 25 },
    );
  });

  it('matches the definition for every reveal', () => {
    fc.assert(
      fc.property(arbGame, (g) => {
        const s = last(playRandomly({ ...g, steps: 8 + (g.steps % 12) }).states);
        const p = active(s)[0] as PlayerId | undefined;
        if (p === undefined)
          return;
        const view = viewFor(s, p);
        const list = candidatesFor(view);
        const all = hands(list);
        const seen = visibleTiles(view);
        for (const r of scoreReveals(list, view)) {
          let sum = 0;
          let weight = 0;
          for (const t of ALL_TILES.filter((n) => color(n) === r.color && !seen.has(n))) {
            const left = all.filter((h) => !h.includes(t));
            if (left.length === 0)
              continue;
            const best = Math.max(
              ...questionsFor([...view.pool, t]).map((q) => {
                const sizes = new Map<string, number>();
                for (const h of left) {
                  const key = JSON.stringify(answer(h, q));
                  sizes.set(key, (sizes.get(key) ?? 0) + 1);
                }
                return entropy([...sizes.values()], left.length);
              }),
            );
            sum += left.length * (Math.log2(left.length) - best);
            weight += left.length;
          }
          expect(r.left).toBeCloseTo(weight === 0 ? 0 : sum / weight, 9);
        }
      }),
      { numRuns: 12 },
    );
  });

  it('scores a two-player opening reveal fast enough for a phone', () => {
    const view = viewFor(newGame(1, { players: 2, first: 0 }), 0);
    const start = performance.now();
    for (let i = 0; i < 20; i++)
      scoreReveals(candidatesFor(view), view);
    // 100 ms on a mid-range phone; allow this machine a quarter of that.
    expect((performance.now() - start) / 20).toBeLessThan(25);
  });
});
