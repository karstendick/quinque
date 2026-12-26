// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const click = (el: HTMLElement) => fireEvent.click(el);

function startGame(first = 'You', seed = 'ui-test') {
  render(<App />);
  click(button('Play against bots'));
  click(screen.getByLabelText(first));
  fireEvent.change(screen.getByLabelText(/Seed/), { target: { value: seed } });
  click(button('Start'));
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('setup', () => {
  it('will not start until someone is chosen to go first', () => {
    render(<App />);
    click(button('Play against bots'));
    expect(button('Choose who goes first')).toHaveProperty('disabled', true);
    click(screen.getByLabelText('Random'));
    expect(button('Start')).toHaveProperty('disabled', false);
  });
  it('tells the player when a save was discarded', () => {
    localStorage.setItem('quinque.solo', '{"version":99}');
    render(<App />);
    expect(screen.getByText(/could not be read/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Resume/ })).toBeNull();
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
    click(button(/^Compare with tile 2/));
    click(button('Ask'));
    expect(within(pool).getAllByRole('button')).toHaveLength(5);
    click(button('Continue'));
    expect(within(pool).getAllByRole('button')).toHaveLength(6); // the bot revealed
  });

  it('crosses out numbers and resumes with them', () => {
    startGame();
    click(button(/^33,/));
    click(button(/^Reveal red/));
    cleanup();
    render(<App />);
    click(button(/Resume/));
    expect(button(/^33,.*crossed out by you/)).toBeTruthy();
    expect(within(screen.getByRole('group', { name: 'Pool' })).getAllByRole('button')).toHaveLength(6);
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
    localStorage.setItem('quinque.settings', '{"pacing":"live","pauseSeconds":5}');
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
    click(button(/^33,/));
    act(() => void vi.advanceTimersByTime(1_900));
    expect(poolSize()).toBe(6);
    act(() => void vi.advanceTimersByTime(200));
    expect(poolSize()).toBe(5);
  });
});
