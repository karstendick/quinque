import { useState } from 'react';
import type { PlayerView, Question, Slot, Tile } from '../engine/types';

/** Picking a question: a pool tile first, then a notch or one of your own tiles. */
export function useQuestionPick(view: PlayerView, enabled: boolean) {
  const [selected, setSelected] = useState<Tile | null>(null);
  const [target, setTarget] = useState<Slot | 'notch' | null>(null);
  const tile = enabled && selected !== null && view.pool.includes(selected) ? selected : null;
  const question: Question | null =
    tile === null || target === null
      ? null
      : target === 'notch'
        ? { kind: 'categorize', tile }
        : { kind: 'compare', tile, slot: target };
  return {
    tile,
    target: tile === null ? null : target,
    question,
    setTarget,
    pickTile(n: Tile) {
      setTarget(null);
      setSelected(n === tile ? null : n);
    },
    use(q: Question) {
      setSelected(q.tile);
      setTarget(q.kind === 'compare' ? q.slot : 'notch');
    },
    clear() {
      setSelected(null);
      setTarget(null);
    },
  };
}
