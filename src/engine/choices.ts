import { candidatesFor } from './candidates';
import { adviseReveal, rateQuestions, sameQuestion } from './coach';
import { must } from './must';
import type { Clue, Color, PlayerView, Question } from './types';

/** Scoring the one choice a position asks for: a color to reveal, or a question to ask. */

export type TurnChoice =
  | { readonly type: 'reveal'; readonly color: Color }
  | { readonly type: 'ask'; readonly question: Question };

export interface ScoredChoice {
  readonly choice: TurnChoice;
  /** What a question's answer is expected to tell. Null for a reveal, which has only a loss. */
  readonly bits: number | null;
  /** Expected bits given up compared with the best choice. */
  readonly loss: number;
}

export const sameChoice = (a: TurnChoice, b: TurnChoice): boolean =>
  a.type === 'reveal'
    ? b.type === 'reveal' && a.color === b.color
    : b.type === 'ask' && sameQuestion(a.question, b.question);

/** Every choice the viewer has now, best first. */
export function scoreChoices(view: PlayerView): ScoredChoice[] {
  if (view.toAct !== view.me)
    return [];
  const hands = candidatesFor(view);
  if (view.phase === 'reveal')
    return adviseReveal(hands, view).map(({ color, loss }) => ({
      choice: { type: 'reveal', color },
      bits: null,
      loss,
    }));
  const rated = rateQuestions(hands, view.pool);
  return rated.map(({ question, bits }) => ({
    choice: { type: 'ask', question },
    bits,
    loss: must(rated[0]).bits - bits,
  }));
}

/** The score of a choice the viewer has. */
export const scoreOf = (scored: readonly ScoredChoice[], choice: TurnChoice): ScoredChoice =>
  must(scored.find((s) => sameChoice(s.choice, choice)));

export interface AnswerResult {
  readonly clue: Clue;
  /** Hands left just before and just after the answer. */
  readonly before: number;
  readonly after: number;
  /** How many more bits the answer gave than expected. Luck, not skill. */
  readonly luck: number;
}

/** What an answer told the viewer, from what they saw before asking and after hearing it. */
export function answerResult(
  before: PlayerView,
  after: PlayerView,
  question: Question,
): AnswerResult {
  const hands = candidatesFor(before);
  const left = candidatesFor(after).count;
  const asked = must(
    rateQuestions(hands, before.pool).find((q) => sameQuestion(q.question, question)),
  );
  return {
    clue: must(after.clues[after.me]?.at(-1)),
    before: hands.count,
    after: left,
    luck: Math.log2(hands.count / left) - asked.bits,
  };
}
