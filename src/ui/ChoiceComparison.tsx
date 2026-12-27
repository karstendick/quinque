import type { ReactNode } from 'react';
import {
  type ScoredChoice,
  type TurnChoice,
  sameChoice,
  scoreOf,
} from '../engine/choices';
import { ColorMark } from './Tile';
import { TINY, bitsText, colorName, questionText } from './text';

/** How the new choice did, in one sentence. */
function verdict(chosen: ScoredChoice, first: ScoredChoice): string {
  if (chosen.loss < TINY)
    return chosen.choice.type === 'reveal'
      ? 'You found the best color.'
      : 'You found the best question.';
  if (sameChoice(chosen.choice, first.choice))
    return 'That is what you chose the first time.';
  const gained = first.loss - chosen.loss;
  if (Math.abs(gained) < TINY)
    return 'As good as your first choice.';
  return `${bitsText(Math.abs(gained))} ${gained > 0 ? 'better' : 'worse'} than your first choice.`;
}

function ChoiceScore({ scored }: { scored: ScoredChoice }) {
  const { choice, bits, loss } = scored;
  const behind = loss < TINY ? '' : `, ${bitsText(loss)} behind the best`;
  return choice.type === 'reveal' ? (
    <>
      <ColorMark color={choice.color} /> {colorName(choice.color)}
      {behind}
    </>
  ) : (
    <>
      {questionText(choice.question)}
      {bits !== null && `, ${bitsText(bits)}`}
    </>
  );
}

/** A choice next to the original one and the best one. `children` adds rows to the list. */
export function ChoiceComparison({
  scored,
  choice,
  original,
  children,
}: {
  /** Every choice there was, best first. */
  scored: readonly ScoredChoice[];
  choice: TurnChoice;
  original: TurnChoice;
  children?: ReactNode;
}) {
  const [best] = scored;
  const chosen = scoreOf(scored, choice);
  const first = scoreOf(scored, original);
  return (
    <>
      <p>
        <strong>{verdict(chosen, first)}</strong>
      </p>
      <dl className="comparison">
        <dt>First time</dt>
        <dd>
          <ChoiceScore scored={first} />
        </dd>
        <dt>This time</dt>
        <dd>
          <ChoiceScore scored={chosen} />
        </dd>
        {best && (
          <>
            <dt>Best</dt>
            <dd>
              <ChoiceScore scored={best} />
            </dd>
          </>
        )}
        {children}
      </dl>
    </>
  );
}
