import { type ReactNode, useEffect, useRef, useState } from 'react';
import type { TurnChoice } from '../engine/choices';
import { ASSIST, wronglyCrossed } from '../engine/coach';
import { checkDeclaration } from '../engine/rules';
import { SLOTS, completeHand } from '../engine/tiles';
import type { Hand, Notch, PlayerId, PlayerView, Tile } from '../engine/types';
import { Board } from './Board';
import { CluesDialog } from './CluesDialog';
import { OpponentDialog, Opponents } from './Opponents';
import { PoolRow } from './PoolRow';
import { QuestionChoice } from './QuestionChoice';
import { Stand } from './Stand';
import { TurnPrompt } from './TurnPrompt';
import { EMPTY_NOTES } from './notes';
import { nameOf, pickText, plural, questionText } from './text';
import { useAssist } from './useAssist';
import { useFocusFallback } from './useFocus';
import { useNotepad } from './useNotepad';
import { useLandscapeRequest, useUpright } from './usePlayShell';
import { useQuestionPick } from './useQuestionPick';

type Open =
  | { kind: 'opponent'; id: PlayerId }
  | { kind: 'clues'; notch: Notch | null } // null for all of them
  | null;

export type PositionTask =
  /** Reveal a color or ask a question, whichever the position calls for. */
  | { readonly kind: 'choose'; readonly onChoose: (choice: TurnChoice) => void }
  /** Name all five numbers, crossing out by hand as at Bookkeeping. */
  | {
    readonly kind: 'name';
    /** Null until the player is done. From then on, tapping a number says why it is out. */
    readonly answer: Hand | null;
    readonly onName: (hand: Hand) => void;
    readonly onMenu: () => void;
    /** The buttons that replace Check and Answer once the player is done. */
    readonly afterwards: ReactNode;
  };

/**
 * One position, laid out like a game, with one task. Nothing here says how good a choice is, or
 * what the answer is before the player is done.
 */
export function PositionScreen({
  view,
  names,
  title,
  leaveText,
  onLeave,
  task,
  children,
}: {
  view: PlayerView;
  names: readonly string[];
  title: string;
  leaveText: string;
  onLeave: () => void;
  task: PositionTask;
  /** Shown over the position, such as a dialog about what the player just did. */
  children?: ReactNode;
}) {
  const [open, setOpen] = useState<Open>(null);
  const [notes, setNotes] = useState(EMPTY_NOTES); // marks for this position only, never saved
  const upright = useUpright();
  useLandscapeRequest();

  const choosing = task.kind === 'choose' ? task : null;
  const naming = task.kind === 'name' ? task : null;
  const answer = naming?.answer ?? null;
  const asking = choosing !== null && view.phase === 'ask';
  const assist = useAssist(
    view,
    choosing || answer ? ASSIST.deductions : ASSIST.bookkeeping,
  );
  const notepad = useNotepad({ view, names, assist, notes, setNotes, moment: view });
  const { remark, writing, setWriting } = notepad;
  const numbers = answer ?? notes.answers; // empty while choosing, which never writes any
  const pick = useQuestionPick(view, asking);
  const { tile, question } = pick;

  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  const statusRef = useRef<HTMLParagraphElement>(null);
  useFocusFallback(statusRef, children);

  const tapNumber = (n: Tile) => {
    if (!answer || assist.crossed.has(n))
      notepad.tap(n);
  };
  // Only how many, since a number that is still possible here is one of the answers.
  const checkNotes = () => {
    const wrong = wronglyCrossed(notes.crossed, assist.candidates).length;
    notepad.say({
      text:
        wrong === 0
          ? 'Nothing you crossed out is still possible.'
          : `${plural(wrong, 'number')} you crossed out ${wrong === 1 ? 'is' : 'are'} still possible.`,
    });
  };
  const confirm = () => {
    const hand = completeHand(notes.answers);
    const problem = hand
      ? checkDeclaration(view, notes.answers)?.message
      : 'Fill in all five tiles first.';
    if (problem)
      notepad.say({ text: problem });
    else if (hand) {
      setWriting(null);
      naming?.onName(hand);
    }
  };

  const status = (): string => {
    if (question)
      return `${questionText(question)}?`;
    if (remark)
      return remark.text;
    if (tile !== null)
      return pickText(tile, pick.kind);
    if (answer)
      return 'Tap a crossed-out number to see why.';
    if (writing !== null)
      return 'Tap your five numbers on the board.';
    if (naming)
      return `${title}. Only one hand fits. Which?`;
    return `${title}. ${asking ? 'Pick a pool tile.' : 'Reveal a color.'}`;
  };

  return (
    <main
      className="play"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || open)
          return;
        pick.cancel();
        setWriting(null);
      }}
    >
      <h1 ref={heading} className="sr-only" tabIndex={-1}>
        {title}
      </h1>
      <Opponents view={view} names={names} onOpen={(id) => setOpen({ kind: 'opponent', id })} />
      <PoolRow
        view={view}
        selected={tile}
        newest={asking ? (view.pool.at(-1) ?? null) : null}
        canPick={asking}
        canReveal={choosing !== null && !asking}
        onPick={(n) => {
          notepad.say(null);
          pick.pickTile(n);
        }}
        onReveal={(color) => choosing?.onChoose({ type: 'reveal', color })}
      >
        {naming && (
          <button
            type="button"
            className="icon-button menu"
            aria-label="Menu"
            onClick={() => {
              setWriting(null);
              naming.onMenu();
            }}
          >
            ☰
          </button>
        )}
      </PoolRow>
      <Stand
        colors={view.myColors}
        numbers={numbers}
        known={answer !== null}
        clues={view.clues[view.me] ?? []}
        fits={assist.fits}
        highlight={remark?.clue ?? null}
        targeting={tile !== null}
        comparing={pick.kind === 'compare'}
        target={question?.kind === 'compare' ? question.slot : null}
        onNotch={(notch) => setOpen({ kind: 'clues', notch })}
        onSlot={(slot) => {
          if (tile !== null)
            pick.chooseSlot(slot);
          else if (naming && !answer && writing === null)
            setWriting(slot);
          else
            setOpen({ kind: 'clues', notch: null });
        }}
      />
      <Board
        label={writing !== null ? 'Choose numbers' : 'Notepad: tap to cross out'}
        mode={writing !== null ? 'pick' : 'cross'}
        cell={(n) => notepad.cell(n, numbers)}
        onTap={tapNumber}
      />
      <aside className="side">
        <p ref={statusRef} tabIndex={-1} className="status">
          {status()}
        </p>
        {choosing && !question && (
          <p className="remaining">{plural(assist.candidates.count, 'hand')} left</p>
        )}
        {tile !== null && (
          <QuestionChoice tile={tile} value={pick.kind} onChange={pick.chooseKind} />
        )}
        {choosing && question && (
          <button
            type="button"
            className="primary"
            onClick={() => {
              pick.clear();
              choosing.onChoose({ type: 'ask', question });
            }}
          >
            Ask
          </button>
        )}
        {choosing && (
          <button type="button" onClick={onLeave}>
            {leaveText}
          </button>
        )}
        {naming && answer && naming.afterwards}
        {naming && !answer && writing === null && (
          <div className="side-row">
            <button type="button" aria-label="Check my notes" onClick={checkNotes}>
              Check
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => {
                notepad.say(null);
                setWriting(SLOTS.find((slot) => notes.answers[slot] === null) ?? 0);
              }}
            >
              Answer
            </button>
          </div>
        )}
        {writing !== null && (
          <>
            <button type="button" className="primary" onClick={confirm}>
              Confirm
            </button>
            <button type="button" onClick={() => setWriting(null)}>
              Back to notes
            </button>
          </>
        )}
      </aside>
      <p className="sr-only" role="status" aria-live="polite">
        {(tile !== null || remark) && status()}
      </p>

      {open?.kind === 'opponent' && (
        <OpponentDialog
          view={view}
          id={open.id}
          name={nameOf(names, open.id)}
          onClose={() => setOpen(null)}
        />
      )}
      {open?.kind === 'clues' && (
        <CluesDialog
          clues={view.clues[view.me] ?? []}
          notch={open.notch}
          onClose={() => setOpen(null)}
        />
      )}
      {children}
      {upright && <TurnPrompt leaveText={leaveText} onLeave={onLeave} />}
    </main>
  );
}
