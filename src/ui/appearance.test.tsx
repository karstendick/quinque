// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { TableSetup } from '../engine/table';
import { ASSIST } from '../engine/coach';
import { App } from './App';
import { APPEARANCES, applyAppearance } from './appearance';
import { EMPTY_NOTES } from './notes';
import { DEFAULT_SETTINGS, parseSettings } from './settings';
import { SETTINGS_KEY } from './storage';
import { toTableSave } from './tableStore';

const page = readFileSync('index.html', 'utf8');
const head = /<head>(.*)<\/head>/s.exec(page)![1]!;
const earlyScript = /<script>(.*?)<\/script>/s
  .exec(page)![1]!
  .replace('%SETTINGS_KEY%', SETTINGS_KEY);
const runEarlyScript = () => new Function(earlyScript)();

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const savedAppearance = () => JSON.parse(localStorage.getItem(SETTINGS_KEY)!).appearance;
const attribute = (selector: string, name: string) =>
  document.querySelector(selector)!.getAttribute(name);
const shown = () => ({
  html: document.documentElement.dataset.appearance,
  colorScheme: attribute('meta[name="color-scheme"]', 'content'),
  lightBar: attribute('[data-scheme="light"]', 'media'),
  darkBar: attribute('[data-scheme="dark"]', 'media'),
});
const SHOWN = {
  device: {
    html: undefined,
    colorScheme: 'light dark',
    lightBar: '(prefers-color-scheme: light)',
    darkBar: '(prefers-color-scheme: dark)',
  },
  light: { html: 'light', colorScheme: 'light', lightBar: 'all', darkBar: 'not all' },
  dark: { html: 'dark', colorScheme: 'dark', lightBar: 'not all', darkBar: 'all' },
};

beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.appearance;
  document.head.innerHTML = head; // scripts added this way do not run
});
afterEach(cleanup);

describe('appearance', () => {
  it.each(APPEARANCES)('%s is applied from any other choice', (appearance) => {
    for (const before of APPEARANCES) {
      applyAppearance(before);
      applyAppearance(appearance);
      expect(shown()).toEqual(SHOWN[appearance]);
    }
  });
  it.each(APPEARANCES)('%s is applied before the app loads', (appearance) => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...DEFAULT_SETTINGS, appearance }));
    runEarlyScript();
    expect(shown()).toEqual(SHOWN[appearance]);
  });
  it.each([null, '{"assist":2}', '{"appearance":"blue"}', 'not json'])(
    'follows the device before the app loads if %s is saved',
    (saved) => {
      if (saved !== null)
        localStorage.setItem(SETTINGS_KEY, saved);
      runEarlyScript();
      expect(shown()).toEqual(SHOWN.device);
    },
  );
  it('keeps the other settings from a save without it', () => {
    const old = { pacing: 'live', pauseSeconds: 8, assist: 'coach', alwaysHint: true, seenTutorial: true };
    expect(parseSettings(old)).toEqual({ ...old, assist: ASSIST.coach, appearance: 'device' });
    expect(parseSettings({ ...old, appearance: 'blue' }).appearance).toBe('device');
  });
  it('can be changed on the start screen, applies at once and is remembered', () => {
    render(<App />);
    expect(screen.getByLabelText('Same as device')).toHaveProperty('checked', true);
    fireEvent.click(screen.getByLabelText('Dark'));
    expect(shown()).toEqual(SHOWN.dark);
    expect(savedAppearance()).toBe('dark');
    cleanup();
    render(<App />);
    expect(screen.getByLabelText('Dark')).toHaveProperty('checked', true);
    fireEvent.click(screen.getByLabelText('Same as device'));
    expect(shown()).toEqual(SHOWN.device);
    expect(savedAppearance()).toBe('device');
  });
  it('can be changed in the menu during a solo game', () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ seenTutorial: true }));
    render(<App />);
    click('Play against bots');
    click('Start');
    click('Menu');
    fireEvent.click(screen.getByLabelText('Light'));
    expect(shown()).toEqual(SHOWN.light);
    expect(savedAppearance()).toBe('light');
  });
  it('can be changed in the menu of the table companion', () => {
    const setup: TableSetup = {
      players: ['You', 'Emma', 'Raj'],
      me: 0,
      first: 1,
      myColors: [2, 4, 1, 3, 0],
      hands: { 1: [17, 23, 29, 35, 46], 2: [14, 31, 43, 45, 57] },
      pool: [19, 21, 28, 37, 50],
    };
    const save = toTableSave({ setup, events: [], notes: EMPTY_NOTES, maxAssist: 0 });
    localStorage.setItem('quinque.table', JSON.stringify(save));
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Resume table game/ }));
    click('Menu');
    fireEvent.click(screen.getByLabelText('Dark'));
    expect(shown()).toEqual(SHOWN.dark);
    expect(savedAppearance()).toBe('dark');
  });
});
