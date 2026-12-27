import { candidatesFor } from './candidates';
import { adviseReveal, rateQuestions, sameQuestion } from './coach';
import { must } from './must';
import { opponentCandidates, replayTable } from './table';
import type { TableEvent, TableSetup } from './table';
import { color, playerIds } from './tiles';
import type { Clue, Color, Hand, PlayerId, PlayerView, Question, Tile } from './types';

/** Scoring a finished game from one player's views. Shared by solo games and the companion. */

export interface TurnReview {
  readonly round: number;
  readonly revealed: Tile;
  readonly bestColor: Color;
  /** Expected bits lost by revealing this color instead of the best one. */
  readonly revealLoss: number;
  /** Null if the turn ended in a wrong guess, or the game did, before a question. */
  readonly asked: {
    readonly question: Question;
    readonly clue: Clue;
    readonly bits: number;
    readonly best: Question;
    readonly bestBits: number;
    readonly loss: number;
    /** Hands left just before and just after the answer. */
    readonly before: number;
    readonly after: number;
    /** How many more bits the answer gave than expected. Luck, not skill. */
    readonly luck: number;
  } | null;
}

/** Hands a player could still have. For opponents in the companion this may be an upper limit. */
export interface CountPoint {
  readonly count: number;
  readonly exact: boolean;
}

export interface Review {
  readonly turns: readonly TurnReview[];
  readonly revealLoss: number;
  readonly questionLoss: number;
  /** When only one hand first fitted, and when the player declared. */
  readonly solved: { readonly round: number; readonly move: number } | null;
  readonly declared: {
    readonly round: number;
    readonly move: number;
    readonly right: boolean;
  } | null;
  /** rounds[r][p]: after round r (0 is the deal). Null once a player is out. */
  readonly rounds: readonly (readonly (CountPoint | null)[])[];
}

/** One move and what the player saw before and after it. */
export interface Frame {
  readonly type: 'reveal' | 'ask' | 'declare';
  readonly player: PlayerId;
  readonly before: PlayerView;
  readonly after: PlayerView;
}

const last = <T>(xs: readonly T[]): T => must(xs.at(-1));

/** The round each move belongs to, counted from 1. A round starts when play passes seat `first`. */
export function roundNumbers(frames: readonly Frame[], first: PlayerId, players: number): number[] {
  let round = 1;
  let seat = -1;
  return frames.map((f) => {
    if (f.type === 'reveal') {
      const at = (f.player - first + players) % players;
      if (at <= seat)
        round++;
      seat = at;
    }
    return round;
  });
}

export function reviewFrames(
  frames: readonly Frame[],
  start: PlayerView,
  countFor: (view: PlayerView, player: PlayerId, moves: number) => CountPoint,
): Review {
  const { me } = start;
  const players = start.others.length + 1;
  if (start.toAct === null)
    throw new Error('A review starts at the beginning of a game');
  const rounds = roundNumbers(frames, start.toAct, players);

  const turns: TurnReview[] = [];
  let solved: Review['solved'] = candidatesFor(start).count === 1 ? { round: 0, move: 0 } : null;
  let declared: Review['declared'] = null;
  frames.forEach((f, i) => {
    const round = must(rounds[i]);
    const stillIn = !f.after.eliminated.includes(me) && f.type !== 'declare';
    if (!solved && stillIn && candidatesFor(f.after).count === 1)
      solved = { round, move: i + 1 };
    if (f.player !== me)
      return;
    if (f.type === 'declare') {
      declared = { round, move: i + 1, right: f.after.winner === me };
    } else if (f.type === 'reveal') {
      const revealed = last(f.after.pool);
      const advice = adviseReveal(candidatesFor(f.before), { ...f.before, toAct: me });
      turns.push({
        round,
        revealed,
        bestColor: must(advice[0]).color,
        revealLoss: must(advice.find((r) => r.color === color(revealed))).loss,
        asked: null,
      });
    } else {
      const clue = last(must(f.after.clues[me]));
      if (clue.kind === 'unknown')
        return;
      const question: Question =
        clue.kind === 'categorize'
          ? { kind: 'categorize', tile: clue.tile }
          : { kind: 'compare', tile: clue.tile, slot: clue.slot };
      const list = candidatesFor(f.before);
      const rated = rateQuestions(list, f.before.pool);
      const mine = must(rated.find((q) => sameQuestion(q.question, question)));
      const best = must(rated[0]);
      const after = candidatesFor(f.after).count;
      turns[turns.length - 1] = {
        ...last(turns),
        asked: {
          question,
          clue,
          bits: mine.bits,
          best: best.question,
          bestBits: best.bits,
          loss: best.bits - mine.bits,
          before: list.count,
          after,
          luck: Math.log2(list.count / after) - mine.bits,
        },
      };
    }
  });

  const seats = playerIds(players);
  const point = (view: PlayerView, moves: number) =>
    seats.map((p) => (view.eliminated.includes(p) ? null : countFor(view, p, moves)));
  const ends = frames.flatMap((_, i) => (rounds[i + 1] !== rounds[i] ? [i] : []));
  return {
    turns,
    revealLoss: turns.reduce((sum, t) => sum + t.revealLoss, 0),
    questionLoss: turns.reduce((sum, t) => sum + (t.asked?.loss ?? 0), 0),
    solved,
    declared,
    rounds: [point(start, 0), ...ends.map((i) => point(must(frames[i]).after, i + 1))],
  };
}

/** Whether these could be the user's numbers, given everything in the log. */
export function fitsTable(setup: TableSetup, events: readonly TableEvent[], hand: Hand): boolean {
  const { data } = candidatesFor(replayTable(setup, events).view);
  for (let i = 0; i < data.length; i += 5)
    if (hand.every((n, s) => data[i + s] === n))
      return true;
  return false;
}

/**
 * Reviews a physical game. Opponents' counts are upper limits unless the user has entered their
 * own numbers and every question that opponent had asked by then was recorded.
 */
export function reviewTable(
  setup: TableSetup,
  events: readonly TableEvent[],
  myNumbers: Hand | null,
): Review {
  const { error } = replayTable(setup, events);
  const log = error ? events.slice(0, error.index) : events;
  const start = replayTable(setup, []).view;
  const frames: Frame[] = [];
  let before = start;
  for (const [i, e] of log.entries()) {
    const after = replayTable(setup, log.slice(0, i + 1)).view;
    frames.push({
      type: e.type === 'reveal' || e.type === 'declare' ? e.type : 'ask',
      player: e.type === 'myClue' ? setup.me : e.player,
      before,
      after,
    });
    before = after;
  }
  return reviewFrames(frames, start, (view, p, moves) => {
    if (p === setup.me)
      return { count: candidatesFor(view).count, exact: true };
    const recorded = log
      .slice(0, moves)
      .every((e) => e.type !== 'theirQuestion' || e.player !== p || e.question !== null);
    return {
      count: opponentCandidates(view, p, myNumbers).count,
      exact: myNumbers !== null && recorded,
    };
  });
}
