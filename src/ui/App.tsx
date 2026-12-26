import { useMemo, useState } from 'react';
import { Game } from './Game';
import { ReviewScreen } from './ReviewScreen';
import { Setup, type SetupDefaults } from './Setup';
import { TableGame } from './TableGame';
import { TableReview } from './TableReview';
import { TableSetupForm } from './TableSetupForm';
import { Start } from './Start';
import { useSettings } from './settings';
import { type SoloGame, useSoloGame } from './store';
import { useTableGame } from './tableStore';
import { useFocusOnChange } from './useFocus';

type Screen = 
  | 'start'
  | 'setup'
  | 'game'
  | 'review'
  | 'table'
  | 'table-setup'
  | 'table-edit'
  | 'table-review';

function SoloReview({
  game,
  onBack,
  onAgain,
}: {
  game: SoloGame;
  onBack: () => void;
  onAgain: () => void;
}) {
  const review = useMemo(() => game.review(), [game]);
  const { winner, me } = game.view;
  const result =
    winner === null ? 'You are out' : winner === me ? 'You won' : `${game.names[winner]} won`;
  return (
    <ReviewScreen
      review={review}
      names={game.names}
      result={result}
      maxAssist={game.maxAssist}
      onBack={onBack}
      onAgain={onAgain}
    />
  );
}

export function App() {
  const [screen, setScreen] = useState<Screen>('start');
  useFocusOnChange(screen);
  const [settings, updateSettings] = useSettings();
  const solo = useSoloGame();
  const table = useTableGame();
  const tableOpen = !!table.run && table.run.view.phase !== 'over';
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
        onReview={() => setScreen('review')}
      />
    );
  }
  if (screen === 'review' && solo.game) {
    return (
      <SoloReview game={solo.game} onBack={() => setScreen('game')} onAgain={() => setUp('')} />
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
  if (screen === 'table' && table.session) {
    return (
      <TableGame
        session={table.session}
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
          if (editing) table.dispatch({ type: 'setup', setup });
          else table.start(setup);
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
      onNew={() => setUp('')}
      onResume={() => setScreen('game')}
      onReview={() => setScreen('review')}
      onReviewTable={table.run?.view.phase === 'over' ? () => setScreen('table-review') : null}
    />
  );
}
