import { type Page, type ViewportSize, test as base, expect } from '@playwright/test';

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

/** Starts a solo game from the start screen, with the most text the game shows. */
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
