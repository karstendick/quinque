import { button, expect, startSolo, test } from './helpers';

test('the app loads with the network off after the first visit', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready); // everything is saved by then

  await context.setOffline(true);
  await page.reload();
  await expect(button(page, 'Play against bots')).toBeVisible();
  await startSolo(page);
});
