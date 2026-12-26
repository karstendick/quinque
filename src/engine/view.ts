import type { GameState } from './game';
import { color } from './tiles';
import type { PlayerId, PlayerView } from './types';

/** Everything one player may know, and nothing else. */
export function viewFor(state: GameState, me: PlayerId): PlayerView {
  const hand = state.hands[me];
  if (!hand) throw new Error(`No player ${me}`);
  const showMine = state.phase === 'over' || state.eliminated.includes(me);
  return {
    me,
    phase: state.phase,
    toAct: state.toAct,
    myColors: hand.map(color),
    others: state.hands.flatMap((h, id) => (id === me ? [] : [{ id: id as PlayerId, hand: h }])),
    clues: Object.fromEntries(state.clues.map((list, p) => [p, list])),
    pool: state.pool,
    supplyCounts: state.supply.map((pile) => pile.length),
    eliminated: state.eliminated,
    wrongGuesses: state.wrongGuesses,
    myHand: showMine ? hand : null,
    winner: state.winner,
  };
}
