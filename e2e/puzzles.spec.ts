import { boardNumber, button, choose, expect, poolTiles, startSolo, test } from './helpers';

test('a puzzle runs from Start to its explanation, then on to another', async ({ page }) => {
  await page.goto('/');
  await button(page, 'Puzzles').click();
  await choose(page, 'Difficulty', 'Medium');
  await button(page, 'Start').click();
  // Seed 11, from the fixed random numbers in helpers.ts.
  await expect(page.locator('.status')).toHaveText('Medium puzzle. Only one hand fits. Which?');

  await boardNumber(page, 20).click();
  await button(page, 'Check my notes').click();
  await expect(page.locator('.status')).toHaveText('1 number you crossed out is still possible.');

  await button(page, 'Answer').click();
  for (const n of [6, 14, 25, 23, 52])
    await boardNumber(page, n).click();
  await button(page, 'Confirm').click();
  await expect(page.locator('.status')).toHaveText('The numbers must go up from left to right.');
  await boardNumber(page, 20).click();
  await button(page, 'Confirm').click();

  const answer = page.getByRole('dialog', { name: 'You named your hand!' });
  await expect(answer.getByRole('heading', { name: /^Tile \d is/ })).toHaveCount(5);
  await answer.getByRole('button', { name: 'Next puzzle' }).click();
  await expect(answer).toBeHidden();
  await expect(page.locator('.status')).toHaveText('Medium puzzle. Only one hand fits. Which?');
  await expect(boardNumber(page, 20)).not.toHaveAccessibleName(/crossed out by you/);
});

test('a link always opens the same puzzle and leaves a saved game alone', async ({ page }) => {
  await startSolo(page);
  await button(page, /^Reveal red/).click();
  await expect(poolTiles(page)).toHaveCount(6);
  const pool = await poolTiles(page).allTextContents();

  const open = async () => {
    await page.goto('/#puzzle=hand&seed=1');
    await expect(page.locator('.status')).toHaveText(/puzzle\. Only one hand fits/);
    return poolTiles(page).allTextContents();
  };
  const first = await open();
  expect(first).not.toEqual(pool);
  await boardNumber(page, 33).click();

  await page.reload(); // the link has left the address bar, so this is the start screen
  await button(page, /^Resume/).click();
  expect(await poolTiles(page).allTextContents()).toEqual(pool);

  expect(await open()).toEqual(first);
});
