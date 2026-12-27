import { useMemo, useState } from 'react';
import { fitsTable, reviewTable } from '../engine/reviewTable';
import { visibleTiles } from '../engine/rules';
import { type TableReplay, replayTable } from '../engine/table';
import { toHand } from '../engine/tiles';
import type { Tile } from '../engine/types';
import { NumberPicker } from './NumberPicker';
import { ReviewScreen } from './ReviewScreen';
import type { TableGameStore, TableSession } from './tableStore';

const winner = (replay: TableReplay, names: readonly string[]): string =>
  replay.view.winner === null
    ? 'Game not finished'
    : replay.view.winner === replay.view.me
      ? 'You won'
      : `${names[replay.view.winner]} won`;

export function TableReview({
  session,
  store,
  onBack,
  onAgain,
}: {
  session: TableSession;
  store: TableGameStore;
  onBack: () => void;
  onAgain: () => void;
}) {
  const { setup, events, myNumbers = null } = session;
  const review = useMemo(
    () => reviewTable(setup, events, myNumbers),
    [setup, events, myNumbers],
  );
  const replay = useMemo(() => replayTable(setup, events), [setup, events]);
  const [picked, setPicked] = useState<readonly Tile[]>(myNumbers ?? []);
  const hand = picked.length === 5 ? toHand(picked) : null;
  const fits = hand && fitsTable(setup, events, hand);

  return (
    <ReviewScreen
      review={review}
      names={setup.players}
      result={winner(replay, setup.players)}
      maxAssist={session.maxAssist}
      onBack={onBack}
      onAgain={onAgain}
    >
      <details className="own-numbers">
        <summary>{myNumbers ? 'Your numbers are entered' : 'Enter your own numbers (optional)'}</summary>
        <p>
          With your numbers, the other players’ counts are exact up to the first question of theirs
          that was not recorded.
        </p>
        <NumberPicker
          label="Your own numbers"
          picked={picked}
          disabled={visibleTiles(replay.view)}
          onChange={(next) => {
            setPicked(next);
            const full = next.length === 5 ? toHand(next) : null;
            store.dispatch({
              type: 'my-numbers',
              numbers: full && fitsTable(setup, events, full) ? full : null,
            });
          }}
        />
        {hand && !fits && (
          <p className="notice" role="alert">
            Those numbers do not fit your clues. Check them, or the entries in the history.
          </p>
        )}
      </details>
    </ReviewScreen>
  );
}
