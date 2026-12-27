import { type ReactNode, useEffect, useRef, useState } from 'react';
import type { TurnChoice } from '../engine/choices';
import { ASSIST } from '../engine/coach';
import type { Notch, PlayerId, PlayerView } from '../engine/types';
import { Board } from './Board';
import { CluesDialog } from './CluesDialog';
import { OpponentDialog, Opponents } from './Opponents';
import { PoolRow } from './PoolRow';
import { QuestionChoice } from './QuestionChoice';
import { Stand } from './Stand';
import { TurnPrompt } from './TurnPrompt';
import { EMPTY_NOTES, NO_ANSWERS } from './notes';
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

/**
 * One position, laid out like a game, with one choice to make: a color to reveal or a question
 * to ask, whichever the position calls for. Nothing here says how good a choice is.
 */
export function PositionScreen({
  view,
  names,
  title,
  leaveText,
  onLeave,
  onChoose,
  children,
}: {
  view: PlayerView;
  names: readonly string[];
  title: string;
  leaveText: string;
  onLeave: () => void;
  onChoose: (choice: TurnChoice) => void;
  /** Shown over the position, such as a dialog about the choice just made. */
  children?: ReactNode;
}) {
  const [open, setOpen] = useState<Open>(null);
  const [notes, setNotes] = useState(EMPTY_NOTES); // marks for this position only, never saved
  const upright = useUpright();
  useLandscapeRequest();

  const asking = view.phase === 'ask';
  const assist = useAssist(view, ASSIST.deductions);
  const notepad = useNotepad({ view, names, assist, notes, setNotes, moment: view });
  const { remark } = notepad;
  const pick = useQuestionPick(view, asking);
  const { tile, question } = pick;

  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  const statusRef = useRef<HTMLParagraphElement>(null);
  useFocusFallback(statusRef, children);

  const status = (): string => {
    if (question)
      return `${questionText(question)}?`;
    if (remark)
      return remark.text;
    if (tile !== null)
      return pickText(tile, pick.kind);
    return `${title}. ${asking ? 'Pick a pool tile.' : 'Reveal a color.'}`;
  };

  return (
    <main
      className="play"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !open)
          pick.cancel();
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
        canReveal={!asking}
        onPick={(n) => {
          notepad.say(null);
          pick.pickTile(n);
        }}
        onReveal={(color) => onChoose({ type: 'reveal', color })}
      />
      <Stand
        colors={view.myColors}
        numbers={NO_ANSWERS}
        clues={view.clues[view.me] ?? []}
        fits={assist.fits}
        highlight={remark?.clue ?? null}
        targeting={tile !== null}
        comparing={pick.kind === 'compare'}
        target={question?.kind === 'compare' ? question.slot : null}
        onNotch={(notch) => setOpen({ kind: 'clues', notch })}
        onSlot={(slot) => {
          if (tile === null)
            setOpen({ kind: 'clues', notch: null });
          else
            pick.chooseSlot(slot);
        }}
      />
      <Board
        label="Notepad: tap to cross out"
        cell={(n) => notepad.cell(n, NO_ANSWERS)}
        onTap={notepad.tap}
      />
      <aside className="side">
        <p ref={statusRef} tabIndex={-1} className="status">
          {status()}
        </p>
        {!question && (
          <p className="remaining">{plural(assist.candidates.count, 'hand')} left</p>
        )}
        {tile !== null && (
          <QuestionChoice tile={tile} value={pick.kind} onChange={pick.chooseKind} />
        )}
        {question && (
          <button
            type="button"
            className="primary"
            onClick={() => {
              pick.clear();
              onChoose({ type: 'ask', question });
            }}
          >
            Ask
          </button>
        )}
        <button type="button" onClick={onLeave}>
          {leaveText}
        </button>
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
