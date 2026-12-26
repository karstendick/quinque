import type { Candidates } from './candidates';
import { questionsFor, visibleTiles } from './rules';
import { ALL_TILES, COLORS, TILE_COUNT, color, dots } from './tiles';
import type { Color, PlayerView, Question, Tile } from './types';

export interface ScoredQuestion {
  readonly question: Question;
  readonly bits: number;
  /** Hands left by answer: notches 0-5 for categorize, [no, yes] for compare. */
  readonly split: readonly number[];
}

export interface ScoredReveal {
  readonly color: Color;
  /** Expected bits of uncertainty left after the best follow-up question. Lower is better. */
  readonly left: number;
}

/** Differences smaller than this are ties. */
export const EPSILON = 1e-9;

const SIZE = TILE_COUNT + 1;
const BLOCK = 5 * SIZE;
const DOTS = Array.from({ length: SIZE }, (_, n) => (n === 0 ? 0 : dots(n)));

/** Entropy in bits of a split of `total` equally likely hands. */
export function entropy(split: readonly number[], total: number): number {
  let bits = 0;
  for (const n of split) if (n > 0 && n < total) bits -= (n / total) * Math.log2(n / total);
  return bits;
}

/** How many candidates have each number in each slot, at [slot * SIZE + number]. */
export function slotCounts(c: Candidates): Uint32Array {
  const counts = new Uint32Array(BLOCK);
  for (let i = 0; i < c.data.length; i += 5) {
    for (let s = 0; s < 5; s++) counts[s * SIZE + c.data[i + s]!]!++;
  }
  return counts;
}

/**
 * The split for one question, read from slot counts. A hand's notch is above `slot` exactly when
 * its number in that slot is lower than the tile, so notch counts are differences of those sums.
 */
function splitFrom(counts: Uint32Array, total: number, q: Question): number[] {
  if (q.kind === 'compare') {
    let same = 0;
    const base = q.slot * SIZE;
    for (let n = 1; n < SIZE; n++) if (DOTS[n] === DOTS[q.tile]) same += counts[base + n]!;
    return [total - same, same];
  }
  const split: number[] = [];
  let atLeast = total;
  for (let slot = 0; slot < 5; slot++) {
    let lower = 0;
    const base = slot * SIZE;
    for (let n = 1; n < q.tile; n++) lower += counts[base + n]!;
    split.push(atLeast - lower);
    atLeast = lower;
  }
  split.push(atLeast);
  return split;
}

/** Every question the pool allows, best first. */
export function scoreQuestions(c: Candidates, pool: readonly Tile[]): ScoredQuestion[] {
  const counts = slotCounts(c);
  return questionsFor(pool)
    .map((question) => {
      const split = splitFrom(counts, c.count, question);
      return { question, split, bits: entropy(split, c.count) };
    })
    .sort((a, b) => b.bits - a.bits);
}

/** Expected number of candidates after a question. */
export function expectedLeft(q: ScoredQuestion): number {
  const total = q.split.reduce((a, b) => a + b, 0);
  return total === 0 ? 0 : q.split.reduce((sum, n) => sum + n * n, 0) / total;
}

/**
 * Every color with tiles in supply, best first.
 *
 * One pass over the candidates counts, for each number t, the hands containing t by slot and
 * number. Subtracting those from the totals gives the counts for "candidates without t".
 */
export function scoreReveals(c: Candidates, view: PlayerView): ScoredReveal[] {
  const all = slotCounts(c);
  const having = new Uint32Array(SIZE * BLOCK);
  const { data } = c;
  for (let i = 0; i < data.length; i += 5) {
    for (let s = 0; s < 5; s++) {
      const base = data[i + s]! * BLOCK;
      for (let u = 0; u < 5; u++) having[base + u * SIZE + data[i + u]!]!++;
    }
  }

  const seen = visibleTiles(view);
  const poolQuestions = questionsFor(view.pool);
  const without = new Uint32Array(BLOCK);
  return COLORS.filter((k) => (view.supplyCounts[k] ?? 0) > 0)
    .map((k) => {
      let sum = 0;
      let weight = 0;
      for (const t of ALL_TILES) {
        if (color(t) !== k || seen.has(t)) continue;
        let containing = 0;
        for (let s = 0; s < 5; s++) containing += having[t * BLOCK + s * SIZE + t]!;
        const m = c.count - containing;
        if (m === 0) continue;
        for (let j = 0; j < BLOCK; j++) without[j] = all[j]! - having[t * BLOCK + j]!;
        let best = 0;
        for (const q of poolQuestions) best = Math.max(best, entropy(splitFrom(without, m, q), m));
        for (const q of questionsFor([t])) best = Math.max(best, entropy(splitFrom(without, m, q), m));
        sum += m * (Math.log2(m) - best);
        weight += m;
      }
      return { color: k, left: weight === 0 ? 0 : sum / weight };
    })
    .sort((a, b) => a.left - b.left);
}
