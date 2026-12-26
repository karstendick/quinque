import { color, isTile } from '../engine/tiles';
import type { Color, Tile } from '../engine/types';

export type Answers = readonly (Tile | null)[]; // by slot

/** The player's own marks. The app never changes them by itself. */
export interface Notes {
  readonly crossed: readonly Tile[];
  readonly answers: Answers;
}
export const NO_ANSWERS: Answers = [null, null, null, null, null];
export const EMPTY_NOTES: Notes = { crossed: [], answers: NO_ANSWERS };

/** Reads saved notes. Throws if they are not notes. */
export function parseNotes(raw: unknown): Notes {
  const r = (raw ?? {}) as Partial<Notes>;
  if (!Array.isArray(r.crossed) || !Array.isArray(r.answers) || r.answers.length !== 5) {
    throw new Error('Unreadable notes');
  }
  return {
    crossed: r.crossed.filter(isTile),
    answers: r.answers.map((n) => (isTile(n) ? n : null)),
  };
}

/** Puts a number in the slot of its color, or takes it out if it is already there. */
export function writeNumber(answers: Answers, colors: readonly Color[], n: Tile): Answers {
  const slot = colors.indexOf(color(n));
  return answers.map((old, i) => (i === slot ? (old === n ? null : n) : old));
}
