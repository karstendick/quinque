import type { Level } from './bots';
import { candidatesFor, clueAllows, excludedTiles, handAt } from './candidates';
import { missedDeductions } from './deductions';
import { visibleTiles } from './rules';
import { ALL_TILES, SLOTS, color, mapFive } from './tiles';
import type { Clue, Five, PlayerView, Slot, Tile } from './types';

/** Rating and explaining "Name your hand" puzzles: positions where exactly one hand fits. */

/**
 * How many times the player has to compare neighboring tiles. First every clue is applied to each
 * tile by itself. Then each pass crosses out every number with nothing lower left in the tile
 * before it, or nothing higher left in the tile after it. Zero means that the clues alone settle
 * every tile.
 */
export function neighborPasses(view: PlayerView): number {
  const excluded = excludedTiles(view);
  const clues = view.clues[view.me] ?? [];
  let left: Five<readonly Tile[]> = mapFive(SLOTS, (slot) =>
    ALL_TILES.filter(
      (n) =>
        color(n) === view.myColors[slot] &&
        !excluded.has(n) &&
        clues.every((clue) => clueAllows(clue, slot, n)),
    ),
  );
  const pass = (numbers: Five<readonly Tile[]>) =>
    mapFive(SLOTS, (slot) => {
      const before = numbers[slot - 1];
      const after = numbers[slot + 1];
      return numbers[slot].filter(
        (n) => (!before || before.some((m) => m < n)) && (!after || after.some((m) => m > n)),
      );
    });
  for (let passes = 0; ; passes++) {
    const next = pass(left);
    if (SLOTS.every((slot) => next[slot].length === left[slot].length))
      return passes;
    left = next;
  }
}

/** How hard it is to name the hand. */
export function handLevel(view: PlayerView): Level {
  const passes = neighborPasses(view);
  if (passes <= 1)
    return 'easy';
  return passes === 2 ? 'medium' : 'hard';
}

/** Why one of the viewer's tiles can only be this number. */
export interface TileExplanation {
  readonly slot: Slot;
  readonly tile: Tile;
  /** Numbers of this color that the viewer can see. */
  readonly visible: readonly Tile[];
  /** The other numbers of this color, by the clues that rule them out, fewest clues first. */
  readonly ruledOut: readonly { readonly clues: readonly Clue[]; readonly tiles: readonly Tile[] }[];
}

/** The only hand that fits, and what rules out every other number. */
export function explainHand(view: PlayerView): TileExplanation[] {
  const candidates = candidatesFor(view);
  if (candidates.count !== 1)
    throw new Error('Exactly one hand must fit');
  const hand = handAt(candidates, 0);
  const seen = [...visibleTiles(view)].sort((a, b) => a - b);
  const deductions = missedDeductions(view, []);
  return SLOTS.map((slot) => {
    const groups = new Map<string, { clues: readonly Clue[]; tiles: Tile[] }>();
    for (const { tile, clues } of deductions) {
      if (color(tile) !== view.myColors[slot])
        continue;
      const key = clues.map((clue) => clue.tile).sort((a, b) => a - b).join(); // one clue per tile
      const group = groups.get(key);
      if (group)
        group.tiles.push(tile);
      else
        groups.set(key, { clues, tiles: [tile] });
    }
    return {
      slot,
      tile: hand[slot],
      visible: seen.filter((n) => color(n) === view.myColors[slot]),
      ruledOut: [...groups.values()],
    };
  });
}
