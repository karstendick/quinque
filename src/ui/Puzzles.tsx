import { useMemo, useState } from 'react';
import { LEVELS, type Level } from '../engine/bots';
import { candidatesFor, hasCandidate } from '../engine/candidates';
import { explainHand } from '../engine/puzzles';
import { toHand } from '../engine/tiles';
import { Choice } from './Choice';
import { CopyLink } from './CopyLink';
import { Dialog } from './Dialog';
import { HandExplanation } from './HandExplanation';
import { PositionScreen } from './PositionScreen';
import { Tutorial } from './Tutorial';
import { type Puzzle, findPuzzle, makePuzzle, puzzleUrl } from './makePuzzle';
import { randomSeed } from './store';
import { LEVEL_NAMES, soloNames } from './text';

const LEVEL_HINTS: Readonly<Record<Level, string>> = {
  easy: 'Your clues almost settle each tile by itself.',
  medium: 'Your clues leave gaps. Compare each tile with its neighbors to fill them.',
  hard: 'Your clues leave a lot open. Each tile you narrow down narrows the next.',
};

function PuzzleScreen({
  puzzle,
  making,
  onNext,
  onLeave,
}: {
  puzzle: Puzzle;
  making: boolean;
  onNext: () => void;
  onLeave: () => void;
}) {
  const { view, seed, level } = puzzle;
  const [solved, setSolved] = useState(false);
  const [finished, setFinished] = useState(false); // solved, or the player asked for the answer
  const [open, setOpen] = useState<'menu' | 'tutorial' | 'wrong' | 'answer' | null>(null);
  // Nothing works out the answer until the player is done.
  const explanation = useMemo(() => (finished ? explainHand(view) : null), [finished, view]);
  const answer = explanation && toHand(explanation.map((t) => t.tile));

  const finish = (right: boolean) => {
    setSolved(right);
    setFinished(true);
    setOpen('answer');
  };
  const next = (
    <button type="button" className="primary" disabled={making} onClick={onNext}>
      Next puzzle
    </button>
  );

  return (
    <PositionScreen
      view={view}
      names={soloNames(view.others.length + 1)}
      title={`${LEVEL_NAMES[level]} puzzle`}
      leaveText="Leave puzzle"
      onLeave={onLeave}
      task={{
        kind: 'name',
        answer,
        onName: (hand) => {
          if (hasCandidate(candidatesFor(view), hand))
            finish(true);
          else
            setOpen('wrong');
        },
        onMenu: () => setOpen('menu'),
        afterwards: (
          <>
            {next}
            <button type="button" onClick={() => setOpen('answer')}>
              Explain
            </button>
          </>
        ),
      }}
    >
      {open === 'menu' && (
        <Dialog
          title="Menu"
          onClose={() => setOpen(null)}
          actions={
            <>
              <button type="button" onClick={onLeave}>
                Leave puzzle
              </button>
              <button type="button" onClick={() => setOpen('tutorial')}>
                How to play
              </button>
              {!finished && (
                <button type="button" onClick={() => finish(false)}>
                  Show the answer
                </button>
              )}
            </>
          }
        >
          <CopyLink url={puzzleUrl(seed)} to="puzzle" />
        </Dialog>
      )}
      {open === 'tutorial' && <Tutorial onClose={() => setOpen(null)} />}
      {open === 'wrong' && (
        <Dialog
          title="Not that hand"
          onClose={() => setOpen(null)}
          actions={
            <>
              <button type="button" onClick={() => finish(false)}>
                Show the answer
              </button>
              <button type="button" className="primary" onClick={() => setOpen(null)}>
                Keep trying
              </button>
            </>
          }
        >
          <p>At least one of your clues rules it out. Try as often as you like.</p>
        </Dialog>
      )}
      {open === 'answer' && explanation && (
        <Dialog
          title={solved ? 'You named your hand!' : 'The answer'}
          onClose={() => setOpen(null)}
          actions={
            <>
              <button type="button" onClick={() => setOpen(null)}>
                Back to the board
              </button>
              {next}
            </>
          }
        >
          <p>Here is what rules out every other number.</p>
          <HandExplanation tiles={explanation} />
          <CopyLink url={puzzleUrl(seed)} to="puzzle" />
        </Dialog>
      )}
    </PositionScreen>
  );
}

/** Picking a puzzle, then playing one after another. Nothing here is saved. */
export function Puzzles({
  sharedSeed,
  onBack,
}: {
  /** The puzzle in a link, or null to pick a level first. */
  sharedSeed: number | null;
  onBack: () => void;
}) {
  const [puzzle, setPuzzle] = useState(() => (sharedSeed === null ? null : makePuzzle(sharedSeed)));
  const [level, setLevel] = useState<Level>(puzzle?.level ?? 'easy');
  const [making, setMaking] = useState(false);

  const start = async (from: number) => {
    setMaking(true);
    setPuzzle(await findPuzzle(level, from));
    setMaking(false);
  };

  if (puzzle) {
    return (
      <PuzzleScreen
        key={puzzle.seed}
        puzzle={puzzle}
        making={making}
        onNext={() => void start(puzzle.seed + 1)}
        onLeave={() => setPuzzle(null)}
      />
    );
  }
  return (
    <main className="page">
      <h1>Puzzles</h1>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void start(randomSeed());
        }}
      >
        <h2>Name your hand</h2>
        <p>One position from a game, where exactly one hand fits your clues. Work out your five numbers.</p>
        <Choice
          legend="Difficulty"
          value={level}
          onChange={setLevel}
          options={LEVELS.map((value) => ({ value, label: LEVEL_NAMES[value] }))}
          hint={LEVEL_HINTS[level]}
        />
        <div className="form-actions">
          <button type="button" onClick={onBack}>
            Back
          </button>
          <button type="submit" className="primary" disabled={making}>
            {making ? 'Making a puzzle…' : 'Start'}
          </button>
        </div>
      </form>
    </main>
  );
}
