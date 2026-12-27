import * as fc from 'fast-check';
import { beforeEach, describe, expect, it } from 'vitest';
import { ASSIST } from '../engine/coach';
import { apply } from '../engine/game';
import { makeRng, pick } from '../engine/rng';
import { arbConfig, arbSeed, wrongDeclaration } from '../engine/testing';
import { legalMoves } from '../engine/rules';
import { viewFor } from '../engine/view';
import { EMPTY_NOTES } from './notes';
import {
  type Session,
  type SoloConfig,
  HUMAN,
  fromSave,
  nextBotAction,
  sessionReducer,
  startSession,
  toSave,
  viewBefore,
  viewIfAsked,
} from './store';

const config: SoloConfig = { players: 3, first: 0, levels: ['medium', 'hard'] };
const act = (s: Session, action: Parameters<typeof apply>[1]) =>
  sessionReducer(s, { type: 'act', action })!;

/** Plays a whole game with a human who moves at random and never declares. */
function playOut(seed: number, c: SoloConfig, steps = Infinity): Session {
  const rng = makeRng(seed);
  let s = startSession(seed, c);
  for (let i = 0; i < steps && s.state.phase !== 'over'; i++) {
    const action = nextBotAction(s, rng) ?? pick(rng, legalMoves(viewFor(s.state, HUMAN)));
    s = act(s, action);
  }
  return s;
}

describe('session', () => {
  let s: Session;
  beforeEach(() => {
    s = startSession(3, config);
  });

  it('opens the window after every reveal and answer', () => {
    expect(s.windowOpen).toBe(false); // the human starts
    s = act(s, { type: 'reveal', player: 0, color: 1 });
    expect(s.windowOpen).toBe(true);
    s = sessionReducer(s, { type: 'close-window' })!;
    s = act(s, legalMoves(viewFor(s.state, 0))[0]!);
    expect(s.windowOpen).toBe(true);
    expect(startSession(3, { ...config, first: 1 }).windowOpen).toBe(true);
  });

  it('ignores an illegal action, such as a second tap', () => {
    const once = act(s, { type: 'reveal', player: 0, color: 1 });
    expect(act(once, { type: 'reveal', player: 0, color: 1 })).toBe(once);
  });

  it('lets a ready bot declare before the human’s question is answered', () => {
    let found = false;
    for (let i = 0; i < 60 && !found; i++) {
      const rng = makeRng(1000 + i);
      let g = startSession(i, config);
      while (g.state.phase !== 'over' && !found) {
        const bot = nextBotAction(g, rng);
        if (bot?.type === 'declare' && g.state.toAct === HUMAN && g.state.phase === 'ask') {
          expect(act(g, bot).state.winner).toBe(bot.player);
          found = true;
          break;
        }
        g = act(g, bot ?? pick(rng, legalMoves(viewFor(g.state, HUMAN))));
      }
    }
    expect(found).toBe(true);
  });

  it('keeps going after the human is out, with no more windows', () => {
    const numbers = wrongDeclaration(s.state, HUMAN, makeRng(1))!;
    s = act(s, { type: 'declare', player: HUMAN, numbers });
    expect(s.windowOpen).toBe(false);
    const rng = makeRng(2);
    while (s.state.phase !== 'over') {
      s = act(s, nextBotAction(s, rng)!);
      expect(s.windowOpen).toBe(false);
    }
    expect([1, 2]).toContain(s.state.winner);
  });
});

describe('trying a turn again', () => {
  it('shows each turn as it was, never the player’s own numbers', () => {
    for (let seed = 0; seed < 10; seed++) {
      const over = playOut(seed, config);
      expect(over.state.phase).toBe('over');
      expect(viewFor(over.state, HUMAN).myHand).not.toBeNull(); // known by the end of the game
      let then = startSession(seed, config);
      over.actions.forEach((action, i) => {
        if (action.player === HUMAN) {
          const view = viewBefore(over, i + 1);
          expect(view).toEqual(viewFor(then.state, HUMAN));
          expect(view.myHand).toBeNull();
          if (action.type === 'ask') {
            for (const move of legalMoves(view)) {
              if (move.type !== 'ask')
                continue;
              const after = viewIfAsked(over, i + 1, move.question);
              expect(after.myHand).toBeNull();
              expect(after.clues[HUMAN]).toHaveLength((view.clues[HUMAN]?.length ?? 0) + 1);
            }
          }
        }
        then = act(then, action);
      });
      expect(then.state).toEqual(over.state);
    }
  });
});

describe('saving', () => {
  it('rebuilds the same session', () => {
    fc.assert(
      fc.property(arbSeed, arbConfig, fc.nat(40), (seed, base, steps) => {
        const levels = (['easy', 'medium', 'hard'] as const).slice(0, base.players - 1);
        const s = {
          ...playOut(seed, { ...base, levels }, steps),
          notes: { crossed: [3, 9], answers: [null, 4, null, null, null], dismissed: [7] },
          maxAssist: 2 as const,
        };
        const back = fromSave(JSON.parse(JSON.stringify(toSave(s))));
        expect(back).toEqual(s);
      }),
      { numRuns: 40 },
    );
  });

  it('keeps the meaning of saves from before there were nudges', () => {
    const notes = { crossed: [3], answers: EMPTY_NOTES.answers };
    const save = JSON.parse(JSON.stringify(toSave(startSession(3, config))));
    for (const [saved, level] of [
      [0, ASSIST.off],
      [1, ASSIST.bookkeeping],
      [2, ASSIST.deductions],
      [3, ASSIST.coach],
    ]) {
      const old = fromSave({ ...save, notes, maxAssist: saved });
      expect(old.maxAssist).toBe(level);
      expect(old.notes).toEqual({ ...notes, dismissed: [] });
    }
  });

  it('rejects saves it cannot trust', () => {
    const good = JSON.parse(JSON.stringify(toSave(playOut(8, config, 6))));
    expect(() => fromSave(good)).not.toThrow();
    for (const bad of [
      42,
      null,
      {},
      { ...good, version: 99 },
      { ...good, seed: 'old text seed' },
      { ...good, seed: good.seed + 1, actions: [...good.actions, ...good.actions] },
      { ...good, notes: { crossed: 1 } },
      { ...good, config: { ...good.config, levels: ['genius', 'easy'] } },
      { ...good, config: { ...good.config, levels: ['easy'] } },
      { ...good, config: { ...good.config, players: 5 } },
      { ...good, config: { ...good.config, first: 3 } },
      { ...good, config: null },
      { ...good, actions: 'none' },
      { ...good, actions: [{ type: 'skip', player: 0 }] },
      { ...good, actions: [{ type: 'reveal', player: 0, color: 9 }] },
      { ...good, actions: [{ type: 'declare', player: 0, numbers: [5, 4, 3, 2, 1] }] },
      { ...good, notes: undefined },
    ]) {
      expect(() => fromSave(bad)).toThrow();
    }
  });
});
