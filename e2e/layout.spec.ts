import { expectToFit } from './fit';
import {
  askQuestion,
  boardNumber,
  button,
  choose,
  continueToYourTurn,
  expect,
  startSolo,
  test,
} from './helpers';

for (const bots of [1, 3] as const) {
  test(`the game fits with ${bots === 1 ? '1 bot' : `${bots} bots`}`, async ({ page }) => {
    const fits = () => expectToFit(page);
    await startSolo(page, { bots, first: 'Bot 1' });
    // Coach shows the most: the hands left, how many numbers fit each tile, and suggestions.
    await button(page, 'Menu').click();
    await choose(page, 'Assist', 'Coach');
    await page.getByLabel('Always show suggestions').check();
    await button(page, 'Close').click();
    await fits();

    await continueToYourTurn(page, fits);
    await button(page, /^Reveal red/).click();
    await expect(button(page, 'Continue')).toBeHidden();
    await fits();

    await askQuestion(page, { poolTile: 0, sameDotsAsTile: 2 }, 'Ask', fits);
    await expect(button(page, 'Continue')).toBeVisible();
    await fits();

    // The second round adds more clues and a fuller status line.
    await continueToYourTurn(page, fits);
    await button(page, /^Reveal blue/).click();
    await askQuestion(page, { poolTile: 0 }, 'Ask', fits);
    await expect(button(page, 'Continue')).toBeVisible();
    await fits();

    await button(page, 'Declare').click();
    await boardNumber(page, 33).click();
    await expect(button(page, 'Confirm')).toBeVisible();
    await fits();
  });
}
