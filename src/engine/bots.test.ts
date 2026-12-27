import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { LEVELS, type Level, chooseAction, chooseMove, readyDeclaration } from './bots';
import { candidatesFor } from './candidates';
import { type GameState, apply, newGame } from './game';
import { scoreQuestions, scoreReveals } from './questions';
import { makeRng } from './rng';
import { active, arbConfig, arbGame, arbSeed, playRandomly } from './testing';
import type { PlayerId } from './types';
import { viewFor } from './view';

const last = <T>(xs: readonly T[]): T => xs[xs.length - 1] as T;

function playBots(start: GameState, levels: readonly Level[], seed: number): GameState {
  const rng = makeRng(seed);
  let s = start;
  while (s.phase !== 'over') {
    const count = s.hands.length;
    const from = s.toAct!;
    const order = Array.from({ length: count }, (_, i) => ((from + i) % count) as PlayerId);
    const declaring = order.map((p) => readyDeclaration(viewFor(s, p))).find(Boolean);
    const action = declaring ?? chooseAction(viewFor(s, from), levels[from]!, rng);
    if (!action)
      throw new Error('Stuck');
    s = apply(s, action);
  }
  return s;
}

describe('bots', () => {
  it('finish every game with one winner and never guess wrong', () => {
    fc.assert(
      fc.property(
        arbSeed,
        arbConfig,
        fc.array(fc.constantFrom(...LEVELS), { minLength: 4, maxLength: 4 }),
        (seed, config, levels) => {
          const s = playBots(newGame(seed, config), levels, seed);
          expect(s.winner).not.toBeNull();
          expect(s.wrongGuesses).toEqual([]);
        },
      ),
      { numRuns: 60 },
    );
  });

  it('declare exactly when one hand fits', () => {
    fc.assert(
      fc.property(arbGame, (g) => {
        const s = last(playRandomly(g).states);
        for (const p of active(s)) {
          const view = viewFor(s, p);
          expect(readyDeclaration(view) !== null).toBe(candidatesFor(view).count === 1);
        }
      }),
    );
  });

  it('choose according to their level', () => {
    fc.assert(
      fc.property(arbGame, arbSeed, (g, seed) => {
        const s = last(playRandomly(g).states);
        if (s.toAct === null)
          return;
        const view = viewFor(s, s.toAct);
        const c = candidatesFor(view);
        for (const level of LEVELS) {
          const move = chooseMove(view, level, makeRng(seed));
          if (!move)
            continue;
          expect(() => apply(s, move)).not.toThrow();
          if (move.type === 'reveal' && level === 'hard') {
            const scored = scoreReveals(c, view);
            const mine = scored.find((r) => r.color === move.color)!;
            expect(mine.left).toBeCloseTo(scored[0]!.left, 8);
          }
          if (move.type === 'ask') {
            const scored = scoreQuestions(c, view.pool);
            const mine = scored.find(
              (q) => JSON.stringify(q.question) === JSON.stringify(move.question),
            )!;
            if (level === 'easy')
              expect(mine.bits > 0 || scored[0]!.bits === 0).toBe(true);
            else
              expect(mine.bits).toBeCloseTo(scored[0]!.bits, 8);
          }
        }
      }),
      { numRuns: 60 },
    );
  });

  it('are repeatable from their own generator', () => {
    const start = newGame(1, { players: 4, first: 0 });
    const levels: Level[] = ['easy', 'medium', 'hard', 'easy'];
    expect(playBots(start, levels, 2)).toEqual(playBots(start, levels, 2));
  });
});
