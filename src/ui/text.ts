import type { Level } from '../engine/bots';
import type { Assist, Reason } from '../engine/coach';
import type { ScoredQuestion } from '../engine/questions';
import { must } from '../engine/must';
import type { TableEvent, TableSetup } from '../engine/table';
import { answer, color, dots, playerIds } from '../engine/tiles';
import type { Clue, Color, Notch, PlayerId, Question, Tile } from '../engine/types';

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

/** The two ways to use a pool tile, worded the same wherever the player sees them. */
export const QUESTION_NAMES: Readonly<Record<Question['kind'], string>> = {
  categorize: 'Sort it',
  compare: 'Same dots?',
};

/** One particular question. */
export function questionText(q: Question): string {
  return q.kind === 'categorize'
    ? `Sort ${q.tile}`
    : `Same dots on ${q.tile} and tile ${q.slot + 1}`;
}

/** What to do next while a pool tile is picked but the question is not complete. */
export const pickText = (tile: Tile, kind: Question['kind'] | null): string =>
  kind === 'compare'
    ? `Same dots as ${tile}? Tap one of your tiles.`
    : `How will you use ${tile}? Tap it again to cancel.`;

/** A clue in the owner's voice, e.g. "2 numbers are lower than 37". */
/** Where a notch is on the player's own stand. */
export const notchName = (n: Notch): string =>
  n === 0
    ? 'Below your first tile'
    : n === 5
      ? 'Above your last tile'
      : `Between your tiles ${n} and ${n + 1}`;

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
  if (c.kind === 'unknown')
    return `${name} used ${c.tile}.`;
  return `${name} asked “${QUESTION_NAMES[c.kind]}”: ${clueText(c)}.`;
}

export const ASSIST_NAMES: Readonly<Record<Assist, string>> = {
  0: 'Off',
  1: 'Bookkeeping',
  2: 'Deductions',
  3: 'Coach',
};
export const ASSIST_HINTS: Readonly<Record<Assist, string>> = {
  0: 'A blank notepad. You cross out everything by hand.',
  1: 'Crosses out every number you can see, and can check your notes for mistakes.',
  2: 'Also crosses out every number that no longer fits, and says why.',
  3: 'Also suggests what to reveal and ask, and rates your question before you ask it.',
};

export const bitsText = (bits: number): string => `${bits.toFixed(2)} bits`;

/** Differences this small print as 0.00, so call them equal. */
export const TINY = 0.005;

export function luckText(luck: number): string {
  if (Math.abs(luck) < TINY)
    return 'as expected';
  return `${bitsText(Math.abs(luck))} ${luck > 0 ? 'more' : 'less'} than expected`;
}

/** Sizes of each answer: notches 0 to 5, or same and different. */
export const splitText = (q: ScoredQuestion): string =>
  q.question.kind === 'categorize'
    ? q.split.join(' / ')
    : `${q.split[1]} same / ${q.split[0]} different`;

export function ordinal(n: number): string {
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${suffix}`;
}

/** Why a number is crossed out, in one sentence. */
export function reasonText(n: Tile, why: Reason, names: readonly string[], me: PlayerId): string {
  const whose = (p: PlayerId) => (p === me ? 'your' : possessive(nameOf(names, p)));
  switch (why.kind) {
    case 'pool':
      return `${n} is in the pool.`;
    case 'stand':
      return `${n} is on ${whose(why.player)} stand.`;
    case 'used':
      return `${n} was used in a question. It is beside ${whose(why.player)} stand.`;
    case 'guess':
      return `${names[why.player]} named ${n} in a wrong guess, so it is not on your stand.`;
    case 'order':
      return `${n} cannot fit the order of your colors.`;
    case 'clue':
      return `One clue rules out ${n}: ${clueText(why.clue)}.`;
    case 'together':
      return `No remaining hand fits all your clues with ${n}.`;
  }
}

/** One entry in the companion's log, in a sentence. */
export function eventText(e: TableEvent, setup: TableSetup): string {
  const name = (p: PlayerId) => nameOf(setup.players, p);
  switch (e.type) {
    case 'reveal':
      return `${name(e.player)} revealed ${colorName(color(e.tile))} ${e.tile}.`;
    case 'myClue':
      return clueLogText('You', e.clue);
    case 'theirQuestion': {
      const hand = setup.hands[e.player];
      const clue: Clue =
        e.question && hand ? answer(hand, e.question) : { kind: 'unknown', tile: e.tile };
      return clueLogText(name(e.player), clue);
    }
    case 'declare': {
      const what = e.numbers ? `declared ${e.numbers.join(', ')}` : 'declared';
      const ruled = e.numbers && e.trusted && !e.correct && e.player !== setup.me;
      return `${name(e.player)} ${what}. ${e.correct ? 'Right!' : 'Wrong, so out of the game.'}${ruled ? ' Ruled out for your hand.' : ''}`;
    }
  }
}

/** A player's name, from a list in seat order. */
export const nameOf = (names: readonly string[], p: PlayerId): string => must(names[p]);
export const possessive = (name: string): string => (name === 'You' ? 'Your' : `${name}’s`);
export const soloName = (p: PlayerId): string => (p === 0 ? 'You' : `Bot ${p}`);
export const soloNames = (players: number): string[] => playerIds(players).map(soloName);

export function turnText(names: readonly string[], toAct: PlayerId): string {
  return toAct === 0 ? 'Your turn' : `${names[toAct]}’s turn`;
}
