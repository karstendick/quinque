/** Where settings are saved. vite.config.ts also puts it in index.html, which reads it early. */
export const SETTINGS_KEY = 'quinque.settings';

/** localStorage that never throws: it may be full, blocked or missing. */

/**
 * A branch preview shares its domain, and so its storage, with the live site. Each preview adds
 * its own name to every key, so it can't read or replace a real saved game.
 */
function storageKey(key: string): string {
  const preview = import.meta.env.VITE_PREVIEW;
  return preview ? `preview.${preview}.${key}` : key;
}

export function readJson(key: string): unknown {
  try {
    const text = localStorage.getItem(storageKey(key));
    return text === null ? null : JSON.parse(text);
  } catch {
    return undefined; // present but unreadable
  }
}

export function writeJson(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(storageKey(key), JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeKey(key: string): void {
  try {
    localStorage.removeItem(storageKey(key));
  } catch {
    // Nothing to remove if storage is unavailable.
  }
}
