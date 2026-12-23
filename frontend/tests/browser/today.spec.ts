import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const KEY = 'same-wallet.today.v1';

async function noAxe(page: import('@playwright/test').Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) }))).toEqual([]);
}

test('first visit shows example without saving it to localStorage', async ({ page }) => {
  await page.goto('/today');
  await expect(page.getByText('Example numbers (November 11)')).toBeVisible();
  await expect(page.locator('h1')).toHaveText('Spend $88 a day.');
  await expect(page.locator('.today-lead')).toContainText('November 24');
  await expect(page.locator('.today-mark')).toContainText('Should be here');
  await expect(page.locator('main')).toContainText('$140 in the last 3 days, $127 below its usual share.');
  await expect(page.locator('main')).toContainText('$260 in the last 3 days, $127 above its usual share. It gained share.');
  await expect(page.getByRole('link', { name: 'check the result first' })).toHaveAttribute('href', '/check');
  await expect(page.getByRole('link', { name: 'platforms' })).toHaveAttribute('target', '_blank');
  expect(await page.evaluate(k => window.localStorage.getItem(k), KEY)).toBeNull();
  await noAxe(page);

  await page.getByRole('button', { name: 'Use my numbers' }).click();
  await expect(page.getByLabel('Monthly budget')).toBeFocused();
  await expect(page.getByText('Example numbers (November 11)')).toHaveCount(0);
  expect(await page.evaluate(k => window.localStorage.getItem(k), KEY)).toBeNull();
});

test('returning visit next day skips example, focuses nothing, and tracks share change', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 10, 10, 10, 0, 0) });
  await page.addInitScript(key => {
    window.localStorage.setItem(key, JSON.stringify({
      version: 1,
      budget: 3000,
      campaigns: [
        { id: 'search', name: 'Search', spent: 560 },
        { id: 'social', name: 'Social', spent: 280 },
      ],
      snapshots: [
        {
          day: '2026-11-08',
          budget: 3000,
          campaigns: [
            { id: 'search', name: 'Search', spent: 560 },
            { id: 'social', name: 'Social', spent: 280 },
          ],
        },
        {
          day: '2026-11-09',
          budget: 3000,
          campaigns: [
            { id: 'search', name: 'Search', spent: 560 },
            { id: 'social', name: 'Social', spent: 280 },
          ],
        },
      ],
    }));
  }, KEY);
  await page.goto('/today');
  await expect(page.getByText('Example numbers (November 11)')).toHaveCount(0);
  await expect(page.getByText('Last updated yesterday')).toBeVisible();
  await expect(page.getByLabel('Monthly budget')).not.toBeFocused();
  await expect(page.getByText('This answer is from November 9.')).toBeVisible();
  await expect(page.locator('h1')).toHaveText('Spend $98 a day.');
  await expect(page.getByLabel('Search spend')).toHaveValue('560');
  await expect(page.getByLabel('Social spend')).toHaveValue('280');

  await page.getByLabel('Search spend').fill('650');
  await page.getByLabel('Social spend').fill('480');
  await expect(page.getByText('Last updated today')).toBeVisible();
  await expect(page.getByText('This answer is from')).toHaveCount(0);
  await expect(page.locator('main')).toContainText('gained share');
  await expect(page.getByRole('link', { name: 'check the result first' })).toBeVisible();
});

test('new month keeps budget and names, clears spend, and announces it', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 1, 9, 0, 0) });
  await page.addInitScript(key => {
    window.localStorage.setItem(key, JSON.stringify({
      version: 1,
      budget: 2500,
      campaigns: [
        { id: 's', name: 'Search', spent: 1400 },
        { id: 'o', name: 'Social', spent: 900 },
      ],
      snapshots: [
        {
          day: '2026-11-28',
          budget: 2500,
          campaigns: [
            { id: 's', name: 'Search', spent: 1400 },
            { id: 'o', name: 'Social', spent: 900 },
          ],
        },
      ],
    }));
  }, KEY);
  await page.goto('/today');
  await expect(page.getByText(/New month started/)).toBeVisible();
  await expect(page.getByLabel('Monthly budget')).toHaveValue('2,500');
  await expect(page.getByLabel('Search spend')).toHaveValue('0');
  await expect(page.getByLabel('Social spend')).toHaveValue('0');
  await expect(page.locator('.today-lead')).toContainText('A new month. Start with $81 a day.');
});

test('paste from sheets previews then applies, and copy puts summary on clipboard', async ({ page, context }) => {
  await page.goto('/today');
  await page.getByRole('button', { name: 'Paste from Sheets' }).click();
  const dialog = page.getByRole('dialog', { name: 'Paste from Sheets' });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Spreadsheet rows').fill('Campaign\tSpend\nSearch\t$700\n"Video, Ads"\t$300');
  await expect(dialog.getByText('Header row skipped.')).toBeVisible();
  await expect(dialog.locator('tbody tr')).toHaveCount(2);
  await expect(dialog.locator('tbody tr').nth(0)).toContainText('Add');
  await expect(dialog.locator('tbody tr').nth(1)).toContainText('Add');
  await dialog.getByRole('button', { name: 'Apply' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByLabel('Video, Ads spend')).toHaveValue('300');
  await expect(page.getByLabel('Social spend')).toHaveCount(0);
  await expect(page.getByLabel('Monthly budget')).toBeFocused();
  await page.getByLabel('Monthly budget').fill('3000');

  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Copy for the team' }).click();
  await expect(page.getByText('Copied for the team.')).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain('$3,000');
  expect(copied).toContain('Checked with Same Wallet');
});

test('delete my data asks once before clearing', async ({ page }) => {
  await page.goto('/today');
  await page.getByRole('button', { name: 'Use my numbers' }).click();
  await page.getByLabel('Monthly budget').fill('1500');
  await page.getByLabel('Campaign 1 spend').fill('300');
  expect(await page.evaluate(k => window.localStorage.getItem(k), KEY)).not.toBeNull();
  await page.getByRole('button', { name: 'Delete my data' }).click();
  await expect(page.getByRole('button', { name: 'Confirm delete' })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  expect(await page.evaluate(k => window.localStorage.getItem(k), KEY)).not.toBeNull();
  await page.getByRole('button', { name: 'Delete my data' }).click();
  await page.getByRole('button', { name: 'Confirm delete' }).click();
  await expect(page.getByText('Saved data deleted.')).toBeVisible();
  expect(await page.evaluate(k => window.localStorage.getItem(k), KEY)).toBeNull();
});

test('blocked storage still lets the page work with a notice', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() { throw new Error('blocked'); },
    });
  });
  await page.goto('/today');
  await expect(page.locator('h1')).toHaveText('Spend $88 a day.');
  await expect(page.getByText('Storage is blocked in this browser. Numbers will not be kept.')).toBeVisible();
  await page.getByRole('button', { name: 'Use my numbers' }).click();
  await page.getByLabel('Monthly budget').fill('2000');
  await expect(page.getByText('Storage is blocked in this browser. Numbers will not be kept.')).toBeVisible();
});

test('home You run ads card links to /today', async ({ page }) => {
  await page.goto('/');
  const card = page.locator('.why-doors a', { hasText: 'You run ads' });
  await expect(card).toHaveAttribute('href', '/today');
});

for (const width of [320, 375, 768, 1280, 1920]) {
  test(`today has no sideways scroll at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/today');
    await expect(page.locator('h1')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test('the example can be changed but is never saved', async ({ page }) => {
  await page.goto('/today');
  await page.getByLabel('Search spend').fill('900');
  await expect(page.locator('h1')).toHaveText('Spend $78 a day.');
  await expect(page.getByText('Example numbers (November 11)')).toBeVisible();
  expect(await page.evaluate(k => window.localStorage.getItem(k), KEY)).toBeNull();
});

test('a tab left open overnight keeps yesterday and starts a new entry', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 10, 10, 22, 0, 0) });
  await page.goto('/today');
  await page.getByRole('button', { name: 'Use my numbers' }).click();
  await page.getByLabel('Monthly budget').fill('3000');
  await expect(page.locator('h1')).toHaveText('Now your spend.');
  await page.getByLabel('Campaign 1 spend').fill('1200');
  await page.clock.setFixedTime(new Date(2026, 10, 11, 9, 0, 0));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByText('This answer is from November 10.')).toBeVisible();
  await page.getByRole('button', { name: 'Nothing changed' }).click();
  await page.getByLabel('Campaign 1 spend').fill('1300');
  const saved = await page.evaluate(k => JSON.parse(window.localStorage.getItem(k)!).snapshots.map((s: { day: string; campaigns: { spent: number }[] }) => [s.day, s.campaigns[0].spent]), KEY);
  expect(saved).toEqual([['2026-11-10', 1200], ['2026-11-11', 1300]]);
});
