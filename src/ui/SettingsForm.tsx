import { Choice } from './Choice';
import { ASSIST } from '../engine/coach';
import { ASSIST_HINTS, ASSIST_NAMES } from './text';
import { PAUSE_RANGE, type Settings } from './settings';

export function AssistChoice({
  settings,
  onChange,
}: {
  settings: Settings;
  onChange: (change: Partial<Settings>) => void;
}) {
  return (
    <>
      <Choice
        legend="Assist"
        value={settings.assist}
        onChange={(assist) => onChange({ assist })}
        options={Object.values(ASSIST).map((value) => ({ value, label: ASSIST_NAMES[value] }))}
        hint={ASSIST_HINTS[settings.assist]}
      />
      {settings.assist === ASSIST.coach && (
        <label className="check">
          <input
            type="checkbox"
            checked={settings.alwaysHint}
            onChange={(e) => onChange({ alwaysHint: e.target.checked })}
          />
          Always show suggestions
        </label>
      )}
    </>
  );
}

export function AppearanceChoice({
  settings,
  onChange,
}: {
  settings: Settings;
  onChange: (change: Partial<Settings>) => void;
}) {
  return (
    <Choice
      legend="Appearance"
      value={settings.appearance}
      onChange={(appearance) => onChange({ appearance })}
      options={[
        { value: 'device', label: 'Same as device' },
        { value: 'light', label: 'Light' },
        { value: 'dark', label: 'Dark' },
      ]}
    />
  );
}

export function SettingsForm({
  settings,
  onChange,
}: {
  settings: Settings;
  onChange: (change: Partial<Settings>) => void;
}) {
  return (
    <>
      <AssistChoice settings={settings} onChange={onChange} />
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
