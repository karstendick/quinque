import * as fc from 'fast-check';
import { beforeEach, describe, expect, it } from 'vitest';
import { apply } from '../engine/game';
import { makeRng, pick } from '../engine/rng';
import { arbConfig, wrongDeclaration } from '../engine/testing';
import { legalMoves } from '../engine/rules';
import { viewFor } from '../engine/view';
import {
  type Session,
  type SoloConfig,
  HUMAN,
  fromSave,
  nextBotAction,
  sessionReducer,
  startSession,
  toSave,
} from './store';

const config: SoloConfig = { players: 3, first: 0, levels: ['medium', 'hard'] };
const act = (s: Session, action: Parameters<typeof apply>[1]) =>
  sessionReducer(s, { type: 'act', action })!;

/** Plays a whole game with a human who moves at random and never declares. */
function playOut(seed: string, c: SoloConfig, steps = Infinity): Session {
  const rng = makeRng(`t:${seed}`);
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
    s = startSession('abc', config);
  });

  it('opens the window after every reveal and answer', () => {
    expect(s.windowOpen).toBe(false); // the human starts
    s = act(s, { type: 'reveal', player: 0, color: 1 });
    expect(s.windowOpen).toBe(true);
    s = sessionReducer(s, { type: 'close-window' })!;
    s = act(s, legalMoves(viewFor(s.state, 0))[0]!);
    expect(s.windowOpen).toBe(true);
    expect(startSession('abc', { ...config, first: 1 }).windowOpen).toBe(true);
  });

  it('ignores an illegal action, such as a second tap', () => {
    const once = act(s, { type: 'reveal', player: 0, color: 1 });
    expect(act(once, { type: 'reveal', player: 0, color: 1 })).toBe(once);
  });

  it('lets a ready bot declare before the human’s question is answered', () => {
    let found = false;
    for (let i = 0; i < 60 && !found; i++) {
      const rng = makeRng(String(i));
      let g = startSession(`ready${i}`, config);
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
    const numbers = wrongDeclaration(s.state, HUMAN, makeRng('x'))!;
    s = act(s, { type: 'declare', player: HUMAN, numbers });
    expect(s.windowOpen).toBe(false);
    const rng = makeRng('y');
    while (s.state.phase !== 'over') {
      s = act(s, nextBotAction(s, rng)!);
      expect(s.windowOpen).toBe(false);
    }
    expect([1, 2]).toContain(s.state.winner);
  });
});

describe('saving', () => {
  it('rebuilds the same session', () => {
    fc.assert(
      fc.property(fc.string(), arbConfig, fc.nat(40), (seed, base, steps) => {
        const levels = (['easy', 'medium', 'hard'] as const).slice(0, base.players - 1);
        const s = {
          ...playOut(seed, { ...base, levels }, steps),
          notes: { crossed: [3, 9], answers: [null, 4, null, null, null] },
          maxAssist: 2,
        };
        const back = fromSave(JSON.parse(JSON.stringify(toSave(s))));
        expect(back).toEqual(s);
      }),
      { numRuns: 40 },
    );
  });

  it('rejects saves it cannot trust', () => {
    const good = JSON.parse(JSON.stringify(toSave(playOut('s', config, 6))));
    expect(() => fromSave(good)).not.toThrow();
    for (const bad of [
      42,
      null,
      {},
      { ...good, version: 99 },
      { ...good, seed: 'other' + good.seed, actions: [...good.actions, ...good.actions] },
      { ...good, notes: { crossed: 1 } },
      { ...good, config: { ...good.config, levels: ['genius', 'easy'] } },
    ]) {
      expect(() => fromSave(bad)).toThrow();
    }
  });
});
