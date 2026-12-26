import { useState } from 'react';
import { Game } from './Game';
import { Setup, type SetupDefaults } from './Setup';
import { Start } from './Start';
import { useSettings } from './settings';
import { useSoloGame } from './store';

type Screen = 'start' | 'setup' | 'game';

export function App() {
  const [screen, setScreen] = useState<Screen>('start');
  const [settings, updateSettings] = useSettings();
  const solo = useSoloGame();
  const [defaults, setDefaults] = useState<SetupDefaults>({ levels: ['medium'], seed: '' });

  const setUp = (seed: string) => {
    setDefaults({ levels: solo.game?.config.levels ?? ['medium'], seed });
    setScreen('setup');
  };

  if (screen === 'game' && solo.game) {
    return (
      <Game
        game={solo.game}
        settings={settings}
        onSettings={updateSettings}
        onLeave={() => setScreen('start')}
        onAgain={setUp}
      />
    );
  }
  if (screen === 'setup') {
    return (
      <Setup
        defaults={defaults}
        replacing={!!solo.summary && !solo.summary.over}
        settings={settings}
        onSettings={updateSettings}
        onBack={() => setScreen('start')}
        onStart={(seed, config) => {
          solo.start(seed, config);
          setScreen('game');
        }}
      />
    );
  }
  return (
    <Start
      summary={solo.summary}
      discarded={solo.discarded}
      onNew={() => setUp('')}
      onResume={() => setScreen('game')}
    />
  );
}
