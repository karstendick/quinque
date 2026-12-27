import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { candidatesFor, enumerateHands, excludedTiles, handAt } from './candidates';
import {
  ASSIST,
  adviseDeclaration,
  adviseReveal,
  autoCrossed,
  explain,
  numbersBySlot,
  rateQuestions,
  wronglyCrossed,
} from './coach';
import { visibleTiles } from './rules';
import { active, arbGame, playRandomly } from './testing';
import { ALL_TILES } from './tiles';
import { viewFor } from './view';

const last = <T>(xs: readonly T[]): T => xs[xs.length - 1] as T;

describe('coach', () => {
  it('crosses out only impossible numbers, and all of them from Deductions up', () => {
    fc.assert(
      fc.property(arbGame, (g) => {
        const s = last(playRandomly(g, 0.08).states);
        for (const p of active(s)) {
          const view = viewFor(s, p);
          const c = candidatesFor(view);
          expect(autoCrossed(view, ASSIST.off, c).size).toBe(0);
          expect(autoCrossed(view, ASSIST.bookkeeping, c)).toEqual(visibleTiles(view));
          expect(autoCrossed(view, ASSIST.nudges, c)).toEqual(excludedTiles(view));
          const out = autoCrossed(view, ASSIST.deductions, c);
          for (const n of s.hands[p]!)
            expect(out.has(n)).toBe(false);
          for (const n of visibleTiles(view))
            expect(out.has(n)).toBe(true);
          expect(out.size + new Set(numbersBySlot(c).flat()).size).toBe(60);
        }
      }),
    );
  });

  it('explains every crossed number truthfully and no others', () => {
    fc.assert(
      fc.property(arbGame, (g) => {
        const s = last(playRandomly(g, 0.08).states);
        for (const p of active(s)) {
          const view = viewFor(s, p);
          const out = autoCrossed(view, ASSIST.deductions, candidatesFor(view));
          for (const n of ALL_TILES) {
            const why = explain(view, n);
            expect(why !== null).toBe(out.has(n));
            if (!why)
              continue;
            if (why.kind === 'stand')
              expect(s.hands[why.player]).toContain(n);
            if (why.kind === 'clues') {
              const left = enumerateHands(view.myColors, excludedTiles(view), why.clues);
              expect([...left.data]).not.toContain(n);
            }
          }
        }
      }),
      { numRuns: 60 },
    );
  });

  it('uses every kind of reason', () => {
    const kinds = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const g = { seed: i, playSeed: 1000 + i, steps: 24, config: { players: 4, first: 0 } };
      const s = last(playRandomly(g as Parameters<typeof playRandomly>[0], 0.02).states);
      for (const p of active(s)) {
        for (const n of ALL_TILES) {
          const why = explain(viewFor(s, p), n);
          if (why)
            kinds.add(why.kind);
        }
      }
    }
    expect([...kinds].sort()).toEqual(
      ['clues', 'guess', 'order', 'pool', 'stand', 'used'],
    );
  });

  it('flags crossed numbers that are still possible, and gives nothing else away', () => {
    fc.assert(
      fc.property(arbGame, fc.uniqueArray(fc.integer({ min: 1, max: 60 })), (g, crossed) => {
        const s = last(playRandomly(g).states);
        const p = active(s)[0];
        if (p === undefined)
          return;
        const c = candidatesFor(viewFor(s, p));
        const flagged = wronglyCrossed(crossed, c);
        for (const n of flagged)
          expect(crossed).toContain(n);
        for (const n of s.hands[p]!)
          expect(flagged.includes(n)).toBe(crossed.includes(n));
      }),
    );
  });

  it('ranks reveals and questions best first', () => {
    fc.assert(
      fc.property(arbGame, (g) => {
        const s = last(playRandomly(g).states);
        if (s.toAct === null)
          return;
        const view = viewFor(s, s.toAct);
        const c = candidatesFor(view);
        const reveals = adviseReveal(c, view);
        if (reveals.length > 0)
          expect(reveals[0]!.loss).toBe(0);
        for (const r of reveals)
          expect(r.loss).toBeGreaterThanOrEqual(0);
        const rated = rateQuestions(c, view.pool);
        rated.forEach((q, i) => {
          expect(q.rank).toBeLessThanOrEqual(i + 1);
          expect(q.of).toBe(view.pool.length * 6);
          if (i > 0)
            expect(q.rank).toBeGreaterThanOrEqual(rated[i - 1]!.rank);
        });
        expect(adviseDeclaration(c, handAt(c, 0))).toEqual({ fitting: c.count, fits: true });
      }),
      { numRuns: 50 },
    );
  });
});
