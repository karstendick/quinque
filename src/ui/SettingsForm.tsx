import { Choice } from './Choice';
import { PAUSE_RANGE, type Settings } from './settings';

export function SettingsForm({
  settings,
  onChange,
}: {
  settings: Settings;
  onChange: (change: Partial<Settings>) => void;
}) {
  return (
    <>
      <Choice
        legend="Pacing"
        value={settings.pacing}
        onChange={(pacing) => onChange({ pacing })}
        options={[
          { value: 'relaxed', label: 'Relaxed' },
          { value: 'live', label: 'Live' },
        ]}
        hint={
          settings.pacing === 'relaxed'
            ? 'The game waits for you after every reveal and answer.'
            : 'The game moves on by itself after a short pause. Declare before it ends to beat a bot to it.'
        }
      />
      {settings.pacing === 'live' && (
        <label className="slider">
          Pause: {settings.pauseSeconds} seconds
          <input
            type="range"
            min={PAUSE_RANGE.min}
            max={PAUSE_RANGE.max}
            value={settings.pauseSeconds}
            onChange={(e) => onChange({ pauseSeconds: Number(e.target.value) })}
          />
        </label>
      )}
    </>
  );
}
