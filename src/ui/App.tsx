import { useEffect, useState } from 'react';
import { Game } from './Game';
import { Setup, type SetupDefaults } from './Setup';
import { SoloReview } from './SoloReview';
import { TableGame } from './TableGame';
import { TableReview } from './TableReview';
import { TableSetupForm } from './TableSetupForm';
import { Start } from './Start';
import type { Level } from '../engine/bots';
import { parseDeal, takeLink } from './dealLink';
import { Puzzles } from './Puzzles';
import { parsePuzzleSeed } from './makePuzzle';
import { useSettings } from './settings';
import { useSoloGame } from './store';
import { useTableGame } from './tableStore';
import { useFocusOnChange } from './useFocus';

type Screen =
  | 'start'
  | 'setup'
  | 'game'
  | 'review'
  | 'puzzles'
  | 'table'
  | 'table-setup'
  | 'table-edit'
  | 'table-review';

export function App() {
  const [screen, setScreen] = useState<Screen>('start');
  useFocusOnChange(screen);
  const [settings, updateSettings] = useSettings();
  const solo = useSoloGame();
  const table = useTableGame();
  const tableOpen = !!table.replay && table.replay.view.phase !== 'over';
  const [defaults, setDefaults] = useState<SetupDefaults>({ levels: ['medium'], seed: null });
  const [puzzles, setPuzzles] = useState<{ sharedSeed: number | null; visit: number }>({
    sharedSeed: null,
    visit: 0,
  });
  const [badLink, setBadLink] = useState<'deal' | 'puzzle' | null>(null);

  const openPuzzles = (sharedSeed: number | null) => {
    setPuzzles((old) => ({ sharedSeed, visit: old.visit + 1 }));
    setScreen('puzzles');
  };

  // A shared deal or puzzle, in the link that opened the app or one followed while it is open.
  useEffect(() => {
    const open = () => {
      const seed = takeLink(parsePuzzleSeed);
      if (seed !== null) {
        setBadLink(seed === 'bad' ? 'puzzle' : null);
        if (seed === 'bad')
          setScreen('start');
        else
          openPuzzles(seed);
        return;
      }
      const deal = takeLink(parseDeal);
      if (deal === null)
        return;
      setBadLink(deal === 'bad' ? 'deal' : null);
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
        onReview={() => setScreen('review')}
      />
    );
  }
  if (screen === 'review' && solo.game) {
    return (
      <SoloReview
        game={solo.game}
        store={solo}
        onBack={() => setScreen('game')}
        onAgain={() => setUp(null)}
      />
    );
  }
  if (screen === 'puzzles') {
    return (
      <Puzzles
        key={puzzles.visit}
        sharedSeed={puzzles.sharedSeed}
        onBack={() => setScreen('start')}
      />
    );
  }
  if (screen === 'table-review' && table.session) {
    return (
      <TableReview
        session={table.session}
        store={table}
        onBack={() => setScreen('table')}
        onAgain={() => setScreen('table-setup')}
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
        onReview={() => setScreen('table-review')}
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
      settings={settings}
      onSettings={updateSettings}
      summary={solo.summary}
      discarded={solo.discarded || table.discarded}
      tablePlayers={tableOpen && table.session ? table.session.setup.players.slice(1) : null}
      onPuzzles={() => openPuzzles(null)}
      onTable={() => setScreen('table-setup')}
      onResumeTable={() => setScreen('table')}
      badLink={badLink}
      onNew={() => setUp(null)}
      onResume={() => setScreen('game')}
      onReview={() => setScreen('review')}
      onReviewTable={table.replay?.view.phase === 'over' ? () => setScreen('table-review') : null}
    />
  );
}
