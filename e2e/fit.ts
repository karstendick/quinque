import { type Page, expect } from '@playwright/test';

/** Everything in the game that is cut off, covered, or would need scrolling to see. */
async function problems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found: string[] = [];
    const slack = 1; // sizes are fractions of a pixel
    const nameOf = (el: Element) =>
      el.getAttribute('aria-label') ?? (el.textContent || el.className.toString());
    const sticksOut = (el: Element, left: number, top: number, right: number, bottom: number) => {
      const r = el.getBoundingClientRect();
      return (
        r.left < left - slack ||
        r.top < top - slack ||
        r.right > right + slack ||
        r.bottom > bottom + slack
      );
    };

    const root = document.documentElement;
    if (root.scrollWidth > innerWidth || root.scrollHeight > innerHeight)
      found.push('the page scrolls');

    const parts = document.querySelectorAll('.play > :not(.sr-only), .play > :not(.sr-only) *');
    if (parts.length === 0)
      found.push('there is no game on the page');
    for (const el of parts) {
      if (sticksOut(el, 0, 0, innerWidth, innerHeight))
        found.push(`off the screen: ${nameOf(el)}`);
      const { overflowX, overflowY } = getComputedStyle(el);
      if (overflowX !== 'visible' && el.scrollWidth > el.clientWidth + slack)
        found.push(`too wide for its space: ${nameOf(el)}`);
      // Not `hidden`: a font's line can be a little taller than its box without losing anything.
      if (overflowY === 'auto' && el.scrollHeight > el.clientHeight + slack)
        found.push(`needs scrolling: ${nameOf(el)}`);
    }

    for (const el of document.querySelectorAll('.play button')) {
      const r = el.getBoundingClientRect();
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (!top || !el.contains(top))
        found.push(`covered: ${nameOf(el)}`);
      for (const inner of el.querySelectorAll('.tile, .tile-number, .pips, .opponent-name')) {
        if (sticksOut(inner, r.left, r.top, r.right, r.bottom))
          found.push(`spills out of its button: ${nameOf(el)}`);
      }
    }
    return found;
  });
}

/** Waits for new tiles to settle, since they grow into place. */
export async function expectToFit(page: Page): Promise<void> {
  await expect(async () => expect(await problems(page)).toEqual([])).toPass({ timeout: 3_000 });
}
