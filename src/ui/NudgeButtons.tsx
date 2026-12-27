import type { Nudge } from './useNudge';

/** The next step of a nudge, and a way to end it. The player can also just carry on. */
export function NudgeButtons({ nudge, onNext }: { nudge: Nudge; onNext: () => void }) {
  return (
    <div className="side-row">
      {nudge.more && (
        <button type="button" onClick={onNext}>
          {{ count: 'Where?', where: 'Answer', answer: 'Next' }[nudge.step]}
        </button>
      )}
      <button type="button" onClick={nudge.dismiss}>
        {nudge.more && nudge.step !== 'answer' ? 'Not now' : 'Done'}
      </button>
    </div>
  );
}
