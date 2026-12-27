import {
  type Candidates,
  excludedTiles,
  hasCandidate,
} from './candidates';
import { smallestClueSet } from './deductions';
import {
  EPSILON,
  type ScoredQuestion,
  type ScoredReveal,
  scoreQuestions,
  scoreReveals,
} from './questions';
import { must } from './must';
import { visibleTiles } from './rules';
import { ALL_TILES, SLOTS, playerIds } from './tiles';
import type { Clue, PlayerId, PlayerView, Question, Tile } from './types';

/** Assist levels, each adding to the one before. */
export const ASSIST = { off: 0, bookkeeping: 1, nudges: 2, deductions: 3, coach: 4 } as const;
export type Assist = (typeof ASSIST)[keyof typeof ASSIST];

/** The numbers that still fit each slot, ascending. */
export function numbersBySlot(c: Candidates): Tile[][] {
  const seen = SLOTS.map(() => new Set<Tile>());
  for (let i = 0; i < c.data.length; i++)
    seen[i % 5]!.add(c.data[i]!);
  return seen.map((s) => [...s].sort((a, b) => a - b));
}

/** Numbers the app crosses out at an assist level. */
export function autoCrossed(view: PlayerView, level: Assist, c: Candidates): Set<Tile> {
  if (level === ASSIST.off)
    return new Set();
  if (level === ASSIST.bookkeeping)
    return visibleTiles(view);
  if (level === ASSIST.nudges)
    return excludedTiles(view);
  const possible = new Set(numbersBySlot(c).flat());
  return new Set(ALL_TILES.filter((n) => !possible.has(n)));
}

/** Numbers the player crossed out that are still possible. */
export function wronglyCrossed(crossed: readonly Tile[], c: Candidates): Tile[] {
  const possible = new Set(numbersBySlot(c).flat());
  return crossed.filter((n) => possible.has(n)).sort((a, b) => a - b);
}

export type Reason =
  | { kind: 'pool' }
  | { kind: 'stand'; player: PlayerId }
  | { kind: 'used'; player: PlayerId }
  | { kind: 'guess'; player: PlayerId }
  | { kind: 'order' } // no clue needed: the slot colors and visible numbers rule it out
  | { kind: 'clues'; clues: readonly Clue[] }; // a smallest set that rules it out

/** Why a number cannot be in the viewer's hand, or null if it still can. */
export function explain(view: PlayerView, n: Tile): Reason | null {
  if (view.pool.includes(n))
    return { kind: 'pool' };
  const holder = view.others.find((o) => o.hand.includes(n));
  if (holder)
    return { kind: 'stand', player: holder.id };
  const user = playerIds(4).find((p) => view.clues[p]?.some((c) => c.tile === n));
  if (user !== undefined)
    return { kind: 'used', player: user };
  const guess = view.wrongGuesses.find((g) => g.player !== view.me && g.numbers.includes(n));
  if (guess)
    return { kind: 'guess', player: guess.player };

  const clues = smallestClueSet(view, n);
  if (!clues)
    return null;
  return clues.length === 0 ? { kind: 'order' } : { kind: 'clues', clues };
}

export interface RevealAdvice extends ScoredReveal {
  /** Expected bits lost compared with the best color. */
  readonly loss: number;
}

export function adviseReveal(c: Candidates, view: PlayerView): RevealAdvice[] {
  const scored = scoreReveals(c, view);
  return scored.map((r) => ({ ...r, loss: r.left - must(scored[0]).left }));
}

export interface RatedQuestion extends ScoredQuestion {
  readonly rank: number; // 1 is best; ties share a rank
  readonly of: number;
}

/** Every question, best first, with its rank. */
export function rateQuestions(c: Candidates, pool: readonly Tile[]): RatedQuestion[] {
  const scored = scoreQuestions(c, pool);
  let rank = 1;
  return scored.map((q, i) => {
    const before = scored[i - 1];
    if (before && q.bits < before.bits - EPSILON)
      rank = i + 1;
    return { ...q, rank, of: scored.length };
  });
}

export const sameQuestion = (a: Question, b: Question): boolean =>
  a.kind === b.kind &&
  a.tile === b.tile &&
  (a.kind !== 'compare' || (b.kind === 'compare' && a.slot === b.slot));

/** What to say before a declaration: how many hands fit, and whether this is one of them. */
export function adviseDeclaration(
  c: Candidates,
  hand: readonly (Tile | null)[],
): { fitting: number; fits: boolean } {
  return { fitting: c.count, fits: hasCandidate(c, hand) };
}
