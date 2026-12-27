import { ASSIST, type Assist } from '../engine/coach';
import { ALL_TILES, COLORS, PLAYER_COUNTS, SLOTS, isTile, playerIds, toHand } from '../engine/tiles';
import type { Action, Color, Hand, PlayerCount, PlayerId, Question, Tile } from '../engine/types';

/** Turns saved JSON into typed values, one checked field at a time. Each throws on bad data. */

export const isRecord = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);

export function parseRecord(x: unknown): Record<string, unknown> {
  if (!isRecord(x))
    throw new Error('Expected an object');
  return x;
}

export function parseList(x: unknown): readonly unknown[] {
  if (!Array.isArray(x))
    throw new Error('Expected a list');
  return x;
}

/** The option equal to `x`. */
export function parseOption<T>(options: readonly T[], x: unknown): T {
  const found = options.find((o) => o === x);
  if (found === undefined)
    throw new Error(`Unexpected value ${String(x)}`);
  return found;
}

export const parseTile = (x: unknown): Tile => parseOption(ALL_TILES, x);
export const parseColor = (x: unknown): Color => parseOption(COLORS, x);
export const parsePlayer = (x: unknown): PlayerId => parseOption(playerIds(4), x);
export const parsePlayerCount = (x: unknown): PlayerCount => parseOption(PLAYER_COUNTS, x);

/** An assist level, or Off if it is not one. */
export const parseAssist = (x: unknown): Assist =>
  Object.values(ASSIST).find((level) => level === x) ?? ASSIST.off;

export function parseHand(x: unknown): Hand {
  const numbers = parseList(x);
  const hand = toHand(numbers.filter(isTile));
  if (numbers.length !== 5 || !hand.every((n, i) => n === numbers[i])) {
    throw new Error('Expected five numbers in order');
  }
  return hand;
}

export function parseQuestion(x: unknown): Question {
  const q = parseRecord(x);
  const tile = parseTile(q.tile);
  return parseOption(['categorize', 'compare'], q.kind) === 'categorize'
    ? { kind: 'categorize', tile }
    : { kind: 'compare', tile, slot: parseOption(SLOTS, q.slot) };
}

export function parseAction(x: unknown): Action {
  const a = parseRecord(x);
  const player = parsePlayer(a.player);
  switch (parseOption(['reveal', 'ask', 'declare'] as const, a.type)) {
    case 'reveal':
      return { type: 'reveal', player, color: parseColor(a.color) };
    case 'ask':
      return { type: 'ask', player, question: parseQuestion(a.question) };
    case 'declare':
      return { type: 'declare', player, numbers: parseHand(a.numbers) };
  }
}
