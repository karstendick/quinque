import { useMemo } from 'react';
import { type Candidates, candidatesFor, handAt } from '../engine/candidates';
import {
  ASSIST,
  type Assist,
  type RatedQuestion,
  type RevealAdvice,
  adviseReveal,
  autoCrossed,
  numbersBySlot,
  rateQuestions,
} from '../engine/coach';
import { isPlaying } from '../engine/rules';
import type { Hand, PlayerView, Tile } from '../engine/types';

export interface AssistInfo {
  readonly level: Assist;
  readonly candidates: Candidates;
  readonly crossed: ReadonlySet<Tile>;
  /** Numbers that fit each slot, from Deductions up. */
  readonly fits: readonly (readonly Tile[])[] | null;
  /** The only hand left, at Coach. */
  readonly onlyHand: Hand | null;
  readonly reveals: readonly RevealAdvice[];
  readonly questions: readonly RatedQuestion[];
}

const NONE: ReadonlySet<Tile> = new Set();

/** Everything the current assist level may show, worked out from the player's view alone. */
export function useAssist(view: PlayerView, level: Assist): AssistInfo {
  return useMemo(() => {
    const candidates = candidatesFor(view);
    const on = isPlaying(view) && candidates.count > 0;
    const coach = on && level >= ASSIST.coach;
    const mine = view.toAct === view.me;
    return {
      level,
      candidates,
      crossed: on ? autoCrossed(view, level, candidates) : NONE,
      fits: on && level >= ASSIST.deductions ? numbersBySlot(candidates) : null,
      onlyHand: coach && candidates.count === 1 ? handAt(candidates, 0) : null,
      reveals: coach && mine && view.phase === 'reveal' ? adviseReveal(candidates, view) : [],
      questions: coach && mine && view.phase === 'ask' ? rateQuestions(candidates, view.pool) : [],
    };
  }, [view, level]);
}
