import { useState } from 'react';
import type { TableEvent } from '../engine/table';
import { NOTCHES, SLOTS, notchOf, dots, playerIds, toHand } from '../engine/tiles';
import type { Clue, Hand, Notch, PlayerId, PlayerView, Question, Slot, Tile } from '../engine/types';
import { Board } from './Board';
import { Choice } from './Choice';
import { Dialog } from './Dialog';
import { NumberPicker } from './NumberPicker';
import { QUESTION_NAMES, nameOf, plural, possessive } from './text';

const SLOT_OPTIONS = SLOTS.map((s) => ({ value: s, label: `Tile ${s + 1}` }));
const NOTCH_OPTIONS = NOTCHES.map((n) => ({ value: n, label: `${n} lower` }));
const SAME_OPTIONS = [
  { value: 'same', label: 'Same dots' },
  { value: 'different', label: 'Different dots' },
] as const;

/** The answer to the user's own question. */
export function AnswerDialog({
  question,
  onAnswer,
  onClose,
}: {
  question: Question;
  onAnswer: (clue: Clue) => void;
  onClose: () => void;
}) {
  return (
    <Dialog title="What was the answer?" onClose={onClose}>
      {question.kind === 'categorize' ? (
        <>
          <p>How many of your numbers are lower than {question.tile}?</p>
          <div className="big-options">
            {NOTCH_OPTIONS.map((o) => (
              <button
                key={o.value}
                type="button"
                aria-label={o.label}
                onClick={() =>
                  onAnswer({ kind: 'categorize', tile: question.tile, notch: o.value })
                }
              >
                {o.value}
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <p>
            Does your tile {question.slot + 1} have {plural(dots(question.tile), 'dot')}, like{' '}
            {question.tile}?
          </p>
          <div className="big-options">
            {[true, false].map((same) => (
              <button
                key={String(same)}
                type="button"
                onClick={() =>
                  onAnswer({ kind: 'compare', tile: question.tile, slot: question.slot, same })
                }
              >
                {same ? 'Yes, same' : 'No, different'}
              </button>
            ))}
          </div>
        </>
      )}
    </Dialog>
  );
}

/** What an opponent asked, with the answer the app works out from their stand. */
export function TheirQuestionDialog({
  name,
  hand,
  tile,
  onPick,
  onClose,
}: {
  name: string;
  hand: Hand;
  tile: Tile;
  onPick: (q: Question | null) => void;
  onClose: () => void;
}) {
  return (
    <Dialog title={`What did ${name} ask with ${tile}?`} onClose={onClose}>
      <div className="big-options wrap">
        <button type="button" onClick={() => onPick({ kind: 'categorize', tile })}>
          {QUESTION_NAMES.categorize}
          <small>Answer: {notchOf(hand, tile)} lower</small>
        </button>
        {SLOTS.map((slot) => (
          <button
            key={slot}
            type="button"
            onClick={() => onPick({ kind: 'compare', tile, slot })}
          >
            Same dots as {hand[slot]}?
            <small>Answer: {dots(hand[slot]) === dots(tile) ? 'same' : 'different'}</small>
          </button>
        ))}
        <button type="button" onClick={() => onPick(null)}>
          Not recorded
          <small>This never weakens your own clues</small>
        </button>
      </div>
    </Dialog>
  );
}

type Declare = Extract<TableEvent, { type: 'declare' }>;

/** Records or corrects a declaration by anyone. */
export function DeclareDialog({
  names,
  me,
  active,
  initial,
  advice,
  onSave,
  onClose,
}: {
  names: readonly string[];
  me: PlayerId;
  active: readonly PlayerId[];
  initial: Declare | null;
  /** Shown while the user is about to declare. */
  advice?: (numbers: Hand | null) => React.ReactNode;
  onSave: (e: Declare) => void;
  onClose: () => void;
}) {
  const [player, setPlayer] = useState<PlayerId | null>(initial?.player ?? null);
  const [correct, setCorrect] = useState<boolean | null>(initial?.correct ?? null);
  const [withNumbers, setWithNumbers] = useState(!!initial?.numbers);
  const [numbers, setNumbers] = useState<readonly Tile[]>(initial?.numbers ?? []);
  const [trusted, setTrusted] = useState<boolean | null>(initial?.numbers ? initial.trusted : null);
  const named = withNumbers && numbers.length === 5 ? toHand(numbers) : null;
  const askTrust = correct === false && named !== null && player !== null && player !== me;
  const trust = askTrust ? trusted : player === me;

  const build = (): Declare | null =>
    player === null || correct === null || trust === null || (withNumbers && !named)
      ? null
      : { type: 'declare', player, correct, numbers: named, trusted: trust };
  const next = build();

  return (
    <Dialog
      title="Someone declared"
      onClose={onClose}
      actions={
        <button
          type="button"
          className="primary"
          disabled={!next}
          onClick={() => next && onSave(next)}
        >
          Save
        </button>
      }
    >
      <Choice
        legend="Who?"
        value={player}
        onChange={setPlayer}
        options={active.map((p) => ({ value: p, label: nameOf(names, p) }))}
      />
      {player === me && correct === null && advice?.(named)}
      <Choice
        legend="Were they right?"
        value={correct === null ? null : correct ? 'right' : 'wrong'}
        onChange={(v) => setCorrect(v === 'right')}
        options={[
          { value: 'right', label: 'Right' },
          { value: 'wrong', label: 'Wrong' },
        ]}
      />
      <label className="check">
        <input
          type="checkbox"
          checked={withNumbers}
          onChange={(e) => setWithNumbers(e.target.checked)}
        />
        Enter the numbers they named (optional)
      </label>
      {withNumbers && (
        <NumberPicker
          label="Numbers named"
          picked={numbers}
          disabled={new Set()}
          onChange={setNumbers}
        />
      )}
      {askTrust && <Trust name={nameOf(names, player)} value={trusted} onChange={setTrusted} />}
    </Dialog>
  );
}

function Trust({
  name,
  value,
  onChange,
}: {
  name: string;
  value: boolean | null;
  onChange: (v: boolean) => void;
}) {
  return (
    <Choice
      legend="Rule these out for your hand?"
      value={value === null ? null : value ? 'yes' : 'no'}
      onChange={(v) => onChange(v === 'yes')}
      options={[
        { value: 'yes', label: 'Yes' },
        { value: 'no', label: 'No' },
      ]}
      hint={`${name} can see your tiles, so should not name one of them. This is safe only if they did not overlook one.`}
    />
  );
}

/** Corrects a past reveal, clue or question. Declarations use DeclareDialog. */
export function EditEventDialog({
  event,
  names,
  before,
  onSave,
  onClose,
}: {
  event: Exclude<TableEvent, { type: 'declare' }>;
  names: readonly string[];
  /** The table just before this entry. */
  before: PlayerView;
  onSave: (e: TableEvent) => void;
  onClose: () => void;
}) {
  const clue = event.type === 'myClue' ? event.clue : null;
  const asked: Question | Clue | null = clue ?? (event.type === 'theirQuestion' ? event.question : null);
  const [player, setPlayer] = useState<PlayerId>(event.type === 'myClue' ? before.me : event.player);
  const [tile, setTile] = useState<Tile>(event.type === 'myClue' ? event.clue.tile : event.tile);
  const [kind, setKind] = useState<Clue['kind']>(asked?.kind ?? 'unknown');
  const [slot, setSlot] = useState<Slot | null>(asked?.kind === 'compare' ? asked.slot : null);
  const [notch, setNotch] = useState<Notch | null>(clue?.kind === 'categorize' ? clue.notch : null);
  const [same, setSame] = useState<boolean | null>(clue?.kind === 'compare' ? clue.same : null);

  const build = (): TableEvent | null => {
    if (event.type === 'reveal')
      return { type: 'reveal', player, tile };
    if (event.type === 'theirQuestion') {
      if (kind === 'unknown')
        return { ...event, tile, question: null };
      if (kind === 'categorize')
        return { ...event, tile, question: { kind, tile } };
      return slot === null ? null : { ...event, tile, question: { kind, tile, slot } };
    }
    if (kind === 'categorize') {
      return notch === null ? null : { type: 'myClue', clue: { kind, tile, notch } };
    }
    return slot === null || same === null
      ? null
      : { type: 'myClue', clue: { kind: 'compare', tile, slot, same } };
  };
  const next = build();

  const available =
    event.type === 'reveal'
      ? null // any number: the log says if it clashes
      : new Set<Tile>(before.pool);
  const title =
    event.type === 'reveal'
      ? 'Correct a reveal'
      : event.type === 'myClue'
        ? 'Correct your question'
        : `Correct ${possessive(nameOf(names, event.player))} question`;

  return (
    <Dialog
      title={title}
      onClose={onClose}
      actions={
        <button
          type="button"
          className="primary"
          disabled={!next}
          onClick={() => next && onSave(next)}
        >
          Save
        </button>
      }
    >
      {event.type === 'reveal' && (
        <Choice
          legend="Who revealed it?"
          value={player}
          onChange={setPlayer}
          options={playerIds(names.length).map((p) => ({ value: p, label: nameOf(names, p) }))}
        />
      )}
      {event.type !== 'reveal' && (
        <Choice
          legend="Question"
          value={kind}
          onChange={setKind}
          options={[
            { value: 'categorize', label: QUESTION_NAMES.categorize },
            { value: 'compare', label: QUESTION_NAMES.compare },
            ...(event.type === 'theirQuestion'
              ? [{ value: 'unknown' as const, label: 'Not recorded' }]
              : []),
          ]}
        />
      )}
      {event.type !== 'reveal' && kind === 'compare' && (
        <Choice legend="With which tile?" value={slot} onChange={setSlot} options={SLOT_OPTIONS} />
      )}
      {event.type === 'myClue' && kind === 'categorize' && (
        <Choice legend="Answer" value={notch} onChange={setNotch} options={NOTCH_OPTIONS} />
      )}
      {event.type === 'myClue' && kind === 'compare' && (
        <Choice
          legend="Answer"
          value={same === null ? null : same ? 'same' : 'different'}
          onChange={(v) => setSame(v === 'same')}
          options={SAME_OPTIONS}
        />
      )}
      <div className="picker">
        <Board
          label="Which tile?"
          mode="pick"
          cell={(n) => ({ picked: n === tile, disabled: !!available && !available.has(n) })}
          onTap={setTile}
        />
      </div>
    </Dialog>
  );
}
