// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeRng } from '../engine/rng';
import type { Action } from '../engine/types';
import { App } from './App';
import { type SoloConfig, nextBotAction, sessionReducer, startSession, toSave } from './store';

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const click = (el: HTMLElement) => fireEvent.click(el);
const card = (round: number) =>
  screen.getByRole('heading', { name: new RegExp(`^Round ${round}`) }).closest('li')!;
const pool = () => screen.getByRole('group', { name: 'Pool' });
const dialog = () => screen.getByRole('dialog', { name: 'How it compares' });
const save = () => localStorage.getItem('quinque.solo');

const config: SoloConfig = { players: 2, first: 0, levels: ['easy'] };

/** Opens the review of a game where the player asked poor questions for three rounds, then guessed. */
function openReview() {
  const rng = makeRng(5);
  let session = startSession(11, config);
  const act = (action: Action) => {
    session = sessionReducer(session, { type: 'act', action })!;
  };
  for (let round = 0; round < 3; round++) {
    act({ type: 'reveal', player: 0, color: 3 });
    const tile = session.state.pool[0]!;
    act({ type: 'ask', player: 0, question: { kind: 'compare', tile, slot: 0 } });
    act(nextBotAction(session, rng)!);
    act(nextBotAction(session, rng)!);
  }
  act({ type: 'declare', player: 0, numbers: session.state.hands[0]! });
  localStorage.setItem('quinque.solo', JSON.stringify(toSave(session)));
  render(<App />);
  click(button('Review last game'));
}

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('best choices in the review', () => {
  it('stay hidden until asked for, one turn at a time, then stay shown', () => {
    openReview();
    expect(screen.getByRole('heading', { name: 'You won' })).toBeTruthy();
    const turns = () => screen.getAllByRole('listitem').filter((li) => li.matches('.turn'));
    expect(turns()).toHaveLength(3);
    for (const turn of turns())
      expect(turn.querySelector('dl')!.textContent).not.toMatch(/best/i);

    click(button('Show best, round 2'));
    expect(document.activeElement).toBe(card(2));
    expect(card(2).textContent).toMatch(/best/i);
    expect(screen.queryByRole('button', { name: 'Show best, round 2' })).toBeNull();
    expect(card(1).querySelector('dl')!.textContent).not.toMatch(/best/i);

    click(button('Back'));
    click(button('Review'));
    expect(card(2).querySelector('dl')!.textContent).toMatch(/best/i);
  });
});

describe('trying a turn again', () => {
  it('compares a new question with the first one and the best', () => {
    openReview();
    const before = save();
    click(button('Try question again, round 2'));
    expect(screen.getByRole('heading', { name: 'Round 2 again' })).toBeTruthy();
    expect(screen.getByText(/hands left/)).toBeTruthy();
    expect(document.querySelector('.cell.auto')).toBeTruthy(); // as at Deductions
    expect(document.querySelector('.stand .known')).toBeNull();
    expect(within(pool()).getAllByRole('button')).toHaveLength(6);

    click(within(pool()).getAllByRole('button')[1]!);
    click(button('Sort it'));
    expect(document.querySelector('.status')!.textContent).not.toMatch(/bits/);
    click(button('Ask'));
    const rows = [...dialog().querySelectorAll('dt')].map((dt) => dt.textContent);
    expect(rows).toEqual(['First time', 'This time', 'Best', 'Answer', 'Luck']);
    expect(dialog().textContent).toMatch(/First timeSame dots on \d+ and tile 1, \d\.\d\d bits/);
    expect(dialog().textContent).toMatch(/This timeSort \d+, \d\.\d\d bits/);

    click(button('Try again'));
    click(within(pool()).getAllByRole('button')[0]!);
    click(button('Same dots?'));
    click(button(/^Same dots\? Tile 4/));
    click(button('Ask'));
    expect(dialog().textContent).toMatch(/This timeSame dots on \d+ and tile 4/);

    click(within(dialog()).getByRole('button', { name: 'Back to review' }));
    expect(document.activeElement).toBe(card(2));
    expect(save()).toBe(before);
    // Only what was tried again is shown.
    const [, reveal, , ask] = [...card(2).querySelectorAll('dt, dd')].map((el) => el.textContent);
    expect(ask).toMatch(/best/i);
    expect(reveal).not.toMatch(/best/i);
    expect(button('Show best, round 2')).toBeTruthy();
  });

  it('compares a new color, without an answer', () => {
    openReview();
    click(button('Try reveal again, round 1'));
    click(button(/^Reveal blue/));
    const rows = [...dialog().querySelectorAll('dt')].map((dt) => dt.textContent);
    expect(rows).toEqual(['First time', 'This time', 'Best']);
    expect(within(pool()).getAllByRole('button', { hidden: true })).toHaveLength(5);
    click(button('Try again'));
    expect(button(/^Reveal blue/)).toBeTruthy();
  });

  it('shows nothing about the best when the player leaves without choosing', () => {
    openReview();
    click(button('Try reveal again, round 3'));
    click(button('Back to review'));
    expect(card(3).querySelector('dl')!.textContent).not.toMatch(/best/i);
  });
});
