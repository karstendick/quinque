// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Clue, Five, Color, Notch, PlayerView, Slot, Tile } from '../engine/types';
import { CluesDialog } from './CluesDialog';
import { Opponents } from './Opponents';
import { Stand } from './Stand';

afterEach(cleanup);

const COLORS: Five<Color> = [2, 4, 1, 3, 0];
const sorted = (tile: Tile, notch: Notch): Clue => ({ kind: 'categorize', tile, notch });
const compared = (tile: Tile, slot: Slot, same: boolean): Clue => ({ kind: 'compare', tile, slot, same });

const numbers = (root: Element, selector: string) =>
  [...root.querySelectorAll(`${selector} .tile-number`)].map((el) => Number(el.textContent));

const stand = (clues: Clue[]) => {
  const onNotch = vi.fn();
  render(<Stand colors={COLORS} numbers={[]} clues={clues} onNotch={onNotch} />);
  return onNotch;
};

describe('the player’s stand', () => {
  it('stands a matching tile upright and turns one that differs, and says so in words', () => {
    stand([compared(28, 2, true), compared(45, 2, false)]);
    const slot = screen.getByRole('button', { name: /^Tile 3,/ });
    expect(numbers(slot, '.upright')).toEqual([28]);
    expect(numbers(slot, '.turned')).toEqual([45]);
    const label = slot.getAttribute('aria-label');
    expect(label).toContain('the same number of dots as 28');
    expect(label).toContain('a different number of dots from 45');
  });

  it('stacks tiles in one notch with the newest in front, and counts what is hidden', () => {
    const onNotch = stand([sorted(27, 2), sorted(31, 2), sorted(16, 2), sorted(25, 2)]);
    const notch = screen.getByRole('button', { name: 'Notch 2: 27, 31, 16, 25' });
    expect(numbers(notch, '.sorted')).toEqual([31, 16, 25]); // the last one drawn is in front
    expect(within(notch).getByText('+1')).toBeTruthy();
    notch.click();
    expect(onNotch).toHaveBeenCalledWith(2);
  });

  it('lights up several clues at once, and brings one forward if it would be hidden', () => {
    const clues = [sorted(27, 2), sorted(31, 2), sorted(16, 2), sorted(25, 2), compared(28, 4, true)];
    render(
      <Stand colors={COLORS} numbers={[]} clues={clues} highlight={[clues[0]!, clues[4]!]} />,
    );
    const lit = [...document.querySelectorAll('.tile.lit')].map((el) => Number(el.textContent));
    expect(lit).toEqual([27, 28]);
    expect(numbers(screen.getByRole('button', { name: /^Notch 2/ }), '.sorted')).toEqual([16, 25, 27]);
  });
});

describe('the clues dialog', () => {
  it('shows the whole stack of one notch, newest first', () => {
    render(
      <CluesDialog clues={[sorted(27, 5), sorted(9, 0), sorted(31, 5)]} notch={5} onClose={() => {}} />,
    );
    const dialog = screen.getByRole('dialog', { name: 'Above your last tile' });
    expect(numbers(dialog, '.tile')).toEqual([31, 27]);
  });
});

describe('the opponents’ racks', () => {
  it('put every clue where it belongs', () => {
    const view: PlayerView = {
      me: 0,
      myColors: COLORS,
      myHand: null,
      others: [{ id: 1, hand: [3, 20, 27, 39, 56] }],
      supplyCounts: [9, 9, 9, 9, 9],
      pool: [],
      clues: { 1: [sorted(37, 3), compared(28, 2, true), compared(45, 3, false), sorted(1, 0)] },
      phase: 'reveal',
      toAct: 0,
      eliminated: [],
      wrongGuesses: [],
      winner: null,
    };
    render(<Opponents view={view} names={['You', 'Emma']} onOpen={() => {}} />);
    const rack = screen.getByRole('button', { name: /^Emma: 3, 20, 27, 39, 56\. 4 clues/ });
    expect(numbers(rack, '.own')).toEqual([3, 20, 27, 39, 56]);
    expect([...rack.querySelectorAll('.rack-notch')].map((n) => numbers(n, '.tile'))).toEqual([
      [1], [], [], [37], [], [],
    ]);
    const slots = [...rack.querySelectorAll('.rack-slot')];
    expect(numbers(slots[2]!, '.upright')).toEqual([28]);
    expect(numbers(slots[3]!, '.turned')).toEqual([45]);
  });
});
