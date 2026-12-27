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
