import { useState } from 'react';
import type { PlayerView, Question, Slot, Tile } from '../engine/types';

/** Picking a question: a pool tile first, then how to use it, then for "Same dots?" which tile. */
export function useQuestionPick(view: PlayerView, enabled: boolean) {
  const [selected, setSelected] = useState<Tile | null>(null);
  const [kind, setKind] = useState<Question['kind'] | null>(null);
  const [slot, setSlot] = useState<Slot | null>(null);
  const tile = enabled && selected !== null && view.pool.includes(selected) ? selected : null;

  const build = (): Question | null => {
    if (tile === null || kind === null)
      return null;
    if (kind === 'categorize')
      return { kind, tile };
    return slot === null ? null : { kind, tile, slot };
  };
  const choose = (next: Question['kind'] | null) => {
    setKind(next);
    setSlot(null);
  };
  const clear = () => {
    setSelected(null);
    choose(null);
  };

  return {
    tile,
    kind: tile === null ? null : kind,
    question: build(),
    chooseKind(next: Question['kind']) {
      if (next !== kind)
        choose(next);
    },
    /** Also a shortcut: tapping one of your tiles right after a pool tile means "Same dots?". */
    chooseSlot(next: Slot) {
      setKind('compare');
      setSlot(next);
    },
    pickTile(n: Tile) {
      choose(null);
      setSelected(n === tile ? null : n);
    },
    use(q: Question) {
      setSelected(q.tile);
      setKind(q.kind);
      setSlot(q.kind === 'compare' ? q.slot : null);
    },
    clear,
    /** Clears the pick from the keyboard, leaving focus on the pool tile it started from. */
    cancel() {
      if (tile !== null)
        document.querySelector<HTMLElement>('.pool-tile.chosen')?.focus();
      clear();
    },
  };
}
