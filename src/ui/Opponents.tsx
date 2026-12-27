import { color, mapFive } from '../engine/tiles';
import type { Clue, Hand, PlayerId, PlayerView } from '../engine/types';
import { Dialog } from './Dialog';
import { Stand } from './Stand';
import { TileFace } from './Tile';
import { clueText, plural, possessive } from './text';

// MOCKUP for #14: ?racks=1 draws each opponent's rack, with their clues, like your own stand.
const RACKS = new URLSearchParams(location.search).get('racks') === '1';
if (RACKS)
  document.documentElement.dataset.racks = '1';

function Rack({ hand, clues }: { hand: Hand; clues: readonly Clue[] }) {
  const place = (n: number) => {
    const all = clues.filter((c) => c.kind === 'categorize' && c.notch === n);
    return (
      <span key={`n${n}`} className="r-notch">
        <span className="r-dent" />
        <span className={`r-pile n${all.length} ${all.length > 2 ? 'few' : ''} ${all.length > 3 ? 'many' : ''}`}>
          {all.length > 3 && <span className="r-more">+{all.length - 2}</span>}
          {all.map((c, i) => <TileFace key={c.tile} tile={c.tile} extra={`back${all.length - 1 - i}`} />)}
        </span>
      </span>
    );
  };
  return (
    <span className="rack">
      {hand.map((t, s) => {
        const all = clues.filter((c) => c.kind === 'compare' && c.slot === s);
        return [
          place(s),
          <span key={`s${s}`} className="r-slot">
            <TileFace tile={t} extra="r-own" />
            <span className={`r-front ${all.length > 2 ? 'many' : ''}`}>
              {all.length > 2 && <span className="r-more">+{all.length - 2}</span>}
              {all.map((c) => c.kind === 'compare' && (
                <span key={c.tile} className={c.same ? 'r-same' : 'r-turned'}><TileFace tile={c.tile} /></span>
              ))}
            </span>
          </span>,
        ];
      })}
      {place(5)}
    </span>
  );
}

/** Opponents clockwise from the player on the viewer's left. */
export function opponentsOf(view: PlayerView) {
  const count = view.others.length + 1;
  return [...view.others].sort(
    (a, b) => ((a.id - view.me + count) % count) - ((b.id - view.me + count) % count),
  );
}

export function Opponents({
  view,
  names,
  badge,
  onOpen,
}: {
  view: PlayerView;
  names: readonly string[];
  badge?: (id: PlayerId) => string | null;
  onOpen: (id: PlayerId) => void;
}) {
  return (
    <div className="opponents">
      {opponentsOf(view).map(({ id, hand }) => {
        const out = view.eliminated.includes(id);
        const turn = view.toAct === id;
        const clues = view.clues[id]?.length ?? 0;
        return (
          <button
            key={id}
            type="button"
            className={`opponent ${turn ? 'turn' : ''} ${out ? 'out' : ''}`}
            aria-label={`${names[id]}${turn ? ', their turn' : ''}${out ? ', out of the game' : ''}: ${hand.join(', ')}. ${plural(clues, 'clue')}. Show details.`}
            onClick={() => onOpen(id)}
          >
            <span className="opponent-name">
              <span className="turn-mark" aria-hidden="true">
                {turn ? '▶' : ''}
              </span>
              <span className="opponent-text">{names[id]}</span>
              {out && <small>out</small>}
              {!out && badge?.(id) && <small>{badge(id)}</small>}
            </span>
            {RACKS ? <Rack hand={hand} clues={view.clues[id] ?? []} /> : (
            <span className="opponent-tiles">
              {hand.map((n) => (
                <TileFace key={n} tile={n} />
              ))}
            </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function OpponentDialog({
  view,
  id,
  name,
  onClose,
  children,
}: {
  view: PlayerView;
  id: PlayerId;
  name: string;
  onClose: () => void;
  children?: React.ReactNode;
}) {
  const hand = view.others.find((o) => o.id === id)?.hand;
  if (!hand)
    return null;
  const clues = view.clues[id] ?? [];
  const guess = view.wrongGuesses.find((g) => g.player === id);
  return (
    <Dialog title={`${possessive(name)} stand`} onClose={onClose}>
      <Stand colors={mapFive(hand, color)} numbers={hand} clues={clues} known />
      {guess && <p>Guessed {guess.numbers.join(', ')}, which was wrong.</p>}
      {children}
      {clues.length === 0 ? (
        <p>No clues yet.</p>
      ) : (
        <ol className="clue-list">
          {clues.map((c) => (
            <li key={c.tile}>
              <TileFace tile={c.tile} /> {clueText(c)}
            </li>
          ))}
        </ol>
      )}
    </Dialog>
  );
}
