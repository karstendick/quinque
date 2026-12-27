import { type KeyboardEvent, useRef, useState } from 'react';
import { ALL_TILES } from '../engine/tiles';
import type { Tile } from '../engine/types';
import { TileFace } from './Tile';
import { tileLabel } from './text';

export interface CellState {
  /** Crossed out by the player. */
  crossed?: boolean;
  /** Crossed out by the app. */
  auto?: boolean;
  /** Written in an answer box or picked in a form. */
  picked?: boolean;
  flagged?: boolean;
  /** Part of the answer a nudge gives. */
  missed?: boolean;
  disabled?: boolean;
}

interface BoardProps {
  label: string;
  cell: (n: Tile) => CellState;
  onTap: (n: Tile) => void;
  mode?: 'cross' | 'pick';
}

const MOVES: Readonly<Record<string, number>> = {
  ArrowRight: 5,
  ArrowLeft: -5,
  ArrowDown: 1,
  ArrowUp: -1,
};

/** All 60 numbers, 12 columns by 5 rows, one color per row. Arrow keys move between cells. */
export function Board({ label, cell, onTap, mode = 'cross' }: BoardProps) {
  const [focus, setFocus] = useState<Tile>(1);
  const root = useRef<HTMLDivElement>(null);

  const onKeyDown = (e: KeyboardEvent) => {
    const move = MOVES[e.key];
    if (move === undefined)
      return;
    e.preventDefault();
    const next = focus + move;
    if (next < 1 || next > 60)
      return;
    setFocus(next);
    root.current?.querySelector<HTMLElement>(`[data-tile="${next}"]`)?.focus();
  };

  return (
    <div className={`board ${mode}`} role="group" aria-label={label} ref={root} onKeyDown={onKeyDown}>
      {ALL_TILES.map((n) => {
        const s = cell(n);
        const notes = [
          s.crossed && 'crossed out by you',
          s.auto && 'ruled out',
          s.picked && 'chosen',
          s.flagged && 'still possible',
          s.missed && 'can be ruled out',
          s.disabled && 'not available',
        ].filter(Boolean);
        return (
          <button
            key={n}
            type="button"
            data-tile={n}
            tabIndex={n === focus ? 0 : -1}
            className={`cell ${s.crossed ? 'crossed' : ''} ${s.auto ? 'auto' : ''} ${s.picked ? 'picked' : ''} ${s.flagged ? 'flagged' : ''} ${s.missed ? 'missed' : ''}`}
            aria-label={[tileLabel(n), ...notes].join(', ')}
            aria-pressed={mode === 'pick' ? !!s.picked : !!s.crossed}
            aria-disabled={s.disabled || undefined}
            onFocus={() => setFocus(n)}
            onClick={() => {
              if (!s.disabled)
                onTap(n);
            }}
          >
            <TileFace tile={n} />
          </button>
        );
      })}
    </div>
  );
}
