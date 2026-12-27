import { SLOTS } from '../engine/tiles';
import type { Clue, Color, Five, Notch, Slot, Tile } from '../engine/types';
import { Pips, TileFace } from './Tile';
import { QUESTION_NAMES, clueText, colorName } from './text';

export interface StandProps {
  colors: Five<Color>;
  numbers: readonly (Tile | null)[];
  clues: readonly Clue[];
  /** Numbers that still fit each slot, shown while a slot is empty. */
  fits?: readonly (readonly Tile[])[] | null;
  /** Whether the numbers are known facts rather than the player's own notes. */
  known?: boolean;
  /** Set while a pool tile is selected: tapping a slot asks whether it has the same dots. */
  targeting?: boolean;
  /** Set once "Same dots?" is chosen, which lights up the slots. */
  comparing?: boolean;
  target?: Slot | null;
  activeSlot?: Slot | null;
  highlight?: readonly Clue[];
  onNotch?: (notch: Notch) => void;
  onSlot?: (slot: Slot) => void;
}

interface TilesProps {
  clues: readonly Clue[];
  highlight: readonly Clue[];
}

/** The newest clues that there is room for, giving way to any lit one that would be hidden. */
function inFront(clues: readonly Clue[], room: number, highlight: readonly Clue[]): readonly Clue[] {
  const lit = clues.filter((c) => highlight.includes(c));
  const newest = clues.slice(-room);
  return lit.every((c) => newest.includes(c))
    ? newest
    : [...clues.filter((c) => !lit.includes(c)), ...lit].slice(-room);
}

/** Tiles sorted into one notch: the newest in front, with two more numbers showing behind it. */
function Sorted({ clues, highlight }: TilesProps) {
  const extra = clues.length - 3;
  return (
    <span className={`sorted ${extra > 0 ? 'crowded' : ''}`}>
      {extra > 0 && <span className="more">+{extra}</span>}
      {inFront(clues, 3, highlight).map((c) => (
        <TileFace key={c.tile} tile={c.tile} className={highlight.includes(c) ? 'lit' : ''} />
      ))}
    </span>
  );
}

/** Tiles in front of the one they were compared with: upright if the dots match, else turned. */
function Compared({ clues, highlight }: TilesProps) {
  const extra = clues.length - 2;
  const shown = inFront(clues, 2, highlight).filter((c) => c.kind === 'compare');
  const matches = shown.filter((c) => c.same);
  const others = shown.filter((c) => !c.same);
  return (
    <>
      {extra > 0 && <span className="more">+{extra}</span>}
      <span className={`compared ${matches.length > 1 ? 'abreast' : ''}`}>
        {[...matches, ...others].map((c) => (
          <span key={c.tile} className={c.same ? 'upright' : 'turned'}>
            <TileFace tile={c.tile} className={highlight.includes(c) ? 'lit' : ''} />
          </span>
        ))}
      </span>
    </>
  );
}

/** One rack: five slots with six notches around them, lowest to highest. */
export function Stand(p: StandProps) {
  const highlight = p.highlight ?? [];
  const notch = (n: Notch) => {
    const clues = p.clues.filter((c) => c.kind === 'categorize' && c.notch === n);
    const label =
      clues.length > 0 ? `Notch ${n}: ${clues.map((c) => c.tile).join(', ')}` : `Notch ${n}, empty`;
    const lit = clues.some((c) => highlight.includes(c));
    return (
      <button
        key={`n${n}`}
        type="button"
        className={`notch ${lit ? 'lit' : ''}`}
        aria-label={label}
        onClick={() => p.onNotch?.(n)}
      >
        <span className="dent" />
        <Sorted clues={clues} highlight={highlight} />
      </button>
    );
  };
  const slot = (s: Slot) => {
    const c = p.colors[s];
    const number = p.numbers[s] ?? null;
    const clues = p.clues.filter((k) => k.kind === 'compare' && k.slot === s);
    const what = number === null ? 'no number written' : `${p.known ? '' : 'you wrote '}${number}`;
    const fits = number === null ? p.fits?.[s] : undefined;
    const fitText = !fits ? '' : fits.length <= 2 ? fits.join(' ') : `${fits.length} fit`;
    const label = [`Tile ${s + 1}, ${colorName(c)}, ${what}`, ...(fits ? [fits.length <= 2 ? `could be ${fitText}` : `${fitText}: ${fits.join(', ')}`] : []), ...clues.map(clueText)].join('; ');
    const current = p.targeting ? p.target : p.activeSlot;
    const pressed = current === undefined ? undefined : current === s;
    return (
      <button
        key={`s${s}`}
        type="button"
        className={`slot ${p.comparing ? 'target' : ''} ${p.target === s ? 'chosen' : ''} ${p.activeSlot === s ? 'active' : ''}`}
        aria-label={p.targeting ? `${QUESTION_NAMES.compare} Tile ${s + 1}, ${colorName(c)}` : label}
        aria-pressed={pressed}
        onClick={() => p.onSlot?.(s)}
      >
        <span className={`slot-face c${c} ${p.known ? 'known' : ''}`}>
          {number === null ? (
            <>
              <Pips color={c} count={1} />
              {fits && <span className="fit-text">{fitText}</span>}
            </>
          ) : (
            <span className="tile-number">{number}</span>
          )}
        </span>
        {clues.length > 0 && <Compared clues={clues} highlight={highlight} />}
      </button>
    );
  };
  return (
    <div className="stand">
      {SLOTS.map((s) => [notch(s), slot(s)])}
      {notch(5)}
    </div>
  );
}
