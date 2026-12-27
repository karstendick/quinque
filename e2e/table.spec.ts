import { askQuestion, boardNumber, button, choose, expect, poolTiles, test } from './helpers';

test('a table game is set up and a round is entered', async ({ page }) => {
  // The spec's worked example.
  await page.goto('/');
  await button(page, 'Help me at the table').click();
  await page.getByLabel('Player on your left').fill('Emma');
  await page.getByLabel('Next player clockwise').fill('Raj');
  await choose(page, 'Who goes first?', 'Emma');
  await choose(page, 'Assist', 'Deductions');
  await button(page, 'Next').click();

  await expect(page.getByRole('heading', { name: 'Emma’s numbers' })).toBeVisible();
  for (const n of [17, 23, 29, 35, 46])
    await boardNumber(page, n).click();
  await button(page, 'Next').click();
  await expect(page.getByRole('heading', { name: 'Raj’s numbers' })).toBeVisible();
  for (const n of [14, 31, 43, 45, 57])
    await boardNumber(page, n).click();
  await button(page, 'Next').click();
  for (const color of ['blue', 'orange', 'pink', 'red', 'green'])
    await button(page, new RegExp(`${color}$`)).click();
  await button(page, 'Next').click();
  await expect(page.getByRole('heading', { name: 'The pool' })).toBeVisible();
  for (const n of [19, 21, 28, 37, 50])
    await boardNumber(page, n).click();
  await button(page, 'Start').click();
  await expect(page.getByText('845 hands left')).toBeVisible();

  // Each opponent reveals a tile, then takes one from the pool for their question.
  const status = page.locator('.status');
  await expect(status).toContainText('Emma’s turn');
  await boardNumber(page, 30).click();
  await expect(page.getByText('761 hands left')).toBeVisible();
  await button(page, /^37,/).and(poolTiles(page)).click();
  await expect(status).toContainText('Raj’s turn');
  await boardNumber(page, 32).click();
  await button(page, /^21,/).and(poolTiles(page)).click();

  // The user reveals, asks about 19, and enters the answer: one number is lower.
  await expect(status).toContainText(/your turn/i);
  await boardNumber(page, 1).click();
  await expect(poolTiles(page)).toHaveCount(6);
  await askQuestion(page, { poolTile: 0 }, 'Enter answer');
  await page.getByRole('dialog').getByRole('button', { name: '1 lower' }).click();
  await expect(button(page, 'Notch 1: 19')).toBeVisible();
  await expect(status).toContainText('Emma’s turn');
});
