import { useEffect, useState } from 'react';

// Ordinary phones held upright are at most 440 px wide. An open folding phone is 669 px, which is
// enough to play on.
const UPRIGHT = '(orientation: portrait) and (max-width: 600px)';

/** Whether a phone is held upright, where the play screen does not fit. */
export function useUpright(): boolean {
  const query = () =>
    typeof window.matchMedia === 'function' ? window.matchMedia(UPRIGHT) : null;
  const [upright, set] = useState(() => query()?.matches ?? false);
  useEffect(() => {
    const q = query();
    if (!q)
      return;
    const update = () => set(q.matches);
    q.addEventListener('change', update);
    return () => q.removeEventListener('change', update);
  }, []);
  return upright;
}

/** Asks for landscape. Most browsers refuse outside full screen, which is fine. */
export function useLandscapeRequest(): void {
  useEffect(() => {
    try {
      // `lock` is missing from TypeScript's types, and from some browsers.
      const o = screen.orientation;
      if ('lock' in o && typeof o.lock === 'function') {
        Promise.resolve(o.lock('landscape')).catch(() => {});
      }
    } catch {
      // Not supported here.
    }
    return () => {
      try {
        screen.orientation.unlock();
      } catch {
        // Not supported here.
      }
    };
  }, []);
}
