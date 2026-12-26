import { useEffect, useMemo, useRef, useState } from 'react';
import { ASSIST, sameQuestion } from '../engine/coach';
import { isPlaying, visibleTiles } from '../engine/rules';
import { type TableEvent, opponentCandidates, runTable, suspects } from '../engine/table';
import { color } from '../engine/tiles';
import type { PlayerId, PlayerView } from '../engine/types';
import { Board } from './Board';
import { Choice } from './Choice';
import { DeclareAdvice } from './DeclareAdvice';
import { Dialog } from './Dialog';
import { AnswerDialog, DeclareDialog, EditEventDialog, TheirQuestionDialog } from './EventForm';
import { HintDialog } from './HintDialog';
import { OpponentDialog, Opponents } from './Opponents';
import { PoolRow } from './PoolRow';
import { AssistChoice } from './SettingsForm';
import { Stand } from './Stand';
import { TurnPrompt } from './TurnPrompt';
import { NO_ANSWERS } from './notes';
import type { Settings } from './settings';
import type { TableAction, TableGameStore, TableSession } from './tableStore';
import {
  bitsText,
  clueText,
  colorName,
  eventText,
  ordinal,
  plural,
  questionText,
  splitText,
  turnText,
} from './text';
import { useAssist } from './useAssist';
import { useAwake } from './useAwake';
import { useFocusFallback } from './useFocus';
import { useNotepad } from './useNotepad';
import { useLandscapeRequest, useUpright } from './usePlayShell';
import { useQuestionPick } from './useQuestionPick';

type Open =
  | { kind: 'opponent'; id: PlayerId }
  | { kind: 'edit' | 'their-question'; index: number }
  | { kind: 'history' | 'menu' | 'clues' | 'hint' | 'answer' | 'declare' | 'trouble' }
  | null;

/** Follows a physical game: the user enters what happens, and the app reasons from their seat. */
export function TableGame({
  session,
  store,
  settings,
  onSettings,
  onLeave,
  onNew,
  onReview,
  onEditSetup,
}: {
  session: TableSession;
  store: TableGameStore;
  settings: Settings;
  onSettings: (change: Partial<Settings>) => void;
  onLeave: () => void;
  onNew: () => void;
  onReview: () => void;
  onEditSetup: () => void;
}) {
  const { setup, events, notes } = session;
  const { dispatch, turn } = store;
  const names = setup.players;
  const run = store.run!;
  const { error } = run;
  const view = useMemo(
    (): PlayerView =>
      turn !== null && run.view.phase === 'reveal' ? { ...run.view, toAct: turn } : run.view,
    [run, turn],
  );
  const me = view.me;

  const [open, setOpen] = useState<Open>(null);
  const [notesAt, setNotesAt] = useState(-1); // log length when the board was switched to notes
  const [hintAt, setHintAt] = useState(-1);
  const upright = useUpright();
  useLandscapeRequest();
  useAwake();

  const assist = useAssist(view, settings.assist);
  useEffect(() => {
    dispatch({ type: 'assist', level: settings.assist });
  }, [dispatch, settings.assist]);
  const notepad = useNotepad({
    view,
    names,
    assist,
    notes,
    setNotes: (next) => dispatch({ type: 'notes', notes: next }),
    moment: events.length,
  });
  const { remark, writing, setWriting } = notepad;

  const over = view.phase === 'over';
  const live = !over && !error;
  const playing = isPlaying(view) && !error;
  const trouble = playing && assist.candidates.count === 0;
  const myTurn = live && view.toAct === me;
  const revealing = live && view.phase === 'reveal';
  const entering = revealing && notesAt !== events.length && writing === null;
  const asking = live && view.phase === 'ask';
  const pick = useQuestionPick(view, asking && myTurn);
  const { tile, question } = pick;
  const actor = view.toAct === null ? '' : names[view.toAct]!;
  const active = names.map((_, p) => p as PlayerId).filter((p) => !view.eliminated.includes(p));

  const lastEvent = events[events.length - 1];
  const unrecorded =
    live && lastEvent?.type === 'theirQuestion' && !lastEvent.question ? events.length - 1 : null;
  const coaching = settings.assist === ASSIST.coach && playing && !trouble;
  const hinting = coaching && (settings.alwaysHint || hintAt === events.length);
  const rated = question && assist.questions.find((q) => sameQuestion(q.question, question));
  const seen = useMemo(() => visibleTiles(view), [view]);

  const showCounts = settings.assist >= ASSIST.deductions && live;
  const counts = useMemo(() => {
    const out = new Map<PlayerId, number>();
    if (!showCounts) return out;
    for (const o of view.others) {
      if (!view.eliminated.includes(o.id)) out.set(o.id, opponentCandidates(view, o.id).count);
    }
    return out;
  }, [showCounts, view]);
  const solved = [...counts].filter(([, n]) => n === 1).map(([p]) => names[p]!);

  const add = (event: TableEvent) => {
    pick.clear();
    dispatch({ type: 'add', event });
  };
  const change = (action: TableAction) => {
    dispatch(action);
    setOpen(null);
  };

  const status = (): string => {
    if (error) return `Entry ${error.index + 1} cannot be right. ${error.message}`;
    if (over) return view.winner === me ? 'You win!' : `${names[view.winner!]} wins.`;
    if (question) {
      return rated
        ? `${questionText(question)}? ${bitsText(rated.bits)}, ${ordinal(rated.rank)} of ${rated.of}. Splits ${splitText(rated)}.`
        : `${questionText(question)}?`;
    }
    if (trouble) return 'No hand fits. Something was entered or answered wrongly.';
    if (remark) return remark.text;
    if (tile !== null) return `Use ${tile}: tap a notch or one of your tiles.`;
    if (writing !== null) return 'Tap a number to write it on your stand.';
    const lead = assist.onlyHand ? 'Only one hand fits. ' : '';
    if (asking) {
      const top = hinting ? assist.questions[0] : undefined;
      if (!myTurn) return `${lead}Tap the pool tile ${actor} used.`;
      return lead + (top ? `Try: ${questionText(top.question).toLowerCase()}.` : 'Pick a pool tile.');
    }
    const best = hinting && myTurn ? assist.reveals[0] : undefined;
    if (!entering) return `${lead}${turnText(names, view.toAct!)}. Tap to cross out.`;
    if (best) return `${lead}Try revealing ${colorName(best.color)}, then tap the tile.`;
    return `${lead}${turnText(names, view.toAct!)}. Tap the tile ${myTurn ? 'you' : 'they'} reveal.`;
  };

  const statusRef = useRef<HTMLParagraphElement>(null);
  useFocusFallback(statusRef, session);

  const history = (
    <ol className="log history">
      {events.map((e, i) => (
        <li key={i} className={error?.index === i ? 'bad' : ''}>
          <span>
            {eventText(e, setup)}
            {error?.index === i && <strong> {error.message}</strong>}
          </span>
          <span className="row-actions">
            <button type="button" onClick={() => setOpen({ kind: 'edit', index: i })}>
              Edit
            </button>
            <button
              type="button"
              aria-label={`Remove entry ${i + 1}`}
              onClick={() => dispatch({ type: 'remove', index: i })}
            >
              ✕
            </button>
          </span>
        </li>
      ))}
    </ol>
  );

  const editing = open?.kind === 'edit' ? events[open.index] : undefined;
  const theirs = open?.kind === 'their-question' ? events[open.index] : undefined;

  return (
    <main
      className="play"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || open) return;
        pick.clear();
        setWriting(null);
      }}
    >
      <Opponents
        view={view}
        names={names}
        badge={(id) => (counts.has(id) ? `≤ ${plural(counts.get(id)!, 'hand')}` : null)}
        onOpen={(id) => setOpen({ kind: 'opponent', id })}
      />
      <PoolRow
        view={view}
        selected={tile}
        newest={asking ? view.pool[view.pool.length - 1]! : null}
        canPick={asking}
        canReveal={false}
        bestColor={hinting && revealing && myTurn ? (assist.reveals[0]?.color ?? null) : null}
        onPick={(n) => {
          setWriting(null);
          if (myTurn) pick.pickTile(n);
          else add({ type: 'theirQuestion', player: view.toAct!, tile: n, question: null });
        }}
        onReveal={() => {}}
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
        numbers={notes.answers}
        fits={assist.fits}
        highlight={remark?.clue ?? null}
        clues={view.clues[me] ?? []}
        targeting={tile !== null}
        target={pick.target}
        activeSlot={tile === null ? writing : null}
        onNotch={() => (tile !== null ? pick.setTarget('notch') : setOpen({ kind: 'clues' }))}
        onSlot={(s) => {
          if (tile !== null) pick.setTarget(s);
          else setWriting(writing === s ? null : s);
        }}
      />
      <Board
        label={entering ? 'Tap the revealed tile' : 'Notepad: tap to cross out'}
        mode={entering || writing !== null ? 'pick' : 'cross'}
        cell={(n) => ({
          ...notepad.cell(n, entering ? NO_ANSWERS : notes.answers),
          disabled:
            entering && (seen.has(n) || (view.supplyCounts[color(n)] ?? 0) <= 0),
        })}
        onTap={(n) =>
          entering ? add({ type: 'reveal', player: view.toAct!, tile: n }) : notepad.tap(n)
        }
      />

      <aside className="side">
        <p
          ref={statusRef}
          tabIndex={-1}
          className={`status ${error || trouble ? 'error' : ''}`}
          role="status"
        >
          {status()}
        </p>
        {!question && assist.fits && !trouble && (
          <p className="remaining">{plural(assist.candidates.count, 'hand')} left</p>
        )}
        {!question && solved.length > 0 && (
          <p className="remaining alert">{solved.join(' and ')} can work out their hand now</p>
        )}
        {error ? (
          <button type="button" className="primary" onClick={() => setOpen({ kind: 'history' })}>
            Correct it
          </button>
        ) : question ? (
          <button type="button" className="primary" onClick={() => setOpen({ kind: 'answer' })}>
            Enter answer
          </button>
        ) : trouble ? (
          <button type="button" className="primary" onClick={() => setOpen({ kind: 'trouble' })}>
            Find the mistake
          </button>
        ) : null}
        {over ? (
          <>
            <button type="button" className="primary" onClick={onReview}>
              Review
            </button>
            <button type="button" onClick={onNew}>
              New game
            </button>
          </>
        ) : (
          live &&
          !question &&
          !trouble && (
            <div className="side-row">
              {coaching && assist.onlyHand &&
              !assist.onlyHand.every((n, i) => n === notes.answers[i]) ? (
                <button
                  type="button"
                  onClick={() =>
                    dispatch({ type: 'notes', notes: { ...notes, answers: assist.onlyHand! } })
                  }
                >
                  Fill in
                </button>
              ) : coaching && myTurn ? (
                <button
                  type="button"
                  onClick={() => {
                    setHintAt(events.length);
                    setOpen({ kind: 'hint' });
                  }}
                >
                  Hint
                </button>
              ) : unrecorded !== null ? (
                <button
                  type="button"
                  className="primary"
                  aria-label={`Asked? Add ${names[(lastEvent as { player: PlayerId }).player]}’s question`}
                  onClick={() => setOpen({ kind: 'their-question', index: unrecorded })}
                >
                  Asked?
                </button>
              ) : (
                playing &&
                settings.assist >= ASSIST.bookkeeping && (
                  <button type="button" aria-label="Check my notes" onClick={notepad.check}>
                    Check
                  </button>
                )
              )}
              {revealing && (
                <button
                  type="button"
                  aria-label={entering ? 'Notes: use the board as a notepad' : 'Enter tiles on the board'}
                  onClick={() => {
                    setWriting(null);
                    setNotesAt(entering ? events.length : -1);
                  }}
                >
                  {entering ? 'Notes' : 'Enter'}
                </button>
              )}
            </div>
          )
        )}
        <div className="side-row">
          <button
            type="button"
            disabled={events.length === 0}
            onClick={() => {
              pick.clear();
              dispatch({ type: 'undo' });
            }}
          >
            Undo
          </button>
          {live && (
            <button type="button" onClick={() => setOpen({ kind: 'declare' })}>
              Declare
            </button>
          )}
        </div>
      </aside>

      {open?.kind === 'opponent' && (
        <OpponentDialog view={view} id={open.id} name={names[open.id]!} onClose={() => setOpen(null)}>
          {counts.has(open.id) && (
            <p>
              At most {plural(counts.get(open.id)!, 'hand')} left. You have{' '}
              {assist.candidates.count.toLocaleString('en')}.
              <span className="hint-text">
                They can also see your tiles, and may have asked questions that were not recorded,
                so the true number can be lower.
              </span>
            </p>
          )}
          {revealing && active.includes(open.id) && view.toAct !== open.id && (
            <button
              type="button"
              onClick={() => {
                store.setTurn(open.id);
                setOpen(null);
              }}
            >
              It is {names[open.id]}’s turn
            </button>
          )}
        </OpponentDialog>
      )}
      {open?.kind === 'clues' && (
        <Dialog title="Your clues" onClose={() => setOpen(null)}>
          {(view.clues[me] ?? []).length === 0 && <p>No clues yet.</p>}
          <ol className="clue-list">
            {(view.clues[me] ?? []).map((c) => (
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
            pick.use(q);
          }}
        />
      )}
      {open?.kind === 'answer' && question && (
        <AnswerDialog
          question={question}
          onClose={() => setOpen(null)}
          onAnswer={(clue) => {
            setOpen(null);
            add({ type: 'myClue', clue });
          }}
        />
      )}
      {open?.kind === 'their-question' && theirs?.type === 'theirQuestion' && (
        <TheirQuestionDialog
          name={names[theirs.player]!}
          hand={setup.hands[theirs.player]!}
          tile={theirs.tile}
          onClose={() => setOpen(null)}
          onPick={(q) => {
            const event = { ...theirs, question: q };
            if (q) {
              change({ type: 'replace', index: open.index, event });
              notepad.say({ text: eventText(event, setup) });
            } else setOpen(null);
          }}
        />
      )}
      {open?.kind === 'declare' && (
        <DeclareDialog
          names={names}
          me={me}
          active={active}
          initial={null}
          advice={(numbers) =>
            !playing || settings.assist < ASSIST.deductions || trouble ? null : numbers ? (
              <DeclareAdvice candidates={assist.candidates} hand={numbers} />
            ) : (
              <p className="notice">{plural(assist.candidates.count, 'hand')} still fit.</p>
            )
          }
          onClose={() => setOpen(null)}
          onSave={(event) => {
            setOpen(null);
            add(event);
          }}
        />
      )}
      {open?.kind === 'history' && (
        <Dialog title="History" onClose={() => setOpen(null)}>
          {events.length === 0 ? <p>Nothing entered yet.</p> : history}
        </Dialog>
      )}
      {open?.kind === 'edit' && editing?.type === 'declare' && (
        <DeclareDialog
          names={names}
          me={me}
          active={names.map((_, p) => p as PlayerId)}
          initial={editing}
          onClose={() => setOpen({ kind: 'history' })}
          onSave={(event) => change({ type: 'replace', index: open.index, event })}
        />
      )}
      {open?.kind === 'edit' && editing && editing.type !== 'declare' && (
        <EditEventDialog
          event={editing}
          names={names}
          before={runTable(setup, events.slice(0, open.index)).view}
          onClose={() => setOpen({ kind: 'history' })}
          onSave={(event) => change({ type: 'replace', index: open.index, event })}
        />
      )}
      {open?.kind === 'trouble' && trouble && (
        <TroubleDialog
          session={session}
          onEdit={(index) => setOpen({ kind: 'edit', index })}
          onEditSetup={onEditSetup}
          onClose={() => setOpen(null)}
        />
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
              <button type="button" onClick={onEditSetup}>
                Correct the setup
              </button>
              <button type="button" className="primary" onClick={() => setOpen({ kind: 'history' })}>
                History
              </button>
            </>
          }
        >
          {revealing && (
            <Choice
              legend="Whose turn is it?"
              value={view.toAct}
              onChange={(p) => store.setTurn(p)}
              options={active.map((p) => ({ value: p, label: names[p]! }))}
            />
          )}
          <AssistChoice settings={settings} onChange={onSettings} />
        </Dialog>
      )}
      {upright && <TurnPrompt onLeave={onLeave} />}
    </main>
  );
}

function TroubleDialog({
  session: { setup, events },
  onEdit,
  onEditSetup,
  onClose,
}: {
  session: TableSession;
  onEdit: (index: number) => void;
  onEditSetup: () => void;
  onClose: () => void;
}) {
  const found = suspects(setup, events);
  return (
    <Dialog
      title="No hand fits"
      onClose={onClose}
      actions={
        <button type="button" onClick={onEditSetup}>
          Correct the setup
        </button>
      }
    >
      {found.length === 0 ? (
        <p>
          No single entry explains it. Check your slot colors and the other players’ numbers in the
          setup.
        </p>
      ) : (
        <>
          <p>Taking back any one of these would make a hand possible again:</p>
          <ul className="log history">
            {found.map((i) => (
              <li key={i}>
                <span>{eventText(events[i]!, setup)}</span>
                <span className="row-actions">
                  <button type="button" onClick={() => onEdit(i)}>
                    Edit
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Dialog>
  );
}
