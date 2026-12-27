export const APPEARANCES = ['device', 'light', 'dark'] as const;
export type Appearance = (typeof APPEARANCES)[number];

/**
 * Shows the page in the chosen colors. styles.css does the rest, from the attribute on <html>.
 * The script in index.html does the same for the saved choice, before the first paint.
 */
export function applyAppearance(appearance: Appearance): void {
  const followsDevice = appearance === 'device';
  if (followsDevice)
    delete document.documentElement.dataset.appearance;
  else
    document.documentElement.dataset.appearance = appearance;
  document
    .querySelector('meta[name="color-scheme"]')
    ?.setAttribute('content', followsDevice ? 'light dark' : appearance);
  // The color of the browser's bar: one tag for each scheme, and `media` picks between them.
  for (const scheme of ['light', 'dark']) {
    const chosen = scheme === appearance ? 'all' : 'not all';
    document
      .querySelector(`meta[name="theme-color"][data-scheme="${scheme}"]`)
      ?.setAttribute('media', followsDevice ? `(prefers-color-scheme: ${scheme})` : chosen);
  }
}
