import { useState } from 'react';
import type { Clue, Notch } from '../engine/types';
import { Dialog } from './Dialog';
import { TileFace } from './Tile';
import { clueText, notchName } from './text';

/** The tiles in one notch of the player's stand, or all their clues if `notch` is null. */
export function CluesDialog({
  clues,
  notch,
  onClose,
}: {
  clues: readonly Clue[];
  notch: Notch | null;
  onClose: () => void;
}) {
  const [showAll, setShowAll] = useState(notch === null);
  if (notch === null || showAll) {
    return (
      <Dialog title="Your clues" onClose={onClose}>
        {clues.length === 0 && <p>No clues yet.</p>}
        <ol className="clue-list">
          {clues.map((c) => (
            <li key={c.tile}>{clueText(c)}</li>
          ))}
        </ol>
      </Dialog>
    );
  }
  const here = clues.filter((c) => c.kind === 'categorize' && c.notch === notch).reverse();
  return (
    <Dialog
      title={notchName(notch)}
      onClose={onClose}
      actions={
        <button type="button" onClick={() => setShowAll(true)}>
          All your clues
        </button>
      }
    >
      {here.length === 0 ? (
        <p>No tiles here yet.</p>
      ) : (
        <p className="tile-list">
          {here.map((c) => (
            <TileFace key={c.tile} tile={c.tile} labelled />
          ))}
        </p>
      )}
      {here.length > 1 && <p>Newest first.</p>}
    </Dialog>
  );
}
