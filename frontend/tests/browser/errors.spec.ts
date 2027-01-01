import { expect, test } from '@playwright/test';
import { noAxe } from './axe';

test('an unknown address opens an empty wallet', async ({ page }) => {
  await page.goto('/no/such/page');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found.');
  await expect(page.locator('.not-found-charge')).toContainText('/no/such/page');
  await page.locator('#main').getByRole('link', { name: 'Go home' }).click();
  await expect(page).toHaveURL('/');
});

test('index.html opens the home page', async ({ page }) => {
  await page.goto('/index.html');
  await expect(page).toHaveURL('/');
  await expect(page.getByText('Page not found.')).toHaveCount(0);
});

test('a page whose files fail keeps the menu and offers a retry', async ({ page }) => {
  await page.goto('/');
  await page.route('**/assets/Plan-*.js', route => route.abort());
  await page.locator('header').getByRole('link', { name: 'Plan', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Something broke.');
  await expect(page.locator('header')).toBeVisible();
  await noAxe(page);
  await page.unroute('**/assets/Plan-*.js');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Something broke.');
});

test('losing the connection says so', async ({ page, context }) => {
  await page.goto('/');
  await context.setOffline(true);
  await page.locator('header').getByRole('link', { name: 'Plan', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('You are offline.');
});

test('wallet slider follows arrow keys and describes the empty wallet', async ({ page }) => {
  await page.goto('/no/such/page');
  const slider = page.getByRole('slider', { name: 'Open the wallet' });
  await expect(slider).toHaveValue('62');
  await slider.press('ArrowRight');
  await expect(slider).toHaveValue('63');
  await expect(slider).toHaveAttribute('aria-valuetext', 'Wallet 63 percent open. Nothing inside.');
  await slider.press('ArrowLeft');
  await expect(slider).toHaveAttribute('aria-valuetext', 'Wallet 62 percent open. Nothing inside.');
});

test('dragging the wallet changes its opening but not the charge', async ({ page }) => {
  await page.goto('/no/such/page');
  const slider = page.getByRole('slider', { name: 'Open the wallet' });
  await expect(slider).toHaveValue('62');
  const box = (await page.locator('.empty-wallet-grab').boundingBox())!;
  await page.mouse.move(box.x + box.width * .7, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * .76, box.y + box.height / 2, { steps: 10 });
  await page.mouse.up();
  await expect.poll(async () => +await slider.inputValue()).toBeGreaterThan(80);
  await expect(page.locator('.not-found-charge')).toHaveText('You asked for /no/such/page. Charged $0.00.');
});

test('reduced motion opens the wallet immediately', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/no/such/page');
  const slider = page.getByRole('slider', { name: 'Open the wallet' });
  await expect(slider).toHaveValue('62');
  await expect(page.locator('.not-found-charge')).toHaveCSS('opacity', '1');
  const halves = page.locator('.empty-wallet-half');
  const positions = await halves.evaluateAll(elements => elements.map(element => new DOMMatrix(getComputedStyle(element).transform).m41));
  expect(positions[0]).toBeLessThan(-1);
  expect(positions[1]).toBeGreaterThan(1);
});

test('a long address wraps at 320 by 568', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/' + 'missing'.repeat(80));
  await expect(page.locator('.not-found-charge')).toContainText('missing'.repeat(80));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('empty wallet has no accessibility violations', async ({ page }) => {
  await page.goto('/no/such/page');
  await expect(page.getByRole('slider')).toHaveValue('62');
  await expect(page.locator('.not-found-charge')).toHaveCSS('opacity', '1');
  await noAxe(page);
});