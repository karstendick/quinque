import type { ReactNode } from 'react';
import type { Assist } from '../engine/coach';
import type { Review, TurnReview } from '../engine/reviewScoring';
import { color } from '../engine/tiles';
import { CandidatesChart } from './CandidatesChart';
import { ColorMark, TileFace } from './Tile';
import { ASSIST_NAMES, bitsText, clueText, colorName, plural, questionText } from './text';

/** Losses this small print as 0.00, so call them best. */
const TINY = 0.005;

function luckText(luck: number): string {
  if (Math.abs(luck) < TINY)
    return 'as expected';
  return `${bitsText(Math.abs(luck))} ${luck > 0 ? 'more' : 'less'} than expected`;
}

function Turn({ turn }: { turn: TurnReview }) {
  const { asked, revealed, bestColor, revealLoss } = turn;
  const mine = color(revealed);
  return (
    <li className="turn">
      <h3>
        Round {turn.round}
        {asked && (
          <span>
            {asked.before.toLocaleString('en')} → {plural(asked.after, 'hand')}
          </span>
        )}
      </h3>
      <dl>
        <dt>Revealed</dt>
        <dd>
          <TileFace tile={revealed} labelled />{' '}
          {revealLoss < TINY ? (
            `${colorName(mine)}, the best color`
          ) : (
            <>
              {colorName(mine)}. Best was <ColorMark color={bestColor} /> {colorName(bestColor)}, by{' '}
              {bitsText(revealLoss)}
            </>
          )}
        </dd>
        <dt>Asked</dt>
        {asked ? (
          <dd>
            {questionText(asked.question)}, {bitsText(asked.bits)}
            {asked.loss < TINY
              ? ', the best question'
              : `. Best was ${questionText(asked.best).toLowerCase()}, ${bitsText(asked.bestBits)}`}
          </dd>
        ) : (
          <dd>No question this turn</dd>
        )}
        {asked && (
          <>
            <dt>Answer</dt>
            <dd>{clueText(asked.clue)}</dd>
            <dt>Luck</dt>
            <dd>The answer told you {luckText(asked.luck)}</dd>
          </>
        )}
      </dl>
    </li>
  );
}

function timing({ solved, declared }: Review): string {
  if (!solved) {
    return declared
      ? `You guessed in round ${declared.round}, with more than one hand left.`
      : 'You never got down to one hand.';
  }
  const when =
    solved.round === 0 ? 'from the deal' : `from round ${solved.round}, move ${solved.move}`;
  if (!declared)
    return `Only one hand fitted ${when}, but you did not declare.`;
  const late = declared.move - solved.move - 1;
  return `Only one hand fitted ${when}. You declared ${late <= 0 ? 'at once' : `${plural(late, 'move')} later`}.`;
}

/** What happened and what better play would have looked like, for either mode. */
export function ReviewScreen({
  review,
  names,
  result,
  maxAssist,
  children,
  onBack,
  onAgain,
}: {
  review: Review;
  names: readonly string[];
  result: string;
  maxAssist: Assist;
  children?: ReactNode;
  onBack: () => void;
  onAgain: () => void;
}) {
  const total = review.revealLoss + review.questionLoss;
  return (
    <main className="page wide review">
      <h1>{result}</h1>
      <p className="lede-left">{timing(review)}</p>
      <div className="stats">
        <div>
          <span>Given up against best play</span>
          <strong>{bitsText(total)}</strong>
          <small>
            {review.revealLoss.toFixed(2)} on reveals, {review.questionLoss.toFixed(2)} on questions
          </small>
        </div>
        <div>
          <span>Highest assist used</span>
          <strong>{ASSIST_NAMES[maxAssist]}</strong>
        </div>
      </div>
      {children}
      <CandidatesChart review={review} names={names} />
      <h2>Your turns</h2>
      {review.turns.length === 0 ? (
        <p>You had no turns to review.</p>
      ) : (
        <ol className="turns">
          {review.turns.map((t, i) => (
            <Turn key={i} turn={t} />
          ))}
        </ol>
      )}
      <p className="hint-text">
        One bit is worth halving the hands you could have. Choices are judged on what they could be
        expected to tell you, not on how the answer turned out.
      </p>
      <div className="form-actions">
        <button type="button" onClick={onBack}>
          Back
        </button>
        <button type="button" className="primary" onClick={onAgain}>
          Play again
        </button>
      </div>
    </main>
  );
}
