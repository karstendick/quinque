import * as fc from 'fast-check';
import { expect, it } from 'vitest';
import { PLAYER_COUNTS } from '../engine/tiles';
import { arbSeed } from '../engine/testing';
import { dealUrl, parseDeal } from './dealLink';

it('round-trips every deal', () => {
  fc.assert(
    fc.property(arbSeed, fc.constantFrom(...PLAYER_COUNTS), (seed, players) => {
      const url = dealUrl({ seed, players }, 'https://example.com/play/?x=1#old');
      expect(url.startsWith('https://example.com/play/#')).toBe(true);
      expect(parseDeal(new URL(url).hash)).toEqual({ seed, players });
    }),
  );
});

it('spots links with no deal or a damaged one', () => {
  expect(parseDeal('')).toBeNull();
  expect(parseDeal('#other=1')).toBeNull();
  for (const bad of ['#deal=', '#deal=5', '#deal=5&bots=4', '#deal=x&bots=1', '#deal=4294967296&bots=1']) {
    expect(parseDeal(bad)).toBe('bad');
  }
});
