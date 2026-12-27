import { candidatesFor } from './candidates';
import { type GameConfig, apply, newGame } from './game';
import { must } from './must';
import { type Frame, type Review, reviewFrames } from './reviewScoring';
import type { Action, PlayerId } from './types';
import { viewFor } from './view';

/** Replays a saved game and scores one player's choices by what that player could see. */
export function reviewSolo(
  seed: number,
  config: GameConfig,
  actions: readonly Action[],
  me: PlayerId,
): Review {
  let state = newGame(seed, config);
  const start = viewFor(state, me);
  const states = [state];
  const frames: Frame[] = [];
  let before = start;
  for (const a of actions) {
    state = apply(state, a);
    states.push(state);
    const after = viewFor(state, me);
    frames.push({ type: a.type, player: a.player, before, after });
    before = after;
  }
  return reviewFrames(frames, start, (_, player, moves) => ({
    count: candidatesFor(viewFor(must(states[moves]), player)).count,
    exact: true,
  }));
}
