import { expect, test, type Locator, type Page } from '@playwright/test';

// left and right edge of the moving part on every frame of one move, in percent of one tab
const edges = (pill: Locator, press: string) => pill.evaluate((el, name) => new Promise<[number, number][]>(done => {
  const seen: [number, number][] = [], end = performance.now() + 900;
  const read = () => {
    const style = getComputedStyle(el);
    seen.push([parseFloat(style.getPropertyValue('--pill-l')), parseFloat(style.getPropertyValue('--pill-r'))]);
    if (performance.now() < end) requestAnimationFrame(read); else done(seen);
  };
  [...el.parentElement!.querySelectorAll('button')].find(b => b.textContent === name)!.click();
  requestAnimationFrame(read);
}), press);

test('the near edge of a tab leads and the far edge catches up', async ({ page }) => {
  await page.goto('/plan');
  const pill = page.locator('.picker .tab-pill');
  await pill.scrollIntoViewIfNeeded();
  const names = await page.locator('.picker .segments button').allTextContents();
  const last = names.length - 1;
  expect(last).toBe(2);
  await edges(pill, names[0]);
  const right = await edges(pill, names[last]);
  expect(Math.max(...right.map(([l, r]) => r - l))).toBeGreaterThan(180);
  // each side's share of its own trip: the near one is never behind
  expect(right.every(([l, r]) => r - 100 >= l - .01)).toBe(true);
  expect(right.at(-1)![0]).toBeCloseTo(100 * last, 0);
  const left = await edges(pill, names[0]);
  expect(Math.max(...left.map(([l, r]) => r - l))).toBeGreaterThan(180);
  expect(left.every(([l, r]) => l <= r - 100 + .01)).toBe(true);
  expect(left.at(-1)![0]).toBeCloseTo(0, 0);
});

test('tabs jump straight to place with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/plan');
  const pill = page.locator('.picker .tab-pill');
  await pill.scrollIntoViewIfNeeded();
  const names = await page.locator('.picker .segments button').allTextContents();
  await edges(pill, names[0]);
  // the press itself may take a frame to draw
  expect(new Set((await edges(pill, names[2])).slice(3).map(e => e.join()))).toEqual(new Set(['200,300']));
});

test('the four designs on a phone move over two rows', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/plan');
  await page.locator('.call-map-space, .cm-tabs').first().scrollIntoViewIfNeeded();
  const tabs = page.locator('.cm-tabs');
  for (const i of [3, 0, 1, 2]) {
    await tabs.getByRole('button').nth(i).click();
    await expect.poll(() => tabs.evaluate((el, n) => {
      const a = el.querySelector('.tab-pill')!.getBoundingClientRect(), b = el.querySelectorAll('button')[n].getBoundingClientRect();
      return Math.max(Math.abs(a.left - b.left), Math.abs(a.top - b.top), Math.abs(a.width - b.width));
    }, i)).toBeLessThan(2);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
});

test.describe('the line under the menu', () => {
  const edges = (page: Page) => page.locator('.nav-line').evaluate(el => { const s = getComputedStyle(el); return [parseFloat(s.getPropertyValue('--line-l')), parseFloat(s.getPropertyValue('--line-r'))]; });
  const tab = (page: Page, name: string) => page.locator('.navigation-links').getByRole('link', { name, exact: true });
  const under = (page: Page, name: string) => tab(page, name).evaluate((el: HTMLElement) => [el.offsetLeft, el.offsetLeft + el.offsetWidth]);

  test('runs across to the new tab with one edge ahead, both ways', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('main h1')).toBeVisible();
    expect(await edges(page)).toEqual(await under(page, 'Overview'));
    for (const [from, to] of [['Overview', 'Plan'], ['Plan', 'Today']]) {
      const [a, b] = [await under(page, from), await under(page, to)];
      await page.evaluate(() => {
        const seen: number[][] = []; (window as any).seen = seen;
        const step = () => { const s = getComputedStyle(document.querySelector('.nav-line')!); seen.push([parseFloat(s.getPropertyValue('--line-l')), parseFloat(s.getPropertyValue('--line-r'))]); if (seen.length < 400) requestAnimationFrame(step); };
        requestAnimationFrame(step);
      });
      await tab(page, to).click();
      await expect.poll(() => edges(page)).toEqual(b);
      const seen: number[][] = await page.evaluate(() => (window as any).seen);
      const widest = Math.max(...seen.map(([l, r]) => r - l));
      expect(widest, to).toBeGreaterThan(Math.max(a[1] - a[0], b[1] - b[0]) * 1.8);
    }
  });

  test('is right on a direct visit, on Methodology, and gone where no tab is open', async ({ page }) => {
    for (const [path, name] of [['/research', 'Research'], ['/methodology', 'Research'], ['/play', 'Play']]) {
      await page.goto(path);
      await expect(page.locator('main h1')).toBeVisible();
      await expect(page.locator('.nav-line'), path).not.toHaveClass(/run/);
      await expect.poll(() => edges(page), path).toEqual(await under(page, name));
    }
    await page.goto('/authors');
    await expect(page.locator('main h1')).toBeVisible();
    const [left, right] = await edges(page);
    expect(right - left).toBe(0);
  });

  test('stays under its tab when the window changes size', async ({ page }) => {
    await page.goto('/plan');
    await expect(page.locator('main h1')).toBeVisible();
    await page.setViewportSize({ width: 1000, height: 700 });
    await expect.poll(async () => String(await edges(page)) === String(await under(page, 'Plan'))).toBe(true);
  });

  test('jumps without running with reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.locator('main h1')).toBeVisible();
    await tab(page, 'About').click();
    await expect(page).toHaveURL(/about/);
    expect(await page.locator('.nav-line').evaluate(el => getComputedStyle(el).transitionDuration)).toBe('0s');
    await expect.poll(() => edges(page)).toEqual(await under(page, 'About'));
  });
});
