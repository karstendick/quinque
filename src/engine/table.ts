import { type Candidates, candidatesFor } from './candidates';
import { must } from './must';
import { nextPlayer } from './rules';
import { COLORS, SLOTS, answer, color, isTile, mapFive, playerIds } from './tiles';
import type { Clue, Color, Five, Hand, Phase, PlayerId, PlayerView, Question, Tile } from './types';

/** A physical game as one player sees it. It never contains the user's own numbers. */
export interface TableSetup {
  readonly players: readonly string[]; // names, clockwise
  readonly me: PlayerId;
  readonly first: PlayerId;
  readonly myColors: Five<Color>; // slots 0..4, lowest to highest
  readonly hands: Readonly<Record<number, Hand>>; // everyone except me
  readonly pool: readonly Tile[]; // the five starting tiles
}

export type TableEvent =
  | { type: 'reveal'; player: PlayerId; tile: Tile }
  | { type: 'myClue'; clue: Clue }
  | { type: 'theirQuestion'; player: PlayerId; tile: Tile; question: Question | null }
  | {
    type: 'declare';
    player: PlayerId;
    correct: boolean;
    numbers: Hand | null;
    trusted: boolean;
  };

/** Thrown when an entry cannot have happened. `index` is the entry's place in the log. */
export class TableError extends Error {
  readonly index: number;
  constructor(index: number, message: string) {
    super(message);
    this.name = 'TableError';
    this.index = index;
  }
}

const oneOfEachColor = (tiles: readonly Tile[]): boolean =>
  tiles.length === 5 && tiles.every(isTile) && new Set(tiles.map(color)).size === 5;

const ascending = (numbers: readonly Tile[]): boolean =>
  numbers.every((n, i) => n > (numbers[i - 1] ?? 0));

/** What is wrong with a setup, or null if play can start. */
export function checkSetup(s: TableSetup): string | null {
  const count = s.players.length;
  if (count < 2 || count > 4)
    return 'There must be two to four players.';
  if (s.first >= count || s.me >= count)
    return 'Choose who goes first.';
  if (new Set(s.myColors).size !== 5) {
    return 'Your stand needs one tile of each color.';
  }
  for (let p = 0; p < count; p++) {
    if (p === s.me)
      continue;
    const hand = s.hands[p];
    if (!hand || !oneOfEachColor(hand))
      return `${s.players[p]} needs one tile of each color.`;
    if (!ascending(hand)) {
      return `${s.players[p]}’s numbers must go up from left to right.`;
    }
  }
  if (!oneOfEachColor(s.pool))
    return 'The pool needs one tile of each color.';
  const all = [...s.pool, ...s.players.flatMap((_, p) => (p === s.me ? [] : [...must(s.hands[p])]))];
  const twice = all.find((n, i) => all.indexOf(n) !== i);
  return twice === undefined ? null : `${twice} has been entered twice.`;
}

/** The table as the log is replayed. `step` updates it one entry at a time. */
interface TableState {
  pool: Tile[];
  clues: Clue[][];
  phase: Phase;
  toAct: PlayerId | null;
  eliminated: PlayerId[];
  wrongGuesses: { player: PlayerId; numbers: Hand }[];
  winner: PlayerId | null;
}

function start(setup: TableSetup): TableState {
  return {
    pool: [...setup.pool],
    clues: setup.players.map(() => []),
    phase: 'reveal',
    toAct: setup.first,
    eliminated: [],
    wrongGuesses: [],
    winner: null,
  };
}

function supplyCounts(setup: TableSetup, table: TableState): Five<number> {
  const out = [...table.pool, ...table.clues.flat().map((c) => c.tile)];
  return mapFive(COLORS, (c) => 12 - setup.players.length - out.filter((n) => color(n) === c).length);
}

/** Applies one event in place, or returns why it cannot have happened. */
function step(setup: TableSetup, table: TableState, e: TableEvent): string | null {
  const count = setup.players.length;
  const name = (p: PlayerId) => (p === setup.me ? 'You' : (setup.players[p] ?? 'Someone'));
  if (table.phase === 'over')
    return 'The game was already over.';

  if (e.type === 'reveal') {
    if (table.phase !== 'reveal')
      return 'The tile before this one was never used.';
    if (e.player >= count || table.eliminated.includes(e.player)) {
      return `${name(e.player)} cannot reveal: already out of the game.`;
    }
    if (!isTile(e.tile))
      return 'That is not a tile.';
    const seen =
      table.pool.includes(e.tile) ||
      table.clues.flat().some((c) => c.tile === e.tile) ||
      Object.values(setup.hands).some((h) => h.includes(e.tile));
    if (seen)
      return `${e.tile} is already on the table.`;
    if (supplyCounts(setup, table)[color(e.tile)] <= 0)
      return 'No tiles of that color are left.';
    table.pool.push(e.tile);
    table.toAct = e.player;
    table.phase = 'ask';
    return null;
  }

  if (e.type === 'declare') {
    if (e.player >= count || table.eliminated.includes(e.player)) {
      return `${name(e.player)} had already used their guess.`;
    }
    const hand = setup.hands[e.player];
    if (e.numbers) {
      const { numbers } = e;
      if (numbers.length !== 5 || !numbers.every(isTile))
        return 'A guess names five numbers.';
      if (!ascending(numbers)) {
        return 'The numbers in a guess must go up.';
      }
      if (hand && numbers.every((n, i) => n === hand[i]) !== e.correct) {
        return e.correct
          ? `Those are not ${name(e.player)}’s numbers.`
          : `Those are ${name(e.player)}’s numbers, so the guess was right.`;
      }
    }
    if (e.correct) {
      table.winner = e.player;
      table.phase = 'over';
      table.toAct = null;
      return null;
    }
    table.eliminated.push(e.player);
    if (e.numbers && e.trusted)
      table.wrongGuesses.push({ player: e.player, numbers: e.numbers });
    const left = playerIds(count).filter((p) => !table.eliminated.includes(p));
    const [survivor, ...rivals] = left;
    if (survivor !== undefined && rivals.length === 0) {
      table.winner = survivor;
      table.phase = 'over';
      table.toAct = null;
    } else if (table.toAct === e.player) {
      table.phase = 'reveal';
      table.toAct = nextPlayer(e.player, count, table.eliminated);
    }
    return null;
  }

  const player = e.type === 'myClue' ? setup.me : e.player;
  const tile = e.type === 'myClue' ? e.clue.tile : e.tile;
  if (table.phase !== 'ask')
    return 'No tile had been revealed for this question.';
  if (table.toAct !== player)
    return `It was not ${player === setup.me ? 'your' : `${name(player)}’s`} turn.`;
  if (!table.pool.includes(tile))
    return `${tile} was not in the pool.`;
  let clue: Clue;
  if (e.type === 'myClue') {
    clue = e.clue;
    if (clue.kind === 'unknown')
      return 'Your own question needs its answer.';
  } else {
    const hand = setup.hands[player];
    if (!hand)
      return 'That was your question, so it needs its answer.';
    if (e.question && e.question.tile !== tile)
      return 'The question used a different tile.';
    clue = e.question ? answer(hand, e.question) : { kind: 'unknown', tile };
  }
  if (clue.kind === 'compare' && !SLOTS.includes(clue.slot))
    return 'Choose one of the five tiles.';
  table.pool = table.pool.filter((n) => n !== tile);
  must(table.clues[player]).push(clue);
  table.phase = 'reveal';
  table.toAct = nextPlayer(player, count, table.eliminated);
  return null;
}

function toView(setup: TableSetup, table: TableState): PlayerView {
  return {
    me: setup.me,
    phase: table.phase,
    toAct: table.toAct,
    myColors: setup.myColors,
    others: playerIds(setup.players.length)
      .filter((id) => id !== setup.me)
      .map((id) => ({ id, hand: must(setup.hands[id]) })),
    clues: Object.fromEntries(table.clues.map((list, p) => [p, list])),
    pool: table.pool,
    supplyCounts: supplyCounts(setup, table),
    eliminated: table.eliminated,
    wrongGuesses: table.wrongGuesses,
    myHand: null, // the companion never knows it
    winner: table.winner,
  };
}

/** What replaying the log gives: the table it leads to, and the entry it stopped at, if any. */
export interface TableReplay {
  /** The table after every entry before the first impossible one. */
  readonly view: PlayerView;
  /** The first entry that cannot have happened, and why. */
  readonly error: { readonly index: number; readonly message: string } | null;
}

/** Replays the log, stopping at the first entry that cannot have happened. */
export function replayTable(setup: TableSetup, events: readonly TableEvent[]): TableReplay {
  const table = start(setup);
  for (const [index, e] of events.entries()) {
    const message = step(setup, table, e);
    if (message !== null)
      return { view: toView(setup, table), error: { index, message } };
  }
  return { view: toView(setup, table), error: null };
}

export function tableView(setup: TableSetup, events: readonly TableEvent[]): PlayerView {
  const { view, error } = replayTable(setup, events);
  if (error)
    throw new TableError(error.index, error.message);
  return view;
}

/**
 * When no hand fits: the user's clues and trusted wrong guesses, as places in the log, that would
 * each make a hand possible again if it alone were taken back. The tiles stay visible.
 */
export function suspects(setup: TableSetup, events: readonly TableEvent[]): number[] {
  return events.flatMap((e, index) => {
    let without: TableEvent;
    if (e.type === 'myClue')
      without = e;
    else if (e.type === 'declare' && e.numbers && e.trusted && !e.correct && e.player !== setup.me) {
      without = { ...e, trusted: false };
    } else
      return [];
    const view = tableView(
      setup,
      events.map((old, i) => (i === index ? without : old)),
    );
    if (e.type === 'myClue') {
      const clues = (view.clues[setup.me] ?? []).map(
        (c): Clue => (c.tile === e.clue.tile ? { kind: 'unknown', tile: c.tile } : c),
      );
      const relaxed = { ...view, clues: { ...view.clues, [setup.me]: clues } };
      return candidatesFor(relaxed).count > 0 ? [index] : [];
    }
    return candidatesFor(view).count > 0 ? [index] : [];
  });
}

/**
 * The hands an opponent could still have, from what the app knows they can see. They also see the
 * user's tiles, and may have asked questions nobody recorded, so the true list can only be
 * shorter. Pass the user's own numbers after the game to allow for the first of those.
 */
export function opponentCandidates(
  view: PlayerView,
  opponent: PlayerId,
  myNumbers: Hand | null = null,
): Candidates {
  const hand = view.others.find((o) => o.id === opponent)?.hand;
  if (!hand)
    throw new Error(`No opponent ${opponent}`);
  return candidatesFor({
    ...view,
    me: opponent,
    myColors: mapFive(hand, color),
    others: [
      ...view.others.filter((o) => o.id !== opponent),
      ...(myNumbers ? [{ id: view.me, hand: myNumbers }] : []),
    ],
    wrongGuesses: [],
    myHand: null,
  });
}
