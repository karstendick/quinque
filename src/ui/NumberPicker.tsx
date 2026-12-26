import { color } from '../engine/tiles';
import type { Color, Tile } from '../engine/types';
import { Board } from './Board';
import { TileFace } from './Tile';

/** Picks up to one number of each color on the board. A second tap takes it out. */
export function NumberPicker({
  label,
  picked,
  disabled,
  onChange,
}: {
  label: string;
  picked: readonly Tile[];
  disabled: ReadonlySet<Tile>;
  onChange: (picked: Tile[]) => void;
}) {
  const sorted = [...picked].sort((a, b) => a - b);
  const colors = new Set<Color>(picked.map(color));
  return (
    <div className="picker">
      <div className="picked-tiles" aria-live="polite">
        {sorted.map((n) => (
          <TileFace key={n} tile={n} labelled />
        ))}
        {Array.from({ length: 5 - colors.size }, (_, i) => (
          <span key={i} className="tile blank" />
        ))}
      </div>
      <Board
        label={label}
        mode="pick"
        cell={(n) => ({ picked: picked.includes(n), disabled: disabled.has(n) })}
        onTap={(n) =>
          onChange(
            picked.includes(n)
              ? picked.filter((x) => x !== n)
              : [...picked.filter((x) => color(x) !== color(n)), n].sort((a, b) => a - b),
          )
        }
      />
    </div>
  );
}
