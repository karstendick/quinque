import { isSeed } from '../engine/rng';
import { PLAYER_COUNTS } from '../engine/tiles';
import type { PlayerCount } from '../engine/types';

/** A deal someone can share. The number of players matters: it changes who gets which tiles. */
export interface Deal {
  readonly seed: number;
  readonly players: PlayerCount;
}

/** A link that opens Setup with this deal. It sits in the hash, so it never reaches a server. */
export function dealUrl({ seed, players }: Deal, base = window.location.href): string {
  const url = new URL(base);
  url.search = '';
  url.hash = `deal=${seed}&bots=${players - 1}`;
  return url.href;
}

/** The deal in a link's hash, null if it has none, or 'bad' if it is damaged. */
export function parseDeal(hash: string): Deal | null | 'bad' {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const seedText = params.get('deal');
  if (seedText === null)
    return null;
  const seed = /^\d+$/.test(seedText) ? Number(seedText) : NaN;
  const players = PLAYER_COUNTS.find((n) => String(n - 1) === params.get('bots'));
  return isSeed(seed) && players ? { seed, players } : 'bad';
}

/** Reads a link from the address bar and takes it out, so a reload does not open it again. */
export function takeLink<T>(parse: (hash: string) => T | null): T | null {
  const found = parse(window.location.hash);
  if (found !== null) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }
  return found;
}
