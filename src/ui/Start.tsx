import { useState } from 'react';
import { COLORS } from '../engine/tiles';
import { Pips } from './Tile';
import { Tutorial } from './Tutorial';
import { AppearanceChoice } from './SettingsForm';
import type { Settings } from './settings';
import type { SavedSummary } from './store';
import { plural } from './text';

export function Start({
  settings,
  onSettings,
  summary,
  discarded,
  tablePlayers,
  badLink,
  onNew,
  onResume,
  onPuzzles,
  onTable,
  onResumeTable,
  onReview,
  onReviewTable,
}: {
  settings: Settings;
  onSettings: (change: Partial<Settings>) => void;
  summary: SavedSummary | null;
  discarded: boolean;
  /** What a damaged link was to. */
  badLink: 'deal' | 'puzzle' | null;
  onNew: () => void;
  onResume: () => void;
  /** Opponents in an unfinished table game, if there is one. */
  tablePlayers: readonly string[] | null;
  onPuzzles: () => void;
  onTable: () => void;
  onResumeTable: () => void;
  onReview: () => void;
  /** Set when the last table game has finished. */
  onReviewTable: (() => void) | null;
}) {
  const [rules, setRules] = useState(false);
  return (
    <main className="page start">
      <div className="logo" aria-hidden="true">
        {COLORS.map((c) => (
          <span key={c} className={`tile c${c}`}>
            <Pips color={c} count={1} />
          </span>
        ))}
      </div>
      <h1>Quinque</h1>
      <p className="lede">
        Everyone can see your five numbers except you. Work them out before anyone else does.
      </p>
      {discarded && (
        <p className="notice" role="status">
          A saved game could not be read, so it was discarded.
        </p>
      )}
      {badLink && (
        <p className="notice" role="status">
          That link to a {badLink} is incomplete or damaged.
        </p>
      )}
      <div className="start-actions">
        {summary && !summary.over && (
          <button type="button" className="primary" onClick={onResume}>
            Resume
            <small>
              {plural(summary.players - 1, 'bot')}, {plural(summary.turns, 'turn')} played
            </small>
          </button>
        )}
        <button type="button" className={summary && !summary.over ? '' : 'primary'} onClick={onNew}>
          Play against bots
        </button>
        {tablePlayers && (
          <button type="button" onClick={onResumeTable}>
            Resume table game
            <small>with {tablePlayers.join(', ')}</small>
          </button>
        )}
        <button type="button" onClick={onPuzzles}>
          Puzzles
        </button>
        <button type="button" onClick={onTable}>
          Help me at the table
        </button>
        {summary?.over && (
          <button type="button" onClick={onReview}>
            Review last game
          </button>
        )}
        {onReviewTable && (
          <button type="button" onClick={onReviewTable}>
            Review last table game
          </button>
        )}
        <button type="button" onClick={() => setRules(true)}>
          How to play
        </button>
      </div>
      <AppearanceChoice settings={settings} onChange={onSettings} />
      {rules && <Tutorial onClose={() => setRules(false)} />}
    </main>
  );
}
