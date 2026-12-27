import { type Candidates, candidatesFor, handAt } from './candidates';
import { must } from './must';
import { EPSILON, scoreQuestions, scoreReveals } from './questions';
import { type Rng, pick } from './rng';
import { isPlaying, legalMoves } from './rules';
import type { Action, AskAction, DeclareAction, PlayerView, RevealAction } from './types';

export type Level = 'easy' | 'medium' | 'hard';
export const LEVELS: readonly Level[] = ['easy', 'medium', 'hard'];

/** The declaration a bot makes as soon as exactly one hand fits, or null. */
export function readyDeclaration(view: PlayerView): DeclareAction | null {
  if (!isPlaying(view))
    return null;
  const c = candidatesFor(view);
  return c.count === 1 ? { type: 'declare', player: view.me, numbers: handAt(c, 0) } : null;
}

/** The bot's reveal or question when it is its turn, or null when it has nothing to do. */
export function chooseMove(
  view: PlayerView,
  level: Level,
  rng: Rng,
  candidates: Candidates = candidatesFor(view),
): RevealAction | AskAction | null {
  const moves = legalMoves(view);
  if (moves.length === 0)
    return null;

  if (view.phase === 'reveal') {
    if (level !== 'hard')
      return pick(rng, moves);
    const scored = scoreReveals(candidates, view);
    const best = must(scored[0]);
    const ties = scored.filter((r) => r.left <= best.left + EPSILON);
    return { type: 'reveal', player: view.me, color: pick(rng, ties).color };
  }

  const scored = scoreQuestions(candidates, view.pool);
  const floor = level === 'easy' ? EPSILON : must(scored[0]).bits - EPSILON;
  const good = scored.filter((q) => q.bits >= floor);
  return {
    type: 'ask',
    player: view.me,
    question: pick(rng, good.length > 0 ? good : scored).question,
  };
}

/** What a bot does now: declare if sure, otherwise move if it is its turn. */
export function chooseAction(view: PlayerView, level: Level, rng: Rng): Action | null {
  return readyDeclaration(view) ?? chooseMove(view, level, rng);
}
