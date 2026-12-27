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
  for (const n of split)
    if (n > 0 && n < total)
      bits -= (n / total) * Math.log2(n / total);
  return bits;
}

/** How many candidates have each number in each slot, at [slot * SIZE + number]. */
export function slotCounts(c: Candidates): Uint32Array {
  const counts = new Uint32Array(BLOCK);
  for (let i = 0; i < c.data.length; i += 5) {
    for (let s = 0; s < 5; s++)
      counts[s * SIZE + c.data[i + s]!]!++;
  }
  return counts;
}

/** How many hands slot counts cover. Each hand has one number in the first slot. */
const countHands = (counts: Uint32Array): number =>
  counts.subarray(0, SIZE).reduce((sum, n) => sum + n, 0);

/**
 * The split for one question, read from slot counts. A hand's notch is above `slot` exactly when
 * its number in that slot is lower than the tile, so notch counts are differences of those sums.
 */
function splitFrom(counts: Uint32Array, total: number, q: Question): number[] {
  if (q.kind === 'compare') {
    let same = 0;
    const base = q.slot * SIZE;
    for (let n = 1; n < SIZE; n++)
      if (DOTS[n] === DOTS[q.tile])
        same += counts[base + n]!;
    return [total - same, same];
  }
  const split: number[] = [];
  let atLeast = total;
  for (let slot = 0; slot < 5; slot++) {
    let lower = 0;
    const base = slot * SIZE;
    for (let n = 1; n < q.tile; n++)
      lower += counts[base + n]!;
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

/** For each number, the slot counts of just the hands that contain it, at [number * BLOCK]. */
function slotCountsByTile({ data }: Candidates): Uint32Array {
  const counts = new Uint32Array(SIZE * BLOCK);
  for (let i = 0; i < data.length; i += 5) {
    for (let s = 0; s < 5; s++) {
      const block = data[i + s]! * BLOCK;
      for (let u = 0; u < 5; u++)
        counts[block + u * SIZE + data[i + u]!]!++;
    }
  }
  return counts;
}

/** Bits of uncertainty left, on average, after the best of these questions. */
function leftAfterBest(counts: Uint32Array, hands: number, questions: readonly Question[]): number {
  let best = 0;
  for (const q of questions)
    best = Math.max(best, entropy(splitFrom(counts, hands, q), hands));
  return Math.log2(hands) - best;
}

/**
 * How good it is to reveal a color, averaged over the tiles that could turn up. Seeing a tile
 * rules out every hand that contains it, so each tile counts by how many hands it would leave.
 */
function scoreReveal(
  revealed: Color,
  hidden: readonly Tile[],
  pool: readonly Tile[],
  all: Uint32Array,
  byTile: Uint32Array,
): ScoredReveal {
  let sum = 0;
  let weight = 0;
  for (const tile of hidden) {
    if (color(tile) !== revealed)
      continue;
    const ruledOut = byTile.subarray(tile * BLOCK, (tile + 1) * BLOCK);
    const remaining = all.map((n, i) => n - ruledOut[i]!);
    const hands = countHands(remaining);
    if (hands === 0)
      continue;
    sum += hands * leftAfterBest(remaining, hands, questionsFor([...pool, tile]));
    weight += hands;
  }
  return { color: revealed, left: weight === 0 ? 0 : sum / weight };
}

/** Every color with tiles in supply, best first. */
export function scoreReveals(c: Candidates, view: PlayerView): ScoredReveal[] {
  const all = slotCounts(c);
  const byTile = slotCountsByTile(c);
  const seen = visibleTiles(view);
  const hidden = ALL_TILES.filter((t) => !seen.has(t));
  return COLORS.filter((k) => view.supplyCounts[k] > 0)
    .map((k) => scoreReveal(k, hidden, view.pool, all, byTile))
    .sort((a, b) => a.left - b.left);
}
