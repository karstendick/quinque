import type { GameState } from './game';
import { must } from './must';
import { color, mapFive, playerIds } from './tiles';
import type { PlayerId, PlayerView } from './types';

/** Everything one player may know, and nothing else. */
export function viewFor(state: GameState, me: PlayerId): PlayerView {
  const hand = state.hands[me];
  if (!hand)
    throw new Error(`No player ${me}`);
  const showMine = state.phase === 'over' || state.eliminated.includes(me);
  return {
    me,
    phase: state.phase,
    toAct: state.toAct,
    myColors: mapFive(hand, color),
    others: playerIds(state.hands.length)
      .filter((id) => id !== me)
      .map((id) => ({ id, hand: must(state.hands[id]) })),
    clues: Object.fromEntries(state.clues.map((list, p) => [p, list])),
    pool: state.pool,
    supplyCounts: mapFive(state.supply, (pile) => pile.length),
    eliminated: state.eliminated,
    wrongGuesses: state.wrongGuesses,
    myHand: showMine ? hand : null,
    winner: state.winner,
  };
}
