import { useEffect, useRef, useState } from 'react';
import { checkDeclaration, isPlaying } from '../engine/rules';
import { color, completeHand } from '../engine/tiles';
import type { PlayerId, Question, Slot, Tile } from '../engine/types';
import { Board, type CellState } from './Board';
import { CopyDealLink } from './CopyDealLink';
import { Dialog } from './Dialog';
import { OpponentDialog, Opponents } from './Opponents';
import { PoolRow } from './PoolRow';
import { SettingsForm } from './SettingsForm';
import { Stand } from './Stand';
import { TurnPrompt } from './TurnPrompt';
import type { Settings } from './settings';
import type { SoloGame } from './store';
import { clueText, questionText, turnText } from './text';
import { useLandscapeRequest, useUpright } from './usePlayShell';

type Open =
  | { kind: 'opponent'; id: PlayerId }
  | { kind: 'log' | 'menu' | 'clues' | 'confirm' }
  | null;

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
  const upright = useUpright();
  useLandscapeRequest();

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

  const tapNumber = (n: Tile) => {
    if (draft) {
      setError(null);
      setDraft(writeNumber(draft, view.myColors, n));
    } else if (writing !== null) {
      game.setNotes({ ...notes, answers: writeNumber(notes.answers, view.myColors, n) });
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
    if (question)
      return `${questionText(question)}?`;
    if (tile !== null)
      return `Use ${tile}: tap a notch or one of your tiles.`;
    if (asking)
      return `${last?.text ?? ''} Pick a pool tile.`;
    if (waiting)
      return last?.text ?? `${names[toAct]} goes first.`;
    if (writing !== null)
      return 'Tap a number to write it on your stand.';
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
          <p>You get one guess per game. If any number is wrong, you are out.</p>
        </Dialog>
      )}
      {upright && <TurnPrompt onLeave={onLeave} />}
    </main>
  );
}
