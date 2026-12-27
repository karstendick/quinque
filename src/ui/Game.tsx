import { useEffect, useRef, useState } from 'react';
import { ASSIST, adviseDeclaration, explain, sameQuestion, wronglyCrossed } from '../engine/coach';
import { checkDeclaration, isPlaying } from '../engine/rules';
import { color, completeHand } from '../engine/tiles';
import type { Clue, PlayerId, Question, Slot, Tile } from '../engine/types';
import { Board, type CellState } from './Board';
import { CopyDealLink } from './CopyDealLink';
import { Dialog } from './Dialog';
import { HintDialog } from './HintDialog';
import { OpponentDialog, Opponents } from './Opponents';
import { PoolRow } from './PoolRow';
import { SettingsForm } from './SettingsForm';
import { Stand } from './Stand';
import { TurnPrompt } from './TurnPrompt';
import type { Settings } from './settings';
import type { SoloGame } from './store';
import {
  bitsText,
  clueText,
  colorName,
  ordinal,
  plural,
  questionText,
  reasonText,
  splitText,
  turnText,
} from './text';
import { useAssist } from './useAssist';
import { useLandscapeRequest, useUpright } from './usePlayShell';

type Open =
  | { kind: 'opponent'; id: PlayerId }
  | { kind: 'log' | 'menu' | 'clues' | 'confirm' | 'hint' }
  | null;

/** Something the app says in answer to a tap, until the next move. */
interface Remark {
  at: number; // log length when it was said
  text: string;
  clue?: Clue;
  flagged?: readonly Tile[];
}

const FINISH_MS = 500;

/** Puts a number in the slot of its color, or takes it out if it is already there. */
function writeNumber(
  answers: readonly (Tile | null)[],
  colors: readonly number[],
  n: Tile,
): (Tile | null)[] {
  const slot = colors.indexOf(color(n));
  return answers.map((old, i) => (i === slot ? (old === n ? null : n) : old));
}

function DeclareAdvice({ fitting, fits }: { fitting: number; fits: boolean }) {
  if (!fits)
    return <p className="notice">These numbers do not fit what you know.</p>;
  if (fitting === 1)
    return null;
  return <p className="notice">{plural(fitting, 'hand')} still fit, and this is one of them.</p>;
}

export function Game({
  game,
  settings,
  onSettings,
  onLeave,
  onAgain,
}: {
  game: SoloGame;
  settings: Settings;
  onSettings: (change: Partial<Settings>) => void;
  onLeave: () => void;
  onAgain: (seed: number | null) => void;
}) {
  const { view, names, log, notes } = game;
  const [open, setOpen] = useState<Open>(null);
  const [selected, setSelected] = useState<Tile | null>(null);
  const [target, setTarget] = useState<Slot | 'notch' | null>(null);
  const [writing, setWriting] = useState<Slot | null>(null);
  const [draft, setDraft] = useState<readonly (Tile | null)[] | null>(null); // while declaring
  const [error, setError] = useState<string | null>(null);
  const [saying, setRemark] = useState<Remark | null>(null);
  const [hintAt, setHintAt] = useState(-1); // log length when a hint was last opened
  const upright = useUpright();
  useLandscapeRequest();

  const assist = useAssist(view, settings.assist);
  const { onlyHand } = assist;
  const { recordAssist } = game;
  useEffect(() => recordAssist(settings.assist), [recordAssist, settings.assist]);
  const remark = saying?.at === log.length ? saying : null;
  const say = (r: Omit<Remark, 'at'>) => setRemark({ ...r, at: log.length });

  const playing = isPlaying(view);
  const over = view.phase === 'over';
  const myTurn = playing && view.toAct === view.me;
  const asking = myTurn && view.phase === 'ask' && !draft;
  const waiting = playing && game.windowOpen && !(myTurn && view.phase === 'ask');
  const canReveal = myTurn && view.phase === 'reveal' && !waiting && !draft;
  const tile = asking && selected !== null && view.pool.includes(selected) ? selected : null;
  const question: Question | null =
    tile === null || target === null
      ? null
      : target === 'notch'
        ? { kind: 'categorize', tile }
        : { kind: 'compare', tile, slot: target };
  const last = log[log.length - 1];
  const newest = view.phase === 'ask' ? (view.pool.at(-1) ?? null) : null;

  const coaching = settings.assist === ASSIST.coach && playing;
  const hinting = coaching && (settings.alwaysHint || hintAt === log.length);
  const rated = question && assist.questions.find((q) => sameQuestion(q.question, question));

  // Live pacing: move on by itself after a pause, the same length whatever the bots know.
  const live = settings.pacing === 'live' && playing && game.windowOpen;
  const clock = live && !draft && !upright;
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

  const clearSelection = () => {
    setSelected(null);
    setTarget(null);
  };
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

  const checkNotes = () => {
    const flagged = wronglyCrossed(notes.crossed, assist.candidates);
    say({
      flagged,
      text:
        flagged.length === 0
          ? 'Nothing you crossed out is still possible.'
          : `Still possible: ${flagged.join(', ')}.`,
    });
  };

  const tapNumber = (n: Tile) => {
    setRemark(null);
    if (draft) {
      setError(null);
      setDraft(writeNumber(draft, view.myColors, n));
    } else if (writing !== null) {
      game.setNotes({ ...notes, answers: writeNumber(notes.answers, view.myColors, n) });
    } else if (settings.assist >= ASSIST.deductions && assist.crossed.has(n)) {
      const why = explain(view, n);
      if (why) {
        const clue = why.kind === 'clue' ? { clue: why.clue } : {};
        say({ text: reasonText(n, why, names, view.me), ...clue });
      }
    } else {
      const crossed = notes.crossed.includes(n)
        ? notes.crossed.filter((x) => x !== n)
        : [...notes.crossed, n];
      game.setNotes({ ...notes, crossed });
    }
  };
  const answers = view.myHand ?? draft ?? notes.answers;
  const cell = (n: Tile): CellState => ({
    crossed: notes.crossed.includes(n),
    auto: assist.crossed.has(n),
    flagged: remark?.flagged?.includes(n) ?? false,
    picked: answers.includes(n),
  });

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
    if (assist.onlyHand)
      return `Only one hand fits. ${last?.text ?? ''}`;
    if (tile !== null)
      return `Use ${tile}: tap a notch or one of your tiles.`;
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
        clearSelection();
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
          setTarget(null);
          setSelected(n === tile ? null : n);
        }}
        onReveal={(c) => {
          clearSelection();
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
        highlight={remark?.clue ?? null}
        targeting={tile !== null}
        target={target}
        activeSlot={tile === null && !draft ? writing : null}
        onNotch={() => (tile !== null ? setTarget('notch') : setOpen({ kind: 'clues' }))}
        onSlot={(s) => {
          if (tile !== null)
            setTarget(s);
          else if (!draft && !view.myHand)
            setWriting(writing === s ? null : s);
          else
            setOpen({ kind: 'clues' });
        }}
      />

      <Board
        label={draft || writing !== null ? 'Choose numbers' : 'Notepad: tap to cross out'}
        mode={draft || writing !== null ? 'pick' : 'cross'}
        cell={cell}
        onTap={tapNumber}
      />

      <aside className="side">
        <p className={`status ${error ? 'error' : ''}`} role={error ? 'alert' : undefined}>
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
            {question && (
              <button
                type="button"
                className="primary"
                onClick={() => {
                  clearSelection();
                  game.ask(question);
                }}
              >
                Ask
              </button>
            )}
            {waiting && (
              <button type="button" className="primary" onClick={step}>
                Continue
              </button>
            )}
            <div className="side-row">
              {onlyHand && !onlyHand.every((n, i) => n === notes.answers[i]) ? (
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
                  <button type="button" aria-label="Check my notes" onClick={checkNotes}>
                    Check
                  </button>
                )
              )}
              <button
                type="button"
                onClick={() => {
                  clearSelection();
                  setWriting(null);
                  setDraft(notes.answers);
                }}
              >
                Declare
              </button>
            </div>
          </>
        ) : over ? (
          <button type="button" className="primary" onClick={() => onAgain(null)}>
            Play again
          </button>
        ) : (
          <>
            {!game.finishing && (
              <button type="button" className="primary" onClick={game.finish}>
                Finish without me
              </button>
            )}
            <button type="button" onClick={() => onAgain(null)}>
              New game
            </button>
          </>
        )}
      </aside>

      <p className="sr-only" role="status" aria-live="polite">
        {last?.text} {over && status()}
      </p>

      {open?.kind === 'opponent' && (
        <OpponentDialog
          view={view}
          id={open.id}
          name={names[open.id]!}
          onClose={() => setOpen(null)}
        />
      )}
      {open?.kind === 'clues' && (
        <Dialog title="Your clues" onClose={() => setOpen(null)}>
          {(view.clues[view.me] ?? []).length === 0 && <p>No clues yet.</p>}
          <ol className="clue-list">
            {(view.clues[view.me] ?? []).map((c) => (
              <li key={c.tile}>{clueText(c)}</li>
            ))}
          </ol>
        </Dialog>
      )}
      {open?.kind === 'hint' && (
        <HintDialog
          assist={assist}
          onClose={() => setOpen(null)}
          onUse={(q) => {
            setOpen(null);
            setWriting(null);
            setSelected(q.tile);
            setTarget(q.kind === 'compare' ? q.slot : 'notch');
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
                    checkNotes();
                    setOpen(null);
                  }}
                >
                  Check my notes
                </button>
              )}
              <button type="button" onClick={() => setOpen({ kind: 'log' })}>
                Log
              </button>
            </>
          }
        >
          <SettingsForm settings={settings} onChange={onSettings} />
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
            <DeclareAdvice {...adviseDeclaration(assist.candidates, draft)} />
          )}
          <p>You get one guess per game. If any number is wrong, you are out.</p>
        </Dialog>
      )}
      {upright && <TurnPrompt onLeave={onLeave} />}
    </main>
  );
}
