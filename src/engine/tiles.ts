import type { Clue, Color, Hand, Notch, Question, Slot, Tile } from './types';

export const TILE_COUNT = 60;
export const COLORS: readonly Color[] = [0, 1, 2, 3, 4];
export const SLOTS: readonly Slot[] = [0, 1, 2, 3, 4];
export const ALL_TILES: readonly Tile[] = Array.from({ length: TILE_COUNT }, (_, i) => i + 1);

export const color = (n: Tile): Color => ((n - 1) % 5) as Color;
export const dots = (n: Tile): number => (Math.floor((n - 1) / 5) % 3) + 1;

export const isTile = (n: unknown): n is Tile =>
  typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= TILE_COUNT;

/** Sorts five tiles into slot order. */
export function toHand(tiles: readonly Tile[]): Hand {
  if (tiles.length !== 5) throw new Error('A hand has exactly five tiles');
  return [...tiles].sort((a, b) => a - b) as unknown as Hand;
}

/** The notch a tile falls in: how many of the hand's numbers are lower. */
export function notchOf(hand: readonly Tile[], tile: Tile): Notch {
  let lower = 0;
  for (const n of hand) if (n < tile) lower++;
  return lower as Notch;
}

/** The truthful answer to a question about a hand. */
export function answer(hand: Hand, q: Question): Clue {
  return q.kind === 'categorize'
    ? { kind: 'categorize', tile: q.tile, notch: notchOf(hand, q.tile) }
    : { kind: 'compare', tile: q.tile, slot: q.slot, same: dots(hand[q.slot]) === dots(q.tile) };
}
