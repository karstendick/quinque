import { must } from '../engine/must';
import { SLOTS } from '../engine/tiles';
import type { Clue, Color, Notch, Slot, Tile } from '../engine/types';
import { Pips, TileFace } from './Tile';
import { clueText, colorName } from './text';

export interface StandProps {
  colors: readonly Color[];
  numbers: readonly (Tile | null)[];
  clues: readonly Clue[];
  /** Numbers that still fit each slot, shown while a slot is empty. */
  fits?: readonly (readonly Tile[])[] | null;
  /** Whether the numbers are known facts rather than the player's own notes. */
  known?: boolean;
  /** Set while a pool tile is selected: slots and notches become question targets. */
  targeting?: boolean;
  target?: Slot | 'notch' | null;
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
    return (
      <button
        key={`n${n}`}
        type="button"
        className={`notch ${p.targeting ? 'target' : ''} ${p.target === 'notch' ? 'chosen' : ''}`}
        aria-label={p.targeting ? 'Categorize: how many of your numbers are lower?' : label}
        onClick={() => p.onNotch?.(n)}
      >
        <span className="notch-line" />
        <Chips clues={clues} max={2} highlight={p.highlight} />
      </button>
    );
  };
  const slot = (s: Slot) => {
    const c = must(p.colors[s]);
    const number = p.numbers[s] ?? null;
    const clues = p.clues.filter((k) => k.kind === 'compare' && k.slot === s);
    const what = number === null ? 'no number written' : `${p.known ? '' : 'you wrote '}${number}`;
    const fits = number === null ? p.fits?.[s] : undefined;
    const fitText = !fits ? '' : fits.length <= 2 ? fits.join(' ') : `${fits.length} fit`;
    const label = [`Tile ${s + 1}, ${colorName(c)}, ${what}`, ...(fits ? [fits.length <= 2 ? `could be ${fitText}` : `${fitText}: ${fits.join(', ')}`] : []), ...clues.map(clueText)].join('; ');
    return (
      <button
        key={`s${s}`}
        type="button"
        className={`slot ${p.targeting ? 'target' : ''} ${p.target === s ? 'chosen' : ''} ${p.activeSlot === s ? 'active' : ''}`}
        aria-label={p.targeting ? `Compare with tile ${s + 1}, ${colorName(c)}` : label}
        aria-pressed={p.activeSlot === undefined ? undefined : p.activeSlot === s}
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
        {clues.length > 0 && <Chips clues={clues} max={2} highlight={p.highlight} />}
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
