import { Fragment } from 'react';
import type { TileExplanation } from '../engine/puzzles';
import type { Clue } from '../engine/types';
import { TileFace } from './Tile';
import { clueText } from './text';

const reason = (clues: readonly Clue[]): string =>
  clues.length === 0 ? 'the order of your colors' : clues.map(clueText).join(', and ');

/** For each of the player's tiles, what rules out every other number of its color. */
export function HandExplanation({ tiles }: { tiles: readonly TileExplanation[] }) {
  return (
    <ol className="turns hand-explanation">
      {tiles.map(({ slot, tile, visible, ruledOut }) => (
        <li key={slot} className="turn">
          <h3>
            Tile {slot + 1} is <TileFace tile={tile} labelled />
          </h3>
          <dl>
            {visible.length > 0 && (
              <>
                <dt>{visible.join(', ')}</dt>
                <dd>in sight</dd>
              </>
            )}
            {ruledOut.map(({ clues, tiles: numbers }) => (
              <Fragment key={numbers.join()}>
                <dt>{numbers.join(', ')}</dt>
                <dd>{reason(clues)}</dd>
              </Fragment>
            ))}
          </dl>
        </li>
      ))}
    </ol>
  );
}
