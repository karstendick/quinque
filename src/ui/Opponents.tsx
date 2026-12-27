import { SLOTS, color, mapFive } from '../engine/tiles';
import type { Clue, Hand, Notch, PlayerId, PlayerView, Slot } from '../engine/types';
import { Dialog } from './Dialog';
import { Stand } from './Stand';
import { TileFace } from './Tile';
import { clueText, plural, possessive } from './text';

/** Opponents clockwise from the player on the viewer's left. */
export function opponentsOf(view: PlayerView) {
  const count = view.others.length + 1;
  return [...view.others].sort(
    (a, b) => ((a.id - view.me + count) % count) - ((b.id - view.me + count) % count),
  );
}

/**
 * An opponent's five tiles with their clues around them, laid out like the player's own stand.
 * Rows across the screen show every clue. Racks side by side show the newest two or three in each
 * place and count the rest: styles.css decides which, so everything is rendered here.
 */
function Rack({ hand, clues }: { hand: Hand; clues: readonly Clue[] }) {
  const crowd = (count: number, room: number) =>
    `${count > 2 ? 'several' : ''} ${count > room ? 'crowded' : ''}`;
  const more = (count: number, room: number) =>
    count > room && <span className="more">+{count - 2}</span>;
  const notch = (n: Notch) => {
    const here = clues.filter((c) => c.kind === 'categorize' && c.notch === n);
    return (
      <span key={`n${n}`} className="rack-notch">
        <span className="dent" />
        <span className={`rack-sorted ${crowd(here.length, 3)}`}>
          {more(here.length, 3)}
          {here.map((c) => (
            <TileFace key={c.tile} tile={c.tile} />
          ))}
        </span>
      </span>
    );
  };
  const slot = (s: Slot) => {
    const here = clues.filter((c) => c.kind === 'compare').filter((c) => c.slot === s);
    return (
      <span key={`s${s}`} className="rack-slot">
        <TileFace tile={hand[s]} className="own" />
        <span className={`rack-compared ${crowd(here.length, 2)}`}>
          {more(here.length, 2)}
          {here.map((c) => (
            <span key={c.tile} className={c.same ? 'upright' : 'turned'}>
              <TileFace tile={c.tile} />
            </span>
          ))}
        </span>
      </span>
    );
  };
  return (
    <span className="rack">
      {SLOTS.map((s) => [notch(s), slot(s)])}
      {notch(5)}
    </span>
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
    <div className={`opponents of-${view.others.length}`}>
      {opponentsOf(view).map(({ id, hand }) => {
        const out = view.eliminated.includes(id);
        const turn = view.toAct === id;
        const clues = view.clues[id] ?? [];
        return (
          <button
            key={id}
            type="button"
            className={`opponent ${turn ? 'their-turn' : ''} ${out ? 'out' : ''}`}
            aria-label={`${names[id]}${turn ? ', their turn' : ''}${out ? ', out of the game' : ''}: ${hand.join(', ')}. ${plural(clues.length, 'clue')}. Show details.`}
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
            <Rack hand={hand} clues={clues} />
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
