import {
  askQuestion,
  boardNumber,
  button,
  choose,
  continueToYourTurn,
  expect,
  expectToFit,
  poolTiles,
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

test('a turn tried again from the review fits', async ({ page }) => {
  const fits = () => expectToFit(page);
  await startSolo(page, { bots: 3 }); // the most racks, so the least room for the rest
  await button(page, /^Reveal red/).click();
  await expect(poolTiles(page)).toHaveCount(6);
  await askQuestion(page, { poolTile: 0 }, 'Ask');
  await expect(poolTiles(page)).toHaveCount(5);

  // A possible but wrong guess, which lets the player leave for the review.
  await button(page, 'Declare').click();
  for (const n of [4, 8, 16, 27, 30])
    await boardNumber(page, n).click();
  await button(page, 'Confirm').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Declare' }).click();
  await button(page, 'Go to review').click();

  await button(page, 'Try reveal again, round 1').click();
  await fits();
  await button(page, 'Back to review').click();

  await button(page, 'Try question again, round 1').click();
  await expect(poolTiles(page)).toHaveCount(6);
  await fits();
  await boardNumber(page, 1).click(); // says why a number is ruled out
  await fits();
  await askQuestion(page, { poolTile: 1, sameDotsAsTile: 2 }, 'Ask', fits);
  const comparison = page.getByRole('dialog', { name: 'How it compares' });
  await expect(comparison).toBeVisible();
  await comparison.getByRole('button', { name: 'Try again' }).click();
  await fits();
});

test('a puzzle fits', async ({ page }) => {
  const fits = () => expectToFit(page);
  const status = page.locator('.status');
  // Three bots, six tiles in the pool and 33 clues, about as full as a puzzle gets.
  await page.goto('/#puzzle=hand&seed=618');
  await expect(poolTiles(page)).toHaveCount(6);
  await fits();
  await boardNumber(page, 5).click();
  await button(page, 'Check my notes').click();
  await expect(status).toHaveText('1 number you crossed out is still possible.');
  await fits();

  await button(page, 'Answer').click();
  await fits();
  await button(page, 'Confirm').click();
  await expect(status).toHaveText('Fill in all five tiles first.');
  await fits();
  for (const n of [5, 7, 9, 23, 51])
    await boardNumber(page, n).click();
  await fits();
  await button(page, 'Confirm').click();
  await button(page, 'Back to the board').click();
  await fits();
  await boardNumber(page, 60).click(); // says why it is ruled out
  await expect(status).toHaveText(/60/);
  await fits();
});
