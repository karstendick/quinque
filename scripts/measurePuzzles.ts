/**
 * Compares ways to rate "Name your hand" puzzles, times making them, and prints a few of each
 * level. Run with `npx tsx scripts/measurePuzzles.ts [puzzles]`. It takes about 20 seconds.
 */
import { LEVELS } from '../src/engine/bots';
import { candidatesFor, clueAllows, enumerateHands, excludedTiles, handAt } from '../src/engine/candidates';
import { missedDeductions } from '../src/engine/deductions';
import { neighborPasses } from '../src/engine/puzzles';
import { ALL_TILES, SLOTS, color } from '../src/engine/tiles';
import type { Clue, PlayerView } from '../src/engine/types';
import { findPuzzle, makePuzzle } from '../src/ui/makePuzzle';

/** The size of the smallest group of clues that leaves one hand. */
function cluesNeeded(view: PlayerView, clues: readonly Clue[]): number {
  const excluded = excludedTiles(view);
  let fewest = clues.length;
  for (let chosen = 0; chosen < 2 ** clues.length; chosen++) {
    const some = clues.filter((_, i) => (chosen >> i) & 1);
    if (some.length < fewest && enumerateHands(view.myColors, excluded, some).count === 1)
      fewest = some.length;
  }
  return fewest;
}

function measure(seed: number) {
  const { view, level } = makePuzzle(seed);
  const clues = view.clues[view.me] ?? [];
  const excluded = excludedTiles(view);
  const open = SLOTS.map((slot) =>
    ALL_TILES.filter(
      (n) =>
        color(n) === view.myColors[slot] &&
        !excluded.has(n) &&
        clues.every((clue) => clueAllows(clue, slot, n)),
    ),
  );
  return {
    seed,
    level,
    view,
    open,
    passes: neighborPasses(view),
    clues: clues.length,
    needed: cluesNeeded(view, clues),
    largestSet: Math.max(0, ...missedDeductions(view, []).map((d) => d.clues.length)),
    extra: open.flat().length - 5,
  };
}

const mean = (values: readonly number[]) =>
  (values.reduce((a, b) => a + b, 0) / values.length).toFixed(1);
const percent = (part: number, whole: number) => `${((100 * part) / whole).toFixed(1)}%`;
function spread(times: number[]): string {
  const sorted = times.sort((a, b) => a - b);
  const at = (share: number) =>
    (sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0).toFixed(1);
  return `${at(0.5)} / ${at(0.99)} / ${at(1)}`;
}

const count = Number(process.argv[2] ?? 2000);
const cold = performance.now();
makePuzzle(0);
console.log(`First puzzle after loading: ${(performance.now() - cold).toFixed(1)} ms\n`);

const puzzles = Array.from({ length: count }, (_, seed) => measure(seed));
console.log('| Passes | Share | Your clues | Clues needed | Extra numbers left by the clues | Has a number that takes 2+ clues |');
console.log('| --- | --- | --- | --- | --- | --- |');
for (const passes of new Set(puzzles.map((p) => p.passes).sort((a, b) => a - b))) {
  const some = puzzles.filter((p) => p.passes === passes);
  const extra = some.map((p) => p.extra);
  const cells = [
    passes,
    percent(some.length, count),
    mean(some.map((p) => p.clues)),
    mean(some.map((p) => p.needed)),
    `${mean(extra)} (${Math.min(...extra)} to ${Math.max(...extra)})`,
    percent(some.filter((p) => p.largestSet > 1).length, some.length),
  ];
  console.log(`| ${cells.join(' | ')} |`);
}

console.log('\n| Level | Share | Time to find one in ms, median / 99th percentile / worst |');
console.log('| --- | --- | --- |');
for (const level of LEVELS) {
  const times: number[] = [];
  for (let i = 0; i < 300; i++) {
    const start = performance.now();
    await findPuzzle(level, 1_000_000 + i * 1000);
    times.push(performance.now() - start);
  }
  const share = puzzles.filter((p) => p.level === level).length;
  console.log(`| ${level} | ${percent(share, count)} | ${spread(times)} |`);
}

const single: number[] = [];
for (let seed = 0; seed < count; seed++) {
  const start = performance.now();
  makePuzzle(seed);
  single.push(performance.now() - start);
}
console.log(`\nOne puzzle of any level: ${spread(single)} ms\n`);

for (const level of LEVELS) {
  for (const p of puzzles.filter((one) => one.level === level).slice(0, 6)) {
    const answer = handAt(candidatesFor(p.view), 0).join(' ');
    const open = p.open.map((numbers) => numbers.join('/')).join(' | ');
    console.log(`${level}, seed ${p.seed}, ${p.view.others.length} bots, ${p.passes} passes: ${open} -> ${answer}`);
  }
}
