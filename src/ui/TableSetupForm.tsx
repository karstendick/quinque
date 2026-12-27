import { useState } from 'react';
import { type TableSetup, checkSetup } from '../engine/table';
import { COLORS, playerIds, toFive, toHand } from '../engine/tiles';
import type { Color, PlayerId, Tile } from '../engine/types';
import { Choice } from './Choice';
import { NumberPicker } from './NumberPicker';
import { AssistChoice } from './SettingsForm';
import { ColorMark } from './Tile';
import type { Settings } from './settings';
import { colorName, nameOf, possessive } from './text';
import { useFocusOnChange } from './useFocus';

const ME: PlayerId = 0;

/** Copies a physical table into the app, one short page at a time. */
export function TableSetupForm({
  initial,
  replacing,
  settings,
  onSettings,
  onDone,
  onBack,
}: {
  /** Set when correcting the setup of a game in progress. */
  initial: TableSetup | null;
  replacing: boolean;
  settings: Settings;
  onSettings: (change: Partial<Settings>) => void;
  onDone: (setup: TableSetup) => void;
  onBack: () => void;
}) {
  const [page, setPage] = useState(0);
  useFocusOnChange(page);
  const [count, setCount] = useState(initial?.players.length ?? 3);
  const [others, setOthers] = useState<string[]>(() => {
    const names = initial?.players.slice(1) ?? [];
    return [0, 1, 2].map((i) => names[i] ?? '');
  });
  const [first, setFirst] = useState<PlayerId | null>(initial?.first ?? null);
  const [hands, setHands] = useState<Readonly<Record<number, readonly Tile[]>>>(
    initial?.hands ?? {},
  );
  const [colors, setColors] = useState<readonly Color[]>(initial?.myColors ?? []);
  const [pool, setPool] = useState<readonly Tile[]>(initial?.pool ?? []);

  const names = ['You', ...others.slice(0, count - 1).map((n, i) => n.trim() || `Player ${i + 2}`)];
  const pages = count + 2; // people, each opponent, colors, pool
  const opponent = playerIds(count).find((p) => p !== ME && p === page) ?? null;

  /** Numbers already entered somewhere other than `except`. */
  const taken = (except: number | 'pool'): Set<Tile> =>
    new Set([
      ...(except === 'pool' ? [] : pool),
      ...names.flatMap((_, p) => (p === ME || p === except ? [] : (hands[p] ?? []))),
    ]);

  const ready =
    page === 0
      ? first !== null && new Set(names).size === names.length
      : opponent !== null
        ? (hands[opponent]?.length ?? 0) === 5
        : page === count
          ? colors.length === 5
          : pool.length === 5;

  const setup = (): TableSetup | null => {
    if (first === null)
      return null;
    const opponents = playerIds(count)
      .filter((p) => p !== ME)
      .map((p) => ({ p, numbers: hands[p] ?? [] }));
    const myColors = toFive(colors);
    if (!myColors || pool.length !== 5 || opponents.some((o) => o.numbers.length !== 5))
      return null;
    return {
      players: names,
      me: ME,
      first,
      myColors,
      hands: Object.fromEntries(opponents.map((o) => [o.p, toHand(o.numbers)])),
      pool,
    };
  };
  const done = page === pages - 1 ? setup() : null;
  const problem = done && checkSetup(done);

  const title =
    page === 0
      ? initial
        ? 'Correct the table'
        : 'Help me at the table'
      : opponent !== null
        ? `${possessive(nameOf(names, opponent))} numbers`
        : page === count
          ? 'Your tile colors'
          : 'The pool';

  return (
    <main className="page wide">
      <h1>{title}</h1>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!ready)
            return;
          if (page < pages - 1)
            setPage(page + 1);
          else if (done && !problem)
            onDone(done);
        }}
      >
        {page === 0 && (
          <>
            <p className="notice">
              This helps you while you play a physical game. Everyone at the table should agree to
              you using it.
            </p>
            <Choice
              legend="Players, including you"
              value={count}
              onChange={(n) => {
                setCount(n);
                if (first !== null && first >= n)
                  setFirst(null);
              }}
              options={[2, 3, 4].map((n) => ({ value: n, label: String(n) }))}
            />
            {others.slice(0, count - 1).map((name, i) => (
              <label key={i} className="field">
                {i === 0 ? 'Player on your left' : 'Next player clockwise'}
                <input
                  value={name}
                  placeholder={`Player ${i + 2}`}
                  maxLength={14}
                  autoComplete="off"
                  onChange={(e) =>
                    setOthers(others.map((old, j) => (j === i ? e.target.value : old)))
                  }
                />
              </label>
            ))}
            {new Set(names).size !== names.length && (
              <p className="notice">Give each player a different name.</p>
            )}
            <Choice
              legend="Who goes first?"
              value={first}
              onChange={setFirst}
              options={playerIds(count).map((p) => ({ value: p, label: nameOf(names, p) }))}
            />
            <AssistChoice settings={settings} onChange={onSettings} />
            {replacing && !initial && (
              <p className="notice">Starting a new table game replaces the one you left.</p>
            )}
          </>
        )}
        {opponent !== null && (
          <>
            <p>Tap the five numbers on {possessive(nameOf(names, opponent))} stand, in any order.</p>
            <NumberPicker
              key={opponent}
              label={`${possessive(nameOf(names, opponent))} numbers`}
              picked={hands[opponent] ?? []}
              disabled={taken(opponent)}
              onChange={(picked) => setHands({ ...hands, [opponent]: picked })}
            />
          </>
        )}
        {page === count && (
          <>
            <p>Tap the colors of your own tiles, from your lowest slot to your highest.</p>
            <div className="color-order" aria-live="polite">
              {[0, 1, 2, 3, 4].map((i) =>
                colors[i] === undefined ? (
                  <span key={i} className="color-mark blank" />
                ) : (
                  <ColorMark key={i} color={colors[i]} />
                ),
              )}
            </div>
            <div className="choice-options">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  disabled={colors.includes(c)}
                  onClick={() => setColors([...colors, c])}
                >
                  <ColorMark color={c} /> {colorName(c)}
                </button>
              ))}
              <button type="button" disabled={colors.length === 0} onClick={() => setColors([])}>
                Start over
              </button>
            </div>
          </>
        )}
        {page === pages - 1 && (
          <>
            <p>Tap the five face-up tiles the game started with.</p>
            <NumberPicker
              key="pool"
              label="Starting pool"
              picked={pool}
              disabled={taken('pool')}
              onChange={setPool}
            />
            {problem && (
              <p className="notice" role="alert">
                {problem}
              </p>
            )}
          </>
        )}
        <div className="form-actions">
          <button type="button" onClick={() => (page === 0 ? onBack() : setPage(page - 1))}>
            Back
          </button>
          <button type="submit" className="primary" disabled={!ready || !!problem}>
            {page < pages - 1 ? 'Next' : initial ? 'Save' : 'Start'}
          </button>
        </div>
      </form>
    </main>
  );
}
