import { clueAllows, excludedTiles } from './candidates';
import { ALL_TILES, SLOTS, color, mapFive, toHand } from './tiles';
import type { Clue, Five, Hand, PlayerView, Slot, Tile } from './types';

/** A number that cannot be in the viewer's hand, and a smallest set of their clues that shows it. */
export interface Deduction {
  readonly tile: Tile;
  /** Empty when the slot colors and the numbers already ruled out are enough. */
  readonly clues: readonly Clue[];
}

/** Numbers that the same clues rule out. */
export interface DeductionGroup {
  /** The same for any group with these clues. */
  readonly key: string;
  readonly clues: readonly Clue[];
  readonly tiles: readonly Tile[];
}

/** The numbers each slot could hold if the viewer had no clues, ascending. */
function numbersWithoutClues(view: PlayerView): Five<readonly Tile[]> {
  const excluded = excludedTiles(view);
  return mapFive(SLOTS, (slot) =>
    ALL_TILES.filter((n) => color(n) === view.myColors[slot] && !excluded.has(n)),
  );
}

/**
 * A hand with this number in this slot that fits these clues, or null if there is none. Taking the
 * closest number that fits, slot by slot outward, leaves the most room for the slots after it.
 */
function handContaining(
  tile: Tile,
  slot: Slot,
  numbers: Five<readonly Tile[]>,
  clues: readonly Clue[],
): Hand | null {
  const fitting = (at: Slot) =>
    numbers[at].filter((n) => clues.every((clue) => clueAllows(clue, at, n)));
  if (!fitting(slot).includes(tile))
    return null;
  const hand = [tile];
  let lowest = tile;
  for (const at of SLOTS.slice(0, slot).reverse()) {
    const below = fitting(at).filter((n) => n < lowest).at(-1);
    if (below === undefined)
      return null;
    hand.push(below);
    lowest = below;
  }
  let highest = tile;
  for (const at of SLOTS.slice(slot + 1)) {
    const above = fitting(at).find((n) => n > highest);
    if (above === undefined)
      return null;
    hand.push(above);
    highest = above;
  }
  return toHand(hand);
}

/**
 * Adds up to `extra` clues to `chosen` until together they rule the number out, or returns null if
 * that takes more. While some hand still fits, one of the clues to add must rule out that hand, so
 * only the clues that do are tried.
 */
function addClues(
  tile: Tile,
  slot: Slot,
  numbers: Five<readonly Tile[]>,
  clues: readonly Clue[],
  chosen: readonly Clue[],
  extra: number,
): readonly Clue[] | null {
  const hand = handContaining(tile, slot, numbers, chosen);
  if (!hand)
    return chosen;
  if (extra === 0)
    return null;
  for (const clue of clues) {
    if (SLOTS.every((at) => clueAllows(clue, at, hand[at])))
      continue;
    const found = addClues(tile, slot, numbers, clues, [...chosen, clue], extra - 1);
    if (found)
      return found;
  }
  return null;
}

function findClues(
  view: PlayerView,
  tile: Tile,
  numbers: Five<readonly Tile[]>,
): readonly Clue[] | null {
  const slot = SLOTS.find((at) => view.myColors[at] === color(tile));
  if (slot === undefined)
    return [];
  const clues = view.clues[view.me] ?? [];
  if (handContaining(tile, slot, numbers, clues))
    return null;
  for (let size = 0; size < clues.length; size++) {
    const found = addClues(tile, slot, numbers, clues, [], size);
    if (found)
      return found;
  }
  return clues;
}

/**
 * A smallest set of the viewer's clues that rules a number out, given the slot colors and the
 * numbers that are visible or named in someone else's wrong guess. It is empty if no clue is
 * needed, and null if the number is still possible. If several sets tie, any one is returned.
 */
export function smallestClueSet(view: PlayerView, tile: Tile): readonly Clue[] | null {
  return findClues(view, tile, numbersWithoutClues(view));
}

/**
 * Every number the viewer could rule out but has not crossed out, easiest first: fewest clues,
 * then lowest number. Numbers that are visible or named in someone else's wrong guess are left
 * out, since there is nothing to work out.
 */
export function missedDeductions(view: PlayerView, crossed: readonly Tile[]): Deduction[] {
  const known = new Set([...excludedTiles(view), ...crossed]);
  const numbers = numbersWithoutClues(view);
  return ALL_TILES.filter((tile) => !known.has(tile))
    .flatMap((tile) => {
      const clues = findClues(view, tile, numbers);
      return clues ? [{ tile, clues }] : [];
    })
    .sort((a, b) => a.clues.length - b.clues.length || a.tile - b.tile);
}

/** Puts deductions that need the same clues together, keeping their order. */
export function groupByClues(deductions: readonly Deduction[]): DeductionGroup[] {
  const groups = new Map<string, DeductionGroup>();
  for (const { tile, clues } of deductions) {
    const key = clues
      .map((clue) => clue.tile) // each tile is used for only one clue
      .sort((a, b) => a - b)
      .join();
    const group = groups.get(key) ?? { key, clues, tiles: [] };
    groups.set(key, { ...group, tiles: [...group.tiles, tile] });
  }
  return [...groups.values()];
}
