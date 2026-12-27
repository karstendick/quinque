import { useEffect, useState } from 'react';
import { Game } from './Game';
import { Setup, type SetupDefaults } from './Setup';
import { Start } from './Start';
import type { Level } from '../engine/bots';
import { type Deal, takeDeal } from './dealLink';
import { useSettings } from './settings';
import { useSoloGame } from './store';

type Screen = 'start' | 'setup' | 'game';

export function App() {
  const [screen, setScreen] = useState<Screen>('start');
  const [settings, updateSettings] = useSettings();
  const solo = useSoloGame();
  const [defaults, setDefaults] = useState<SetupDefaults>({ levels: ['medium'], seed: null });
  const [badLink, setBadLink] = useState(false);

  // A shared deal, in the link that opened the app or one followed while it is open.
  useEffect(() => {
    const open = () => {
      const deal: Deal | null | 'bad' = takeDeal();
      if (deal === null)
        return;
      setBadLink(deal === 'bad');
      if (deal === 'bad') {
        setScreen('start');
        return;
      }
      setDefaults({ levels: Array<Level>(deal.players - 1).fill('medium'), seed: deal.seed });
      setScreen('setup');
    };
    open();
    window.addEventListener('hashchange', open);
    return () => window.removeEventListener('hashchange', open);
  }, []);

  const setUp = (seed: number | null) => {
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
        key={defaults.seed}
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
      badLink={badLink}
      onNew={() => setUp(null)}
      onResume={() => setScreen('game')}
    />
  );
}
