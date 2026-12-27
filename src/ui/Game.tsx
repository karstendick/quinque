import { useEffect, useRef, useState } from 'react';
import { ASSIST, sameQuestion } from '../engine/coach';
import { checkDeclaration, isPlaying } from '../engine/rules';
import { completeHand } from '../engine/tiles';
import type { Notch, PlayerId, Tile } from '../engine/types';
import { Board } from './Board';
import { CopyDealLink } from './CopyDealLink';
import { CluesDialog } from './CluesDialog';
import { DeclareAdvice } from './DeclareAdvice';
import { Dialog } from './Dialog';
import { HintDialog } from './HintDialog';
import { NudgeButtons } from './NudgeButtons';
import { OpponentDialog, Opponents } from './Opponents';
import { PoolRow } from './PoolRow';
import { QuestionChoice } from './QuestionChoice';
import { AppearanceChoice, SettingsForm } from './SettingsForm';
import { Stand } from './Stand';
import { Tutorial } from './Tutorial';
import { TurnPrompt } from './TurnPrompt';
import { type Answers, writeNumber } from './notes';
import type { Settings } from './settings';
import type { SoloGame } from './store';
import {
  bitsText,
  colorName,
  nameOf,
  ordinal,
  pickText,
  plural,
  questionText,
  splitText,
  turnText,
} from './text';
import { useAssist } from './useAssist';
import { useFocusFallback } from './useFocus';
import { useNotepad } from './useNotepad';
import { useNudge } from './useNudge';
import { useLandscapeRequest, useUpright } from './usePlayShell';
import { useQuestionPick } from './useQuestionPick';

type Open =
  | { kind: 'opponent'; id: PlayerId }
  | { kind: 'log' | 'menu' | 'confirm' | 'hint' | 'tutorial' }
  | { kind: 'clues'; notch: Notch | null }
  | null;

const FINISH_MS = 500;

export function Game({
  game,
  settings,
  onSettings,
  onLeave,
  onAgain,
  onReview,
}: {
  game: SoloGame;
  settings: Settings;
  onSettings: (change: Partial<Settings>) => void;
  onLeave: () => void;
  onAgain: (seed: number | null) => void;
  onReview: () => void;
}) {
  const { view, names, log, notes } = game;
  const [open, setOpen] = useState<Open>(settings.seenTutorial ? null : { kind: 'tutorial' });
  const [draft, setDraft] = useState<Answers | null>(null); // while declaring
  const [error, setError] = useState<string | null>(null);
  const [hintAt, setHintAt] = useState(-1); // log length when a hint was last opened
  const upright = useUpright();
  useLandscapeRequest();

  const assist = useAssist(view, settings.assist);
  const { onlyHand } = assist;
  const { recordAssist } = game;
  useEffect(() => recordAssist(settings.assist), [recordAssist, settings.assist]);
  const notepad = useNotepad({
    view,
    names,
    assist,
    notes,
    setNotes: game.setNotes,
    moment: log.length,
  });
  const { remark, writing, setWriting } = notepad;

  const playing = isPlaying(view);
  const over = view.phase === 'over';
  const myTurn = playing && view.toAct === view.me;
  const asking = myTurn && view.phase === 'ask' && !draft;
  const waiting = playing && game.windowOpen && !(myTurn && view.phase === 'ask');
  const canReveal = myTurn && view.phase === 'reveal' && !waiting && !draft;
  const nudging = settings.assist === ASSIST.nudges && canReveal;
  const nudge = useNudge({
    view,
    notes,
    setNotes: game.setNotes,
    available: nudging,
    speaksUp: settings.pacing === 'relaxed',
    moment: log.length,
  });
  const pick = useQuestionPick(view, asking);
  const { tile, question } = pick;
  const last = log[log.length - 1];
  const newest = view.phase === 'ask' ? (view.pool.at(-1) ?? null) : null;

  // The answer to the player's own question, until the next move.
  const answered = playing && last?.player === view.me && !myTurn;
  const justAnswered = answered ? (view.clues[view.me]?.slice(-1) ?? []) : [];

  const coaching = settings.assist === ASSIST.coach && playing;
  const hinting = coaching && (settings.alwaysHint || hintAt === log.length);
  const rated = question && assist.questions.find((q) => sameQuestion(q.question, question));

  // Live pacing: move on by itself after a pause, the same length whatever the bots know.
  const live = settings.pacing === 'live' && playing && game.windowOpen;
  const clock = live && !draft && !upright && open?.kind !== 'tutorial';
  const { step } = game;
  const latestStep = useRef(step);
  useEffect(() => {
    latestStep.current = step;
  }, [step]);
  // Restarts on each move, not when the player edits their notes.
  const moves = log.length;
  useEffect(() => {
    if (!clock)
      return;
    const id = setTimeout(() => latestStep.current(), settings.pauseSeconds * 1000);
    return () => clearTimeout(id);
  }, [clock, moves, settings.pauseSeconds]);

  // Once the player is out, the bots play on quickly if asked to.
  const autoplay = game.finishing && !over && !upright;
  useEffect(() => {
    if (!autoplay)
      return;
    const id = setTimeout(step, FINISH_MS);
    return () => clearTimeout(id);
  }, [autoplay, step]);

  const closeDeclare = () => {
    setDraft(null);
    setError(null);
  };
  const review = () => {
    if (!draft)
      return;
    const problem = draft.includes(null)
      ? 'Fill in all five tiles first.'
      : (checkDeclaration(view, draft)?.message ?? null);
    setError(problem);
    if (!problem)
      setOpen({ kind: 'confirm' });
  };

  const tapNumber = (n: Tile) => {
    if (draft) {
      setError(null);
      setDraft(writeNumber(draft, view.myColors, n));
    } else
      notepad.tap(n);
  };
  const statusRef = useRef<HTMLParagraphElement>(null);
  useFocusFallback(statusRef, game);

  const answers = view.myHand ?? draft ?? notes.answers;
  const status = (): string => {
    const { winner, toAct } = view;
    if (winner !== null)
      return winner === view.me ? 'You win!' : `${names[winner]} wins.`;
    if (toAct === null)
      return '';
    if (error)
      return error;
    if (draft)
      return 'Tap your five numbers on the board.';
    if (!playing)
      return game.finishing ? (last?.text ?? '') : 'That was wrong, so you are out.';
    if (question) {
      return rated
        ? `${questionText(question)}? ${bitsText(rated.bits)}, ${ordinal(rated.rank)} of ${rated.of}. Splits ${splitText(rated)}.`
        : `${questionText(question)}?`;
    }
    if (remark)
      return remark.text;
    if (tile !== null)
      return pickText(tile, pick.kind);
    if (assist.onlyHand)
      return `Only one hand fits. ${last?.text ?? ''}`;
    if (asking) {
      const top = hinting ? assist.questions[0] : undefined;
      return top
        ? `${last?.text ?? ''} Try: ${questionText(top.question).toLowerCase()}.`
        : `${last?.text ?? ''} Pick a pool tile.`;
    }
    if (waiting)
      return last?.text ?? `${names[toAct]} goes first.`;
    if (writing !== null)
      return 'Tap a number to write it on your stand.';
    if (nudge.text !== null)
      return nudge.text;
    const best = hinting ? assist.reveals[0] : undefined;
    if (canReveal && best)
      return `Your turn. Try revealing ${colorName(best.color)}.`;
    return canReveal ? 'Your turn. Reveal a color.' : turnText(names, toAct);
  };

  return (
    <main
      className="play"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || open)
          return;
        pick.cancel();
        setWriting(null);
        closeDeclare();
      }}
    >
      <Opponents view={view} names={names} onOpen={(id) => setOpen({ kind: 'opponent', id })} />

      <PoolRow
        view={view}
        selected={tile}
        newest={newest}
        canPick={asking}
        canReveal={canReveal}
        bestColor={hinting && canReveal ? (assist.reveals[0]?.color ?? null) : null}
        onPick={(n) => {
          setWriting(null);
          notepad.say(null);
          pick.pickTile(n);
        }}
        onReveal={(c) => {
          pick.clear();
          game.reveal(c);
        }}
      >
        <button
          type="button"
          className="icon-button menu"
          aria-label="Menu"
          onClick={() => setOpen({ kind: 'menu' })}
        >
          ☰
        </button>
      </PoolRow>

      <Stand
        colors={view.myColors}
        numbers={answers}
        known={!!view.myHand}
        clues={view.clues[view.me] ?? []}
        fits={assist.fits}
        highlight={remark?.clues ?? nudge.clues ?? justAnswered}
        targeting={tile !== null}
        comparing={pick.kind === 'compare'}
        target={question?.kind === 'compare' ? question.slot : null}
        activeSlot={tile === null && !draft ? writing : null}
        onNotch={(notch) => setOpen({ kind: 'clues', notch })}
        onSlot={(s) => {
          if (tile !== null)
            pick.chooseSlot(s);
          else if (!draft && !view.myHand)
            setWriting(writing === s ? null : s);
          else
            setOpen({ kind: 'clues', notch: null });
        }}
      />

      <Board
        label={draft || writing !== null ? 'Choose numbers' : 'Notepad: tap to cross out'}
        mode={draft || writing !== null ? 'pick' : 'cross'}
        cell={(n) => ({ ...notepad.cell(n, answers), missed: nudge.answer.includes(n) })}
        onTap={tapNumber}
      />

      <aside className="side">
        <p
          ref={statusRef}
          tabIndex={-1}
          className={`status ${error ? 'error' : ''}`}
          role={error ? 'alert' : undefined}
        >
          {status()}
        </p>
        {assist.fits && !question && !draft && (
          <p className="remaining">{plural(assist.candidates.count, 'hand')} left</p>
        )}
        {clock && (
          <span
            key={log.length}
            className="clock"
            style={{ animationDuration: `${settings.pauseSeconds}s` }}
            aria-hidden="true"
          />
        )}
        {draft ? (
          <>
            <button type="button" className="primary" onClick={review}>
              Confirm
            </button>
            <button type="button" onClick={closeDeclare}>
              Cancel
            </button>
          </>
        ) : playing ? (
          <>
            {tile !== null && (
              <QuestionChoice tile={tile} value={pick.kind} onChange={pick.chooseKind} />
            )}
            {waiting && (
              <button type="button" className="primary" onClick={step}>
                Continue
              </button>
            )}
            {nudge.text !== null ? (
              <NudgeButtons
                nudge={nudge}
                onNext={() => {
                  setWriting(null);
                  notepad.say(null);
                  nudge.next();
                }}
              />
            ) : (
              nudging &&
              settings.pacing === 'live' && (
                <button type="button" onClick={nudge.open}>
                  Missed any?
                </button>
              )
            )}
            <div className="side-row">
              {question ? (
                <button
                  key="ask" // its own button, so focus never slides onto the one that replaces it
                  type="button"
                  className="primary"
                  onClick={() => {
                    pick.clear();
                    game.ask(question);
                  }}
                >
                  Ask
                </button>
              ) : onlyHand && !onlyHand.every((n, i) => n === notes.answers[i]) ? (
                <button
                  type="button"
                  onClick={() => game.setNotes({ ...notes, answers: onlyHand })}
                >
                  Fill in
                </button>
              ) : coaching ? (
                <button
                  type="button"
                  onClick={() => {
                    setHintAt(log.length);
                    setOpen({ kind: 'hint' });
                  }}
                >
                  Hint
                </button>
              ) : (
                settings.assist >= ASSIST.bookkeeping && (
                  <button type="button" aria-label="Check my notes" onClick={notepad.check}>
                    Check
                  </button>
                )
              )}
              <button
                type="button"
                onClick={() => {
                  pick.clear();
                  setWriting(null);
                  setDraft(notes.answers);
                }}
              >
                Declare
              </button>
            </div>
          </>
        ) : over ? (
          <>
            <button type="button" className="primary" onClick={onReview}>
              Review
            </button>
            <button type="button" onClick={() => onAgain(null)}>
              Play again
            </button>
          </>
        ) : (
          <>
            {!game.finishing && (
              <button type="button" className="primary" onClick={game.finish}>
                Finish without me
              </button>
            )}
            <button type="button" onClick={onReview}>
              Go to review
            </button>
          </>
        )}
      </aside>

      <p className="sr-only" role="status" aria-live="polite">
        {tile !== null ? status() : last?.text} {over && status()} {nudge.text}{' '}
        {nudge.answer.join(', ')}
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
      {open?.kind === 'hint' && (
        <HintDialog
          assist={assist}
          onClose={() => setOpen(null)}
          onUse={(q) => {
            setOpen(null);
            setWriting(null);
            pick.use(q);
          }}
        />
      )}
      {open?.kind === 'tutorial' && (
        <Tutorial
          onClose={() => {
            setOpen(null);
            if (!settings.seenTutorial)
              onSettings({ seenTutorial: true });
          }}
        />
      )}
      {open?.kind === 'log' && (
        <Dialog title="Log" onClose={() => setOpen(null)}>
          {log.length === 0 && <p>Nothing has happened yet.</p>}
          <ol className="log">
            {log.map((entry, i) => (
              <li key={i}>{entry.text}</li>
            ))}
          </ol>
        </Dialog>
      )}
      {open?.kind === 'menu' && (
        <Dialog
          title="Menu"
          onClose={() => setOpen(null)}
          actions={
            <>
              <button type="button" onClick={onLeave}>
                Leave (your game is saved)
              </button>
              {playing && settings.assist >= ASSIST.bookkeeping && (
                <button
                  type="button"
                  onClick={() => {
                    notepad.check();
                    setOpen(null);
                  }}
                >
                  Check my notes
                </button>
              )}
              <button type="button" onClick={() => setOpen({ kind: 'tutorial' })}>
                How to play
              </button>
              <button type="button" onClick={() => setOpen({ kind: 'log' })}>
                Log
              </button>
            </>
          }
        >
          <SettingsForm settings={settings} onChange={onSettings} />
          <AppearanceChoice settings={settings} onChange={onSettings} />
          <CopyDealLink deal={{ seed: game.seed, players: game.config.players }} />
          {over && (
            <button type="button" className="link" onClick={() => onAgain(game.seed)}>
              Play this deal again
            </button>
          )}
        </Dialog>
      )}
      {open?.kind === 'confirm' && draft && (
        <Dialog
          title="Declare?"
          onClose={() => setOpen(null)}
          actions={
            <>
              <button type="button" onClick={() => setOpen(null)}>
                Go back
              </button>
              <button
                type="button"
                className="primary"
                onClick={() => {
                  const hand = completeHand(draft);
                  if (hand)
                    game.declare(hand);
                  setOpen(null);
                  setDraft(null);
                }}
              >
                Declare
              </button>
            </>
          }
        >
          <p className="declare-numbers">{draft.join('  ')}</p>
          {settings.assist >= ASSIST.deductions && (
            <DeclareAdvice candidates={assist.candidates} hand={draft} />
          )}
          <p>You get one guess per game. If any number is wrong, you are out.</p>
        </Dialog>
      )}
      {upright && <TurnPrompt onLeave={onLeave} />}
    </main>
  );
}
