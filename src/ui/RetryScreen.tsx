import { useMemo, useState } from 'react';
import { type TurnChoice, answerResult, scoreChoices } from '../engine/choices';
import { ChoiceComparison } from './ChoiceComparison';
import { Dialog } from './Dialog';
import { PositionScreen } from './PositionScreen';
import type { SoloGame } from './store';
import { clueText, luckText, plural } from './text';

/** One of the player's turns from a finished game, to choose again as often as they like. */
export function RetryScreen({
  game,
  move,
  round,
  original,
  onTried,
  onBack,
}: {
  game: SoloGame;
  move: number;
  round: number;
  original: TurnChoice;
  onTried: () => void;
  onBack: () => void;
}) {
  const view = useMemo(() => game.viewBefore(move), [game, move]);
  const scored = useMemo(() => scoreChoices(view), [view]);
  const [tried, setTried] = useState<TurnChoice | null>(null);
  const answer = useMemo(
    () =>
      tried?.type === 'ask'
        ? answerResult(view, game.viewIfAsked(move, tried.question), tried.question)
        : null,
    [game, move, view, tried],
  );

  return (
    <PositionScreen
      view={view}
      names={game.names}
      title={`Round ${round} again`}
      leaveText="Back to review"
      onLeave={onBack}
      task={{
        kind: 'choose',
        onChoose: (choice) => {
          setTried(choice);
          onTried();
        },
      }}
    >
      {tried && (
        <Dialog
          title="How it compares"
          onClose={() => setTried(null)}
          actions={
            <>
              <button type="button" onClick={onBack}>
                Back to review
              </button>
              <button type="button" className="primary" onClick={() => setTried(null)}>
                Try again
              </button>
            </>
          }
        >
          <ChoiceComparison scored={scored} choice={tried} original={original}>
            {answer && (
              <>
                <dt>Answer</dt>
                <dd>
                  {clueText(answer.clue)}: {answer.before.toLocaleString('en')} →{' '}
                  {plural(answer.after, 'hand')}
                </dd>
                <dt>Luck</dt>
                <dd>The answer would have told you {luckText(answer.luck)}</dd>
              </>
            )}
          </ChoiceComparison>
        </Dialog>
      )}
    </PositionScreen>
  );
}
