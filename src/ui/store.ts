import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import { LEVELS, type Level, chooseMove, readyDeclaration } from '../engine/bots';
import { type GameConfig, type GameState, apply, newGame, replay } from '../engine/game';
import { type Rng, makeRng } from '../engine/rng';
import { RuleError } from '../engine/rules';
import { isTile } from '../engine/tiles';
import type { Action, Color, Hand, PlayerId, PlayerView, Question, Tile } from '../engine/types';
import { viewFor } from '../engine/view';
import { readJson, removeKey, writeJson } from './storage';
import { clueLogText, colorName, soloNames } from './text';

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

export interface Notes {
  readonly crossed: readonly Tile[];
  readonly answers: readonly (Tile | null)[]; // by slot
}
export const EMPTY_NOTES: Notes = { crossed: [], answers: [null, null, null, null, null] };

export interface LogEntry {
  readonly player: PlayerId;
  readonly text: string;
}

export interface Session {
  readonly seed: string;
  readonly config: SoloConfig;
  readonly actions: readonly Action[];
  readonly notes: Notes;
  readonly maxAssist: number; // highest assist level used so far, 0 = off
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
  | { type: 'assist'; level: number };

const humanIsIn = (s: GameState): boolean => s.phase !== 'over' && !s.eliminated.includes(HUMAN);

function describe(before: GameState, action: Action, after: GameState): LogEntry {
  const name = soloNames(before.hands.length)[action.player]!;
  const { player } = action;
  if (action.type === 'reveal') {
    const tile = after.pool[after.pool.length - 1]!;
    return { player, text: `${name} revealed ${colorName(action.color)} ${tile}.` };
  }
  if (action.type === 'ask') {
    const clues = after.clues[player]!;
    return { player, text: clueLogText(name, clues[clues.length - 1]!) };
  }
  const right = after.winner === player;
  return {
    player,
    text: `${name} declared ${action.numbers.join(', ')}. ${right ? 'Right!' : 'Wrong, so out of the game.'}`,
  };
}

export function startSession(seed: string, config: SoloConfig, maxAssist = 0): Session {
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

export function sessionReducer(s: Session | null, a: SessionAction): Session | null {
  if (a.type === 'load') return a.session;
  if (!s) return s;
  switch (a.type) {
    case 'act': {
      let state: GameState;
      try {
        state = apply(s.state, a.action);
      } catch (e) {
        if (e instanceof RuleError) return s; // e.g. a second tap on the same button
        throw e;
      }
      return {
        ...s,
        state,
        actions: [...s.actions, a.action],
        log: [...s.log, describe(s.state, a.action, state)],
        windowOpen: humanIsIn(state),
      };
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
  if (state.toAct === null) return null;
  for (let i = 0; i < config.players; i++) {
    const p = ((state.toAct + i) % config.players) as PlayerId;
    if (p === HUMAN) continue;
    const ready = readyDeclaration(viewFor(state, p));
    if (ready) return ready;
  }
  if (state.toAct === HUMAN) return null;
  return chooseMove(viewFor(state, state.toAct), config.levels[state.toAct - 1]!, rng);
}

// Saving ---------------------------------------------------------------------------------------

interface SavedGame {
  version: number;
  seed: string;
  config: SoloConfig;
  actions: readonly Action[];
  notes: Notes;
  maxAssist: number;
}

export const toSave = (s: Session): SavedGame => ({
  version: SAVE_VERSION,
  seed: s.seed,
  config: s.config,
  actions: s.actions,
  notes: s.notes,
  maxAssist: s.maxAssist,
});

function parseNotes(raw: unknown): Notes {
  const r = (raw ?? {}) as Partial<Notes>;
  if (!Array.isArray(r.crossed) || !Array.isArray(r.answers) || r.answers.length !== 5) {
    throw new Error('Unreadable notes');
  }
  return {
    crossed: r.crossed.filter(isTile),
    answers: r.answers.map((n) => (isTile(n) ? n : null)),
  };
}

/** Rebuilds a session by replaying a save. Throws if anything about it is wrong. */
export function fromSave(raw: unknown): Session {
  const r = raw as SavedGame;
  if (typeof raw !== 'object' || raw === null || r.version !== SAVE_VERSION) {
    throw new Error('Unknown save version');
  }
  const { config } = r;
  if (typeof r.seed !== 'string' || config.levels.length !== config.players - 1) {
    throw new Error('Unreadable setup');
  }
  if (!config.levels.every((l) => LEVELS.includes(l))) throw new Error('Unknown level');
  replay(r.seed, config, r.actions); // throws on an illegal action
  let s = startSession(r.seed, config, Number(r.maxAssist) || 0);
  for (const action of r.actions) s = sessionReducer(s, { type: 'act', action })!;
  return { ...s, notes: parseNotes(r.notes) };
}

export type LoadResult = { session: Session | null; discarded: boolean };

export function loadSaved(): LoadResult {
  const raw = readJson(SAVE_KEY);
  if (raw === null) return { session: null, discarded: false };
  try {
    return { session: fromSave(raw), discarded: false };
  } catch {
    removeKey(SAVE_KEY);
    return { session: null, discarded: true };
  }
}

export function randomSeed(): string {
  return Math.random().toString(36).slice(2, 10).padEnd(8, '0');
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
  readonly seed: string;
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
  recordAssist(level: number): void;
}

export interface SoloStore {
  readonly game: SoloGame | null;
  readonly summary: SavedSummary | null;
  readonly discarded: boolean;
  start(seed: string, config: SoloConfig): void;
}

export function useSoloGame(): SoloStore {
  const initial = useMemo(loadSaved, []);
  const [session, dispatch] = useReducer(sessionReducer, initial.session);
  // The bots' own generator, unrelated to the deal.
  const rng = useRef<Rng | null>(null);
  rng.current ??= makeRng(`bots:${Date.now()}:${Math.random()}`);

  useEffect(() => {
    if (session) writeJson(SAVE_KEY, toSave(session));
  }, [session]);

  const step = useCallback(() => {
    if (!session) return;
    const action = nextBotAction(session, rng.current!);
    dispatch(action ? { type: 'act', action } : { type: 'close-window' });
  }, [session]);

  const game = useMemo((): SoloGame | null => {
    if (!session) return null;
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
          nextBotAction(session, rng.current!) ?? { type: 'ask', player: HUMAN, question },
        ),
      declare: (numbers) => act({ type: 'declare', player: HUMAN, numbers }),
      finish: () => dispatch({ type: 'finish' }),
      setNotes: (notes) => dispatch({ type: 'notes', notes }),
      recordAssist: (level) => dispatch({ type: 'assist', level }),
    };
  }, [session, step]);

  return {
    game,
    summary: session && {
      players: session.config.players,
      turns: session.actions.filter((a) => a.type === 'ask').length,
      over: session.state.phase === 'over',
    },
    discarded: initial.discarded,
    start: (seed, config) => dispatch({ type: 'load', session: startSession(seed, config) }),
  };
}
