/** Covers the game on an upright phone. The game underneath stays exactly as it was. */
export function TurnPrompt({ onLeave }: { onLeave: () => void }) {
  return (
    <div className="turn-prompt" role="alert">
      <span className="turn-phone" aria-hidden="true" />
      <p>Turn your phone sideways to play. Your game is waiting.</p>
      <button type="button" onClick={onLeave}>
        Leave the game
      </button>
    </div>
  );
}
