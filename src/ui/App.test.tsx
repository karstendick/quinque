// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const cell = (n: number) => document.querySelector<HTMLElement>(`[data-tile="${n}"]`)!;
const click = (el: HTMLElement) => fireEvent.click(el);

/** Starts from a shared link, so the deal is always the same. */
function startGame(first = 'You') {
  window.location.hash = '#deal=11&bots=1';
  render(<App />);
  click(screen.getByLabelText(first));
  click(button('Start'));
}

const save = (settings: object) =>
  localStorage.setItem('quinque.settings', JSON.stringify({ seenTutorial: true, ...settings }));

beforeEach(() => {
  localStorage.clear();
  save({});
  window.location.hash = '';
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('setup', () => {
  const savedFirst = () => JSON.parse(localStorage.getItem('quinque.solo')!).config.first;
  it('presets who goes first to Random, whatever was chosen last time', () => {
    startGame('Bot 1');
    expect(savedFirst()).toBe(1);
    cleanup();
    render(<App />);
    click(button('Play against bots'));
    expect(screen.getByLabelText('Random')).toHaveProperty('checked', true);
    click(button('Start'));
    expect(savedFirst()).toBe('random');
  });
  it('goes back to Random if the chosen bot is taken out', () => {
    render(<App />);
    click(button('Play against bots'));
    click(screen.getByLabelText('3'));
    click(screen.getByLabelText('Bot 3'));
    click(screen.getByLabelText('2'));
    expect(screen.getByLabelText('Random')).toHaveProperty('checked', true);
  });
  it('tells the player when a save was discarded', () => {
    localStorage.setItem('quinque.solo', '{"version":99}');
    render(<App />);
    expect(screen.getByText(/could not be read/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Resume/ })).toBeNull();
  });
});

describe('shared deals', () => {
  it('open Setup without replacing a saved game until the player starts', () => {
    startGame();
    const saved = localStorage.getItem('quinque.solo');
    cleanup();
    window.location.hash = '#deal=99&bots=3';
    render(<App />);
    expect(window.location.hash).toBe('');
    expect(screen.getByText(/particular deal, for 3 bots/)).toBeTruthy();
    expect(screen.getByLabelText('Random')).toHaveProperty('checked', true);
    expect(localStorage.getItem('quinque.solo')).toBe(saved);
    click(screen.getByLabelText('Bot 3'));
    click(button('Start'));
    expect(JSON.parse(localStorage.getItem('quinque.solo')!)).toMatchObject({
      seed: 99,
      config: { players: 4, first: 3 },
    });
  });
  it('say so when the link is damaged', () => {
    window.location.hash = '#deal=oops';
    render(<App />);
    expect(screen.getByText(/incomplete or damaged/)).toBeTruthy();
  });
  it('can be copied from the menu, by hand if the browser refuses', async () => {
    startGame();
    click(button('Menu'));
    click(button('Copy link to this deal')); // jsdom has no clipboard
    const link = (await screen.findByLabelText('Link to this deal')) as HTMLInputElement;
    expect(link.value).toMatch(/#deal=11&bots=1$/);
  });
});

describe('a solo game', () => {
  it('reveals, asks and waits for Continue', () => {
    startGame();
    click(button(/^Reveal red/));
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
    const pool = screen.getByRole('group', { name: 'Pool' });
    expect(within(pool).getAllByRole('button')).toHaveLength(6);
    click(within(pool).getAllByRole('button')[0]!);
    click(button('Same dots?'));
    click(button(/^Same dots\? Tile 2/));
    click(button('Ask'));
    expect(within(pool).getAllByRole('button')).toHaveLength(5);
    click(button('Continue'));
    expect(within(pool).getAllByRole('button')).toHaveLength(6); // the bot revealed
  });

  it('crosses out numbers and resumes with them', () => {
    startGame();
    click(cell(33));
    click(button(/^Reveal red/));
    cleanup();
    render(<App />);
    click(button(/Resume/));
    expect(cell(33).getAttribute('aria-label')).toMatch(/crossed out by you/);
    expect(within(screen.getByRole('group', { name: 'Pool' })).getAllByRole('button')).toHaveLength(6);
  });

  it('marks a number the player wrote differently from a known one', () => {
    startGame();
    click(button(/^Tile 1,/));
    const written = document.querySelector<HTMLElement>('.stand .slot-face')!;
    const color = [...written.classList].find((name) => /^c\d$/.test(name));
    click(document.querySelector<HTMLElement>(`.cell:has(.${color})`)!);
    expect(button(/^Tile 1,.*you wrote/)).toBeTruthy();
    expect(written.classList.contains('known')).toBe(false);
    click(button(/^Bot 1.*Show details/));
    const theirs = screen.getByRole('dialog').querySelectorAll('.slot-face');
    expect(theirs).toHaveLength(5);
    expect([...theirs].every((face) => face.classList.contains('known'))).toBe(true);
  });
  it('explains a rejected declaration without using it up', () => {
    startGame();
    click(button('Declare'));
    click(button('Confirm'));
    expect(screen.getByRole('alert').textContent).toMatch(/all five/);
    click(button('Cancel'));
    expect(button('Declare')).toBeTruthy();
  });

  it('moves on by itself in Live pacing, and stops while declaring', () => {
    vi.useFakeTimers();
    save({ pacing: 'live', pauseSeconds: 5 });
    startGame('Bot 1');
    const poolSize = () =>
      within(screen.getByRole('group', { name: 'Pool' })).getAllByRole('button').length;
    click(button('Declare'));
    act(() => void vi.advanceTimersByTime(60_000));
    expect(poolSize()).toBe(5);
    click(button('Cancel'));
    act(() => void vi.advanceTimersByTime(4_900));
    expect(poolSize()).toBe(5);
    act(() => void vi.advanceTimersByTime(200));
    expect(poolSize()).toBe(6);

    // Editing notes does not stretch the pause, and the next one is full length.
    act(() => void vi.advanceTimersByTime(3_000));
    click(cell(33));
    act(() => void vi.advanceTimersByTime(1_900));
    expect(poolSize()).toBe(6);
    act(() => void vi.advanceTimersByTime(200));
    expect(poolSize()).toBe(5);
  });
});

describe('asking a question', () => {
  const poolTiles = () =>
    within(screen.getByRole('group', { name: 'Pool' })).getAllByRole('button');
  const numberOf = (el: HTMLElement) => el.getAttribute('aria-label')!.split(',')[0]!;
  const lit = () => document.querySelectorAll('.stand .target').length;
  const status = () => document.querySelector('.status')!.textContent;
  const pressed = (name: string) => button(name).getAttribute('aria-pressed');

  function pickTile(i = 0): string {
    startGame();
    click(button(/^Reveal red/));
    const picked = poolTiles()[i]!;
    click(picked);
    return numberOf(picked);
  }

  it('finds where a tile fits, then lights up its notch until the next move', () => {
    const n = pickTile();
    expect(screen.queryByRole('button', { name: 'Ask' })).toBeNull();
    click(button('Sort it'));
    expect(pressed('Sort it')).toBe('true');
    expect(lit()).toBe(0);
    expect(status()).toBe(`Sort ${n}?`);
    click(button('Ask'));
    expect(screen.queryByRole('group', { name: /How will you use/ })).toBeNull();
    expect(document.querySelector('.notch.lit')).toBe(button(new RegExp(`^Notch \\d: ${n}$`)));
    expect(screen.getAllByText(new RegExp(`^You asked “Sort it”: .*${n}\\.`)).length).toBeGreaterThan(0);
    click(button('Continue'));
    expect(document.querySelector('.lit')).toBeNull();
  });

  it('lights up the player’s tiles only for “Same dots?”', () => {
    const n = pickTile();
    expect(lit()).toBe(0);
    click(button('Same dots?'));
    expect(lit()).toBe(5);
    expect(screen.queryByRole('button', { name: 'Ask' })).toBeNull();
    click(button(/^Same dots\? Tile 4/));
    expect(button(/^Same dots\? Tile 4/).getAttribute('aria-pressed')).toBe('true');
    expect(status()).toBe(`Same dots on ${n} and tile 4?`);
    expect(button('Ask')).toBeTruthy();
  });

  it('takes one of the player’s own tiles as a shortcut for “Same dots?”', () => {
    const n = pickTile();
    click(button(/^Same dots\? Tile 1/));
    expect(pressed('Same dots?')).toBe('true');
    expect(status()).toBe(`Same dots on ${n} and tile 1?`);
  });

  it('never asks from a notch', () => {
    pickTile();
    click(button('Notch 2, empty'));
    expect(screen.getByRole('dialog', { name: 'Between your tiles 2 and 3' })).toBeTruthy();
    click(button('All your clues'));
    expect(screen.getByRole('dialog', { name: 'Your clues' })).toBeTruthy();
    click(button('Close'));
    expect(pressed('Sort it')).toBe('false');
    expect(screen.queryByRole('button', { name: 'Ask' })).toBeNull();
  });

  it('lets the player change their mind', () => {
    pickTile();
    click(button(/^Same dots\? Tile 1/));
    click(button('Sort it'));
    expect(lit()).toBe(0);
    click(button('Same dots?')); // the tile chosen before is forgotten
    expect(screen.queryByRole('button', { name: 'Ask' })).toBeNull();

    const other = poolTiles()[1]!;
    click(other);
    expect(pressed('Same dots?')).toBe('false');
    expect(status()).toContain(`How will you use ${numberOf(other)}?`);

    click(other); // again, to cancel
    expect(screen.queryByRole('button', { name: 'Same dots?' })).toBeNull();
    expect(button(/^Tile 1,/)).toBeTruthy();
  });

  it('moves focus to the choices, and back to the pool tile on Escape', () => {
    const n = pickTile(2);
    const group = screen.getByRole('group', { name: `How will you use ${n}?` });
    expect(document.activeElement).toBe(group);
    expect(screen.getByRole('status').textContent).toContain(`How will you use ${n}?`);
    fireEvent.keyDown(group, { key: 'Escape' });
    expect(group.isConnected).toBe(false);
    expect(document.activeElement).toBe(poolTiles()[2]);
  });
});

describe('assist', () => {
  const setLevel = (assist: number) => save({ assist });
  const ruledOut = () => screen.queryAllByRole('button', { name: /ruled out/ }).length;

  it('marks nothing at Off and offers no help', () => {
    setLevel(0);
    startGame();
    expect(ruledOut()).toBe(0);
    expect(screen.queryByRole('button', { name: 'Check my notes' })).toBeNull();
  });

  it('crosses out visible numbers at Bookkeeping, the default', () => {
    startGame();
    expect(ruledOut()).toBe(10); // one bot's stand and the pool
    expect(screen.queryByText(/hands left/)).toBeNull();
  });

  it('keeps the player’s marks when the level is lowered', () => {
    setLevel(2);
    startGame();
    const open = screen
      .getAllByRole('button', { name: /, \d dots?$/ })
      .find((b) => b.classList.contains('cell'))!;
    click(open);
    click(button('Check my notes'));
    expect(open.getAttribute('aria-label')).toMatch(/still possible/);
    click(button('Menu'));
    click(screen.getByLabelText('Off'));
    expect(ruledOut()).toBe(0);
    expect(open.getAttribute('aria-label')).toMatch(/crossed out by you/);
  });

  it('explains an automatic mark at Deductions', () => {
    setLevel(2);
    startGame();
    expect(screen.getByText(/hands left/)).toBeTruthy();
    const pool = within(screen.getByRole('group', { name: 'Pool' })).getAllByRole('button')[0]!;
    const n = pool.getAttribute('aria-label')!.split(',')[0]!;
    click(button(new RegExp(`^${n},.*ruled out`)));
    expect(screen.getByText(`${n} is in the pool.`)).toBeTruthy();
  });

  it.each([
    [0, 'Off'],
    [1, 'Bookkeeping'],
    [2, 'Deductions'],
    [3, 'Coach'],
  ])('reads %s, saved before there were nudges, as %s, and then saves its name', (saved, name) => {
    setLevel(saved);
    startGame();
    click(button('Menu'));
    expect(screen.getByLabelText(name)).toHaveProperty('checked', true);
    expect(screen.queryByLabelText('Always show suggestions') !== null).toBe(name === 'Coach');
    click(screen.getByLabelText('Dark')); // saves the settings
    expect(JSON.parse(localStorage.getItem('quinque.settings')!).assist).toBe(name.toLowerCase());
    expect(JSON.parse(localStorage.getItem('quinque.solo')!).maxAssist).toBe(name.toLowerCase());
  });

  it('suggests a reveal and a question at Coach, then rates the choice', () => {
    setLevel(3);
    startGame();
    expect(screen.queryByRole('button', { name: /suggested/ })).toBeNull();
    click(button('Hint'));
    click(button('Close'));
    click(button(/suggested/));
    click(button('Hint'));
    click(screen.getAllByRole('button', { name: 'Choose' })[0]!);
    const rating = /bits, 1st of 36\. Splits/;
    expect(document.querySelector('.status')!.textContent).toMatch(rating);
    expect(screen.getByRole('status').textContent).toMatch(rating);
    expect(button('Ask')).toBeTruthy();
  });
});

describe('nudges', () => {
  const status = () => document.querySelector('.status')!.textContent;
  const outlined = () => screen.queryAllByRole('button', { name: /can be ruled out/ });

  it('help one step at a time from the first turn, and never block it', () => {
    save({ assist: 'nudges' });
    startGame();
    const total = Number(/^You can rule out (\d+) more numbers from the color order\.$/.exec(status()!)![1]);
    expect(outlined()).toHaveLength(0);
    click(button('Where?'));
    expect(status()).toBe('Look at the order of your colors.');
    expect(outlined()).toHaveLength(0);
    click(button('Answer'));
    expect(status()).toBe(`The order of your colors rules out the ${total} outlined numbers.`);
    expect(outlined()).toHaveLength(total);
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull(); // there is only one group

    click(outlined()[0]!);
    expect(outlined()).toHaveLength(total - 1);
    outlined().forEach(click);
    expect(status()).toBe('There is nothing more to rule out.');
    click(button('Done'));
    expect(status()).toBe('Your turn. Reveal a color.');
    expect(button('Check my notes')).toBeTruthy();
  });

  it('let the player carry on without answering', () => {
    save({ assist: 'nudges' });
    startGame();
    click(button(/^Reveal red/));
    expect(status()).toMatch(/Pick a pool tile/);
    expect(screen.queryByRole('button', { name: 'Where?' })).toBeNull();
  });

  it('stay away once dismissed, even after a reload, until there is something new', () => {
    save({ assist: 'nudges' });
    startGame();
    const total = Number(/\d+/.exec(status()!)![0]);
    click(button('Not now'));
    expect(status()).toBe('Your turn. Reveal a color.');
    cleanup();
    render(<App />);
    click(button(/Resume/));
    expect(status()).toBe('Your turn. Reveal a color.');

    click(button(/^Reveal red/));
    click(within(screen.getByRole('group', { name: 'Pool' })).getAllByRole('button')[0]!);
    click(button('Sort it'));
    click(button('Ask'));
    while (screen.queryByRole('button', { name: 'Continue' }))
      click(button('Continue'));
    // The first clue rules out more. The count is everything missed, not only what is new.
    expect(status()).toMatch(/color order, \d+ from a single clue\.$/);
    expect(Number(/\d+/.exec(status()!)![0])).toBeGreaterThan(total);
  });

  it('wait to be asked in Live pacing', () => {
    save({ assist: 'nudges', pacing: 'live' });
    startGame();
    expect(status()).toBe('Your turn. Reveal a color.');
    click(button('Missed any?'));
    expect(status()).toMatch(/^You can rule out/);
    click(button('Not now'));
    expect(button('Missed any?')).toBeTruthy();
  });

  it('are not offered at other levels', () => {
    for (const assist of ['off', 'bookkeeping', 'deductions', 'coach']) {
      save({ assist, pacing: 'live' });
      startGame();
      expect(status()).toMatch(/^Your turn/);
      expect(screen.queryByRole('button', { name: 'Missed any?' })).toBeNull();
      cleanup();
      localStorage.removeItem('quinque.solo');
    }
  });
});

describe('review', () => {
  it('opens after a game and survives a reload', () => {
    startGame();
    // A legal but wrong guess against one bot ends the game at once.
    const legal = () => {
      const cells = screen.getAllByRole('button').filter((b) => b.classList.contains('cell'));
      const open = cells.filter((b) => !/ruled out/.test(b.getAttribute('aria-label')!));
      const colors = screen
        .getAllByRole('button', { name: /^Tile \d,/ })
        .map((b) => /^Tile \d, (\w+)/.exec(b.getAttribute('aria-label')!)![1]!);
      let low = 0;
      return colors.map((c) => {
        const cell = open.find((b) => {
          const [n, name] = b.getAttribute('aria-label')!.split(', ');
          return name === c && Number(n) > low;
        })!;
        low = Number(cell.getAttribute('aria-label')!.split(',')[0]);
        return cell;
      });
    };
    click(button(/^Reveal red/));
    const cells = legal();
    click(button('Declare'));
    cells.forEach(click);
    click(button('Confirm'));
    click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Declare' }));
    expect(screen.getAllByText(/Bot 1 wins/).length).toBeGreaterThan(0);
    click(button('Review'));
    expect(screen.getByRole('heading', { name: 'Bot 1 won' })).toBeTruthy();
    expect(screen.getByText(/You guessed in round 1/)).toBeTruthy();
    expect(screen.getByText('Bookkeeping')).toBeTruthy();
    expect(screen.getByText('No question this turn')).toBeTruthy();
    expect(button('Copy link to this deal')).toBeTruthy();
    cleanup();
    render(<App />);
    expect(screen.queryByRole('button', { name: /Resume/ })).toBeNull();
    click(button('Review last game'));
    expect(screen.getByRole('heading', { name: 'Bot 1 won' })).toBeTruthy();
  });
});

describe('tutorial', () => {
  it('opens before the first game only', () => {
    localStorage.clear();
    startGame();
    expect(screen.getByRole('dialog', { name: 'Find your five numbers' })).toBeTruthy();
    for (let i = 0; i < 3; i++)
      click(button('Next'));
    click(button('Got it'));
    expect(screen.queryByRole('dialog')).toBeNull();
    cleanup();
    startGame();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('keyboard', () => {
  it('moves between numbers with the arrow keys', () => {
    startGame();
    button(/^1,/).focus();
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(button(/^7,/));
  });
  it('keeps focus in the game when the focused button goes away', () => {
    startGame('Bot 1');
    // Continue twice hands the turn to the player eventually; focus must never fall to the body.
    for (let i = 0; i < 3; i++) {
      const next = screen.queryByRole('button', { name: 'Continue' });
      if (!next)
        break;
      next.focus();
      click(next);
      expect(document.activeElement).not.toBe(document.body);
    }
    expect(button(/^Reveal red/)).toBeTruthy();
  });
});
