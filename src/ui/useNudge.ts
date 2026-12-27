import { useMemo, useState } from 'react';
import { type DeductionGroup, groupByClues, missedDeductions } from '../engine/deductions';
import type { Clue, PlayerView, Tile } from '../engine/types';
import type { Notes } from './notes';
import { nudgeAnswerText, nudgeCountText, nudgeWhereText } from './text';

type Step = 'count' | 'where' | 'answer';

export interface Nudge {
  /** What the nudge says, or null while there is none. */
  readonly text: string | null;
  readonly step: Step;
  /** Whether there are numbers to be shown after this step. */
  readonly more: boolean;
  /** The clues to light up on the stand, once the player asks where to look. */
  readonly clues: readonly Clue[] | null;
  /** The numbers to outline on the board, once the player asks for the answer. */
  readonly answer: readonly Tile[];
  /** Asks whether anything was missed, for when the nudge does not speak up by itself. */
  open(): void;
  next(): void;
  dismiss(): void;
}

/** Help with numbers the player could rule out but has not, one group of clues at a time. */
export function useNudge({
  view,
  notes,
  setNotes,
  available,
  speaksUp,
  moment,
}: {
  view: PlayerView;
  notes: Notes;
  setNotes: (notes: Notes) => void;
  /** Whether the level offers nudges and the player is about to reveal a color. */
  available: boolean;
  /** Whether it appears by itself when there is something new to find. */
  speaksUp: boolean;
  /** Changes with every move, which ends the nudge. */
  moment: unknown;
}): Nudge {
  const [asked, setAsked] = useState<{ at: unknown; step: Step; key: string | null } | null>(null);
  const groups = useMemo(
    (): readonly DeductionGroup[] =>
      available ? groupByClues(missedDeductions(view, notes.crossed)) : [],
    [available, view, notes.crossed],
  );
  const missed = groups.flatMap((g) => g.tiles);
  const now = asked && asked.at === moment ? asked : null;
  const showing =
    available && (now !== null || (speaksUp && missed.some((n) => !notes.dismissed.includes(n))));

  // Once the player has crossed out a whole group, this goes back to counting what is left.
  const index = groups.findIndex((g) => g.key === now?.key);
  const group = groups[index];
  const step = now && group ? now.step : 'count';
  const following = group && step !== 'answer' ? group : groups[index + 1];

  const text = !showing
    ? null
    : !group || step === 'count'
      ? nudgeCountText(groups)
      : step === 'where'
        ? nudgeWhereText(group.clues)
        : nudgeAnswerText(group);

  return {
    text,
    step,
    more: following !== undefined,
    clues: showing && group ? group.clues : null,
    answer: showing && group && step === 'answer' ? group.tiles : [],
    open: () => setAsked({ at: moment, step: 'count', key: null }),
    next: () => {
      if (following)
        setAsked({ at: moment, step: step === 'where' ? 'answer' : 'where', key: following.key });
    },
    dismiss: () => {
      setAsked(null);
      setNotes({ ...notes, dismissed: missed });
    },
  };
}
