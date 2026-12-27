import { useMemo, useState } from 'react';
import type { TurnChoice } from '../engine/choices';
import type { Review } from '../engine/reviewScoring';
import { color } from '../engine/tiles';
import { CopyDealLink } from './CopyDealLink';
import { RetryScreen } from './RetryScreen';
import { ReviewScreen } from './ReviewScreen';
import type { SoloGame, SoloStore } from './store';

/** What the player chose at a move, or null if it was not one of their reveals or questions. */
function choiceAt(review: Review, move: number): { round: number; choice: TurnChoice } | null {
  for (const { round, move: revealMove, revealed, asked } of review.turns) {
    if (revealMove === move)
      return { round, choice: { type: 'reveal', color: color(revealed) } };
    if (asked?.move === move)
      return { round, choice: { type: 'ask', question: asked.question } };
  }
  return null;
}

/** The review of a solo game, and the turns the player tries again from it. */
export function SoloReview({
  game,
  store,
  onBack,
  onAgain,
}: {
  game: SoloGame;
  store: SoloStore;
  onBack: () => void;
  onAgain: () => void;
}) {
  const review = useMemo(() => game.review(), [game]);
  const [retrying, setRetrying] = useState<number | null>(null); // a move
  const [returnedFrom, setReturnedFrom] = useState<number | null>(null);
  const { winner, me } = game.view;
  const result =
    winner === null ? 'You are out' : winner === me ? 'You won' : `${game.names[winner]} won`;

  const original = retrying === null ? null : choiceAt(review, retrying);
  if (retrying !== null && original) {
    return (
      <RetryScreen
        game={game}
        move={retrying}
        round={original.round}
        original={original.choice}
        onTried={() => store.showBest([retrying])}
        onBack={() => {
          setReturnedFrom(retrying);
          setRetrying(null);
        }}
      />
    );
  }
  return (
    <ReviewScreen
      review={review}
      names={game.names}
      result={result}
      maxAssist={game.maxAssist}
      retry={{
        bestShown: store.bestShown,
        showBest: store.showBest,
        tryAgain: setRetrying,
        returnedFrom,
      }}
      onBack={onBack}
      onAgain={onAgain}
    >
      <CopyDealLink deal={{ seed: game.seed, players: game.config.players }} />
    </ReviewScreen>
  );
}
