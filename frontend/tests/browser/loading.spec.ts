import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route } from '@playwright/test';

// holds every matching file back until the returned function is called
async function hold(page: Page, files: RegExp) {
  let release = () => {};
  const held = new Promise<void>(done => { release = done; });
  await page.route(files, async (route: Route) => { await held; await route.continue().catch(() => {}); });
  return release;
}
const press = (page: Page, name: string) => page.locator('.navigation-links').first().getByRole('link', { name, exact: true }).click();

test('every page but the home card shows a filling wallet before the app arrives', async ({ page }) => {
  for (const path of ['/today', '/play', '/plan', '/methodology', '/authors']) {
    const release = await hold(page, /assets\/.*\.js/);
    await page.goto(path, { waitUntil: 'commit' });
    await expect(page.locator('#boot .loading-card'), path).toBeVisible();
    release();
    await expect(page.locator('#boot'), path).toHaveCount(0);
    await expect(page.locator('main h1'), path).toBeVisible();
    await page.unroute(/assets\/.*\.js/);
  }
});

test('a slow page says it is loading, keeps the menu usable, then gives way', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  const release = await hold(page, /assets\/(Plan|Research)/);
  await press(page, 'Research');
  const screen = page.locator('.loading-page');
  await expect(screen).toHaveText(/Live the same\s*day twice\..*Loading/);
  await expect(page.getByRole('status').filter({ hasText: 'Loading' })).toBeVisible();
  const planned = (await screen.locator('p.d1').boundingBox())!;
  await screen.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
  const found = await new AxeBuilder({ page }).include('.loading-page').analyze();
  expect(found.violations).toEqual([]);
  // a change of mind works while it waits
  await press(page, 'Plan');
  await expect(screen).toContainText('Four ways to split a wallet.');
  await press(page, 'Research');
  await expect(screen).toContainText('Live the same');
  release();
  await expect(screen).toHaveCount(0);
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toHaveText(/Live the same/);
  const arrived = (await heading.boundingBox())!;
  expect(Math.abs(arrived.y - planned.y)).toBeLessThanOrEqual(4);
  expect(Math.abs(arrived.x - planned.x)).toBeLessThanOrEqual(4);
});

test('a quick page never shows the loading screen', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await page.evaluate(() => {
    new MutationObserver(() => { if (document.querySelector('.loading-page')) document.documentElement.dataset.flashed = 'yes'; }).observe(document.body, { childList: true, subtree: true });
  });
  for (const name of ['Check', 'Plan', 'About']) { await press(page, name); await expect(page).toHaveURL(new RegExp(name.toLowerCase())); }
  expect(await page.evaluate(() => document.documentElement.dataset.flashed)).toBeUndefined();
});

test('a page that never arrives ends on the error page', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await page.route(/assets\/Plan/, async route => { await new Promise(done => setTimeout(done, 900)); await route.abort(); });
  await press(page, 'Plan');
  await expect(page.locator('.loading-page')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Something broke.' })).toBeVisible();
  await expect(page.locator('.loading-page')).toHaveCount(0);
});

test('reduced motion keeps the wallet still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await hold(page, /assets\/.*\.js/);
  await page.goto('/plan', { waitUntil: 'commit' });
  const fill = page.locator('#boot .loading-card > div');
  await expect(fill).toBeVisible();
  expect(await fill.evaluate(el => getComputedStyle(el).animationName)).toBe('none');
});
