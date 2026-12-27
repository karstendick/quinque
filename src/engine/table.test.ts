import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { candidatesFor } from './candidates';
import type { GameState } from './game';
import {
  type TableEvent,
  type TableSetup,
  checkSetup,
  opponentCandidates,
  replayTable,
  suspects,
  tableView,
} from './table';
import { type PlayedGame, active, arbGame, playRandomly } from './testing';
import { color, mapFive } from './tiles';
import type { Action, PlayerId } from './types';
import { viewFor } from './view';

const last = <T>(xs: readonly T[]): T => xs[xs.length - 1] as T;

/** What one player would type in while watching a game. */
function observe(game: PlayedGame, me: PlayerId): { setup: TableSetup; events: TableEvent[] } {
  const s = game.states[0]!;
  const setup: TableSetup = {
    players: s.hands.map((_, p) => `P${p}`),
    me,
    first: s.toAct!,
    myColors: mapFive(s.hands[me]!, color),
    hands: Object.fromEntries(s.hands.flatMap((h, p) => (p === me ? [] : [[p, h]]))),
    pool: s.pool,
  };
  const event = (a: Action, after: GameState): TableEvent => {
    switch (a.type) {
      case 'reveal':
        return { type: 'reveal', player: a.player, tile: last(after.pool) };
      case 'ask':
        return a.player === me
          ? { type: 'myClue', clue: last(after.clues[me]!) }
          : { type: 'theirQuestion', player: a.player, tile: a.question.tile, question: a.question };
      case 'declare':
        return {
          type: 'declare',
          player: a.player,
          correct: after.winner === a.player,
          numbers: a.numbers,
          trusted: true,
        };
    }
  };
  return { setup, events: game.actions.map((a, i) => event(a, game.states[i + 1]!)) };
}

const seat = (g: { playSeed: number; config: { players: number } }): PlayerId =>
  (g.playSeed % g.config.players) as PlayerId;

describe('tableView', () => {
  it('equals the player’s own view after every event, apart from myHand', () => {
    fc.assert(
      fc.property(arbGame, (g) => {
        const game = playRandomly(g, 0.06);
        const me = seat(g);
        const { setup, events } = observe(game, me);
        expect(checkSetup(setup)).toBeNull();
        game.states.forEach((s, i) => {
          expect(tableView(setup, events.slice(0, i))).toEqual({ ...viewFor(s, me), myHand: null });
        });
      }),
    );
  });

  it('gives the same candidates when no opponent question is recorded', () => {
    fc.assert(
      fc.property(arbGame, (g) => {
        const { setup, events } = observe(playRandomly(g, 0.06), seat(g));
        const skipped = events.map((e) =>
          e.type === 'theirQuestion' ? { ...e, question: null } : e,
        );
        expect(candidatesFor(tableView(setup, skipped))).toEqual(
          candidatesFor(tableView(setup, events)),
        );
      }),
    );
  });

  it('never puts an opponent’s count below the truth', () => {
    fc.assert(
      fc.property(arbGame, fc.boolean(), (g, record) => {
        const game = playRandomly(g, 0.06);
        const me = seat(g);
        const { setup, events } = observe(game, me);
        const s = last(game.states);
        const view = tableView(
          setup,
          events.map((e) => (e.type === 'theirQuestion' && !record ? { ...e, question: null } : e)),
        );
        for (const p of active(s)) {
          if (p === me)
            continue;
          const truth = candidatesFor(viewFor(s, p)).count;
          expect(opponentCandidates(view, p).count).toBeGreaterThanOrEqual(truth);
          if (record && s.wrongGuesses.length === 0) {
            expect(opponentCandidates(view, p, s.hands[me]!).count).toBe(truth);
          }
        }
      }),
    );
  });

  it('gives the same view when an event is removed and added back', () => {
    fc.assert(
      fc.property(arbGame, fc.nat(), (g, at) => {
        const { setup, events } = observe(playRandomly(g), seat(g));
        if (events.length === 0)
          return;
        const i = at % events.length;
        const without = events.toSpliced(i, 1);
        replayTable(setup, without); // may report an error, must not throw or change the log
        expect(tableView(setup, without.toSpliced(i, 0, events[i]!))).toEqual(
          tableView(setup, events),
        );
      }),
    );
  });

  it('stops at the first impossible entry', () => {
    fc.assert(
      fc.property(arbGame, fc.nat(), (g, at) => {
        const { setup, events } = observe(playRandomly(g), seat(g));
        const reveals = events.flatMap((e, i) => (e.type === 'reveal' ? [i] : []));
        if (reveals.length === 0)
          return;
        const i = reveals[at % reveals.length]!;
        const e = events[i]!;
        const broken = events.with(i, { ...e, tile: setup.pool[0]! } as TableEvent);
        const replay = replayTable(setup, broken);
        expect(replay.error?.index).toBe(i);
        expect(replay.view).toEqual(tableView(setup, events.slice(0, i)));
        expect(() => tableView(setup, broken)).toThrow();
      }),
    );
  });
});

describe('suspects', () => {
  it('include a clue that was changed so that no hand fits', () => {
    let broken = 0;
    fc.assert(
      fc.property(arbGame, (g) => {
        const { setup, events } = observe(playRandomly({ ...g, steps: 60 }, 0.02), seat(g));
        events.forEach((e, i) => {
          if (e.type !== 'myClue')
            return;
          const { clue } = e;
          const wrong =
            clue.kind === 'compare'
              ? [{ ...clue, same: !clue.same }]
              : clue.kind === 'categorize'
                ? ([0, 1, 2, 3, 4, 5] as const)
                  .filter((n) => n !== clue.notch)
                  .map((notch) => ({ ...clue, notch }))
                : [];
          for (const w of wrong) {
            const log = events.with(i, { type: 'myClue', clue: w });
            if (candidatesFor(tableView(setup, log)).count > 0)
              continue;
            broken++;
            expect(suspects(setup, log)).toContain(i);
          }
        });
      }),
      { numRuns: 30 },
    );
    expect(broken).toBeGreaterThan(10);
  });
});

describe('checkSetup', () => {
  const good: TableSetup = {
    players: ['Me', 'Emma', 'Raj'],
    me: 0,
    first: 1,
    myColors: [2, 4, 1, 3, 0],
    hands: { 1: [17, 23, 29, 35, 46], 2: [14, 31, 43, 45, 57] },
    pool: [19, 21, 28, 37, 50],
  };
  it('rejects bad stands, pools and repeated numbers', () => {
    expect(checkSetup(good)).toBeNull();
    expect(checkSetup({ ...good, pool: [19, 21, 28, 37, 49] })).toMatch(/pool/);
    expect(checkSetup({ ...good, hands: { ...good.hands, 1: [17, 22, 29, 35, 46] } })).toMatch(/Emma/);
    expect(checkSetup({ ...good, pool: [19, 46, 28, 37, 50] })).toMatch(/46.*twice/);
    expect(checkSetup({ ...good, myColors: [2, 2, 1, 3, 0] })).toMatch(/Your stand/);
  });
  it('lets a reveal correct whose turn it is', () => {
    expect(tableView(good, [{ type: 'reveal', player: 2, tile: 1 }]).toAct).toBe(2);
  });
});
