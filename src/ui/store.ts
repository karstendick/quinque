import { useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import { LEVELS, type Level, chooseMove, readyDeclaration } from '../engine/bots';
import { candidatesFor } from '../engine/candidates';
import type { Assist } from '../engine/coach';
import { type GameConfig, type GameState, apply, newGame, replay } from '../engine/game';
import { must } from '../engine/must';
import type { Review } from '../engine/reviewScoring';
import { reviewSolo } from '../engine/reviewSolo';
import { MAX_SEED, type Rng, isSeed, makeRng, pick, randomInt } from '../engine/rng';
import { RuleError, turnOrder } from '../engine/rules';
import { PLAYER_COUNTS, playerIds } from '../engine/tiles';
import type { Action, Color, Hand, PlayerId, PlayerView, Question } from '../engine/types';
import { viewFor } from '../engine/view';
import { EMPTY_NOTES, type Notes, parseNotes } from './notes';
import {
  parseAction,
  parseAssist,
  parseList,
  parseOption,
  parsePlayerCount,
  parseRecord,
} from './parse';
import { readJson, removeKey, writeJson } from './storage';
import { clueLogText, colorName, soloName, soloNames } from './text';

/**
 * Owns the true game state. Components get a PlayerView and callbacks from useSoloGame, never
 * the state itself.
 */

export const HUMAN: PlayerId = 0;
const SAVE_KEY = 'quinque.solo';
const SAVE_VERSION = 1;

export interface SoloConfig extends GameConfig {
  readonly levels: readonly Level[]; // one per bot, starting with player 1
}

export interface LogEntry {
  readonly player: PlayerId;
  readonly text: string;
}

export interface Session {
  readonly seed: number;
  readonly config: SoloConfig;
  readonly actions: readonly Action[];
  readonly notes: Notes;
  readonly maxAssist: Assist; // highest assist level used so far, 0 = off
  readonly state: GameState;
  readonly log: readonly LogEntry[];
  /** The human's chance to declare before anything else happens. */
  readonly windowOpen: boolean;
  /** Set once an eliminated human asks the bots to play on. */
  readonly finishing: boolean;
}

export type SessionAction =
  | { type: 'load'; session: Session }
  | { type: 'act'; action: Action }
  | { type: 'close-window' }
  | { type: 'finish' }
  | { type: 'notes'; notes: Notes }
  | { type: 'assist'; level: Assist };

const humanIsIn = (s: GameState): boolean => s.phase !== 'over' && !s.eliminated.includes(HUMAN);

function describe(action: Action, after: GameState): LogEntry {
  const name = soloName(action.player);
  const { player } = action;
  if (action.type === 'reveal') {
    const tile = must(after.pool.at(-1));
    return { player, text: `${name} revealed ${colorName(action.color)} ${tile}.` };
  }
  if (action.type === 'ask') {
    return { player, text: clueLogText(name, must(after.clues[player]?.at(-1))) };
  }
  const right = after.winner === player;
  return {
    player,
    text: `${name} declared ${action.numbers.join(', ')}. ${right ? 'Right!' : 'Wrong, so out of the game.'}`,
  };
}

export function startSession(seed: number, config: SoloConfig, maxAssist: Assist = 0): Session {
  const state = newGame(seed, config);
  return {
    seed,
    config,
    actions: [],
    notes: EMPTY_NOTES,
    maxAssist,
    state,
    log: [],
    windowOpen: state.toAct !== HUMAN,
    finishing: false,
  };
}

/** The session after an action. Throws a RuleError if it is illegal. */
function act(s: Session, action: Action): Session {
  const state = apply(s.state, action);
  return {
    ...s,
    state,
    actions: [...s.actions, action],
    log: [...s.log, describe(action, state)],
    windowOpen: humanIsIn(state),
  };
}

export function sessionReducer(s: Session | null, a: SessionAction): Session | null {
  if (a.type === 'load')
    return a.session;
  if (!s)
    return s;
  switch (a.type) {
    case 'act':
      try {
        return act(s, a.action);
      } catch (e) {
        if (e instanceof RuleError)
          return s; // e.g. a second tap on the same button
        throw e;
      }
    case 'close-window':
      return { ...s, windowOpen: false };
    case 'finish':
      return { ...s, finishing: true };
    case 'notes':
      return { ...s, notes: a.notes };
    case 'assist':
      return a.level > s.maxAssist && s.state.phase !== 'over' ? { ...s, maxAssist: a.level } : s;
  }
}

/**
 * What the bots do now: the first ready bot declares, clockwise from the player to act, otherwise
 * a bot whose turn it is moves. Null means the human is to act.
 */
export function nextBotAction(s: Session, rng: Rng): Action | null {
  const { state, config } = s;
  if (state.toAct === null)
    return null;
  for (const p of turnOrder(state.toAct, config.players)) {
    if (p === HUMAN)
      continue;
    const ready = readyDeclaration(viewFor(state, p));
    if (ready)
      return ready;
  }
  if (state.toAct === HUMAN)
    return null;
  return chooseMove(viewFor(state, state.toAct), must(config.levels[state.toAct - 1]), rng);
}

// Saving ---------------------------------------------------------------------------------------

interface SavedGame {
  version: number;
  seed: number;
  config: SoloConfig;
  actions: readonly Action[];
  notes: Notes;
  maxAssist: Assist;
}

export const toSave = (s: Session): SavedGame => ({
  version: SAVE_VERSION,
  seed: s.seed,
  config: s.config,
  actions: s.actions,
  notes: s.notes,
  maxAssist: s.maxAssist,
});

function parseConfig(raw: unknown): SoloConfig {
  const c = parseRecord(raw);
  const players = parsePlayerCount(c.players);
  const levels = parseList(c.levels).map((l) => parseOption(LEVELS, l));
  if (levels.length !== players - 1)
    throw new Error('Unreadable setup');
  const first = c.first === 'random' ? 'random' : parseOption(playerIds(players), c.first);
  return { players, first, levels };
}

/** Rebuilds a session by replaying a save. Throws if anything about it is wrong. */
export function fromSave(raw: unknown): Session {
  const r = parseRecord(raw);
  if (r.version !== SAVE_VERSION)
    throw new Error('Unknown save version');
  if (!isSeed(r.seed))
    throw new Error('Unreadable seed');
  const start = startSession(r.seed, parseConfig(r.config), parseAssist(r.maxAssist));
  const s = parseList(r.actions).map(parseAction).reduce(act, start); // throws if one is illegal
  return { ...s, notes: parseNotes(r.notes) };
}

export type LoadResult = { session: Session | null; discarded: boolean };

export function loadSaved(): LoadResult {
  const raw = readJson(SAVE_KEY);
  if (raw === null)
    return { session: null, discarded: false };
  try {
    return { session: fromSave(raw), discarded: false };
  } catch {
    removeKey(SAVE_KEY);
    return { session: null, discarded: true };
  }
}

export function randomSeed(): number {
  return must(crypto.getRandomValues(new Uint32Array(1))[0]);
}

/** The game as it stood just before a move, counted from 1. */
const stateBefore = (s: Session, move: number): GameState =>
  replay(s.seed, s.config, s.actions.slice(0, move - 1));

export const viewBefore = (s: Session, move: number): PlayerView =>
  viewFor(stateBefore(s, move), HUMAN);

export const viewIfAsked = (s: Session, move: number, question: Question): PlayerView =>
  viewFor(apply(stateBefore(s, move), { type: 'ask', player: HUMAN, question }), HUMAN);

/**
 * What the human sees in a "Name your hand" puzzle. Easy bots play every seat and nobody declares,
 * until only one hand fits the human's clues. Seeds are shared in links, so the same seed must
 * always give the same position.
 */
export function handPuzzleView(seed: number): PlayerView {
  const rng = makeRng(seed);
  const players = pick(rng, PLAYER_COUNTS);
  let state = newGame(randomInt(rng, MAX_SEED), { players, first: 'random' });
  for (;;) {
    const view = viewFor(state, HUMAN);
    const candidates = candidatesFor(view);
    if (candidates.count === 1)
      return { ...view, toAct: null }; // nobody takes turns in a puzzle
    const { toAct } = state;
    const move =
      toAct === HUMAN
        ? chooseMove(view, 'easy', rng, candidates)
        : toAct !== null && chooseMove(viewFor(state, toAct), 'easy', rng);
    if (!move)
      throw new Error('One hand is left by the time the supply runs out');
    state = apply(state, move);
  }
}

// Hook -----------------------------------------------------------------------------------------

export interface SavedSummary {
  readonly players: number;
  readonly turns: number;
  readonly over: boolean;
}

export interface SoloGame {
  readonly view: PlayerView;
  readonly names: readonly string[];
  readonly seed: number;
  readonly config: SoloConfig;
  readonly log: readonly LogEntry[];
  readonly notes: Notes;
  readonly windowOpen: boolean;
  readonly finishing: boolean;
  /** Ends the human's chance to declare: ready bots declare, otherwise play moves on. */
  step(): void;
  reveal(color: Color): void;
  ask(question: Question): void;
  declare(numbers: Hand): void;
  finish(): void;
  setNotes(notes: Notes): void;
  /** Records that this assist level was used. */
  recordAssist(level: Assist): void;
  readonly maxAssist: Assist;
  /** Replays the game so far and scores the human's choices. */
  review(): Review;
  /** What the human saw just before a move, counted from 1 as in the review. */
  viewBefore(move: number): PlayerView;
  /** What the human would have seen after asking this at that move. The game does not change. */
  viewIfAsked(move: number, question: Question): PlayerView;
}

export interface SoloStore {
  readonly game: SoloGame | null;
  readonly summary: SavedSummary | null;
  readonly discarded: boolean;
  /** Moves whose best choice the review shows. Forgotten when a new game starts. */
  readonly bestShown: readonly number[];
  showBest(moves: readonly number[]): void;
  start(seed: number, config: SoloConfig): void;
}

export function useSoloGame(): SoloStore {
  const initial = useMemo(loadSaved, []);
  const [session, dispatch] = useReducer(sessionReducer, initial.session);
  // The bots' own generator, unrelated to the deal.
  const [rng] = useState(() => makeRng(randomSeed()));
  const [bestShown, setBestShown] = useState<readonly number[]>([]);

  useEffect(() => {
    if (session)
      writeJson(SAVE_KEY, toSave(session));
  }, [session]);

  const step = useCallback(() => {
    if (!session)
      return;
    const action = nextBotAction(session, rng);
    dispatch(action ? { type: 'act', action } : { type: 'close-window' });
  }, [session, rng]);

  const game = useMemo((): SoloGame | null => {
    if (!session)
      return null;
    const act = (action: Action) => dispatch({ type: 'act', action });
    return {
      view: viewFor(session.state, HUMAN),
      names: soloNames(session.config.players),
      seed: session.seed,
      config: session.config,
      log: session.log,
      notes: session.notes,
      windowOpen: session.windowOpen,
      finishing: session.finishing,
      step,
      reveal: (c) => act({ type: 'reveal', player: HUMAN, color: c }),
      // Confirming a question closes the window, so a ready bot goes first.
      ask: (question) =>
        act(
          nextBotAction(session, rng) ?? { type: 'ask', player: HUMAN, question },
        ),
      declare: (numbers) => act({ type: 'declare', player: HUMAN, numbers }),
      finish: () => dispatch({ type: 'finish' }),
      setNotes: (notes) => dispatch({ type: 'notes', notes }),
      recordAssist: (level) => dispatch({ type: 'assist', level }),
      maxAssist: session.maxAssist,
      review: () => reviewSolo(session.seed, session.config, session.actions, HUMAN),
      viewBefore: (move) => viewBefore(session, move),
      viewIfAsked: (move, question) => viewIfAsked(session, move, question),
    };
  }, [session, step, rng]);

  return {
    game,
    summary: session && {
      players: session.config.players,
      turns: session.actions.filter((a) => a.type === 'ask').length,
      over: session.state.phase === 'over',
    },
    discarded: initial.discarded,
    bestShown,
    showBest: (moves) => setBestShown((shown) => [...shown, ...moves]),
    start: (seed, config) => {
      setBestShown([]);
      dispatch({ type: 'load', session: startSession(seed, config) });
    },
  };
}
