import type { ReactNode } from 'react';
import { COLORS } from '../engine/tiles';
import type { Color, PlayerView, Tile } from '../engine/types';
import { Pips, TileFace } from './Tile';
import { colorName, plural, tileLabel } from './text';

export function PoolRow({
  view,
  selected,
  newest,
  canPick,
  canReveal,
  bestColor,
  onPick,
  onReveal,
  children,
}: {
  view: PlayerView;
  selected: Tile | null;
  newest: Tile | null;
  canPick: boolean;
  canReveal: boolean;
  bestColor?: Color | null;
  onPick: (tile: Tile) => void;
  onReveal: (color: Color) => void;
  children?: ReactNode;
}) {
  return (
    <div className="pool-row">
      <div className={`pool ${canPick ? 'ready' : ''}`} role="group" aria-label="Pool">
        {view.pool.map((n) => (
          <button
            key={n}
            type="button"
            className={`pool-tile ${n === selected ? 'chosen' : ''} ${n === newest ? 'newest' : ''}`}
            aria-label={`${tileLabel(n)}${n === newest ? ', just revealed' : ''}`}
            aria-pressed={canPick ? n === selected : undefined}
            aria-disabled={!canPick || undefined}
            onClick={() => canPick && onPick(n)}
          >
            <TileFace tile={n} />
          </button>
        ))}
      </div>
      <div className={`supply ${canReveal ? 'ready' : ''}`} role="group" aria-label="Supply">
        {COLORS.map((c) => {
          const left = view.supplyCounts[c] ?? 0;
          const usable = canReveal && left > 0;
          return (
            <button
              key={c}
              type="button"
              className={`pile c${c} ${left === 0 ? 'empty' : ''} ${c === bestColor ? 'best' : ''}`}
              aria-label={`${canReveal ? 'Reveal ' : ''}${colorName(c)}, ${plural(left, 'tile')} left${c === bestColor ? ', suggested' : ''}`}
              aria-disabled={!usable || undefined}
              onClick={() => usable && onReveal(c)}
            >
              <Pips color={c} count={1} />
              <span>{left}</span>
            </button>
          );
        })}
      </div>
      {children}
    </div>
  );
}
