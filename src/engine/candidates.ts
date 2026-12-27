import { visibleTiles } from './rules';
import { ALL_TILES, SLOTS, color, dots, mapFive, toHand } from './tiles';
import type { Clue, Color, Five, Hand, PlayerView, Slot, Tile } from './types';

/** A list of hands packed five numbers at a time. */
export interface Candidates {
  readonly count: number;
  readonly data: Uint8Array; // count * 5 numbers, each hand ascending
}

export function handAt(c: Candidates, i: number): Hand {
  return toHand([...c.data.subarray(i * 5, i * 5 + 5)]);
}

export function hasCandidate(c: Candidates, hand: readonly (Tile | null)[]): boolean {
  for (let i = 0; i < c.data.length; i += 5) {
    let same = true;
    for (let s = 0; s < 5; s++)
      if (c.data[i + s] !== hand[s])
        same = false;
    if (same)
      return true;
  }
  return false;
}

/** Whether a clue allows this number in this slot. Every clue is a set of per-slot limits. */
export function clueAllows(clue: Clue, slot: Slot, n: Tile): boolean {
  switch (clue.kind) {
    case 'categorize':
      return slot < clue.notch ? n < clue.tile : n > clue.tile;
    case 'compare':
      return slot !== clue.slot || (dots(n) === dots(clue.tile)) === clue.same;
    case 'unknown':
      return true;
  }
}

/** Every ascending hand with these colors that avoids `excluded` and fits `clues`. */
export function enumerateHands(
  colors: Five<Color>,
  excluded: ReadonlySet<Tile>,
  clues: readonly Clue[],
): Candidates {
  const free = ALL_TILES.filter((n) => !excluded.has(n));
  const [s0, s1, s2, s3, s4] = mapFive(SLOTS, (slot) =>
    free.filter(
      (n) => color(n) === colors[slot] && clues.every((clue) => clueAllows(clue, slot, n)),
    ),
  );
  const out: number[] = [];
  for (const a of s0)
    for (const b of s1) {
      if (b <= a)
        continue;
      for (const c of s2) {
        if (c <= b)
          continue;
        for (const d of s3) {
          if (d <= c)
            continue;
          for (const e of s4)
            if (e > d)
              out.push(a, b, c, d, e);
        }
      }
    }
  return { count: out.length / 5, data: Uint8Array.from(out) };
}

/** Numbers that cannot be in the viewer's hand, whatever their clues say. */
export function excludedTiles(view: PlayerView): Set<Tile> {
  const out = visibleTiles(view);
  for (const g of view.wrongGuesses) {
    if (g.player !== view.me)
      for (const n of g.numbers)
        out.add(n);
  }
  return out;
}

/** Every hand the viewer could still have. */
export function candidatesFor(view: PlayerView): Candidates {
  return enumerateHands(view.myColors, excludedTiles(view), view.clues[view.me] ?? []);
}
