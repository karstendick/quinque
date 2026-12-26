import { useEffect, useState } from 'react';

const UPRIGHT = '(orientation: portrait) and (max-width: 700px)';

/** Whether a phone is held upright, where the play screen does not fit. */
export function useUpright(): boolean {
  const query = () =>
    typeof window.matchMedia === 'function' ? window.matchMedia(UPRIGHT) : null;
  const [upright, set] = useState(() => query()?.matches ?? false);
  useEffect(() => {
    const q = query();
    if (!q) return;
    const update = () => set(q.matches);
    q.addEventListener('change', update);
    return () => q.removeEventListener('change', update);
  }, []);
  return upright;
}

/** Asks for landscape. Most browsers refuse outside full screen, which is fine. */
export function useLandscapeRequest(): void {
  useEffect(() => {
    const o = screen.orientation as (ScreenOrientation & { lock?: (o: string) => Promise<void> }) | undefined;
    try {
      o?.lock?.('landscape').catch(() => {});
    } catch {
      // Not supported here.
    }
    return () => {
      try {
        o?.unlock?.();
      } catch {
        // Not supported here.
      }
    };
  }, []);
}
