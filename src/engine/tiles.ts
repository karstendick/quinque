import type { Clue, Color, Five, Hand, Notch, PlayerCount, PlayerId, Question, Slot, Tile } from './types';

export const TILE_COUNT = 60;
export const COLORS: Five<Color> = [0, 1, 2, 3, 4];
export const SLOTS: Five<Slot> = [0, 1, 2, 3, 4];
export const NOTCHES: readonly Notch[] = [0, 1, 2, 3, 4, 5];
export const PLAYER_COUNTS: readonly PlayerCount[] = [2, 3, 4];
export const ALL_TILES: readonly Tile[] = Array.from({ length: TILE_COUNT }, (_, i) => i + 1);

const PLAYERS: readonly PlayerId[] = [0, 1, 2, 3];

/** The players in a game of this size, in seat order. */
export const playerIds = (count: number): readonly PlayerId[] => PLAYERS.slice(0, count);

// eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- a remainder of 5 is 0 to 4
export const color = (n: Tile): Color => ((n - 1) % 5) as Color;
export const dots = (n: Tile): number => (Math.floor((n - 1) / 5) % 3) + 1;

export const isTile = (n: unknown): n is Tile =>
  typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= TILE_COUNT;

/** These items as five entries, or null if there are not exactly five. */
export function toFive<T>(items: readonly T[]): Five<T> | null {
  const [a, b, c, d, e] = items;
  return items.length !== 5 ||
    a === undefined ||
    b === undefined ||
    c === undefined ||
    d === undefined ||
    e === undefined
    ? null
    : [a, b, c, d, e];
}

/** Like `map`, but the result is still known to have five entries. */
export function mapFive<T, U>(
  [a, b, c, d, e]: Five<T>,
  f: (item: T) => U,
): Five<U> {
  return [f(a), f(b), f(c), f(d), f(e)];
}

/** Sorts five tiles into slot order. */
export function toHand(tiles: readonly Tile[]): Hand {
  const five = toFive([...tiles].sort((x, y) => x - y));
  if (!five)
    throw new Error('A hand has exactly five tiles');
  return five;
}

/** The hand once all five numbers are filled in, or null while any is missing. */
export function completeHand(numbers: readonly (Tile | null)[]): Hand | null {
  const filled = numbers.filter((n) => n !== null);
  return filled.length === 5 ? toHand(filled) : null;
}

/** The notch a tile falls in: how many of the hand's numbers are lower. */
export function notchOf(hand: Hand, tile: Tile): Notch {
  let lower = 0;
  for (const n of hand)
    if (n < tile)
      lower++;
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- counts five tiles
  return lower as Notch;
}

/** The truthful answer to a question about a hand. */
export function answer(hand: Hand, q: Question): Clue {
  return q.kind === 'categorize'
    ? { kind: 'categorize', tile: q.tile, notch: notchOf(hand, q.tile) }
    : { kind: 'compare', tile: q.tile, slot: q.slot, same: dots(hand[q.slot]) === dots(q.tile) };
}
