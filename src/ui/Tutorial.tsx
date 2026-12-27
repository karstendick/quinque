import { type ReactNode, useState } from 'react';
import { must } from '../engine/must';
import type { Clue, Color, Five } from '../engine/types';
import { Dialog } from './Dialog';
import { Stand } from './Stand';
import { TileFace } from './Tile';
import { QUESTION_NAMES } from './text';

const COLORS: Five<Color> = [2, 4, 1, 3, 0];
const EMPTY = [null, null, null, null, null];
const HAND = [3, 20, 27, 39, 56];
const CATEGORIZED: Clue = { kind: 'categorize', tile: 37, notch: 3 };
const MATCH: Clue = { kind: 'compare', tile: 28, slot: 2, same: true };
const MISMATCH: Clue = { kind: 'compare', tile: 45, slot: 3, same: false };
const CLUES = [CATEGORIZED, MATCH, MISMATCH];

const PAGES: readonly { title: string; body: ReactNode }[] = [
  {
    title: 'Find your five numbers',
    body: (
      <>
        <Stand colors={COLORS} numbers={EMPTY} clues={[]} />
        <p>
          This is your stand: five hidden tiles, one of each color, lowest on the left. Everyone
          else can see your numbers, and you can see theirs. Work out your own five first to win.
        </p>
      </>
    ),
  },
  {
    title: 'The 60 tiles',
    body: (
      <>
        <p className="tutorial-tiles">
          {[1, 6, 11, 16, 2, 3, 4, 5].map((n) => (
            <TileFace key={n} tile={n} labelled />
          ))}
        </p>
        <p>
          Every number from 1 to 60 exists once. Each color has twelve, and each tile has one, two
          or three dots. The board shows them all. If you can see a number anywhere, it is not on
          your stand, so tap it on the board to cross it out.
        </p>
      </>
    ),
  },
  {
    title: 'On your turn',
    body: (
      <>
        <p>
          First tap a color to <strong>reveal</strong> a tile into the pool. Then use any pool tile
          to ask one question:
        </p>
        <Stand colors={COLORS} numbers={EMPTY} clues={CLUES} />
        <p>
          <strong>{QUESTION_NAMES.categorize}</strong> puts the tile where it belongs in your
          order. Here 37 sits after your third tile, so three of your numbers are lower.{' '}
          <strong>{QUESTION_NAMES.compare}</strong> asks whether one of your tiles has the same
          number of dots. An
          upright tile matches: tile 3 has three dots, like 28. A tile on its side does not: tile 4
          has one or two, because 45 has three.
        </p>
      </>
    ),
  },
  {
    title: 'Declare to win',
    body: (
      <>
        <Stand colors={COLORS} numbers={HAND} clues={CLUES} known />
        <p>
          You can declare at any moment, even on someone else’s turn. You get one guess. All five
          right wins at once. Anything wrong and you are out.
        </p>
        <p>
          The menu has an assist setting, from a blank notepad to a coach. You can change it at any
          time.
        </p>
      </>
    ),
  },
];

/** The rules in four short pages. Shown before the first game, and from the menus. */
export function Tutorial({ onClose }: { onClose: () => void }) {
  const [page, setPage] = useState(0);
  const { title, body } = must(PAGES[page]);
  const last = page === PAGES.length - 1;
  return (
    <Dialog
      title={title}
      onClose={onClose}
      actions={
        <>
          <span className="page-count">
            {page + 1} of {PAGES.length}
          </span>
          {page > 0 && (
            <button type="button" onClick={() => setPage(page - 1)}>
              Back
            </button>
          )}
          <button
            type="button"
            className="primary"
            onClick={() => (last ? onClose() : setPage(page + 1))}
          >
            {last ? 'Got it' : 'Next'}
          </button>
        </>
      }
    >
      <div className="tutorial" aria-live="polite">
        {body}
      </div>
    </Dialog>
  );
}
