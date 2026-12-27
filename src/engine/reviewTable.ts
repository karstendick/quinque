import { candidatesFor } from './candidates';
import { type Frame, type Review, reviewFrames } from './reviewScoring';
import { type TableEvent, type TableSetup, opponentCandidates, replayTable } from './table';
import type { Hand } from './types';

/** Whether these could be the user's numbers, given everything in the log. */
export function fitsTable(setup: TableSetup, events: readonly TableEvent[], hand: Hand): boolean {
  const { data } = candidatesFor(replayTable(setup, events).view);
  for (let i = 0; i < data.length; i += 5)
    if (hand.every((n, s) => data[i + s] === n))
      return true;
  return false;
}

/**
 * Reviews a physical game. Opponents' counts are upper limits unless the user has entered their
 * own numbers and every question that opponent had asked by then was recorded.
 */
export function reviewTable(
  setup: TableSetup,
  events: readonly TableEvent[],
  myNumbers: Hand | null,
): Review {
  const { error } = replayTable(setup, events);
  const log = error ? events.slice(0, error.index) : events;
  const start = replayTable(setup, []).view;
  const frames: Frame[] = [];
  let before = start;
  for (const [i, e] of log.entries()) {
    const after = replayTable(setup, log.slice(0, i + 1)).view;
    frames.push({
      type: e.type === 'reveal' || e.type === 'declare' ? e.type : 'ask',
      player: e.type === 'myClue' ? setup.me : e.player,
      before,
      after,
    });
    before = after;
  }
  return reviewFrames(frames, start, (view, p, moves) => {
    if (p === setup.me)
      return { count: candidatesFor(view).count, exact: true };
    const recorded = log
      .slice(0, moves)
      .every((e) => e.type !== 'theirQuestion' || e.player !== p || e.question !== null);
    return {
      count: opponentCandidates(view, p, myNumbers).count,
      exact: myNumbers !== null && recorded,
    };
  });
}
