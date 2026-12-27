import { useEffect } from 'react';

/** Keeps the screen on while mounted, where the browser allows it. */
export function useAwake(): void {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let done = false;
    const request = async () => {
      try {
        if (document.visibilityState !== 'visible')
          return;
        const got = await navigator.wakeLock?.request('screen');
        if (done)
          void got?.release();
        else
          lock = got ?? null;
      } catch {
        // Refused, for example on low battery.
      }
    };
    void request();
    document.addEventListener('visibilitychange', request); // the lock drops when hidden
    return () => {
      done = true;
      document.removeEventListener('visibilitychange', request);
      void lock?.release().catch(() => {});
    };
  }, []);
}
