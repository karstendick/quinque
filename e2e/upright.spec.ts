import { expectToFit } from './fit';
import { boardNumber, button, expect, poolTiles, startSolo, test } from './helpers';

const PROMPT = /Turn your phone sideways to play/;

test('turning the phone upright and back continues the same game', async ({
  page,
  viewport,
  upright,
}) => {
  if (!viewport)
    throw new Error('Every device here has a fixed screen size');
  await startSolo(page);
  await button(page, /^Reveal red/).click();
  await expect(poolTiles(page)).toHaveCount(6);
  await boardNumber(page, 33).click();
  const pool = await poolTiles(page).allTextContents();

  await page.setViewportSize(upright);
  if (upright.width > 600) {
    // An open folding phone has room to play upright.
    await expect(poolTiles(page).first()).toBeInViewport();
    await expect(page.getByText(PROMPT)).toBeHidden();
    await expectToFit(page);
    await boardNumber(page, 34).click();
    await expect(boardNumber(page, 34)).toHaveAccessibleName(/crossed out by you/);
  } else
    await expect(page.getByText(PROMPT)).toBeVisible();

  await page.setViewportSize(viewport);
  await expect(page.getByText(PROMPT)).toBeHidden();
  expect(await poolTiles(page).allTextContents()).toEqual(pool);
  await expect(boardNumber(page, 33)).toHaveAccessibleName(/crossed out by you/);
});
