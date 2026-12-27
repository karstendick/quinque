import { useState } from 'react';
import type { Level } from '../engine/bots';
import { PLAYER_COUNTS, playerIds } from '../engine/tiles';
import type { PlayerCount, PlayerId } from '../engine/types';
import { must } from '../engine/must';
import { Choice } from './Choice';
import { SettingsForm } from './SettingsForm';
import type { Settings } from './settings';
import { type SoloConfig, randomSeed } from './store';
import { LEVEL_NAMES, plural, soloNames } from './text';

const LEVEL_OPTIONS = (['easy', 'medium', 'hard'] as const).map((value) => ({
  value,
  label: LEVEL_NAMES[value],
}));

export interface SetupDefaults {
  levels: readonly Level[];
  /** A particular deal to play, or null for a random one. */
  seed: number | null;
}

export function Setup({
  defaults,
  replacing,
  settings,
  onSettings,
  onStart,
  onBack,
}: {
  defaults: SetupDefaults;
  /** Whether starting will replace an unfinished game. */
  replacing: boolean;
  settings: Settings;
  onSettings: (change: Partial<Settings>) => void;
  onStart: (seed: number, config: SoloConfig) => void;
  onBack: () => void;
}) {
  const [players, setPlayers] = useState<PlayerCount>(
    PLAYER_COUNTS.find((n) => n === defaults.levels.length + 1) ?? 2,
  );
  const bots = players - 1;
  const [levels, setLevels] = useState<readonly Level[]>([
    ...defaults.levels,
    ...Array<Level>(3 - defaults.levels.length).fill(defaults.levels[0] ?? 'medium'),
  ]);
  const [first, setFirst] = useState<PlayerId | 'random' | null>(null);
  const [seed, setSeed] = useState(defaults.seed);
  const names = soloNames(players);

  return (
    <main className="page">
      <h1>New game</h1>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (first === null) return;
          onStart(seed ?? randomSeed(), {
            players,
            first,
            levels: levels.slice(0, bots),
          });
        }}
      >
        {seed !== null ? (
          <div className="notice">
            <p>
              This is a particular deal, for {plural(bots, 'bot')}. Everyone who plays it gets the
              same tiles.
            </p>
            <button type="button" onClick={() => setSeed(null)}>
              Use a random deal instead
            </button>
          </div>
        ) : (
          <Choice
            legend="Bots"
            value={players}
            onChange={(n) => {
              setPlayers(n);
              if (typeof first === 'number' && first >= n) setFirst(null);
            }}
            options={PLAYER_COUNTS.map((n) => ({ value: n, label: String(n - 1) }))}
          />
        )}
        {levels.slice(0, bots).map((level, i) => (
          <Choice
            key={i}
            legend={`Bot ${i + 1} level`}
            value={level}
            onChange={(l) => setLevels(levels.map((old, j) => (j === i ? l : old)))}
            options={LEVEL_OPTIONS}
          />
        ))}
        <Choice
          legend="Who goes first?"
          value={first}
          onChange={setFirst}
          options={[
            ...playerIds(players).map((p) => ({ value: p, label: must(names[p]) })),
            { value: 'random' as const, label: 'Random' },
          ]}
        />
        <SettingsForm settings={settings} onChange={onSettings} />
        {replacing && <p className="notice">Starting a new game replaces the one you left.</p>}
        <div className="form-actions">
          <button type="button" onClick={onBack}>
            Back
          </button>
          <button type="submit" className="primary" disabled={first === null}>
            {first === null ? 'Choose who goes first' : 'Start'}
          </button>
        </div>
      </form>
    </main>
  );
}
