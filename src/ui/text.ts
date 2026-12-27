import type { Level } from '../engine/bots';
import { color, dots, playerIds } from '../engine/tiles';
import type { Clue, Color, PlayerId, Question, Tile } from '../engine/types';

const COLOR_NAMES: Readonly<Record<Color, string>> = {
  0: 'green',
  1: 'pink',
  2: 'blue',
  3: 'red',
  4: 'orange',
};
export const LEVEL_NAMES: Readonly<Record<Level, string>> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
};

export const colorName = (c: Color): string => COLOR_NAMES[c];
export const plural = (n: number, one: string, many = `${one}s`): string =>
  `${n.toLocaleString('en')} ${n === 1 ? one : many}`;
export const tileLabel = (n: Tile): string =>
  `${n}, ${colorName(color(n))}, ${plural(dots(n), 'dot')}`;

export function questionText(q: Question): string {
  return q.kind === 'categorize'
    ? `Categorize ${q.tile}`
    : `Compare ${q.tile} with tile ${q.slot + 1}`;
}

/** A clue in the owner's voice, e.g. "2 numbers are lower than 37". */
export function clueText(c: Clue): string {
  switch (c.kind) {
    case 'categorize':
      return c.notch === 0
        ? `no numbers are lower than ${c.tile}`
        : c.notch === 5
          ? `all five numbers are lower than ${c.tile}`
          : `${plural(c.notch, 'number is', 'numbers are')} lower than ${c.tile}`;
    case 'compare':
      return `tile ${c.slot + 1} has ${c.same ? 'the same' : 'a different'} number of dots ${c.same ? 'as' : 'from'} ${c.tile}`;
    case 'unknown':
      return `used ${c.tile}, question not recorded`;
  }
}

export function clueLogText(name: string, c: Clue): string {
  const verb = c.kind === 'categorize' ? 'categorized' : c.kind === 'compare' ? 'compared' : 'used';
  if (c.kind === 'unknown')
    return `${name} ${verb} ${c.tile}.`;
  return `${name} ${verb} ${c.tile}: ${clueText(c)}.`;
}

export const possessive = (name: string): string => (name === 'You' ? 'Your' : `${name}’s`);
export const soloName = (p: PlayerId): string => (p === 0 ? 'You' : `Bot ${p}`);
export const soloNames = (players: number): string[] => playerIds(players).map(soloName);

export function turnText(names: readonly string[], toAct: PlayerId): string {
  return toAct === 0 ? 'Your turn' : `${names[toAct]}’s turn`;
}
