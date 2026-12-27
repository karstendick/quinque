import { useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import { ASSIST, type Assist } from '../engine/coach';
import { fitsTable } from '../engine/reviewTable';
import {
  type TableEvent,
  type TableReplay,
  type TableSetup,
  checkSetup,
  replayTable,
} from '../engine/table';
import type { Hand, PlayerId } from '../engine/types';
import { playerIds, toFive } from '../engine/tiles';
import { EMPTY_NOTES, type Notes, parseNotes } from './notes';
import {
  assistName,
  parseAssist,
  parseColor,
  parseHand,
  parseList,
  parsePlayer,
  parseRecord,
  parseTableEvent,
  parseTile,
} from './parse';
import { readJson, removeKey, writeJson } from './storage';

/** The companion's log, kept apart from solo games. It holds only what the user entered. */

const SAVE_KEY = 'quinque.table';
const SAVE_VERSION = 1;

export interface TableSession {
  readonly setup: TableSetup;
  readonly events: readonly TableEvent[];
  readonly notes: Notes;
  readonly maxAssist: Assist;
  /** The user's own numbers, entered after the game for an exact review. */
  readonly myNumbers?: Hand | null;
  /** Earlier versions of the log, for undo. Not saved. */
  readonly past?: readonly Pick<TableSession, 'setup' | 'events'>[];
}

export type TableAction =
  | { type: 'load'; session: TableSession }
  | { type: 'add'; event: TableEvent }
  | { type: 'replace'; index: number; event: TableEvent }
  | { type: 'remove'; index: number }
  | { type: 'undo' }
  | { type: 'setup'; setup: TableSetup }
  | { type: 'my-numbers'; numbers: Hand | null }
  | { type: 'notes'; notes: Notes }
  | { type: 'assist'; level: Assist };

export function tableReducer(s: TableSession | null, a: TableAction): TableSession | null {
  if (a.type === 'load')
    return a.session;
  if (!s)
    return s;
  const changed = (next: Partial<TableSession>): TableSession => ({
    ...s,
    ...next,
    past: [...(s.past ?? []), { setup: s.setup, events: s.events }],
  });
  switch (a.type) {
    case 'add': {
      // An entry that cannot follow the log, such as a second tap, is dropped.
      const events = [...s.events, a.event];
      return replayTable(s.setup, events).error ? s : changed({ events });
    }
    case 'replace':
      return changed({ events: s.events.map((e, i) => (i === a.index ? a.event : e)) });
    case 'remove':
      return changed({ events: s.events.filter((_, i) => i !== a.index) });
    case 'undo': {
      const past = s.past ?? [];
      const last = past.at(-1);
      return last
        ? { ...s, ...last, past: past.slice(0, -1) }
        : { ...s, events: s.events.slice(0, -1) }; // after a reload
    }
    case 'setup':
      return changed({ setup: a.setup });
    case 'my-numbers':
      return { ...s, myNumbers: a.numbers };
    case 'notes':
      return { ...s, notes: a.notes };
    case 'assist':
      return a.level > s.maxAssist && replayTable(s.setup, s.events).view.phase !== 'over'
        ? { ...s, maxAssist: a.level }
        : s;
  }
}

export const toTableSave = ({ setup, events, notes, maxAssist, myNumbers }: TableSession) => ({
  version: SAVE_VERSION,
  setup,
  events,
  notes,
  maxAssist: assistName(maxAssist),
  ...(myNumbers ? { myNumbers } : {}),
});

function parseName(x: unknown): string {
  if (typeof x !== 'string')
    throw new Error('Expected a name');
  return x;
}

function parseSetup(x: unknown): TableSetup {
  const s = parseRecord(x);
  const players = parseList(s.players).map(parseName);
  const me = parsePlayer(s.me);
  const hands = parseRecord(s.hands);
  const myColors = toFive(parseList(s.myColors).map(parseColor));
  if (!myColors)
    throw new Error('Expected five colors');
  const setup: TableSetup = {
    players,
    me,
    first: parsePlayer(s.first),
    myColors,
    hands: Object.fromEntries(
      playerIds(players.length)
        .filter((p) => p !== me)
        .map((p) => [p, parseHand(hands[p])]),
    ),
    pool: parseList(s.pool).map(parseTile),
  };
  if (checkSetup(setup) !== null)
    throw new Error('Unreadable setup');
  return setup;
}

/** Reads a save. Throws unless it is a table game this version understands. */
export function parseTableSave(raw: unknown): TableSession {
  const r = parseRecord(raw);
  if (r.version !== SAVE_VERSION)
    throw new Error('Unknown save version');
  const setup = parseSetup(r.setup);
  // Events that clash are fine: the user may have stopped halfway through a correction.
  const events = parseList(r.events).map(parseTableEvent);
  const myNumbers = r.myNumbers === undefined ? null : parseHand(r.myNumbers);
  return {
    setup,
    events,
    notes: parseNotes(r.notes),
    maxAssist: parseAssist(r.maxAssist) ?? ASSIST.off,
    ...(myNumbers && fitsTable(setup, events, myNumbers) ? { myNumbers } : {}),
  };
}

function loadSaved(): { session: TableSession | null; discarded: boolean } {
  const raw = readJson(SAVE_KEY);
  if (raw === null)
    return { session: null, discarded: false };
  try {
    return { session: parseTableSave(raw), discarded: false };
  } catch {
    removeKey(SAVE_KEY);
    return { session: null, discarded: true };
  }
}

export interface TableGameStore {
  readonly session: TableSession | null;
  readonly replay: TableReplay | null;
  readonly discarded: boolean;
  start(setup: TableSetup): void;
  dispatch(action: TableAction): void;
  /** Whose turn it is when the user corrects it. The next reveal settles it. */
  readonly turn: PlayerId | null;
  setTurn(p: PlayerId | null): void;
}

export function useTableGame(): TableGameStore {
  const initial = useMemo(loadSaved, []);
  const [session, dispatch] = useReducer(tableReducer, initial.session);
  const [override, setOverride] = useState<{ at: unknown; player: PlayerId } | null>(null);

  useEffect(() => {
    if (session)
      writeJson(SAVE_KEY, toTableSave(session));
  }, [session]);

  const setup = session?.setup;
  const events = session?.events;
  const replay = useMemo(() => (setup && events ? replayTable(setup, events) : null), [setup, events]);
  const turn = override && override.at === events ? override.player : null;

  return {
    session,
    replay,
    discarded: initial.discarded,
    start: useCallback((next: TableSetup) => {
      dispatch({
        type: 'load',
        session: { setup: next, events: [], notes: EMPTY_NOTES, maxAssist: 0 },
      });
    }, []),
    dispatch,
    turn,
    setTurn: (player) => setOverride(player === null ? null : { at: events, player }),
  };
}
