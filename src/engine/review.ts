import { candidatesFor } from './candidates';
import { type GameConfig, apply, newGame } from './game';
import { type Frame, type Review, reviewFrames } from './reviewCore';
import type { Action, PlayerId } from './types';
import { viewFor } from './view';

/** Replays a saved game and scores one player's choices by what that player could see. */
export function reviewGame(
  seed: string,
  config: GameConfig,
  actions: readonly Action[],
  me: PlayerId,
): Review {
  const states = [newGame(seed, config)];
  for (const a of actions) states.push(apply(states[states.length - 1]!, a));
  const views = states.map((s) => viewFor(s, me));
  const frames = actions.map((a, i): Frame => ({
    type: a.type,
    player: a.player,
    before: views[i]!,
    after: views[i + 1]!,
  }));
  return reviewFrames(frames, views[0]!, (_, player, moves) => ({
    count: candidatesFor(viewFor(states[moves]!, player)).count,
    exact: true,
  }));
}
