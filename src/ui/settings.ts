import { useCallback, useLayoutEffect, useState } from 'react';
import { ASSIST, type Assist } from '../engine/coach';
import { APPEARANCES, type Appearance, applyAppearance } from './appearance';
import { assistName, isRecord, parseAssist } from './parse';
import { readJson, SETTINGS_KEY, writeJson } from './storage';

export interface Settings {
  readonly pacing: 'relaxed' | 'live';
  readonly pauseSeconds: number;
  readonly assist: Assist;
  readonly alwaysHint: boolean;
  readonly seenTutorial: boolean;
  readonly appearance: Appearance;
}

export const DEFAULT_SETTINGS: Settings = {
  pacing: 'relaxed',
  pauseSeconds: 5,
  assist: ASSIST.bookkeeping,
  alwaysHint: false,
  seenTutorial: false,
  appearance: 'device',
};
export const PAUSE_RANGE = { min: 2, max: 20 } as const;

export function parseSettings(raw: unknown): Settings {
  const r: Record<string, unknown> = isRecord(raw) ? raw : {};
  const seconds = Number(r.pauseSeconds);
  return {
    pacing: r.pacing === 'live' ? 'live' : 'relaxed',
    pauseSeconds:
      seconds >= PAUSE_RANGE.min && seconds <= PAUSE_RANGE.max
        ? seconds
        : DEFAULT_SETTINGS.pauseSeconds,
    assist: parseAssist(r.assist) ?? DEFAULT_SETTINGS.assist,
    alwaysHint: r.alwaysHint === true,
    seenTutorial: r.seenTutorial === true,
    appearance: APPEARANCES.find((a) => a === r.appearance) ?? DEFAULT_SETTINGS.appearance,
  };
}

export function useSettings(): [Settings, (change: Partial<Settings>) => void] {
  const [settings, set] = useState(() => parseSettings(readJson(SETTINGS_KEY)));
  useLayoutEffect(() => applyAppearance(settings.appearance), [settings.appearance]);
  const update = useCallback((change: Partial<Settings>) => {
    set((old) => {
      const next = { ...old, ...change };
      writeJson(SETTINGS_KEY, { ...next, assist: assistName(next.assist) });
      return next;
    });
  }, []);
  return [settings, update];
}
