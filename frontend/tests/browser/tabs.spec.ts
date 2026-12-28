import { expect, test, type Locator } from '@playwright/test';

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
