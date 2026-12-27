import { useEffect, useRef } from 'react';
import type { Question, Tile } from '../engine/types';
import { QUESTION_NAMES } from './text';

const KINDS: readonly Question['kind'][] = ['categorize', 'compare'];

/** The two ways to use a pool tile. Takes focus when a tile is picked, so they come next by keyboard. */
export function QuestionChoice({
  tile,
  value,
  onChange,
}: {
  tile: Tile;
  value: Question['kind'] | null;
  onChange: (kind: Question['kind']) => void;
}) {
  const group = useRef<HTMLDivElement>(null);
  useEffect(() => group.current?.focus({ preventScroll: true }), [tile]);
  return (
    <div
      ref={group}
      tabIndex={-1}
      className="side-row question-choice"
      role="group"
      aria-label={`How will you use ${tile}?`}
    >
      {KINDS.map((kind) => (
        <button
          key={kind}
          type="button"
          aria-pressed={kind === value}
          onClick={() => onChange(kind)}
        >
          {QUESTION_NAMES[kind]}
        </button>
      ))}
    </div>
  );
}
