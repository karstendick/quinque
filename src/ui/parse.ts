import { ASSIST, type Assist } from '../engine/coach';
import type { TableEvent } from '../engine/table';
import { ALL_TILES, COLORS, NOTCHES, PLAYER_COUNTS, SLOTS, isTile, playerIds, toHand } from '../engine/tiles';
import type { Action, Clue, Color, Hand, PlayerCount, PlayerId, Question, Tile } from '../engine/types';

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

export const parseBoolean = (x: unknown): boolean => parseOption([true, false], x);
export const parseTile = (x: unknown): Tile => parseOption(ALL_TILES, x);
export const parseColor = (x: unknown): Color => parseOption(COLORS, x);
export const parsePlayer = (x: unknown): PlayerId => parseOption(playerIds(4), x);
export const parsePlayerCount = (x: unknown): PlayerCount => parseOption(PLAYER_COUNTS, x);

const isAssistName = (x: unknown): x is keyof typeof ASSIST =>
  typeof x === 'string' && Object.hasOwn(ASSIST, x);

/**
 * An assist level, or null if it is not one. Levels are saved by name, so that adding one never
 * changes what a save means. Before there were nudges, they were saved as the numbers 0 to 3.
 */
export function parseAssist(x: unknown): Assist | null {
  if (typeof x === 'number')
    return [ASSIST.off, ASSIST.bookkeeping, ASSIST.deductions, ASSIST.coach][x] ?? null;
  return isAssistName(x) ? ASSIST[x] : null;
}

/** The name to save an assist level under. */
export const assistName = (level: Assist): string | undefined =>
  Object.entries(ASSIST).find(([, value]) => value === level)?.[0];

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

export function parseClue(x: unknown): Clue {
  const c = parseRecord(x);
  const tile = parseTile(c.tile);
  switch (parseOption(['categorize', 'compare', 'unknown'] as const, c.kind)) {
    case 'categorize':
      return { kind: 'categorize', tile, notch: parseOption(NOTCHES, c.notch) };
    case 'compare':
      return {
        kind: 'compare',
        tile,
        slot: parseOption(SLOTS, c.slot),
        same: parseBoolean(c.same),
      };
    case 'unknown':
      return { kind: 'unknown', tile };
  }
}

export function parseTableEvent(x: unknown): TableEvent {
  const e = parseRecord(x);
  const type = parseOption(['reveal', 'myClue', 'theirQuestion', 'declare'] as const, e.type);
  if (type === 'myClue')
    return { type, clue: parseClue(e.clue) };
  const player = parsePlayer(e.player);
  switch (type) {
    case 'reveal':
      return { type, player, tile: parseTile(e.tile) };
    case 'theirQuestion':
      return {
        type,
        player,
        tile: parseTile(e.tile),
        question: e.question === null ? null : parseQuestion(e.question),
      };
    case 'declare':
      return {
        type,
        player,
        correct: parseBoolean(e.correct),
        numbers: e.numbers === null ? null : parseHand(e.numbers),
        trusted: parseBoolean(e.trusted),
      };
  }
}
