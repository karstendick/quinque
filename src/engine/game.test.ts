import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { type GameState, apply, legalActions, newGame, replay } from './game';
import { makeRng } from './rng';
import { RuleError } from './rules';
import { ALL_TILES, COLORS, answer, color, dots, mapFive } from './tiles';
import { active, arbConfig, arbGame, arbSeed, playRandomly, wrongDeclaration } from './testing';
import type { Action, Hand, PlayerId, Tile } from './types';
import { viewFor } from './view';

const codeOf = (fn: () => unknown): string | null => {
  try {
    fn();
    return null;
  } catch (e) {
    if (e instanceof RuleError)
      return e.code;
    throw e;
  }
};
const last = <T>(xs: readonly T[]): T => xs[xs.length - 1] as T;

describe('tiles', () => {
  it('derives colors and dots from the number', () => {
    for (const c of COLORS)
      expect(ALL_TILES.filter((n) => color(n) === c)).toHaveLength(12);
    expect([1, 5, 6, 10, 11, 15, 16, 60].map(dots)).toEqual([1, 1, 2, 2, 3, 3, 1, 3]);
  });
  it('answers the two rule checks in the spec', () => {
    const hand: Hand = [17, 23, 29, 35, 46];
    expect(answer(hand, { kind: 'categorize', tile: 37 })).toMatchObject({ notch: 4 });
    expect(answer(hand, { kind: 'compare', tile: 37, slot: 1 })).toMatchObject({ same: true });
  });
});

describe('setup', () => {
  it('deals one tile of each color to every hand and the pool', () => {
    fc.assert(
      fc.property(arbSeed, arbConfig, (seed, config) => {
        const s = newGame(seed, config);
        for (const group of [...s.hands, s.pool]) {
          expect(group.map(color).sort()).toEqual([0, 1, 2, 3, 4]);
        }
        for (const h of s.hands)
          expect([...h].sort((a, b) => a - b)).toEqual(h);
        if (config.first !== 'random')
          expect(s.toAct).toBe(config.first);
      }),
    );
  });
  it('deals the same tiles whoever starts', () => {
    const a = newGame(5, { players: 3, first: 0 });
    const b = newGame(5, { players: 3, first: 'random' });
    expect({ ...b, toAct: 0 }).toEqual(a);
  });
});

describe('properties on random play', () => {
  it('accounts for all 60 tiles exactly once', () => {
    fc.assert(
      fc.property(arbGame, (g) => {
        const s = last(playRandomly(g).states);
        const all = [
          ...s.hands.flat(),
          ...s.pool,
          ...s.supply.flat(),
          ...s.clues.flat().map((c) => c.tile),
        ].sort((a, b) => a - b);
        expect(all).toEqual(ALL_TILES);
      }),
    );
  });

  it('replays to an identical state', () => {
    fc.assert(
      fc.property(arbGame, (g) => {
        const { states, actions } = playRandomly(g);
        expect(replay(g.seed, g.config, actions)).toEqual(last(states));
      }),
    );
  });

  it('accepts every legal action and rejects illegal ones, changing nothing', () => {
    fc.assert(
      fc.property(arbGame, (g) => {
        const s = last(playRandomly(g).states);
        const before = structuredClone(s);
        for (const a of legalActions(s))
          apply(s, a);

        const illegal: Action[] = [];
        for (const p of s.hands.map((_, i) => i as PlayerId)) {
          for (const c of COLORS) {
            const legal = s.phase === 'reveal' && s.toAct === p && s.supply[c].length > 0;
            if (!legal)
              illegal.push({ type: 'reveal', player: p, color: c });
          }
          for (const tile of ALL_TILES) {
            const legal = s.phase === 'ask' && s.toAct === p && s.pool.includes(tile);
            if (legal)
              continue;
            illegal.push({ type: 'ask', player: p, question: { kind: 'categorize', tile } });
            illegal.push({ type: 'ask', player: p, question: { kind: 'compare', tile, slot: 2 } });
          }
          const hand = s.hands[p]!;
          const [a, b, c, d, e] = hand;
          illegal.push({ type: 'declare', player: p, numbers: [b, a, c, d, e] });
          illegal.push({ type: 'declare', player: p, numbers: [a, a, c, d, e] });
          illegal.push({ type: 'declare', player: p, numbers: s.hands[p === 0 ? 1 : 0]! });
          if (!active(s).includes(p))
            illegal.push({ type: 'declare', player: p, numbers: hand });
        }
        for (const a of illegal)
          expect(codeOf(() => apply(s, a))).not.toBeNull();
        expect(s).toEqual(before);
      }),
      { numRuns: 60 },
    );
  });

  it('lets any player still in declare in every phase, on anyone’s turn', () => {
    fc.assert(
      fc.property(arbGame, (g) => {
        const s = last(playRandomly(g).states);
        const rng = makeRng(g.playSeed);
        for (const player of active(s)) {
          const won = apply(s, { type: 'declare', player, numbers: s.hands[player]! });
          expect(won).toMatchObject({ phase: 'over', winner: player, toAct: null });

          const numbers = wrongDeclaration(s, player, rng);
          if (!numbers)
            continue;
          const after = apply(s, { type: 'declare', player, numbers });
          expect(after.eliminated).toContain(player);
          expect(after.pool).toEqual(s.pool);
          if (active(s).length === 2) {
            expect(after.phase).toBe('over');
            expect(after.winner).toBe(active(s).find((p) => p !== player));
          } else if (player === s.toAct) {
            expect(after.phase).toBe('reveal');
            expect(after.toAct).not.toBe(player);
          } else {
            expect([after.phase, after.toAct]).toEqual([s.phase, s.toAct]);
          }
        }
      }),
    );
  });

  it('never leaks hidden tiles: swapping one with the supply leaves the view equal', () => {
    let swaps = 0;
    fc.assert(
      fc.property(arbGame, (g) => {
        const s = last(playRandomly(g).states);
        for (const me of active(s)) {
          const hand = s.hands[me]!;
          hand.forEach((mine, slot) => {
            s.supply[color(mine)].forEach((theirs) => {
              const swapped = hand.map((n, i) => (i === slot ? theirs : n)) as unknown as Hand;
              const ascending = swapped.every((n, i) => i === 0 || n > swapped[i - 1]!);
              const sameAnswers = s.clues[me]!.every(
                (c) =>
                  c.kind !== 'unknown' &&
                  JSON.stringify(answer(swapped, c)) === JSON.stringify(c),
              );
              if (!ascending || !sameAnswers)
                return;
              swaps++;
              const other: GameState = {
                ...s,
                hands: s.hands.map((h, p) => (p === me ? swapped : h)),
                supply: mapFive(s.supply, (pile) =>
                  pile.map((n): Tile => (n === theirs ? mine : n)),
                ),
              };
              expect(viewFor(other, me)).toEqual(viewFor(s, me));
            });
          });
        }
      }),
    );
    expect(swaps).toBeGreaterThan(100);
  });

  it('shows a player’s own numbers only once they are out or the game is over', () => {
    fc.assert(
      fc.property(arbGame, (g) => {
        const s = last(playRandomly(g).states);
        s.hands.forEach((hand, p) => {
          const out = s.phase === 'over' || s.eliminated.includes(p as PlayerId);
          expect(viewFor(s, p as PlayerId).myHand).toEqual(out ? hand : null);
        });
      }),
    );
  });
});

describe('declaring', () => {
  const start = newGame(6, { players: 3, first: 0 });
  const revealed = apply(start, { type: 'reveal', player: 0, color: 3 });

  it('wins at once between another player’s reveal and question', () => {
    const won = apply(revealed, { type: 'declare', player: 2, numbers: start.hands[2]! });
    expect(won.winner).toBe(2);
  });
  it('ends the turn and keeps the unused tile when the player to act is wrong', () => {
    const numbers = wrongDeclaration(revealed, 0, makeRng(1))!;
    const after = apply(revealed, { type: 'declare', player: 0, numbers });
    expect(after).toMatchObject({ phase: 'reveal', toAct: 1 });
    expect(after.pool).toHaveLength(6);
    expect(apply(after, { type: 'reveal', player: 1, color: 0 }).pool).toHaveLength(7);
  });
  it('explains each kind of rejection', () => {
    const [a, b, c, d, e] = start.hands[0]!;
    const code = (numbers: number[]) =>
      codeOf(() => apply(start, { type: 'declare', player: 0, numbers: numbers as never }));
    expect(code([a, b, c, d])).toBe('not-five-numbers');
    expect(code([a, b, c, d, 61])).toBe('not-five-numbers');
    expect(code([b, a, c, d, e])).toBe('wrong-order');
    const wrongColor = ALL_TILES.find((n) => n > d && color(n) !== color(e))!;
    expect(code([a, b, c, d, wrongColor])).toBe('wrong-colors');
    const slot = start.hands[0]!.findIndex((n, i, h) =>
      start.pool.some((t) => color(t) === color(n) && t > (h[i - 1] ?? 0) && t < (h[i + 1] ?? 61)),
    );
    if (slot >= 0) {
      const named = [...start.hands[0]!];
      named[slot] = start.pool.find((t) => color(t) === color(named[slot]!))!;
      expect(code(named)).toBe('visible-number');
    }
  });
  it('skips eliminated players', () => {
    const numbers = wrongDeclaration(start, 1, makeRng(1))!;
    let s = apply(start, { type: 'declare', player: 1, numbers });
    expect(s.toAct).toBe(0);
    s = apply(s, legalActions(s)[0]!);
    s = apply(s, legalActions(s)[0]!);
    expect(s.toAct).toBe(2);
  });
});

describe('running out of supply', () => {
  it('leaves only declarations once nothing can be revealed', () => {
    let s = newGame(7, { players: 4, first: 0 });
    while (legalActions(s).length > 0)
      s = apply(s, legalActions(s)[0]!);
    expect(s.supply.flat()).toEqual([]);
    expect(s.phase).toBe('reveal');
    expect(apply(s, { type: 'declare', player: 3, numbers: s.hands[3]! }).winner).toBe(3);
  });
});
