import type { Level } from '../engine/bots';
import { handLevel } from '../engine/puzzles';
import { MAX_SEED, isSeed } from '../engine/rng';
import type { PlayerView } from '../engine/types';
import { handPuzzleView } from './store';

/** A "Name your hand" puzzle. The seed alone decides everything else about it. */
export interface Puzzle {
  readonly seed: number;
  readonly level: Level;
  readonly view: PlayerView;
}

export function makePuzzle(seed: number): Puzzle {
  const view = handPuzzleView(seed);
  return { seed, level: handLevel(view), view };
}

const WORK_MS = 10; // shorter than one frame, so taps and animations stay smooth

/** The first puzzle of this level, counting up from a seed. Pauses often to let the screen update. */
export async function findPuzzle(level: Level, from: number): Promise<Puzzle> {
  let pauseAt = performance.now() + WORK_MS;
  for (let seed = from; ; seed++) {
    const puzzle = makePuzzle(seed % (MAX_SEED + 1));
    if (puzzle.level === level)
      return puzzle;
    if (performance.now() >= pauseAt) {
      await new Promise((resume) => setTimeout(resume));
      pauseAt = performance.now() + WORK_MS;
    }
  }
}

/** A link that opens this puzzle. It sits in the hash, so it never reaches a server. */
export function puzzleUrl(seed: number, base = window.location.href): string {
  const url = new URL(base);
  url.search = '';
  url.hash = `puzzle=hand&seed=${seed}`;
  return url.href;
}

/** The puzzle's seed in a link's hash, null if it has no puzzle, or 'bad' if it is damaged. */
export function parsePuzzleSeed(hash: string): number | null | 'bad' {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const kind = params.get('puzzle');
  if (kind === null)
    return null;
  const seedText = params.get('seed') ?? '';
  const seed = /^\d+$/.test(seedText) ? Number(seedText) : NaN;
  return kind === 'hand' && isSeed(seed) ? seed : 'bad';
}
