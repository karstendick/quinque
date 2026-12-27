import { useEffect, useState } from 'react';
import { Game } from './Game';
import { Setup, type SetupDefaults } from './Setup';
import { TableGame } from './TableGame';
import { TableSetupForm } from './TableSetupForm';
import { Start } from './Start';
import type { Level } from '../engine/bots';
import { type Deal, takeDeal } from './dealLink';
import { useSettings } from './settings';
import { useSoloGame } from './store';
import { useTableGame } from './tableStore';

type Screen = 'start' | 'setup' | 'game' | 'table' | 'table-setup' | 'table-edit';

export function App() {
  const [screen, setScreen] = useState<Screen>('start');
  const [settings, updateSettings] = useSettings();
  const solo = useSoloGame();
  const table = useTableGame();
  const tableOpen = !!table.replay && table.replay.view.phase !== 'over';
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
  if (screen === 'table' && table.session && table.replay) {
    return (
      <TableGame
        session={table.session}
        replay={table.replay}
        store={table}
        settings={settings}
        onSettings={updateSettings}
        onLeave={() => setScreen('start')}
        onNew={() => setScreen('table-setup')}
        onEditSetup={() => setScreen('table-edit')}
      />
    );
  }
  if (screen === 'table-setup' || screen === 'table-edit') {
    const editing = screen === 'table-edit' && table.session ? table.session.setup : null;
    return (
      <TableSetupForm
        key={screen}
        initial={editing}
        replacing={tableOpen}
        settings={settings}
        onSettings={updateSettings}
        onBack={() => setScreen(editing ? 'table' : 'start')}
        onDone={(setup) => {
          if (editing)
            table.dispatch({ type: 'setup', setup });
          else
            table.start(setup);
          setScreen('table');
        }}
      />
    );
  }
  return (
    <Start
      summary={solo.summary}
      discarded={solo.discarded || table.discarded}
      tablePlayers={tableOpen && table.session ? table.session.setup.players.slice(1) : null}
      onTable={() => setScreen('table-setup')}
      onResumeTable={() => setScreen('table')}
      badLink={badLink}
      onNew={() => setUp(null)}
      onResume={() => setScreen('game')}
    />
  );
}
