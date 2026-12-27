import { makeRng, randomInt, shuffle } from './rng';
import { RuleError, checkAction, legalMoves, nextPlayer } from './rules';
import { ALL_TILES, COLORS, answer, color, toHand } from './tiles';
import type { Action, AskAction, Clue, Hand, Phase, PlayerId, RevealAction, Tile } from './types';
import { viewFor } from './view';

export interface GameConfig {
  readonly players: 2 | 3 | 4;
  readonly first: PlayerId | 'random';
}

/** The whole truth, including hidden tiles. Only the store and review.ts may use it. */
export interface GameState {
  readonly hands: readonly Hand[];
  readonly supply: readonly (readonly Tile[])[]; // by color, next tile first
  readonly pool: readonly Tile[];
  readonly clues: readonly (readonly Clue[])[]; // by player
  readonly phase: Phase;
  readonly toAct: PlayerId | null;
  readonly eliminated: readonly PlayerId[];
  readonly wrongGuesses: readonly { readonly player: PlayerId; readonly numbers: Hand }[];
  readonly winner: PlayerId | null;
}

export function newGame(seed: number, config: GameConfig): GameState {
  const rng = makeRng(seed);
  const piles = COLORS.map((c) =>
    shuffle(
      rng,
      ALL_TILES.filter((n) => color(n) === c),
    ),
  );
  // Always drawn, so that choosing who starts does not change the deal.
  const randomFirst = randomInt(rng, config.players) as PlayerId;
  const first = config.first === 'random' ? randomFirst : config.first;
  if (!(config.players >= 2 && config.players <= 4) || first >= config.players) {
    throw new RuleError('not-a-player', 'Invalid game setup.');
  }
  const deal = (at: number) => piles.map((pile) => pile[at] as Tile);
  return {
    hands: Array.from({ length: config.players }, (_, p) => toHand(deal(p))),
    pool: deal(config.players),
    supply: piles.map((pile) => pile.slice(config.players + 1)),
    clues: Array.from({ length: config.players }, () => []),
    phase: 'reveal',
    toAct: first,
    eliminated: [],
    wrongGuesses: [],
    winner: null,
  };
}

/** Legal reveals and questions for the player to act. Any player still in may also declare. */
export function legalActions(state: GameState): (RevealAction | AskAction)[] {
  return state.toAct === null ? [] : legalMoves(viewFor(state, state.toAct));
}

/** Applies one action, or throws a RuleError and changes nothing. */
export function apply(state: GameState, action: Action): GameState {
  const { player } = action;
  const hand = state.hands[player];
  if (!hand) throw new RuleError('not-a-player', 'There is no such player.');
  const error = checkAction(viewFor(state, player), action);
  if (error) throw error;

  switch (action.type) {
    case 'reveal': {
      const [top, ...rest] = state.supply[action.color] as Tile[];
      return {
        ...state,
        supply: state.supply.map((pile, c) => (c === action.color ? rest : pile)),
        pool: [...state.pool, top as Tile],
        phase: 'ask',
      };
    }
    case 'ask': {
      const clue = answer(hand, action.question);
      return {
        ...state,
        pool: state.pool.filter((n) => n !== clue.tile),
        clues: state.clues.map((list, p) => (p === player ? [...list, clue] : list)),
        phase: 'reveal',
        toAct: nextPlayer(player, state.hands.length, state.eliminated),
      };
    }
    case 'declare':
      return declare(state, player, hand, action.numbers);
  }
}

function declare(state: GameState, player: PlayerId, hand: Hand, numbers: Hand): GameState {
  if (numbers.every((n, i) => n === hand[i])) {
    return { ...state, phase: 'over', toAct: null, winner: player };
  }
  const eliminated = [...state.eliminated, player];
  const wrongGuesses = [...state.wrongGuesses, { player, numbers: toHand(numbers) }];
  const left = state.hands.map((_, p) => p as PlayerId).filter((p) => !eliminated.includes(p));
  if (left.length === 1) {
    return {
      ...state,
      eliminated,
      wrongGuesses,
      phase: 'over',
      toAct: null,
      winner: left[0] as PlayerId,
    };
  }
  if (state.toAct !== player) return { ...state, eliminated, wrongGuesses };
  return {
    ...state,
    eliminated,
    wrongGuesses,
    phase: 'reveal',
    toAct: nextPlayer(player, state.hands.length, eliminated),
  };
}

/** Rebuilds a game from its seed, setup and actions. */
export function replay(seed: number, config: GameConfig, actions: readonly Action[]): GameState {
  return actions.reduce(apply, newGame(seed, config));
}
