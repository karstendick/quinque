import type { Candidates } from '../engine/candidates';
import { adviseDeclaration } from '../engine/coach';
import type { Answers } from './notes';
import { plural } from './text';

/** Before declaring, from Deductions up: how sure the player can be. */
export function DeclareAdvice({ candidates, hand }: { candidates: Candidates; hand: Answers }) {
  const { fitting, fits } = adviseDeclaration(candidates, hand);
  if (!fits)
    return <p className="notice">These numbers do not fit what you know.</p>;
  if (fitting === 1)
    return null;
  return <p className="notice">{plural(fitting, 'hand')} still fit, and this is one of them.</p>;
}
