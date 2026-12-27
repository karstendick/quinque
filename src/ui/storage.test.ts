// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readJson, removeKey, storageKey, writeJson } from './storage';

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.unstubAllEnvs();
});

it('uses plain keys on the live site', () => {
  writeJson('quinque.solo', 'live game');
  expect(localStorage.getItem('quinque.solo')).toBe('"live game"');
  expect(readJson('quinque.solo')).toBe('live game');
});

it('keeps each preview apart from the live site and from other previews', () => {
  writeJson('quinque.solo', 'live game');

  vi.stubEnv('VITE_PREVIEW', 'one');
  expect(readJson('quinque.solo')).toBeNull();
  writeJson('quinque.solo', 'game in one');

  vi.stubEnv('VITE_PREVIEW', 'two');
  expect(readJson('quinque.solo')).toBeNull();
  writeJson('quinque.solo', 'game in two');
  removeKey('quinque.solo');
  expect(readJson('quinque.solo')).toBeNull();

  vi.stubEnv('VITE_PREVIEW', 'one');
  expect(readJson('quinque.solo')).toBe('game in one');
  vi.stubEnv('VITE_PREVIEW', '');
  expect(readJson('quinque.solo')).toBe('live game');
});

it('gives vite.config.ts the same keys as the app uses', () => {
  writeJson('quinque.settings', 'live');
  expect(localStorage.getItem(storageKey('quinque.settings', ''))).toBe('"live"');
  vi.stubEnv('VITE_PREVIEW', 'one');
  writeJson('quinque.settings', 'one');
  expect(localStorage.getItem(storageKey('quinque.settings', 'one'))).toBe('"one"');
});
