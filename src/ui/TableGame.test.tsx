// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { TableEvent, TableSetup } from '../engine/table';
import { App } from './App';
import { EMPTY_NOTES } from './notes';
import { type TableSession, parseTableSave, tableReducer, toTableSave } from './tableStore';

const click = (el: HTMLElement) => fireEvent.click(el);
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const number = (n: number) =>
  screen
    .getAllByRole('button', { name: new RegExp(`^${n},`) })
    .find((b) => b.classList.contains('cell'))!;
const poolTile = (n: number) =>
  within(screen.getByRole('group', { name: 'Pool' })).getByRole('button', {
    name: new RegExp(`^${n},`),
  });

// The spec's worked example. Say the user's hand is 3, 20, 27, 39, 56.
const setup: TableSetup = {
  players: ['You', 'Emma', 'Raj'],
  me: 0,
  first: 1,
  myColors: [2, 4, 1, 3, 0],
  hands: { 1: [17, 23, 29, 35, 46], 2: [14, 31, 43, 45, 57] },
  pool: [19, 21, 28, 37, 50],
};

function open(events: TableEvent[] = [], assist = 'deductions') {
  const session: TableSession = { setup, events, notes: EMPTY_NOTES, maxAssist: 0 };
  localStorage.setItem('quinque.table', JSON.stringify(toTableSave(session)));
  localStorage.setItem('quinque.settings', JSON.stringify({ assist }));
  render(<App />);
  click(button(/Resume table game|Review last table game/));
}

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('table setup', () => {
  it('copies a table page by page', () => {
    render(<App />);
    click(button('Help me at the table'));
    fireEvent.change(screen.getByLabelText('Player on your left'), { target: { value: 'Emma' } });
    fireEvent.change(screen.getByLabelText('Next player clockwise'), { target: { value: 'Raj' } });
    expect(button('Next')).toHaveProperty('disabled', true);
    click(screen.getByLabelText('Emma'));
    click(button('Next'));
    for (const n of [46, 17, 23, 35, 29])
      click(number(n));
    click(button('Next'));
    click(number(46)); // Emma's, so it cannot be picked again
    for (const n of [14, 31, 43, 45])
      click(number(n));
    expect(button('Next')).toHaveProperty('disabled', true);
    click(number(57));
    click(button('Next'));
    for (const c of ['blue', 'orange', 'pink', 'red', 'green'])
      click(button(new RegExp(`${c}$`)));
    click(button('Next'));
    for (const n of setup.pool)
      click(number(n));
    click(button('Start'));
    expect(screen.getByText(/Emma’s turn/)).toBeTruthy();
    const saved = JSON.parse(localStorage.getItem('quinque.table')!) as TableSession;
    expect(saved.setup).toEqual({ ...setup, hands: { 1: setup.hands[1], 2: setup.hands[2] } });
  });
});

describe('a table game', () => {
  it('records an opponent’s turn in two taps and updates at once', () => {
    open();
    expect(screen.getByText('845 hands left')).toBeTruthy();
    click(number(30));
    expect(screen.getByText('761 hands left')).toBeTruthy();
    click(poolTile(37));
    expect(screen.getByText(/Raj’s turn/)).toBeTruthy();
    click(button('Asked? Add Emma’s question'));
    click(button(/^Sort it/));
    expect(screen.getByText('Emma asked “Sort it”: 4 numbers are lower than 37.')).toBeTruthy();
    click(button('Undo'));
    click(button('Undo'));
    click(button('Undo'));
    expect(screen.getByText('845 hands left')).toBeTruthy();
  });

  it('takes the user’s own question and answer', () => {
    open([
      { type: 'reveal', player: 0, tile: 30 }, // corrects whose turn it was
    ]);
    click(poolTile(37));
    click(button('Same dots?'));
    expect(screen.queryByRole('button', { name: 'Enter answer' })).toBeNull();
    click(button(/^Same dots\? Tile 3/));
    click(button('Enter answer'));
    click(button('Yes, same'));
    expect(screen.getByText('214 hands left')).toBeTruthy();
    expect(screen.getByText(/Emma’s turn/)).toBeTruthy();
  });

  it('lets the user change their mind, then lights up the notch of the answer', () => {
    open([{ type: 'reveal', player: 0, tile: 30 }]);
    click(poolTile(37));
    click(button(/^Same dots\? Tile 3/)); // the shortcut
    click(poolTile(30));
    expect(screen.queryByRole('button', { name: 'Enter answer' })).toBeNull();
    click(poolTile(30)); // again, to cancel
    expect(screen.queryByRole('group', { name: /How will you use/ })).toBeNull();
    expect(button('Undo')).toBeTruthy();
    click(poolTile(37));
    click(button('Sort it'));
    button('Enter answer').focus();
    click(button('Enter answer'));
    click(button('3 lower'));
    expect(document.activeElement).toBe(document.querySelector('.status')); // not Undo
    expect(screen.getByText('336 hands left')).toBeTruthy();
    expect(document.querySelector('.notch.lit')).toBe(button('Notch 3: 37'));
    click(number(32));
    expect(document.querySelector('.notch.lit')).toBeNull();
  });

  it('asks whether to trust a wrong guess', () => {
    open();
    click(button('Declare'));
    click(screen.getByLabelText('Emma'));
    click(screen.getByLabelText('Wrong'));
    click(screen.getByLabelText(/Enter the numbers/));
    const dialog = within(screen.getByRole('dialog'));
    for (const n of [2, 8, 9, 15, 16]) {
      click(dialog.getByRole('button', { name: new RegExp(`^${n},`) }));
    }
    expect(dialog.getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true);
    click(screen.getByLabelText('No'));
    click(dialog.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('845 hands left')).toBeTruthy();
    expect(screen.getByText(/Raj’s turn/)).toBeTruthy();
    // Change the answer later, in the history.
    click(button('Menu'));
    click(button('History'));
    click(button('Edit'));
    click(screen.getByLabelText('Yes'));
    click(button('Save'));
    expect(screen.queryByText('845 hands left')).toBeNull();
  });

  it('stops at an impossible entry and lets the user correct it', () => {
    open([
      { type: 'reveal', player: 1, tile: 30 },
      { type: 'theirQuestion', player: 1, tile: 21, question: null },
      { type: 'reveal', player: 2, tile: 30 },
    ]);
    expect(screen.getByText(/Entry 3 cannot be right. 30 is already on the table/)).toBeTruthy();
    click(button('Correct it'));
    click(screen.getAllByRole('button', { name: 'Edit' })[2]!);
    click(within(screen.getByRole('dialog')).getByRole('button', { name: /^32,/ }));
    click(button('Save'));
    expect(screen.queryByText(/cannot be right/)).toBeNull();
    expect(poolTile(32)).toBeTruthy();
  });

  it('warns when no hand fits and lists what to check', () => {
    open([
      { type: 'reveal', player: 0, tile: 1 },
      { type: 'myClue', clue: { kind: 'categorize', tile: 1, notch: 5 } },
    ]);
    expect(screen.getByText(/No hand fits/)).toBeTruthy();
    expect(screen.queryByText(/hands left/)).toBeNull();
    click(button('Find the mistake'));
    expect(screen.getByText(/all five numbers are lower than 1/)).toBeTruthy();
  });
});

describe('table review', () => {
  it('shows the best choices at once, with nothing to try again', () => {
    open([
      { type: 'reveal', player: 1, tile: 30 },
      { type: 'theirQuestion', player: 1, tile: 21, question: null },
      { type: 'reveal', player: 2, tile: 40 },
      { type: 'theirQuestion', player: 2, tile: 40, question: null },
      { type: 'reveal', player: 0, tile: 44 },
      { type: 'myClue', clue: { kind: 'compare', tile: 44, slot: 0, same: false } },
      { type: 'declare', player: 1, correct: true, numbers: null, trusted: false },
    ]);
    expect(screen.getByText(/Best was same dots|Best was sort/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /again, round|Show best/ })).toBeNull();
    expect(screen.queryByText(/best choices are hidden/)).toBeNull();
  });
  it('gives exact opponent counts once the user enters their numbers', () => {
    open([
      { type: 'reveal', player: 1, tile: 30 },
      { type: 'theirQuestion', player: 1, tile: 21, question: { kind: 'categorize', tile: 21 } },
      { type: 'declare', player: 2, correct: true, numbers: null, trusted: false },
    ]);
    expect(screen.getByRole('heading', { name: 'Raj won' })).toBeTruthy();
    expect(screen.getAllByText(/^at most/).length).toBeGreaterThan(0);
    for (const n of [3, 20, 27, 39, 41])
      click(number(n));
    expect(screen.queryByText(/^at most/)).toBeNull();
  });
});

describe('nudges in a table game', () => {
  const status = () => document.querySelector('.status')!.textContent;
  // Emma's wrong guess names 1, 2, 3, 4 and 5, then the user has one clue.
  const events: TableEvent[] = [
    { type: 'declare', player: 1, correct: false, numbers: [1, 2, 3, 4, 5], trusted: true },
    { type: 'reveal', player: 0, tile: 30 },
    { type: 'myClue', clue: { kind: 'categorize', tile: 28, notch: 0 } },
    { type: 'reveal', player: 2, tile: 32 },
    { type: 'theirQuestion', player: 2, tile: 21, question: null },
  ];

  it('show the answer without a tap on it being entered as the revealed tile', () => {
    open(events, 'nudges');
    expect(number(3).getAttribute('aria-label')).toMatch(/ruled out/); // from the trusted guess
    expect(status()).toMatch(/^You can rule out \d+ more: \d+ from the color order, \d+ from a single clue\.$/);
    click(button('Where?'));
    click(button('Answer'));
    click(button('Next'));
    expect(status()).toBe('Look at 28.');
    expect(document.querySelector('.notch.lit')).toBe(button('Notch 0: 28'));
    click(button('Answer'));
    expect(status()).toMatch(/^28 rules out the \d+ outlined numbers: no numbers are lower than 28\./);

    click(number(8));
    expect(number(8).getAttribute('aria-label')).toMatch(/crossed out by you/);
    const saved = JSON.parse(localStorage.getItem('quinque.table')!);
    expect(saved.events).toHaveLength(events.length);
    expect(saved.notes.crossed).toEqual([8]);

    click(button('Done'));
    click(button(/^Enter tiles/));
    expect(status()).toMatch(/Tap the tile you reveal/);
  });

  it('come only on the user’s own turn', () => {
    open(events.slice(0, 3), 'nudges');
    expect(status()).toMatch(/Raj’s turn/);
    expect(screen.queryByRole('button', { name: 'Where?' })).toBeNull();
  });
});

describe('table store', () => {
  const base: TableSession = { setup, events: [], notes: EMPTY_NOTES, maxAssist: 0 };
  it('drops an entry that cannot follow the log', () => {
    const event: TableEvent = { type: 'reveal', player: 1, tile: 30 };
    const once = tableReducer(base, { type: 'add', event })!;
    expect(tableReducer(once, { type: 'add', event })).toBe(once);
  });
  it('undoes edits and removals as well as entries', () => {
    let s = tableReducer(base, { type: 'add', event: { type: 'reveal', player: 1, tile: 30 } })!;
    s = tableReducer(s, { type: 'remove', index: 0 })!;
    expect(s.events).toEqual([]);
    expect(tableReducer(s, { type: 'undo' })!.events).toHaveLength(1);
  });
  it('round-trips a save and rejects a bad one', () => {
    const save = JSON.parse(JSON.stringify(toTableSave(base)));
    expect(parseTableSave(save)).toEqual(base);
    expect(() => parseTableSave({ ...save, version: 2 })).toThrow();
    expect(() => parseTableSave({ ...save, setup: { ...setup, pool: [1] } })).toThrow();
  });
  it('keeps every kind of entry in a save, and rejects damaged ones', () => {
    const events: TableEvent[] = [
      { type: 'reveal', player: 1, tile: 30 },
      { type: 'theirQuestion', player: 1, tile: 37, question: null },
      { type: 'theirQuestion', player: 2, tile: 30, question: { kind: 'categorize', tile: 30 } },
      { type: 'myClue', clue: { kind: 'categorize', tile: 28, notch: 5 } },
      { type: 'myClue', clue: { kind: 'compare', tile: 19, slot: 4, same: false } },
      { type: 'declare', player: 1, correct: false, numbers: null, trusted: false },
      { type: 'declare', player: 2, correct: false, numbers: [1, 2, 3, 4, 5], trusted: true },
    ];
    const save = JSON.parse(JSON.stringify(toTableSave({ ...base, events })));
    expect(parseTableSave(save).events).toEqual(events);
    for (const bad of [
      { type: 'pass', player: 1 },
      { type: 'reveal', player: 4, tile: 30 },
      { type: 'reveal', player: 1, tile: 61 },
      { type: 'myClue', clue: { kind: 'categorize', tile: 28, notch: 6 } },
      { type: 'myClue', clue: { kind: 'compare', tile: 28, slot: 5, same: true } },
      { type: 'declare', player: 1, correct: 'no', numbers: null, trusted: false },
      { type: 'declare', player: 1, correct: false, numbers: [5, 4, 3, 2, 1], trusted: false },
      null,
    ]) {
      expect(() => parseTableSave({ ...save, events: [bad] })).toThrow();
    }
  });
});
