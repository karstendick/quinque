import { useEffect, useMemo, useRef, useState } from 'react';
import { ASSIST, sameQuestion } from '../engine/coach';
import { must } from '../engine/must';
import { isPlaying, visibleTiles } from '../engine/rules';
import { type TableEvent, type TableReplay, opponentCandidates, replayTable, suspects } from '../engine/table';
import { color, playerIds } from '../engine/tiles';
import type { Notch, PlayerId, PlayerView } from '../engine/types';
import { Board } from './Board';
import { Choice } from './Choice';
import { CluesDialog } from './CluesDialog';
import { DeclareAdvice } from './DeclareAdvice';
import { Dialog } from './Dialog';
import { AnswerDialog, DeclareDialog, EditEventDialog, TheirQuestionDialog } from './EventForm';
import { HintDialog } from './HintDialog';
import { NudgeButtons } from './NudgeButtons';
import { OpponentDialog, Opponents } from './Opponents';
import { PoolRow } from './PoolRow';
import { QuestionChoice } from './QuestionChoice';
import { AppearanceChoice, AssistChoice } from './SettingsForm';
import { Stand } from './Stand';
import { TurnPrompt } from './TurnPrompt';
import { NO_ANSWERS, type Notes } from './notes';
import type { Settings } from './settings';
import type { TableAction, TableGameStore, TableSession } from './tableStore';
import {
  bitsText,
  colorName,
  eventText,
  nameOf,
  ordinal,
  pickText,
  plural,
  questionText,
  splitText,
  turnText,
} from './text';
import { useAssist } from './useAssist';
import { useAwake } from './useAwake';
import { useFocusFallback } from './useFocus';
import { useNotepad } from './useNotepad';
import { useNudge } from './useNudge';
import { useLandscapeRequest, useUpright } from './usePlayShell';
import { useQuestionPick } from './useQuestionPick';

type Open =
  | { kind: 'opponent'; id: PlayerId }
  | { kind: 'edit' | 'their-question'; index: number }
  | { kind: 'history' | 'menu' | 'hint' | 'answer' | 'declare' | 'trouble' }
  | { kind: 'clues'; notch: Notch | null }
  | null;

/** Follows a physical game: the user enters what happens, and the app reasons from their seat. */
export function TableGame({
  session,
  replay,
  store,
  settings,
  onSettings,
  onLeave,
  onNew,
  onReview,
  onEditSetup,
}: {
  session: TableSession;
  replay: TableReplay;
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
  const { error } = replay;
  const view = useMemo(
    (): PlayerView =>
      turn !== null && replay.view.phase === 'reveal' ? { ...replay.view, toAct: turn } : replay.view,
    [replay, turn],
  );
  const me = view.me;

  const [open, setOpen] = useState<Open>(null);
  const [notesAt, setNotesAt] = useState(-1); // log length when the board was switched to notes
  const [hintAt, setHintAt] = useState(-1);
  const upright = useUpright();
  useLandscapeRequest();
  useAwake();

  const assist = useAssist(view, settings.assist);
  const { onlyHand } = assist;
  useEffect(() => {
    dispatch({ type: 'assist', level: settings.assist });
  }, [dispatch, settings.assist]);
  const setNotes = (next: Notes) => dispatch({ type: 'notes', notes: next });
  const notepad = useNotepad({
    view,
    names,
    assist,
    notes,
    setNotes,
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
  const nudge = useNudge({
    view,
    notes,
    setNotes,
    available: settings.assist === ASSIST.nudges && playing && !trouble && myTurn && revealing,
    speaksUp: true,
    moment: events.length,
  });
  const pick = useQuestionPick(view, asking && myTurn);
  const { tile, question } = pick;
  const { toAct, winner } = view;
  const actor = toAct === null ? '' : nameOf(names, toAct);
  const active = playerIds(names.length).filter((p) => !view.eliminated.includes(p));

  const lastEvent = events[events.length - 1];
  // The answer to the user's own question, until the next entry.
  const justAnswered = lastEvent?.type === 'myClue' ? (view.clues[me]?.slice(-1) ?? []) : [];
  const unrecorded =
    live && lastEvent?.type === 'theirQuestion' && !lastEvent.question
      ? { index: events.length - 1, player: lastEvent.player }
      : null;
  const coaching = settings.assist === ASSIST.coach && playing && !trouble;
  const hinting = coaching && (settings.alwaysHint || hintAt === events.length);
  const rated = question && assist.questions.find((q) => sameQuestion(q.question, question));
  const seen = useMemo(() => visibleTiles(view), [view]);

  const showCounts = settings.assist >= ASSIST.deductions && live;
  const counts = useMemo(() => {
    const out = new Map<PlayerId, number>();
    if (!showCounts)
      return out;
    for (const o of view.others) {
      if (!view.eliminated.includes(o.id))
        out.set(o.id, opponentCandidates(view, o.id).count);
    }
    return out;
  }, [showCounts, view]);
  const solved = [...counts].filter(([, n]) => n === 1).map(([p]) => nameOf(names, p));

  const add = (event: TableEvent) => {
    pick.clear();
    dispatch({ type: 'add', event });
  };
  const change = (action: TableAction) => {
    dispatch(action);
    setOpen(null);
  };

  const status = (): string => {
    if (error)
      return `Entry ${error.index + 1} cannot be right. ${error.message}`;
    if (winner !== null)
      return winner === me ? 'You win!' : `${nameOf(names, winner)} wins.`;
    if (toAct === null)
      return '';
    if (question) {
      return rated
        ? `${questionText(question)}? ${bitsText(rated.bits)}, ${ordinal(rated.rank)} of ${rated.of}. Splits ${splitText(rated)}.`
        : `${questionText(question)}?`;
    }
    if (trouble)
      return 'No hand fits. Something was entered or answered wrongly.';
    if (remark)
      return remark.text;
    if (tile !== null)
      return pickText(tile, pick.kind);
    if (writing !== null)
      return 'Tap a number to write it on your stand.';
    if (nudge.text !== null)
      return nudge.text;
    const lead = assist.onlyHand ? 'Only one hand fits. ' : '';
    if (asking) {
      const top = hinting ? assist.questions[0] : undefined;
      if (!myTurn)
        return `${lead}Tap the pool tile ${actor} used.`;
      return lead + (top ? `Try: ${questionText(top.question).toLowerCase()}.` : 'Pick a pool tile.');
    }
    const best = hinting && myTurn ? assist.reveals[0] : undefined;
    if (!entering)
      return `${lead}${turnText(names, toAct)}. Tap to cross out.`;
    if (best)
      return `${lead}Try revealing ${colorName(best.color)}, then tap the tile.`;
    return `${lead}${turnText(names, toAct)}. Tap the tile ${myTurn ? 'you' : 'they'} reveal.`;
  };

  const statusRef = useRef<HTMLParagraphElement>(null);
  useFocusFallback(statusRef, session);

  const openCount = open?.kind === 'opponent' ? counts.get(open.id) : undefined;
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
        if (e.key !== 'Escape' || open)
          return;
        pick.cancel();
        setWriting(null);
      }}
    >
      <Opponents
        view={view}
        names={names}
        badge={(id) => {
          const count = counts.get(id);
          return count === undefined ? null : `≤ ${plural(count, 'hand')}`;
        }}
        onOpen={(id) => setOpen({ kind: 'opponent', id })}
      />
      <PoolRow
        view={view}
        selected={tile}
        newest={asking ? (view.pool.at(-1) ?? null) : null}
        canPick={asking}
        canReveal={false}
        bestColor={hinting && revealing && myTurn ? (assist.reveals[0]?.color ?? null) : null}
        onPick={(n) => {
          setWriting(null);
          notepad.say(null);
          if (myTurn)
            pick.pickTile(n);
          else if (toAct !== null)
            add({ type: 'theirQuestion', player: toAct, tile: n, question: null });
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
        highlight={remark?.clues ?? nudge.clues ?? justAnswered}
        clues={view.clues[me] ?? []}
        targeting={tile !== null}
        comparing={pick.kind === 'compare'}
        target={question?.kind === 'compare' ? question.slot : null}
        activeSlot={tile === null ? writing : null}
        onNotch={(notch) => setOpen({ kind: 'clues', notch })}
        onSlot={(s) => {
          if (tile !== null)
            pick.chooseSlot(s);
          else
            setWriting(writing === s ? null : s);
        }}
      />
      <Board
        label={entering ? 'Tap the revealed tile' : 'Notepad: tap to cross out'}
        mode={entering || writing !== null ? 'pick' : 'cross'}
        cell={(n) => ({
          ...notepad.cell(n, entering ? NO_ANSWERS : notes.answers),
          missed: nudge.answer.includes(n),
          disabled:
            entering && (seen.has(n) || view.supplyCounts[color(n)] <= 0),
        })}
        onTap={(n) => {
          if (!entering)
            notepad.tap(n);
          else if (toAct !== null)
            add({ type: 'reveal', player: toAct, tile: n });
        }}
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
        ) : trouble && tile === null ? (
          <button type="button" className="primary" onClick={() => setOpen({ kind: 'trouble' })}>
            Find the mistake
          </button>
        ) : null}
        {tile !== null && (
          <QuestionChoice tile={tile} value={pick.kind} onChange={pick.chooseKind} />
        )}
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
          tile === null &&
          !trouble &&
          (nudge.text !== null ? (
            <NudgeButtons
              nudge={nudge}
              onNext={() => {
                setWriting(null);
                notepad.say(null);
                // The next taps cross out the answer, rather than enter a revealed tile.
                if (nudge.step === 'where')
                  setNotesAt(events.length);
                nudge.next();
              }}
            />
          ) : (
            <div className="side-row">
              {coaching && onlyHand &&
              !onlyHand.every((n, i) => n === notes.answers[i]) ? (
                  <button
                    type="button"
                    onClick={() =>
                      dispatch({ type: 'notes', notes: { ...notes, answers: onlyHand } })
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
                    aria-label={`Asked? Add ${nameOf(names, unrecorded.player)}’s question`}
                    onClick={() => setOpen({ kind: 'their-question', index: unrecorded.index })}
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
          ))
        )}
        <div className="side-row">
          {question ? (
            <button
              key="answer" // its own button, so focus never slides onto Undo
              type="button"
              className="primary"
              onClick={() => setOpen({ kind: 'answer' })}
            >
              Enter answer
            </button>
          ) : (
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
          )}
          {live && (
            <button type="button" onClick={() => setOpen({ kind: 'declare' })}>
              Declare
            </button>
          )}
        </div>
      </aside>

      <p className="sr-only" role="status" aria-live="polite">
        {nudge.answer.join(', ')}
      </p>

      {open?.kind === 'opponent' && (
        <OpponentDialog view={view} id={open.id} name={nameOf(names, open.id)} onClose={() => setOpen(null)}>
          {openCount !== undefined && (
            <p>
              At most {plural(openCount, 'hand')} left. You have{' '}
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
        <CluesDialog
          clues={view.clues[me] ?? []}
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
          name={nameOf(names, theirs.player)}
          hand={must(setup.hands[theirs.player])}
          tile={theirs.tile}
          onClose={() => setOpen(null)}
          onPick={(q) => {
            const event = { ...theirs, question: q };
            if (q) {
              change({ type: 'replace', index: open.index, event });
              notepad.say({ text: eventText(event, setup) });
            } else
              setOpen(null);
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
          active={playerIds(names.length)}
          initial={editing}
          onClose={() => setOpen({ kind: 'history' })}
          onSave={(event) => change({ type: 'replace', index: open.index, event })}
        />
      )}
      {open?.kind === 'edit' && editing && editing.type !== 'declare' && (
        <EditEventDialog
          event={editing}
          names={names}
          before={replayTable(setup, events.slice(0, open.index)).view}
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
              options={active.map((p) => ({ value: p, label: nameOf(names, p) }))}
            />
          )}
          <AssistChoice settings={settings} onChange={onSettings} />
          <AppearanceChoice settings={settings} onChange={onSettings} />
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
                <span>{eventText(must(events[i]), setup)}</span>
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
