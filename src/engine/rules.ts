import { COLORS, SLOTS, color, isTile, playerIds } from './tiles';
import type { Action, AskAction, PlayerId, PlayerView, Question, RevealAction, Tile } from './types';

export type RuleCode =
  | 'game-over'
  | 'not-a-player'
  | 'eliminated'
  | 'not-your-turn'
  | 'wrong-phase'
  | 'no-supply'
  | 'not-in-pool'
  | 'bad-slot'
  | 'not-five-numbers'
  | 'wrong-order'
  | 'wrong-colors'
  | 'visible-number'
  | 'unknown-action';

/** Thrown when an action breaks the rules. The state is left as it was. */
export class RuleError extends Error {
  readonly code: RuleCode;
  constructor(code: RuleCode, message: string) {
    super(message);
    this.name = 'RuleError';
    this.code = code;
  }
}

/** Every number this player can see: other stands, the pool, and tiles used in clues. */
export function visibleTiles(view: PlayerView): Set<Tile> {
  const seen = new Set<Tile>(view.pool);
  for (const o of view.others)
    for (const n of o.hand)
      seen.add(n);
  for (const clues of Object.values(view.clues))
    for (const c of clues)
      seen.add(c.tile);
  return seen;
}

export const isPlaying = (view: PlayerView): boolean =>
  view.phase !== 'over' && !view.eliminated.includes(view.me);

/** Every question the pool allows, whether or not it is useful. */
export function questionsFor(pool: readonly Tile[]): Question[] {
  return pool.flatMap((tile): Question[] => [
    { kind: 'categorize', tile },
    ...SLOTS.map((slot): Question => ({ kind: 'compare', tile, slot })),
  ]);
}

/** Legal reveals and questions for the viewer. Declarations are checked by checkDeclaration. */
export function legalMoves(view: PlayerView): (RevealAction | AskAction)[] {
  if (view.toAct !== view.me)
    return [];
  if (view.phase === 'reveal') {
    return COLORS.filter((c) => view.supplyCounts[c] > 0).map((c) => ({
      type: 'reveal',
      player: view.me,
      color: c,
    }));
  }
  if (view.phase === 'ask') {
    return questionsFor(view.pool).map((question) => ({ type: 'ask', player: view.me, question }));
  }
  return [];
}

/** Why a declaration would be rejected, or null if it would be accepted (right or wrong). */
export function checkDeclaration(view: PlayerView, numbers: readonly unknown[]): RuleError | null {
  if (view.phase === 'over')
    return new RuleError('game-over', 'The game is over.');
  if (view.eliminated.includes(view.me)) {
    return new RuleError('eliminated', 'You have already used your guess.');
  }
  if (!Array.isArray(numbers) || numbers.length !== 5 || !numbers.every(isTile)) {
    return new RuleError('not-five-numbers', 'Name five numbers from 1 to 60.');
  }
  const named: readonly Tile[] = numbers;
  if (named.some((n, i) => n <= (named[i - 1] ?? 0))) {
    return new RuleError('wrong-order', 'The numbers must go up from left to right.');
  }
  const bad = named.findIndex((n, i) => color(n) !== view.myColors[i]);
  if (bad >= 0) {
    return new RuleError('wrong-colors', `${named[bad]} is not the color of tile ${bad + 1}.`);
  }
  const seen = visibleTiles(view);
  const shown = named.find((n) => seen.has(n));
  if (shown !== undefined) {
    return new RuleError('visible-number', `You can already see ${shown}, so it is not yours.`);
  }
  return null;
}

/** Why the viewer may not take this action, or null if it is legal. */
export function checkAction(view: PlayerView, action: Action): RuleError | null {
  if (view.phase === 'over')
    return new RuleError('game-over', 'The game is over.');
  if (action.type === 'declare')
    return checkDeclaration(view, action.numbers);
  if (action.type !== 'reveal' && action.type !== 'ask') {
    return new RuleError('unknown-action', 'Unknown action.');
  }
  if (view.toAct !== view.me)
    return new RuleError('not-your-turn', 'It is not your turn.');
  if (view.phase !== action.type) {
    return new RuleError(
      'wrong-phase',
      view.phase === 'reveal' ? 'Reveal a tile first.' : 'Ask a question first.',
    );
  }
  if (action.type === 'reveal') {
    return view.supplyCounts[action.color] > 0
      ? null
      : new RuleError('no-supply', 'No tiles of that color are left.');
  }
  const q = action.question;
  if (!view.pool.includes(q.tile))
    return new RuleError('not-in-pool', 'Use a tile from the pool.');
  if (q.kind === 'compare' && !SLOTS.includes(q.slot)) {
    return new RuleError('bad-slot', 'Choose one of your five tiles.');
  }
  if (q.kind !== 'compare' && q.kind !== 'categorize') {
    return new RuleError('unknown-action', 'Unknown question.');
  }
  return null;
}

/** Everyone in turn order, starting with `from`. */
export function turnOrder(from: PlayerId, playerCount: number): PlayerId[] {
  const seats = playerIds(playerCount);
  return [...seats.slice(from), ...seats.slice(0, from)];
}

/** The next player clockwise who is still in, or the same player if nobody else is. */
export function nextPlayer(
  from: PlayerId,
  playerCount: number,
  eliminated: readonly PlayerId[],
): PlayerId {
  const others = turnOrder(from, playerCount).slice(1);
  return others.find((p) => !eliminated.includes(p)) ?? from;
}
