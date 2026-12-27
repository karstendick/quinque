import type { Page } from '@playwright/test';
import { boardNumber, button, choose, expect, poolTiles, startSolo, test } from './helpers';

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
      const hidesOverflow = getComputedStyle(el).overflowY !== 'visible';
      if (
        hidesOverflow &&
        (el.scrollHeight > el.clientHeight + slack || el.scrollWidth > el.clientWidth + slack)
      )
        found.push(`text cut off: ${nameOf(el)}`);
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
async function expectToFit(page: Page): Promise<void> {
  await expect(async () => expect(await problems(page)).toEqual([])).toPass({ timeout: 3_000 });
}

for (const bots of [1, 3] as const) {
  test(`the game fits with ${bots === 1 ? '1 bot' : `${bots} bots`}`, async ({ page }) => {
    await startSolo(page, { bots, first: 'Bot 1' });
    // Coach shows the most: the hands left, how many numbers fit each tile, and suggestions.
    await button(page, 'Menu').click();
    await choose(page, 'Assist', 'Coach');
    await page.getByLabel('Always show suggestions').check();
    await button(page, 'Close').click();
    await expectToFit(page);

    // Each bot reveals, then asks. Then it is the player's turn.
    const reveal = button(page, /^Reveal red/);
    for (let taps = 0; taps < 2 * bots + 1 && !(await reveal.isVisible()); taps++) {
      const status = await page.locator('.status').textContent();
      await button(page, 'Continue').click();
      await expect(page.locator('.status')).not.toHaveText(status ?? '');
      await expectToFit(page);
    }
    await reveal.click();
    await expect(poolTiles(page)).toHaveCount(6);
    await expectToFit(page);

    await button(page, 'Declare').click();
    await boardNumber(page, 33).click();
    await expect(button(page, 'Confirm')).toBeVisible();
    await expectToFit(page);
  });
}
