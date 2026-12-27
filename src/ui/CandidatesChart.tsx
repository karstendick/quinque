import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from 'react';
import type { CountPoint, Review } from '../engine/reviewScoring';

const HEIGHT = 240;
const PAD = { left: 48, right: 16, top: 10, bottom: 34 };

/** Each player keeps one color and one marker shape. */
function Marker({ seat, x, y, hollow }: { seat: number; x: number; y: number; hollow: boolean }) {
  const className = `mark s${seat} ${hollow ? 'hollow' : ''}`;
  switch (seat) {
    case 0:
      return <circle className={className} cx={x} cy={y} r={4.5} />;
    case 1:
      return <rect className={className} x={x - 4} y={y - 4} width={8} height={8} />;
    case 2:
      return <path className={className} d={`M${x} ${y - 5.5} l5.5 9.5 h-11 Z`} />;
    default:
      return <path className={className} d={`M${x} ${y - 6} l6 6 l-6 6 l-6 -6 Z`} />;
  }
}

const pointText = (p: CountPoint | null): string =>
  p === null ? 'out' : `${p.exact ? '' : 'at most '}${p.count.toLocaleString('en')}`;

/** Hands each player could still have after each round, on a log scale. */
export function CandidatesChart({ review, names }: { review: Review; names: readonly string[] }) {
  const { rounds } = review;
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined')
      return;
    const observer = new ResizeObserver(() => setWidth(Math.max(260, el.clientWidth)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const lastRound = rounds.length - 1;
  const max = Math.max(10, ...rounds.flat().map((p) => p?.count ?? 1));
  const top = Math.log10(max) * 1.04;
  const x = (r: number) =>
    PAD.left + (lastRound === 0 ? 0 : (r / lastRound) * (width - PAD.left - PAD.right));
  const y = (n: number) =>
    PAD.top + (1 - Math.log10(Math.max(1, n)) / top) * (HEIGHT - PAD.top - PAD.bottom);
  const ticks = [1, 10, 100, 1000, 10000].filter((t) => t <= max);
  const every = Math.ceil(rounds.length / Math.max(2, Math.floor(width / 44)));
  const anyRough = rounds.some((row) => row.some((p) => p && !p.exact));

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    const span = width - PAD.left - PAD.right;
    setAt(Math.min(lastRound, Math.max(0, Math.round(((px - PAD.left) / span) * lastRound))));
  };
  const onKey = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step)
      return;
    e.preventDefault();
    setAt((old) => Math.min(lastRound, Math.max(0, (old ?? (step > 0 ? -1 : lastRound + 1)) + step)));
  };
  const roundName = (r: number) => (r === 0 ? 'After the deal' : `After round ${r}`);

  return (
    <figure className="chart">
      <figcaption>
        <h2>Hands that still fit</h2>
        <ul className="legend">
          {names.map((name, seat) => (
            <li key={seat}>
              <svg width="24" height="14" aria-hidden="true">
                <line className={`line s${seat}`} x1="0" x2="24" y1="7" y2="7" />
                <Marker seat={seat} x={12} y={7} hollow={false} />
              </svg>
              {name}
            </li>
          ))}
        </ul>
      </figcaption>
      <div ref={box} className="chart-box">
        <svg
          width={width}
          height={HEIGHT}
          tabIndex={0}
          role="img"
          aria-label="Line chart of the hands each player could still have after each round. The same numbers are in the table below."
          onPointerMove={onMove}
          onPointerDown={onMove}
          onPointerLeave={() => setAt(null)}
          onBlur={() => setAt(null)}
          onKeyDown={onKey}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line className="grid" x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} />
              <text className="tick" x={PAD.left - 8} y={y(t)} textAnchor="end" dy="0.32em">
                {t.toLocaleString('en')}
              </text>
            </g>
          ))}
          {rounds.map((_, r) =>
            r % every === 0 ? (
              <text key={r} className="tick" x={x(r)} y={HEIGHT - 18} textAnchor="middle">
                {r === 0 ? 'Deal' : r}
              </text>
            ) : null,
          )}
          <text className="tick" x={width - PAD.right} y={HEIGHT - 3} textAnchor="end">
            Round
          </text>
          {at !== null && (
            <line className="crosshair" x1={x(at)} x2={x(at)} y1={PAD.top} y2={y(1)} />
          )}
          {names.map((_, seat) => {
            const points = rounds.flatMap((row, r) => {
              const p = row[seat];
              return p ? [{ r, p }] : [];
            });
            return (
              <g key={seat}>
                <polyline
                  className={`line s${seat}`}
                  points={points.map(({ r, p }) => `${x(r)},${y(p.count)}`).join(' ')}
                />
                {points.map(({ r, p }) => (
                  <Marker key={r} seat={seat} x={x(r)} y={y(p.count)} hollow={!p.exact} />
                ))}
              </g>
            );
          })}
        </svg>
        {at !== null && (
          <div
            className="tooltip"
            style={at > lastRound / 2 ? { right: width - x(at) + 10 } : { left: x(at) + 10 }}
          >
            <strong>{roundName(at)}</strong>
            {names.map((name, seat) => (
              <span key={seat}>
                <i className={`swatch s${seat}`} />
                {name}: {pointText(rounds[at]?.[seat] ?? null)}
              </span>
            ))}
          </div>
        )}
      </div>
      {anyRough && (
        <p className="hint-text">Hollow points are upper limits: the true number may be lower.</p>
      )}
      <details>
        <summary>Show as a table</summary>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Hands left</th>
                {names.map((name) => (
                  <th key={name} scope="col">
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rounds.map((row, r) => (
                <tr key={r}>
                  <th scope="row">{roundName(r)}</th>
                  {row.map((p, seat) => (
                    <td key={seat}>{pointText(p)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <span className="sr-only" aria-live="polite">
        {at !== null &&
          `${roundName(at)}: ${names.map((n, s) => `${n} ${pointText(rounds[at]?.[s] ?? null)}`).join(', ')}`}
      </span>
    </figure>
  );
}
