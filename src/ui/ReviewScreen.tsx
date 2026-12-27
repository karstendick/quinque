import { type ReactNode, useEffect, useRef } from 'react';
import type { Assist } from '../engine/coach';
import type { Review, TurnReview } from '../engine/reviewScoring';
import { color } from '../engine/tiles';
import { CandidatesChart } from './CandidatesChart';
import { ColorMark, TileFace } from './Tile';
import {
  ASSIST_NAMES,
  TINY,
  bitsText,
  clueText,
  colorName,
  luckText,
  plural,
  questionText,
} from './text';

/** Solo games only. Without it, every best choice is shown and no turn can be tried again. */
export interface ReviewRetry {
  /** Moves whose best choice is no longer hidden. */
  readonly bestShown: readonly number[];
  showBest(moves: readonly number[]): void;
  tryAgain(move: number): void;
  /** The move the player has just come back from trying again. */
  readonly returnedFrom: number | null;
}

function Turn({ turn, retry }: { turn: TurnReview; retry: ReviewRetry | undefined }) {
  const { round, move, asked, revealed, bestColor, revealLoss } = turn;
  const mine = color(revealed);
  const moves = asked ? [move, asked.move] : [move];
  const hidden = retry ? moves.filter((m) => !retry.bestShown.includes(m)) : [];

  const card = useRef<HTMLLIElement>(null);
  const returned = moves.some((m) => m === retry?.returnedFrom);
  useEffect(() => {
    if (returned)
      card.current?.focus();
  }, [returned]);

  return (
    <li className="turn" ref={card} tabIndex={-1}>
      <h3>
        Round {round}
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
          {hidden.includes(move) ? (
            colorName(mine)
          ) : revealLoss < TINY ? (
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
            {hidden.includes(asked.move)
              ? ''
              : asked.loss < TINY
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
      {retry && (
        <div className="turn-actions">
          <button
            type="button"
            aria-label={`Try reveal again, round ${round}`}
            onClick={() => retry.tryAgain(move)}
          >
            Try reveal again
          </button>
          {asked && (
            <button
              type="button"
              aria-label={`Try question again, round ${round}`}
              onClick={() => retry.tryAgain(asked.move)}
            >
              Try question again
            </button>
          )}
          {hidden.length > 0 && (
            <button
              type="button"
              aria-label={`Show best, round ${round}`}
              onClick={() => {
                retry.showBest(hidden);
                card.current?.focus({ preventScroll: true }); // this button is about to go
              }}
            >
              Show best
            </button>
          )}
        </div>
      )}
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
  retry,
  children,
  onBack,
  onAgain,
}: {
  review: Review;
  names: readonly string[];
  result: string;
  maxAssist: Assist;
  retry?: ReviewRetry;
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
        <>
          {retry && (
            <p>The best choices are hidden, so you can look for them yourself. Try a turn again, or show them.</p>
          )}
          <ol className="turns">
            {review.turns.map((t, i) => (
              <Turn key={i} turn={t} retry={retry} />
            ))}
          </ol>
        </>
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
