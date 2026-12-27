// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { candidatesFor, handAt } from '../engine/candidates';
import type { TableSetup } from '../engine/table';
import { ALL_TILES, color } from '../engine/tiles';
import { App } from './App';
import { makePuzzle } from './makePuzzle';
import { EMPTY_NOTES } from './notes';
import { toTableSave } from './tableStore';

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const click = (el: HTMLElement) => fireEvent.click(el);
const cell = (n: number) => document.querySelector<HTMLElement>(`[data-tile="${n}"]`)!;
const status = () => document.querySelector('.status')!.textContent;

const SEED = 1;
const { view } = makePuzzle(SEED);
const hand = handAt(candidatesFor(view), 0);

function openPuzzle() {
  window.location.hash = `#puzzle=hand&seed=${SEED}`;
  render(<App />);
}
function answerWith(numbers: readonly number[]) {
  click(button('Answer'));
  for (const n of numbers)
    click(cell(n));
  click(button('Confirm'));
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('quinque.settings', JSON.stringify({ seenTutorial: true, assist: 3 }));
  window.location.hash = '';
});
afterEach(cleanup);

describe('before the player answers', () => {
  it('nothing on the screen sets the answer apart, whatever the assist setting', () => {
    openPuzzle();
    expect(window.location.hash).toBe('');
    // Only the numbers in sight are crossed out: every other number looks the same.
    const plain = ALL_TILES.filter((n) => !cell(n).matches('.auto'));
    expect(plain.length).toBeGreaterThan(5);
    for (const n of hand)
      expect(plain).toContain(n);
    const look = (n: number) => cell(n).className;
    expect(new Set(plain.map(look)).size).toBe(1);
    expect(document.querySelector('.stand .fit-text, .stand .tile-number:not(.tile *)')).toBeNull();
    expect(document.body.textContent).not.toMatch(/hands? left|could be/);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('checking notes counts mistakes without naming them', () => {
    openPuzzle();
    click(button('Check my notes'));
    expect(status()).toBe('Nothing you crossed out is still possible.');
    click(cell(hand[0]));
    click(cell(hand[3]));
    click(button('Check my notes'));
    expect(status()).toBe('2 numbers you crossed out are still possible.');
    expect(document.querySelector('.flagged')).toBeNull();
  });

  it('a wrong hand gives nothing away, and the player can try again', () => {
    openPuzzle();
    const wrong = ALL_TILES.find(
      (n) => color(n) === color(hand[4]) && n !== hand[4] && n > hand[3] && !cell(n).matches('.auto'),
    )!;
    answerWith([...hand.slice(0, 4), wrong]);
    const dialog = screen.getByRole('dialog', { name: 'Not that hand' });
    expect(dialog.textContent).not.toMatch(/\d/);
    click(button('Keep trying'));
    click(button('Answer'));
    click(cell(hand[4]));
    click(button('Confirm'));
    expect(screen.getByRole('dialog', { name: 'You named your hand!' })).toBeTruthy();
  });

  it('an incomplete or impossible hand is not counted as an answer', () => {
    openPuzzle();
    answerWith(hand.slice(0, 4));
    expect(status()).toBe('Fill in all five tiles first.');
    click(cell(view.pool.find((n) => color(n) === color(hand[4])) ?? view.others[0]!.hand.find((n) => color(n) === color(hand[4]))!));
    click(button('Confirm'));
    expect(status()).toMatch(/can already see|must go up/);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('after the player answers', () => {
  it('explains every tile, then lets the player ask about any number', () => {
    openPuzzle();
    answerWith(hand);
    const dialog = screen.getByRole('dialog', { name: 'You named your hand!' });
    for (const [i, n] of hand.entries())
      expect(dialog.textContent).toContain(`Tile ${i + 1} is ${n}`);
    click(button('Back to the board'));
    const out = ALL_TILES.find((n) => cell(n).matches('.auto') && !view.pool.includes(n))!;
    click(cell(out));
    expect(status()).toContain(String(out));
  });

  it('shows the answer when asked, and goes on to another puzzle of the same level', async () => {
    openPuzzle();
    const title = document.querySelector('h1')!.textContent;
    click(button('Menu'));
    click(button('Show the answer'));
    expect(screen.getByRole('dialog', { name: 'The answer' })).toBeTruthy();
    click(screen.getAllByRole('button', { name: 'Next puzzle' }).at(-1)!);
    expect(await screen.findByRole('button', { name: 'Answer' })).toBeTruthy();
    expect(document.querySelector('h1')!.textContent).toBe(title);
  });
});

describe('getting to a puzzle', () => {
  it('starts one at the chosen level and goes back again', async () => {
    render(<App />);
    click(button('Puzzles'));
    click(screen.getByLabelText('Hard'));
    click(button('Start'));
    expect(await screen.findByRole('heading', { name: 'Hard puzzle' })).toBeTruthy();
    click(button('Menu'));
    click(button('Leave puzzle'));
    expect(screen.getByLabelText('Hard')).toHaveProperty('checked', true);
    click(button('Back'));
    expect(button('Play against bots')).toBeTruthy();
  });

  it('says so when the link is damaged', () => {
    window.location.hash = '#puzzle=hand&seed=oops';
    render(<App />);
    expect(screen.getByText(/link to a puzzle is incomplete or damaged/)).toBeTruthy();
  });

  it('leaves saved solo and table games alone', async () => {
    window.location.hash = '#deal=11&bots=1';
    render(<App />);
    click(button('Start'));
    cleanup();
    const setup: TableSetup = {
      players: ['You', 'Emma'],
      me: 0,
      first: 1,
      myColors: [2, 4, 1, 3, 0],
      hands: { 1: [17, 23, 29, 35, 46] },
      pool: [19, 21, 28, 37, 50],
    };
    const table = JSON.stringify(
      toTableSave({ setup, events: [], notes: EMPTY_NOTES, maxAssist: 0 }),
    );
    localStorage.setItem('quinque.table', table);
    const solo = localStorage.getItem('quinque.solo');
    expect(solo).not.toBeNull();
    const keys = Object.keys(localStorage).sort();
    openPuzzle();
    click(cell(hand[0]));
    answerWith(hand.slice(0, 2));
    click(button('Menu'));
    click(button('Leave puzzle'));
    click(button('Back'));
    expect(button(/^Resume \d|^Resume1/)).toBeTruthy();
    expect(button(/^Resume table game/)).toBeTruthy();
    expect(localStorage.getItem('quinque.solo')).toBe(solo);
    expect(localStorage.getItem('quinque.table')).toBe(table);
    expect(Object.keys(localStorage).sort()).toEqual(keys);
  });
});
