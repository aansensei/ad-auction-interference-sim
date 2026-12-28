import { expect, test } from '@playwright/test';
import { noAxe } from './axe';

test('the wall turns to the truth once, then follows the controls', async ({ page }) => {
  await page.goto('/');
  const wall = page.locator('.market-wall');
  await wall.scrollIntoViewIfNeeded();
  await expect(page.getByRole('heading', { name: /Main finding.*50 markets\. 50 wrong calls\./ })).toBeVisible();
  await expect(wall.locator('.wall-card')).toHaveCount(50);
  await expect(wall.locator('.wall-said')).toHaveText('of 50 calls were wrong.');
  await expect(wall.locator('.wall-count')).toHaveText('50');
  await expect(wall.locator('.wall-note')).toHaveText('On average the test said +5.0%. The truth was −1.9%.');
  await page.waitForTimeout(1400);
  await noAxe(page);

  await wall.getByRole('button', { name: 'Split budget' }).click();
  await expect(wall.locator('.wall-count')).toHaveText('0');
  await expect(wall.getByRole('button', { name: 'Split budget' })).toHaveAttribute('aria-pressed', 'true');
  await wall.getByRole('button', { name: 'Loose' }).press('Enter');
  await wall.getByRole('button', { name: 'See what the test said' }).click();
  await expect(wall.locator('.wall-said')).toHaveText('of 50 tests said launch.');
  await expect(wall.locator('.wall-count')).toHaveText('50');
  await page.waitForTimeout(1400);
  await noAxe(page);
});

test('a touch before the turn keeps the choice', async ({ page }) => {
  await page.goto('/');
  const wall = page.locator('.market-wall');
  await wall.getByRole('button', { name: 'Tight' }).click();
  await page.waitForTimeout(2200);
  await expect(wall.locator('.wall-said')).toHaveText('of 50 tests said launch.');
});

test('pressing a card turns the wall from that card outward', async ({ page }) => {
  await page.goto('/');
  const wall = page.locator('.market-wall');
  await wall.scrollIntoViewIfNeeded();
  await expect(wall.locator('.wall-said')).toHaveText('of 50 calls were wrong.');
  await page.waitForTimeout(1400);
  await wall.locator('.wall-card').nth(24).click();
  await expect(wall.locator('.wall-said')).toHaveText('of 50 tests said launch.');
  const wait = (i: number) => wall.locator('.wall-spin').nth(i).evaluate(el => parseFloat(getComputedStyle(el).transitionDelay));
  expect(await wait(24)).toBeLessThan(0.06);
  expect(await wait(0)).toBeGreaterThan(await wait(23));
  expect(await wait(49)).toBeGreaterThan(await wait(25));
});

test('reduced motion shows the truth at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.locator('.market-wall').scrollIntoViewIfNeeded();
  await expect(page.locator('.wall-count')).toHaveText('50');
  await expect(page.locator('.wall-said')).toHaveText('of 50 calls were wrong.');
  expect(await page.locator('.wall-spin').first().evaluate(el => getComputedStyle(el).transitionDuration)).toBe('0s');
});

test('a missing markets file leaves the rest of the page working', async ({ page }) => {
  await page.route('**/data/markets.json', route => route.fulfill({ status: 404 }));
  await page.goto('/');
  await expect(page.locator('.home-findings')).toContainText('Not run yet.');
  await expect(page.locator('.answers li')).toHaveCount(3);
  await expect(page.locator('.answer-line')).toHaveCount(3);
});

test('the wall and the example line fit every screen', async ({ page }) => {
  for (const [width, height] of [[320, 640], [344, 882], [393, 852], [669, 951], [852, 393], [1280, 800]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.locator('.wall-card').first().waitFor();
    const m = await page.evaluate(() => ({
      over: document.documentElement.scrollWidth - innerWidth,
      cut: [...document.querySelectorAll('.wall-spin span, .wall-tabs button')].filter(e => e.scrollWidth > e.clientWidth + 1).length,
      small: [...document.querySelectorAll('.wall-controls button')].filter(e => e.getBoundingClientRect().height < 44).length,
      wall: document.querySelector('.market-wall')!.getBoundingClientRect().height,
      example: document.querySelector('.hero-example')!.getBoundingClientRect().bottom + scrollY,
    }));
    expect([width, m.over, m.cut, m.small]).toEqual([width, 0, 0, 0]);
    if (width === 393) expect(m.wall).toBeLessThan(852);
    if (width >= 393 && width !== 669) expect(m.example).toBeLessThan(height);
  }
});
