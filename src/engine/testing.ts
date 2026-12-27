import * as fc from 'fast-check';
import { type GameConfig, type GameState, apply, legalActions, newGame } from './game';
import { must } from './must';
import { MAX_SEED, type Rng, makeRng, pick, randomInt } from './rng';
import { checkDeclaration } from './rules';
import { ALL_TILES, color, playerIds, toHand } from './tiles';
import type { Action, Hand, PlayerId } from './types';
import { viewFor } from './view';

/** Test helpers shared by the engine's property tests. Not used by the app. */

export const arbSeed = fc.integer({ min: 0, max: MAX_SEED });

export const arbConfig: fc.Arbitrary<GameConfig> = fc
  .constantFrom(2 as const, 3 as const, 4 as const)
  .chain((players) =>
    fc.record({
      players: fc.constant(players),
      first: fc.oneof(
        fc.constant('random' as const),
        fc.constantFrom(...playerIds(players)),
      ),
    }),
  );

export const arbGame = fc.record({
  seed: arbSeed,
  config: arbConfig,
  playSeed: arbSeed,
  steps: fc.integer({ min: 0, max: 100 }),
});
export type ArbGame = typeof arbGame extends fc.Arbitrary<infer T> ? T : never;

export const active = (s: GameState): PlayerId[] =>
  s.phase === 'over'
    ? []
    : playerIds(s.hands.length).filter((p) => !s.eliminated.includes(p));

/** A declaration that passes the checks but is wrong, or null if none is found. */
export function wrongDeclaration(s: GameState, player: PlayerId, rng: Rng): Hand | null {
  const view = viewFor(s, player);
  for (let tries = 0; tries < 60; tries++) {
    const hand = [...must(s.hands[player])];
    const slot = randomInt(rng, 5);
    hand[slot] = pick(
      rng,
      ALL_TILES.filter((n) => color(n) === view.myColors[slot] && n !== hand[slot]),
    );
    if (!checkDeclaration(view, hand))
      return toHand(hand);
  }
  return null;
}

export interface PlayedGame {
  states: GameState[]; // states[i] is before actions[i]
  actions: Action[];
}

/** Random legal play. Wrong declarations are thrown in with probability `wrong` per step. */
export function playRandomly(g: ArbGame, wrong = 0.03): PlayedGame {
  const rng = makeRng(g.playSeed);
  let state = newGame(g.seed, g.config);
  const states = [state];
  const actions: Action[] = [];
  for (let i = 0; i < g.steps && state.phase !== 'over'; i++) {
    let action: Action | undefined;
    if (randomInt(rng, 1000) < wrong * 1000) {
      const player = pick(rng, active(state));
      const numbers = wrongDeclaration(state, player, rng);
      if (numbers)
        action = { type: 'declare', player, numbers };
    }
    if (!action) {
      const legal = legalActions(state);
      if (legal.length === 0)
        break;
      action = pick(rng, legal);
    }
    state = apply(state, action);
    actions.push(action);
    states.push(state);
  }
  return { states, actions };
}
