import { color, dots } from '../engine/tiles';
import type { Color, Tile } from '../engine/types';
import { colorName, tileLabel } from './text';

/** Each color has its own dot shape, so color is never the only cue. */
function Shape({ color: c, x }: { color: Color; x: number }) {
  switch (c) {
    case 0:
      return <circle cx={x + 5} cy={5} r={4} />;
    case 1:
      return <path d={`M${x + 5} 0.6 L${x + 9.6} 9 H${x + 0.4} Z`} />;
    case 2:
      return <rect x={x + 1.3} y={1.3} width={7.4} height={7.4} />;
    case 3:
      return <path d={`M${x + 5} 0 L${x + 10} 5 L${x + 5} 10 L${x} 5 Z`} />;
    case 4:
      return <path d={`M${x + 3.4} 0.5 h3.2 v2.9 h2.9 v3.2 h-2.9 v2.9 h-3.2 v-2.9 h-2.9 v-3.2 h2.9 Z`} />;
  }
}

export function Pips({ color: c, count }: { color: Color; count: number }) {
  return (
    <svg className="pips" viewBox={`0 0 ${count * 12 - 2} 10`} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <Shape key={i} color={c} x={i * 12} />
      ))}
    </svg>
  );
}

/** A face-up tile. Purely visual: label the control around it, or pass `labelled`. */
export function TileFace({
  tile,
  labelled = false,
  className = '',
}: {
  tile: Tile;
  labelled?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`tile c${color(tile)} ${className}`}
      {...(labelled ? { role: 'img', 'aria-label': tileLabel(tile) } : { 'aria-hidden': true })}
    >
      <span className="tile-number">{tile}</span>
      <Pips color={color(tile)} count={dots(tile)} />
    </span>
  );
}

export function ColorMark({ color: c }: { color: Color }) {
  return (
    <span className={`color-mark c${c}`} role="img" aria-label={colorName(c)}>
      <Pips color={c} count={1} />
    </span>
  );
}
