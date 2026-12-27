import {
  askQuestion,
  boardNumber,
  button,
  continueToYourTurn,
  expect,
  poolTiles,
  startSolo,
  test,
} from './helpers';

test('a solo game runs from Start to the review', async ({ page }) => {
  await startSolo(page);
  await button(page, /^Reveal red/).click();
  await expect(poolTiles(page)).toHaveCount(6);
  await askQuestion(page, { poolTile: 0 }, 'Ask');
  await expect(poolTiles(page)).toHaveCount(5);
  await continueToYourTurn(page);

  // A possible but wrong guess: against one bot, that ends the game.
  await button(page, 'Declare').click();
  for (const n of [4, 8, 11, 12, 15])
    await boardNumber(page, n).click();
  await button(page, 'Confirm').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Declare' }).click();
  await expect(page.locator('.status')).toHaveText('Bot 1 wins.');

  await button(page, 'Review').click();
  await expect(page.getByRole('heading', { name: 'Bot 1 won' })).toBeVisible();
  await expect(page.getByText(/You guessed in round 1/)).toBeVisible();
});

test('a reload offers Resume, which continues the same game', async ({ page }) => {
  await startSolo(page);
  await button(page, /^Reveal red/).click();
  await expect(poolTiles(page)).toHaveCount(6);
  const pool = await poolTiles(page).allTextContents();

  await page.reload();
  await button(page, /^Resume/).click();
  await expect(poolTiles(page)).toHaveCount(6);
  expect(await poolTiles(page).allTextContents()).toEqual(pool);
});

test('a link to a deal opens Setup', async ({ page }) => {
  await page.goto('/#deal=99&bots=3');
  await expect(page.getByRole('heading', { name: 'New game' })).toBeVisible();
  await expect(page.getByText(/particular deal, for 3 bots/)).toBeVisible();
  await button(page, 'Start').click();
  await expect(button(page, /^Bot \d.*Show details/)).toHaveCount(3);
});
