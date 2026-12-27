import { SLOTS } from '../engine/tiles';
import type { Clue, Color, Five, Notch, Slot, Tile } from '../engine/types';
import { Pips, TileFace } from './Tile';
import { QUESTION_NAMES, clueText, colorName } from './text';
import './mockup.css';

// MOCKUP for #14: ?stand=a or b, and &signs=0 to hide = and ≠.
const MOCK = new URLSearchParams(location.search);
const LOOK = MOCK.get('stand');
const SIGNS = MOCK.get('signs') !== '0';
if (LOOK)
  document.documentElement.dataset.stand = LOOK;

const SHOWN = 3;

function PileUp({ clues, highlight }: { clues: readonly Clue[]; highlight?: Clue | null | undefined }) {
  const shown = clues.slice(-SHOWN);
  return (
    <span className="pile-up">
      {clues.length > SHOWN && <span className="more">+{clues.length - SHOWN}</span>}
      {shown.map((c, i) => {
        const k = shown.length - 1 - i;
        return (
          <span key={c.tile} style={{ '--k': k } as React.CSSProperties}>
            <TileFace tile={c.tile} extra={`${k > 0 ? 'behind' : ''} ${c === highlight ? 'lit' : ''}`} />
          </span>
        );
      })}
    </span>
  );
}

function Front({ clues, highlight }: { clues: readonly Clue[]; highlight?: Clue | null | undefined }) {
  return (
    <span className="front">
      {clues.length > 2 && <span className="more">+{clues.length - 2}</span>}
      {clues.slice(-2).map((c) => c.kind === 'compare' && (
        <span key={c.tile} className={`leaner ${c.same ? 'matches' : 'differs'}`}>
          <TileFace tile={c.tile} extra={c === highlight ? 'lit' : ''} />
          {SIGNS && <span className="sign">{c.same ? '=' : '≠'}</span>}
        </span>
      ))}
    </span>
  );
}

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
  highlight?: Clue | null;
  onNotch?: (notch: Notch) => void;
  onSlot?: (slot: Slot) => void;
}

function Chips({ clues, max, highlight }: { clues: readonly Clue[]; max: number; highlight?: Clue | null | undefined }) {
  const extra = clues.length > max ? clues.length - max + 1 : 0;
  const shown = extra > 0 ? clues.slice(clues.length - max + 1) : clues;
  return (
    <span className="chips">
      {extra > 0 && <span className="chip-more">+{extra}</span>}
      {shown.map((c) => (
        <span key={c.tile} className={`chip ${c === highlight ? 'lit' : ''}`}>
          {c.kind === 'compare' && <span className="chip-sign">{c.same ? '=' : '≠'}</span>}
          <TileFace tile={c.tile} />
        </span>
      ))}
    </span>
  );
}

/** Five slots with six notches around them, lowest to highest. */
export function Stand(p: StandProps) {
  const notch = (n: Notch) => {
    const clues = p.clues.filter((c) => c.kind === 'categorize' && c.notch === n);
    const label =
      clues.length > 0 ? `Notch ${n}: ${clues.map((c) => c.tile).join(', ')}` : `Notch ${n}, empty`;
    const lit = clues.some((c) => c === p.highlight);
    return (
      <button
        key={`n${n}`}
        type="button"
        className={`notch ${lit ? 'lit' : ''}`}
        aria-label={label}
        onClick={() => p.onNotch?.(n)}
      >
        {LOOK ? (
          <>
            <span className="dent" />
            <PileUp clues={clues} highlight={p.highlight} />
          </>
        ) : (
          <>
            <span className="notch-line" />
            <Chips clues={clues} max={2} highlight={p.highlight} />
          </>
        )}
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
        className={`slot ${clues.length > 0 ? 'has-front' : ''} ${clues.length === 1 ? 'one' : ''} ${p.comparing ? 'target' : ''} ${p.target === s ? 'chosen' : ''} ${p.activeSlot === s ? 'active' : ''}`}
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
        {clues.length > 0 && (LOOK ? <Front clues={clues} highlight={p.highlight} /> : <Chips clues={clues} max={2} highlight={p.highlight} />)}
      </button>
    );
  };
  return (
    <div className={`stand ${LOOK ? 'mock' : ''}`}>
      {SLOTS.map((s) => [notch(s), slot(s)])}
      {notch(5)}
    </div>
  );
}
