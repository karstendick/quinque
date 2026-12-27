import type { Clue, Color, Hand, Notch, PlayerId, Question, Slot, Tile } from './types';

export const TILE_COUNT = 60;
export const COLORS: readonly Color[] = [0, 1, 2, 3, 4];
export const SLOTS: readonly Slot[] = [0, 1, 2, 3, 4];
export const ALL_TILES: readonly Tile[] = Array.from({ length: TILE_COUNT }, (_, i) => i + 1);

const PLAYERS: readonly PlayerId[] = [0, 1, 2, 3];

/** The players in a game of this size, in seat order. */
export const playerIds = (count: number): readonly PlayerId[] => PLAYERS.slice(0, count);

// eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- a remainder of 5 is 0 to 4
export const color = (n: Tile): Color => ((n - 1) % 5) as Color;
export const dots = (n: Tile): number => (Math.floor((n - 1) / 5) % 3) + 1;

export const isTile = (n: unknown): n is Tile =>
  typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= TILE_COUNT;

/** Sorts five tiles into slot order. */
export function toHand(tiles: readonly Tile[]): Hand {
  const [a, b, c, d, e] = [...tiles].sort((x, y) => x - y);
  if (
    tiles.length !== 5 ||
    a === undefined ||
    b === undefined ||
    c === undefined ||
    d === undefined ||
    e === undefined
  ) {
    throw new Error('A hand has exactly five tiles');
  }
  return [a, b, c, d, e];
}

/** The notch a tile falls in: how many of the hand's numbers are lower. */
export function notchOf(hand: Hand, tile: Tile): Notch {
  let lower = 0;
  for (const n of hand) if (n < tile) lower++;
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- counts five tiles
  return lower as Notch;
}

/** The truthful answer to a question about a hand. */
export function answer(hand: Hand, q: Question): Clue {
  return q.kind === 'categorize'
    ? { kind: 'categorize', tile: q.tile, notch: notchOf(hand, q.tile) }
    : { kind: 'compare', tile: q.tile, slot: q.slot, same: dots(hand[q.slot]) === dots(q.tile) };
}
