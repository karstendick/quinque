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

test('the game fits while a nudge helps, step by step', async ({ page }) => {
  // A table game whose clues give every kind of deduction, so the nudge has the most to say.
  await page.addInitScript(() => {
    const clues = [
      { kind: 'categorize', tile: 5, notch: 0 },
      { kind: 'compare', tile: 1, slot: 0, same: true },
      { kind: 'categorize', tile: 40, notch: 3 },
      { kind: 'compare', tile: 48, slot: 2, same: false },
    ];
    const save = {
      version: 1,
      setup: {
        players: ['You', 'Emma', 'Raj', 'Mia'],
        me: 0,
        first: 0,
        myColors: [2, 4, 1, 3, 0],
        hands: { 1: [17, 23, 29, 35, 46], 2: [14, 31, 43, 45, 57], 3: [4, 12, 25, 26, 38] },
        pool: [19, 21, 28, 37, 50],
      },
      events: clues.flatMap((clue) => [
        { type: 'reveal', player: 0, tile: clue.tile },
        { type: 'myClue', clue },
      ]),
      notes: { crossed: [], answers: [null, null, null, null, null] },
      maxAssist: 'nudges',
    };
    localStorage.setItem('quinque.settings', JSON.stringify({ seenTutorial: true, assist: 'nudges' }));
    localStorage.setItem('quinque.table', JSON.stringify(save));
  });
  await page.goto('/');
  await button(page, /^Resume table game/).click();
  await button(page, 'Menu').click();
  await choose(page, 'Whose turn is it?', 'You');
  await button(page, 'Close').click();

  const status = page.locator('.status');
  await expect(status).toContainText(/from the color order, \d+ from a single clue, \d+ by combining clues/);
  await expectToFit(page);
  await button(page, 'Where?').click();
  await expect(status).toContainText('Look at');
  await expectToFit(page);
  await button(page, 'Answer').click();
  await expectToFit(page);
  while (await button(page, 'Next').isVisible()) {
    await button(page, 'Next').click();
    await expectToFit(page);
    await button(page, 'Answer').click();
    await expect(status).toContainText(/rules? out/);
    await expectToFit(page);
  }
  await expect(status).toContainText('together rule out');
});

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
