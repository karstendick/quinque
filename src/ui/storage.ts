/** Where settings are saved. vite.config.ts also puts it in index.html, which reads it early. */
export const SETTINGS_KEY = 'quinque.settings';

/** localStorage that never throws: it may be full, blocked or missing. */
export function readJson(key: string): unknown {
  try {
    const text = localStorage.getItem(key);
    return text === null ? null : JSON.parse(text);
  } catch {
    return undefined; // present but unreadable
  }
}

export function writeJson(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeKey(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Nothing to remove if storage is unavailable.
  }
}
