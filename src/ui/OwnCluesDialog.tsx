import type { PlayerView } from '../engine/types';
import { Dialog } from './Dialog';
import { clueText } from './text';

export function OwnCluesDialog({ view, onClose }: { view: PlayerView; onClose: () => void }) {
  const clues = view.clues[view.me] ?? [];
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
