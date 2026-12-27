import { uniformInt } from 'pure-rand/distribution/uniformInt';
import { mersenne } from 'pure-rand/generator/mersenne';
import type { RandomGenerator } from 'pure-rand/types/RandomGenerator';
import { must } from './must';

/** A seeded generator. Drawing from it changes it. */
export type Rng = RandomGenerator;

export const MAX_SEED = 0xffff_ffff;

export const isSeed = (n: unknown): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= MAX_SEED;

/**
 * Mersenne Twister mixes its seed well, so neighbouring seeds give unrelated games. The library's
 * faster generators do not: their first draws follow the seed.
 */
export function makeRng(seed: number): Rng {
  if (!isSeed(seed))
    throw new Error(`A seed is a whole number from 0 to ${MAX_SEED}`);
  return mersenne(seed);
}

export const randomInt = (rng: Rng, below: number): number => uniformInt(rng, 0, below - 1);

export function pick<T>(rng: Rng, items: readonly T[]): T {
  if (items.length === 0)
    throw new Error('Cannot pick from an empty list');
  return must(items[randomInt(rng, items.length)]);
}

export function shuffle<T>(rng: Rng, items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(rng, i + 1);
    [out[i], out[j]] = [must(out[j]), must(out[i])];
  }
  return out;
}
