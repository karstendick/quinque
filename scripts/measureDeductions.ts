/**
 * Measures how hard deductions are and how long finding them takes. Run with
 * `npx tsx scripts/measureDeductions.ts [games]`. It takes about 20 seconds and prints a
 * Markdown table.
 *
 * Nobody declares. At the start of each of seat 0's turns, until one hand is left, it finds every
 * deduction as if nothing were crossed out (the most work), and notes which of them are new since
 * seat 0's last turn. Seat 0 plays like an Easy or a Medium bot, the others like Medium bots.
 */
import { type Level, chooseMove } from '../src/engine/bots';
import { candidatesFor } from '../src/engine/candidates';
import { type Deduction, missedDeductions } from '../src/engine/deductions';
import { apply, newGame } from '../src/engine/game';
import { makeRng } from '../src/engine/rng';
import { PLAYER_COUNTS } from '../src/engine/tiles';
import type { PlayerCount, PlayerView, Tile } from '../src/engine/types';
import { viewFor } from '../src/engine/view';

interface TurnStart {
  turn: number; // seat 0 has one clue fewer than this
  all: Deduction[];
  fresh: Deduction[]; // new since the last turn
  milliseconds: number;
}

/** Keeps the bots' generators apart from the deals', which use seeds from 0. */
const BOT_SEEDS = 1_000_000_000;
/** Points in the game that fewer games than this reach are left out. */
const FEWEST_SHOWN = 50;

/** The fastest of three runs, so that other programs on the computer do not count. */
function fastestRun(view: PlayerView): number {
  const runs = [0, 1, 2].map(() => {
    const start = performance.now();
    missedDeductions(view, []);
    return performance.now() - start;
  });
  return Math.min(...runs);
}

function playGame(seed: number, players: PlayerCount, level: Level): TurnStart[] {
  const rng = makeRng(BOT_SEEDS + seed);
  let state = newGame(seed, { players, first: 0 });
  let known: Tile[] = [];
  const turns: TurnStart[] = [];
  for (;;) {
    const view = viewFor(state, 0);
    if (state.toAct === 0 && state.phase === 'reveal') {
      if (candidatesFor(view).count === 1)
        return turns;
      const all = missedDeductions(view, []);
      const milliseconds = fastestRun(view);
      const fresh = all.filter((d) => !known.includes(d.tile));
      known = all.map((d) => d.tile);
      turns.push({ turn: turns.length + 1, all, fresh, milliseconds });
    }
    if (state.toAct === null)
      return turns;
    const move = chooseMove(viewFor(state, state.toAct), state.toAct === 0 ? level : 'medium', rng);
    if (!move)
      return turns; // supply has run out
    state = apply(state, move);
  }
}

function percentile(values: readonly number[], percent: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length * percent) / 100))] ?? 0;
}

/** The share of deductions that need 0, 1, 2, 3 and more clues, then the largest set seen. */
function describeSizes(deductions: readonly Deduction[]): string {
  const sizes = deductions.map((d) => d.clues.length);
  const share = (matches: (size: number) => boolean) =>
    `${((100 * sizes.filter(matches).length) / sizes.length).toFixed(2)}%`;
  const shares = [0, 1, 2, 3].map((wanted) => share((size) => size === wanted));
  const largest = sizes.reduce((a, b) => Math.max(a, b), 0);
  return [...shares, share((size) => size > 3), largest].join(' | ');
}

function printRow(name: string, turns: readonly TurnStart[]) {
  const summary = (values: readonly number[], digits: number, percents: readonly number[]) =>
    percents.map((p) => percentile(values, p).toFixed(digits)).join(' / ');
  const combining = turns.filter((t) => t.fresh.some((d) => d.clues.length > 1)).length;
  const columns = [
    name,
    turns.length,
    describeSizes(turns.flatMap((t) => t.all)),
    describeSizes(turns.flatMap((t) => t.fresh)),
    `${((100 * combining) / turns.length).toFixed(1)}%`,
    summary(turns.map((t) => t.all.length), 0, [50, 90, 100]),
    summary(turns.map((t) => t.fresh.length), 0, [50, 90, 100]),
    summary(turns.map((t) => t.milliseconds), 2, [50, 99, 100]),
  ];
  console.log(`| ${columns.join(' | ')} |`);
}

const games = Number(process.argv[2] ?? 2000);

// The very first call, before the engine's code has been optimized, as on a fresh page load.
const opening = viewFor(newGame(0, { players: 2, first: 0 }), 0);
const start = performance.now();
missedDeductions(opening, []);
console.log(`First call: ${(performance.now() - start).toFixed(2)} ms\n`);
for (let seed = 0; seed < 50; seed++)
  playGame(seed, 2, 'medium');

const sizeColumns = (which: string) => `${which}: 0 clues | 1 | 2 | 3 | 4+ | largest`;
const header = [
  'Seat 0, players, turn',
  'turn starts',
  sizeColumns('All'),
  sizeColumns('New'),
  'turns with a new one that combines clues',
  'all, median / 90% / most',
  'new, median / 90% / most',
  'ms, median / 99% / most',
].join(' | ');
console.log(`| ${header} |`);
console.log(`|${' --- |'.repeat(header.split(' | ').length)}`);
for (const level of ['medium', 'easy'] as const) {
  for (const players of PLAYER_COUNTS) {
    const turns = Array.from({ length: games }, (_, seed) => playGame(seed, players, level)).flat();
    printRow(`${level}, ${players}, every turn`, turns);
    for (const turn of [1, 2, 4, 6, 8, 10]) {
      const starts = turns.filter((t) => t.turn === turn);
      if (starts.length >= FEWEST_SHOWN)
        printRow(`${level}, ${players}, turn ${turn}`, starts);
    }
  }
}
