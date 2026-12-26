import type { Question } from '../engine/types';
import { Dialog } from './Dialog';
import { ColorMark } from './Tile';
import { bitsText, colorName, plural, questionText, splitText } from './text';
import type { AssistInfo } from './useAssist';

export function HintDialog({
  assist,
  onUse,
  onClose,
}: {
  assist: AssistInfo;
  onUse: (q: Question) => void;
  onClose: () => void;
}) {
  const { reveals, questions, candidates } = assist;
  const [best, ...rest] = reveals;
  return (
    <Dialog title="Hint" onClose={onClose}>
      {best && (
        <>
          <p>
            <ColorMark color={best.color} /> Reveal <strong>{colorName(best.color)}</strong>. On
            average it leaves you closest to an answer.
          </p>
          {rest.length > 0 && (
            <details>
              <summary>Show the other colors</summary>
              <ul className="advice">
                {rest.map((r) => (
                  <li key={r.color}>
                    <ColorMark color={r.color} /> {colorName(r.color)}: {bitsText(r.loss)} worse
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
      {questions.length > 0 && (
        <ol className="advice">
          {questions.slice(0, 3).map((q) => (
            <li key={questionText(q.question)}>
              <span>
                <strong>{questionText(q.question)}</strong>, {bitsText(q.bits)}
                <br />
                Splits your {plural(candidates.count, 'hand')} {splitText(q)}
              </span>
              <button type="button" onClick={() => onUse(q.question)}>
                Choose
              </button>
            </li>
          ))}
        </ol>
      )}
      {!best && questions.length === 0 && (
        <p>Hints appear on your turn, before you reveal a color and before you ask a question.</p>
      )}
      <p className="hint-text">
        One bit is worth halving the number of hands you could have.
      </p>
    </Dialog>
  );
}
