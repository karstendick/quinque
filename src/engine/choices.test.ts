import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { answerResult, scoreChoices, scoreOf } from './choices';
import { reviewSolo } from './reviewSolo';
import { legalMoves } from './rules';
import { arbGame, playRandomly } from './testing';
import { color } from './tiles';
import { viewFor } from './view';

describe('scoring a choice', () => {
  it('agrees with the review about every turn', () => {
    fc.assert(
      fc.property(arbGame, (g) => {
        const { states, actions } = playRandomly(g, 0.05);
        const viewAt = (i: number) => viewFor(states[i]!, 0);
        for (const turn of reviewSolo(g.seed, g.config, actions, 0).turns) {
          const colors = scoreChoices(viewAt(turn.move - 1));
          expect(colors[0]!.choice).toEqual({ type: 'reveal', color: turn.bestColor });
          const revealed = scoreOf(colors, { type: 'reveal', color: color(turn.revealed) });
          expect(revealed.loss).toBeCloseTo(turn.revealLoss, 8);

          const { asked } = turn;
          if (!asked)
            continue;
          const before = viewAt(asked.move - 1);
          const questions = scoreChoices(before);
          expect(questions[0]!.choice).toEqual({ type: 'ask', question: asked.best });
          const mine = scoreOf(questions, { type: 'ask', question: asked.question });
          expect(mine.bits).toBeCloseTo(asked.bits, 8);
          expect(mine.loss).toBeCloseTo(asked.loss, 8);
          const { clue, before: had, after, luck } = asked;
          expect(answerResult(before, viewAt(asked.move), asked.question)).toEqual({
            clue,
            before: had,
            after,
            luck,
          });
        }
      }),
      { numRuns: 40 },
    );
  });

  it('covers every legal choice, best first, and nothing on another player’s turn', () => {
    fc.assert(
      fc.property(arbGame, (g) => {
        const { states } = playRandomly(g);
        const view = viewFor(states.at(-1)!, 0);
        const losses = scoreChoices(view).map((s) => s.loss);
        expect(losses).toHaveLength(legalMoves(view).length);
        expect(losses).toEqual([...losses].sort((a, b) => a - b));
      }),
      { numRuns: 40 },
    );
  });
});
