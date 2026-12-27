// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

/** Stands in for the browser's media queries, which jsdom lacks. Returns a way to resize. */
function fakeScreen(width: number, height: number) {
  let size = { width, height };
  const listeners = new Set<() => void>();
  vi.stubGlobal('matchMedia', (query: string) => {
    const widest = Number(/max-width: (\d+)px/.exec(query)?.[1] ?? Infinity);
    return {
      get matches() {
        const portrait = size.height >= size.width;
        return (portrait || !query.includes('portrait')) && size.width <= widest;
      },
      addEventListener: (_: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
    };
  });
  return (newWidth: number, newHeight: number) => {
    size = { width: newWidth, height: newHeight };
    act(() => listeners.forEach((listener) => listener()));
  };
}

function startSolo() {
  window.location.hash = '#deal=11&bots=1';
  render(<App />);
  fireEvent.click(screen.getByLabelText('You'));
  fireEvent.click(screen.getByRole('button', { name: 'Start' }));
}

const prompt = () => screen.queryByText(/Turn your phone sideways/);

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('quinque.settings', JSON.stringify({ seenTutorial: true }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.location.hash = '';
});

describe('the prompt to turn the phone', () => {
  it.each([
    ['an ordinary phone held upright', 440, 760, true],
    ['an ordinary phone held sideways', 726, 340, false],
    ['a closed folding phone held sideways', 594, 420, false],
    ['an open folding phone held upright', 669, 867, false],
    ['a tablet held upright', 820, 1180, false],
  ])('on %s (%i x %i): %s', (_, width, height, shown) => {
    fakeScreen(width, height);
    startSolo();
    expect(prompt() !== null).toBe(shown);
  });

  it('comes and goes as the screen changes, and keeps the game', () => {
    const resize = fakeScreen(669, 867);
    startSolo();
    const saved = localStorage.getItem('quinque.solo');
    resize(440, 760);
    expect(prompt()).toBeTruthy();
    resize(669, 867);
    expect(prompt()).toBeNull();
    expect(localStorage.getItem('quinque.solo')).toBe(saved);
  });
});
