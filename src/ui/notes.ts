import { color, isTile } from '../engine/tiles';
import type { Color, Tile } from '../engine/types';
import { parseList, parseRecord } from './parse';

export type Answers = readonly (Tile | null)[]; // by slot

/** The player's own marks and choices. The app never changes them by itself. */
export interface Notes {
  readonly crossed: readonly Tile[];
  readonly answers: Answers;
  /** What a nudge counted when the player last dismissed one. It stays away until there is more. */
  readonly dismissed: readonly Tile[];
}
export const NO_ANSWERS: Answers = [null, null, null, null, null];
export const EMPTY_NOTES: Notes = { crossed: [], answers: NO_ANSWERS, dismissed: [] };

/** Reads saved notes. Throws if they are not notes. */
export function parseNotes(raw: unknown): Notes {
  const r = parseRecord(raw);
  const answers = parseList(r.answers);
  if (answers.length !== 5)
    throw new Error('Unreadable notes');
  return {
    crossed: parseList(r.crossed).filter(isTile),
    answers: answers.map((n) => (isTile(n) ? n : null)),
    // Saves from before there were nudges have none.
    dismissed: r.dismissed === undefined ? [] : parseList(r.dismissed).filter(isTile),
  };
}

/** Puts a number in the slot of its color, or takes it out if it is already there. */
export function writeNumber(answers: Answers, colors: readonly Color[], n: Tile): Answers {
  const slot = colors.indexOf(color(n));
  return answers.map((old, i) => (i === slot ? (old === n ? null : n) : old));
}
