import { type Page, type ViewportSize, expect, test as base } from '@playwright/test';

export interface PhoneOptions {
  /** The screen when the phone is held upright. The usual viewport is landscape. */
  upright: ViewportSize;
}

/** Every test starts with the tutorial already seen, and gets the same random numbers. */
export const test = base.extend<PhoneOptions>({
  upright: [{ width: 390, height: 651 }, { option: true }],
  page: async ({ page }, use) => {
    await page.addInitScript(() => {
      // Seeds the deal and the bots, so a failure can be repeated.
      crypto.getRandomValues = (array) => {
        if (array instanceof Uint32Array)
          array.fill(11);
        return array;
      };
      if (localStorage.getItem('quinque.settings') === null)
        localStorage.setItem('quinque.settings', JSON.stringify({ seenTutorial: true }));
    });
    await use(page);
  },
});
export { expect };

export const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' });

export const poolTiles = (page: Page) =>
  page.getByRole('group', { name: 'Pool' }).getByRole('button');

/** A number on the board, whether the board is a notepad or a form. */
export const boardNumber = (page: Page, n: number) => page.locator(`.cell[data-tile="${n}"]`);

/** Picks an option as a player does, by its label: the radio button itself is invisible. */
export async function choose(page: Page, question: string, option: string): Promise<void> {
  const group = page.getByRole('group', { name: question });
  await group.locator('label').getByText(option, { exact: true }).click();
  await expect(group.getByRole('radio', { name: option, exact: true })).toBeChecked();
}

/** Starts a solo game from the start screen. */
export async function startSolo(
  page: Page,
  { bots = 1, first = 'You' }: { bots?: 1 | 2 | 3; first?: string } = {},
): Promise<void> {
  await page.goto('/');
  await button(page, 'Play against bots').click();
  await choose(page, 'Bots', String(bots));
  await choose(page, 'Who goes first?', first);
  await button(page, 'Start').click();
  await expect(poolTiles(page)).toHaveCount(5);
}

export interface QuestionToAsk {
  /** Its place in the pool, from 0. */
  poolTile: number;
  /** Asks "Same dots?" about this tile on the stand, from 1. Otherwise asks "Sort it". */
  sameDotsAsTile?: number;
}

/** Asks a question. The table companion takes the answer next, so it says "Enter answer". */
export async function askQuestion(
  page: Page,
  { poolTile, sameDotsAsTile }: QuestionToAsk,
  confirm: 'Ask' | 'Enter answer',
  afterEachTap: () => Promise<void> = async () => {},
): Promise<void> {
  await poolTiles(page).nth(poolTile).click();
  await expect(button(page, 'Sort it')).toBeVisible();
  await afterEachTap();
  if (sameDotsAsTile === undefined)
    await button(page, 'Sort it').click();
  else {
    await button(page, 'Same dots?').click();
    await afterEachTap();
    await button(page, new RegExp(`^Same dots\\? Tile ${sameDotsAsTile},`)).click();
  }
  await expect(button(page, confirm)).toBeVisible();
  await afterEachTap();
  await button(page, confirm).click();
}

/** Taps Continue through the bots' turns until the player can reveal a tile. */
export async function continueToYourTurn(
  page: Page,
  afterEachTap: () => Promise<void> = async () => {},
): Promise<void> {
  const status = page.locator('.status');
  while (!(await button(page, /^Reveal red/).isVisible())) {
    const before = await status.innerText();
    await button(page, 'Continue').click();
    await expect(status).not.toHaveText(before);
    await afterEachTap();
  }
}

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
        if (inner.getClientRects().length === 0)
          continue; // counted by a "+1" badge instead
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
