import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { chooseMove, readyDeclaration } from './bots';
import { candidatesFor } from './candidates';
import { type GameConfig, type GameState, apply, newGame } from './game';
import type { Review } from './reviewScoring';
import { reviewSolo } from './reviewSolo';
import { fitsTable, reviewTable } from './reviewTable';
import { makeRng } from './rng';
import type { TableEvent, TableSetup } from './table';
import { arbConfig, arbGame, arbSeed, playRandomly } from './testing';
import { color, mapFive } from './tiles';
import type { Action, PlayerId } from './types';
import { viewFor } from './view';

const last = <T>(xs: readonly T[]): T => xs[xs.length - 1] as T;

/** Everyone plays Hard. `patience` is how many moves seat 0 waits before declaring. */
function playHard(seed: number, config: GameConfig, patience = 0) {
  const rng = makeRng(seed);
  const actions: Action[] = [];
  let s: GameState = newGame(seed, config);
  let waited = 0;
  while (s.phase !== 'over') {
    const n = config.players;
    let next: Action | null = null;
    for (let i = 0; i < n && !next; i++) {
      const p = ((s.toAct! + i) % n) as PlayerId;
      const ready = readyDeclaration(viewFor(s, p));
      if (ready && (p !== 0 || waited++ >= patience))
        next = ready;
    }
    next ??= chooseMove(viewFor(s, s.toAct!), 'hard', rng);
    s = apply(s, next!);
    actions.push(next!);
  }
  return { actions, final: s };
}

describe('review', () => {
  it('finds nothing given up in best play', () => {
    fc.assert(
      fc.property(arbSeed, arbConfig, (seed, config) => {
        const { actions, final } = playHard(seed, config);
        const r = reviewSolo(seed, config, actions, 0);
        expect(r.revealLoss).toBeCloseTo(0, 8);
        expect(r.questionLoss).toBeCloseTo(0, 8);
        if (final.winner === 0) {
          expect(r.declared).toMatchObject({ right: true });
          expect(r.declared!.move).toBe(r.solved!.move + 1);
        } else
          expect(r.declared).toBeNull();
      }),
      { numRuns: 25 },
    );
  });

  it('reports how long the player waited after only one hand fitted', () => {
    let waited = 0;
    for (let i = 0; i < 40; i++) {
      const config = { players: 2, first: 0 } as const;
      const { actions, final } = playHard(i, config, 1);
      const r = reviewSolo(i, config, actions, 0);
      if (final.winner !== 0)
        continue;
      waited++;
      expect(r.declared!.move).toBeGreaterThan(r.solved!.move + 1);
    }
    expect(waited).toBeGreaterThan(5);
  });

  it('is consistent on random play', () => {
    fc.assert(
      fc.property(arbGame, (g) => {
        const { states, actions } = playRandomly(g, 0.05);
        const r = reviewSolo(g.seed, g.config, actions, 0);
        const mine = actions.filter((a) => a.player === 0);
        expect(r.turns).toHaveLength(mine.filter((a) => a.type === 'reveal').length);
        expect(r.turns.filter((t) => t.asked)).toHaveLength(
          mine.filter((a) => a.type === 'ask').length,
        );
        for (const t of r.turns) {
          expect(t.revealLoss).toBeGreaterThanOrEqual(0);
          if (!t.asked)
            continue;
          expect(t.asked.loss).toBeGreaterThanOrEqual(0);
          expect(t.asked.after).toBeLessThanOrEqual(t.asked.before);
          expect(t.asked.after).toBeGreaterThan(0);
        }
        // The last point on the chart is the final position.
        const s = last(states);
        last(r.rounds).forEach((point, p) => {
          if (s.eliminated.includes(p as PlayerId))
            expect(point).toBeNull();
          else
            expect(point!.count).toBe(candidatesFor(viewFor(s, p as PlayerId)).count);
        });
        r.turns.forEach((t, i) => expect(t.round).toBe(i + 1)); // one turn per round
      }),
      { numRuns: 60 },
    );
  });

  it('gives a table game the same review as the solo game it copies', () => {
    fc.assert(
      fc.property(arbGame, (g) => {
        const { states, actions } = playRandomly(g, 0);
        const s = states[0]!;
        const setup: TableSetup = {
          players: s.hands.map((_, p) => `P${p}`),
          me: 0,
          first: s.toAct!,
          myColors: mapFive(s.hands[0]!, color),
          hands: Object.fromEntries(s.hands.entries().drop(1)),
          pool: s.pool,
        };
        const events = actions.map((a, i): TableEvent => {
          const after = states[i + 1]!;
          if (a.type === 'reveal')
            return { ...a, tile: last(after.pool) };
          if (a.type === 'declare')
            throw new Error('unexpected');
          return a.player === 0
            ? { type: 'myClue', clue: last(after.clues[0]!) }
            : { type: 'theirQuestion', player: a.player, tile: a.question.tile, question: a.question };
        });
        const solo: Review = reviewSolo(g.seed, g.config, actions, 0);
        expect(fitsTable(setup, events, s.hands[0]!)).toBe(true);
        expect(reviewTable(setup, events, s.hands[0]!)).toEqual(solo);
        const rough = reviewTable(setup, events, null);
        expect(rough.turns).toEqual(solo.turns);
        rough.rounds.forEach((row, r) =>
          row.forEach((point, p) => {
            expect(point!.count).toBeGreaterThanOrEqual(solo.rounds[r]![p]!.count);
            expect(point!.exact).toBe(p === 0);
          }),
        );
      }),
      { numRuns: 40 },
    );
  });
});
