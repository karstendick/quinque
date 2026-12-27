import { useCallback, useState } from 'react';
import type { Assist } from '../engine/coach';
import { isRecord } from './parse';
import { readJson, writeJson } from './storage';

export interface Settings {
  readonly pacing: 'relaxed' | 'live';
  readonly pauseSeconds: number;
  readonly assist: Assist;
  readonly alwaysHint: boolean;
  readonly seenTutorial: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  pacing: 'relaxed',
  pauseSeconds: 5,
  assist: 1,
  alwaysHint: false,
  seenTutorial: false,
};
export const PAUSE_RANGE = { min: 2, max: 20 } as const;

const KEY = 'quinque.settings';

export function parseSettings(raw: unknown): Settings {
  const r: Record<string, unknown> = isRecord(raw) ? raw : {};
  const seconds = Number(r.pauseSeconds);
  return {
    pacing: r.pacing === 'live' ? 'live' : 'relaxed',
    pauseSeconds:
      seconds >= PAUSE_RANGE.min && seconds <= PAUSE_RANGE.max
        ? seconds
        : DEFAULT_SETTINGS.pauseSeconds,
    assist: ([0, 1, 2, 3] as const).find((a) => a === r.assist) ?? DEFAULT_SETTINGS.assist,
    alwaysHint: r.alwaysHint === true,
    seenTutorial: r.seenTutorial === true,
  };
}

export function useSettings(): [Settings, (change: Partial<Settings>) => void] {
  const [settings, set] = useState(() => parseSettings(readJson(KEY)));
  const update = useCallback((change: Partial<Settings>) => {
    set((old) => {
      const next = { ...old, ...change };
      writeJson(KEY, next);
      return next;
    });
  }, []);
  return [settings, update];
}
