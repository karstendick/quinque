import { candidatesFor } from './candidates';
import { type GameConfig, apply, newGame } from './game';
import { must } from './must';
import { type Frame, type Review, reviewFrames } from './reviewCore';
import type { Action, PlayerId } from './types';
import { viewFor } from './view';

/** Replays a saved game and scores one player's choices by what that player could see. */
export function reviewGame(
  seed: number,
  config: GameConfig,
  actions: readonly Action[],
  me: PlayerId,
): Review {
  let state = newGame(seed, config);
  const states = [state];
  for (const a of actions) {
    state = apply(state, a);
    states.push(state);
  }
  const views = states.map((s) => viewFor(s, me));
  const frames = actions.map((a, i): Frame => ({
    type: a.type,
    player: a.player,
    before: must(views[i]),
    after: must(views[i + 1]),
  }));
  return reviewFrames(frames, must(views[0]), (_, player, moves) => ({
    count: candidatesFor(viewFor(must(states[moves]), player)).count,
    exact: true,
  }));
}
