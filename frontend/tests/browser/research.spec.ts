import { expect, test, type Page } from '@playwright/test';

const open = async (page: Page, width: number, height: number) => {
  await page.setViewportSize({ width, height });
  await page.goto('/research');
  await expect(page.locator('main h1')).toBeVisible();
};

for (const width of [1180, 1280, 1920]) {
  test(`the balls stay in the margin at ${width} wide and follow the reader`, async ({ page }) => {
    await open(page, width, 800);
    const rail = page.locator('.method-rail');
    await expect(rail).toBeHidden();
    await page.locator('#designs').evaluate(e => e.scrollIntoView());
    await expect(rail).toBeVisible();
    await expect(rail.locator('a[aria-current]')).toHaveText('The four designs');
    const box = (await rail.boundingBox())!;
    const body = (await page.locator('.research-body').boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(body.x);
    // the page keeps its place in the middle
    expect(Math.abs(body.x * 2 + body.width - await page.evaluate(() => document.documentElement.clientWidth))).toBeLessThan(2);
    // one ball on show, and its level rises while the part is read
    const shown = () => rail.locator('li').evaluateAll(all => all.flatMap((li, i) => getComputedStyle(li.querySelector('.metal-ball')!).opacity === '0' ? [] : [i]));
    const level = () => rail.locator('a[aria-current] .metal-ball').evaluate(e => Number(getComputedStyle(e).getPropertyValue('--part')));
    await expect.poll(shown).toEqual([1]);
    await page.waitForTimeout(800);
    const before = await level();
    await page.mouse.wheel(0, 120);
    await expect.poll(level).toBeGreaterThan(before + .05);
    await page.locator('#check').evaluate(e => e.scrollIntoView());
    await expect.poll(shown).toEqual([3]);
    await rail.getByRole('link', { name: 'Test your estimator' }).hover();
    await expect.poll(() => rail.locator('.rail-label').evaluateAll(all => all.filter(e => getComputedStyle(e).opacity === '1').map(e => e.textContent))).toEqual(['Test your estimator']);
    await rail.getByRole('link', { name: 'Cite this project' }).click();
    await expect(page).toHaveURL(/#cite$/);
    await expect(page.locator('#cite h2')).toBeFocused();
    await expect(rail.locator('a[aria-current]')).toHaveText('Cite this project');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });
}

test('on a phone the contents button opens the list and goes there', async ({ page }) => {
  await open(page, 390, 844);
  const pill = page.locator('.contents-pill');
  await expect(pill).toBeHidden();
  await page.locator('#designs').evaluate(e => e.scrollIntoView());
  await pill.click();
  const sheet = page.locator('.contents-sheet');
  await expect(sheet.locator('li')).toHaveCount(8);
  await sheet.getByRole('link', { name: 'References' }).click();
  await expect(sheet).toBeHidden();
  await expect(page.locator('#references h2')).toBeFocused();
});

test('a shared link opens at its part', async ({ page }) => {
  await page.goto('/research#check');
  await expect(page.locator('#check h2')).toBeInViewport();
});

test('panels and cards end up flat and never widen the page', async ({ page }) => {
  await open(page, 390, 844);
  for (const id of ['twice', 'designs', 'repair', 'limits']) {
    await page.locator('#' + id).evaluate(e => e.scrollIntoView());
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), id).toBe(0);
  }
  for (const part of ['.method-grid article', '#limits .stand-face', '.world + .world']) {
    await page.locator(part).first().scrollIntoViewIfNeeded();
    await expect.poll(() => page.locator(part).first().evaluate(e => getComputedStyle(e).transform), part).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
  }
});

test('with reduced motion nothing is tilted', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 1280, 800);
  for (const part of ['.stand-face', '.method-grid article', '.world + .world']) {
    expect(await page.locator(part).first().evaluate(e => getComputedStyle(e).transform), part).toBe('none');
  }
});
