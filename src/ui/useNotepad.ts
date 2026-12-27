import { useState } from 'react';
import { ASSIST, explain, wronglyCrossed } from '../engine/coach';
import type { Clue, PlayerView, Slot, Tile } from '../engine/types';
import type { CellState } from './Board';
import { type Answers, type Notes, writeNumber } from './notes';
import { reasonText } from './text';
import type { AssistInfo } from './useAssist';

/** Something the app says in answer to a tap, until the next move. */
interface Remark {
  readonly text: string;
  readonly clues?: readonly Clue[];
  readonly flagged?: readonly Tile[];
}

/** The number board as a notepad: crossing out, writing answers, checking and explaining. */
export function useNotepad({
  view,
  names,
  assist,
  notes,
  setNotes,
  moment,
}: {
  view: PlayerView;
  names: readonly string[];
  assist: AssistInfo;
  notes: Notes;
  setNotes: (notes: Notes) => void;
  /** Changes with every move, which clears the last remark. */
  moment: unknown;
}) {
  const [said, setSaid] = useState<{ at: unknown; remark: Remark } | null>(null);
  const [writing, setWriting] = useState<Slot | null>(null);
  const remark = said && said.at === moment ? said.remark : null;
  const say = (r: Remark | null) => setSaid(r && { at: moment, remark: r });

  const tap = (n: Tile) => {
    say(null);
    if (writing !== null) {
      setNotes({ ...notes, answers: writeNumber(notes.answers, view.myColors, n) });
    } else if (assist.level >= ASSIST.deductions && assist.crossed.has(n)) {
      const why = explain(view, n);
      if (!why)
        return;
      const text = reasonText(n, why, names, view.me);
      say(why.kind === 'clues' ? { text, clues: why.clues } : { text });
    } else {
      const crossed = notes.crossed.includes(n)
        ? notes.crossed.filter((x) => x !== n)
        : [...notes.crossed, n];
      setNotes({ ...notes, crossed });
    }
  };

  const check = () => {
    const flagged = wronglyCrossed(notes.crossed, assist.candidates);
    say({
      flagged,
      text:
        flagged.length === 0
          ? 'Nothing you crossed out is still possible.'
          : `Still possible: ${flagged.join(', ')}.`,
    });
  };

  const cell = (n: Tile, answers: Answers): CellState => ({
    crossed: notes.crossed.includes(n),
    auto: assist.crossed.has(n),
    flagged: remark?.flagged?.includes(n) ?? false,
    picked: answers.includes(n),
  });

  return { remark, say, writing, setWriting, tap, check, cell };
}
