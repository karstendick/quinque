/**
 * Checks bot strength against the figures in spec.md. Run with `npm run bench [seeds]`.
 *
 * Speed: nobody declares; record the round in which seat 0, who moves first, is down to one
 * candidate by the end of a turn. Wins: declaring on, one Hard bot against Medium bots, with the
 * starting seat rotated.
 */
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { type Level, chooseMove, readyDeclaration } from '../src/engine/bots';
import { candidatesFor } from '../src/engine/candidates';
import { apply, newGame } from '../src/engine/game';
import { must } from '../src/engine/must';
import { makeRng } from '../src/engine/rng';
import { turnOrder } from '../src/engine/rules';
import { playerIds } from '../src/engine/tiles';
import type { Action, PlayerId } from '../src/engine/types';
import { viewFor } from '../src/engine/view';

type Players = 2 | 3 | 4;
interface Job {
  kind: 'speed' | 'wins';
  players: Players;
  seat0: Level;
  others: Level;
  from: number;
  to: number;
}
interface Tally {
  sum: number;
  solved: number;
  games: number;
}

const MAX_ROUNDS = 13;
/** Keeps the bots' generators apart from the deals', which use seeds from 0. */
const BOT_SEEDS = 1_000_000_000;

/** The round in which seat 0 is down to one candidate, or null if that never happens. */
function solveRound(seed: number, job: Job): number | null {
  const rng = makeRng(BOT_SEEDS + seed);
  let s = newGame(seed, { players: job.players, first: 0 });
  for (let round = 1; round <= MAX_ROUNDS; round++) {
    for (const id of playerIds(job.players)) {
      for (let step = 0; step < 2; step++) {
        const move = chooseMove(viewFor(s, id), id === 0 ? job.seat0 : job.others, rng);
        if (!move)
          return null; // supply has run out
        s = apply(s, move);
      }
      if (candidatesFor(viewFor(s, 0)).count === 1)
        return round;
    }
  }
  return null;
}

function winner(seed: number, job: Job): PlayerId {
  const rng = makeRng(BOT_SEEDS + seed);
  let s = newGame(seed, {
    players: job.players,
    first: must(playerIds(job.players)[seed % job.players]),
  });
  while (s.winner === null) {
    const from = s.toAct;
    if (from === null)
      throw new Error(`Seed ${seed} has nobody to act`);
    let next: Action | null = null;
    for (const p of turnOrder(from, job.players)) {
      next ??= readyDeclaration(viewFor(s, p));
    }
    next ??= chooseMove(viewFor(s, from), from === 0 ? job.seat0 : job.others, rng);
    if (!next)
      throw new Error(`Seed ${seed} got stuck`);
    s = apply(s, next);
  }
  return s.winner;
}

function run(job: Job): Tally {
  const t: Tally = { sum: 0, solved: 0, games: 0 };
  for (let seed = job.from; seed < job.to; seed++) {
    t.games++;
    if (job.kind === 'wins') {
      t.solved++;
      if (winner(seed, job) === 0)
        t.sum++;
    } else {
      const round = solveRound(seed, job);
      if (round !== null) {
        t.solved++;
        t.sum += round;
      }
    }
  }
  return t;
}

async function runParallel(job: Omit<Job, 'from' | 'to'>, seeds: number): Promise<Tally> {
  const workers = availableParallelism();
  const chunk = Math.ceil(seeds / workers);
  const parts = Array.from({ length: workers }, (_, i) => {
    const data: Job = { ...job, from: i * chunk, to: Math.min(seeds, (i + 1) * chunk) };
    return new Promise<Tally>((resolve, reject) => {
      new Worker(new URL(import.meta.url), { workerData: data })
        .once('message', resolve)
        .once('error', reject);
    });
  });
  return (await Promise.all(parts)).reduce((a, b) => ({
    sum: a.sum + b.sum,
    solved: a.solved + b.solved,
    games: a.games + b.games,
  }));
}

async function main() {
  const seeds = Number(process.argv[2] ?? 20_000);
  let failed = false;
  const report = (name: string, got: number, want: number, within: number, note = '') => {
    const ok = Math.abs(got - want) <= within;
    failed ||= !ok;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${got.toFixed(3)} (expected ${want})${note}`);
  };

  const speed: [Level, Level, number[]][] = [
    ['easy', 'easy', [8.37, 7.03, 5.72]],
    ['medium', 'medium', [6.69, 5.77, 4.87]],
    ['hard', 'medium', [6.24, 5.35, 4.5]],
  ];
  for (const [seat0, others, wants] of speed) {
    for (const players of [2, 3, 4] as const) {
      const t = await runParallel({ kind: 'speed', players, seat0, others }, seeds);
      const unsolved = (100 * (t.games - t.solved)) / t.games;
      report(
        `rounds, ${seat0} vs ${others}, ${players} players`,
        t.sum / t.solved,
        must(wants[players - 2]),
        0.05,
        unsolved > 0 ? `, ${unsolved.toFixed(2)}% unsolved` : '',
      );
    }
  }
  const wins: [Players, number][] = [
    [2, 60],
    [3, 43],
    [4, 34],
  ];
  for (const [players, want] of wins) {
    const t = await runParallel({ kind: 'wins', players, seat0: 'hard', others: 'medium' }, seeds);
    report(`win %, hard vs medium, ${players} players`, (100 * t.sum) / t.games, want, 2);
  }
  if (failed)
    process.exitCode = 1;
}

if (isMainThread)
  await main();
else {
  const job: Job = workerData; // sent by runParallel above
  parentPort?.postMessage(run(job));
}
