import { expect, test } from '@playwright/test';
import { pages, type Path } from '../../src/data/pages';
import { noAxe } from './axe';

const extremes = {
  billions: ['1284650000', '987654321.55', '1300000000', '2147483647', '-12.75'],
  lopsided: ['0.01', '1', '1', '999999999', '0'],
};

// a narrow phone, a computer, a middle width and a phone on its side use different layouts
for (const [width, height] of [[320, 800], [1280, 800], [720, 800], [844, 390]]) {
  test(`very large amounts stay inside their boxes at ${width} by ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/check');
    const fields = page.locator('.check-page input');
    for (const values of Object.values(extremes)) {
      for (let i = 0; i < values.length; i++) await fields.nth(i).fill(values[i]);
      await expect(page.getByTestId('check-total')).not.toHaveText('+1.0%');
      await expect.poll(() => page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - innerWidth,
        cut: [...document.querySelectorAll<HTMLElement>('.check-page input, .check-readouts .number, .check-cards b')]
          .filter(e => e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0).map(e => e.textContent || (e as HTMLInputElement).value),
        tiny: [...document.querySelectorAll<HTMLElement>('.check-readouts .number, .check-cards b')]
          .filter(e => parseFloat(getComputedStyle(e).fontSize) < 10 || !e.clientWidth && e.tagName === 'DIV').map(e => e.textContent),
      }))).toEqual({ overflow: 0, cut: [], tiny: [] });
      const [first, second] = await page.locator('.check-cards figcaption b').evaluateAll(els => els.map(e => e.getBoundingClientRect().toJSON() as DOMRect));
      expect(first.right <= second.left || first.bottom <= second.top || second.bottom <= first.top).toBe(true);
    }
  });
}

test('the receipt follows the numbers and saves as a picture', async ({ page }) => {
  await page.goto('/check');
  await page.getByRole('button', { name: 'Print a receipt' }).click();
  const paper = page.locator('.check-save .math-receipt');
  await expect(paper).toContainText('Most of this win may be moved money.');
  await expect(paper).toContainText('Example numbers.');
  const save = page.getByRole('button', { name: 'Save as picture' });
  await expect(save).toBeEnabled();
  await page.locator('.check-page input').nth(3).fill('80000');
  await expect(paper).toContainText('$126,000');
  await expect(paper).not.toContainText('Example numbers.');
  await expect(save).toBeEnabled();
  const [download] = await Promise.all([page.waitForEvent('download'), save.click()]);
  expect(download.suggestedFilename()).toBe('same-wallet-receipt.png');
  const stream = await download.createReadStream();
  const chunks: Uint8Array[] = [];
  for await (const chunk of stream) chunks.push(chunk as Uint8Array);
  const png = Buffer.concat(chunks);
  expect(png.subarray(1, 4).toString()).toBe('PNG');
  expect(png.readUInt32BE(16)).toBe(1080);
  expect(png.readUInt32BE(20)).toBeGreaterThan(900);
  await noAxe(page);
  await page.locator('.check-page input').nth(3).fill('');
  await expect(page.locator('.check-save')).toHaveCount(0);
});

for (const [width, height] of [[390, 844], [1280, 800]]) test(`the loading screen at ${width} wide matches each page and then leaves`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  for (const [path, info] of Object.entries(pages) as [Path, (typeof pages)[Path]][]) {
    if (!('first' in info)) continue;
    let release = () => {};
    const held = new Promise<void>(resolve => { release = resolve; });
    await page.route('**/assets/*.js', async route => { await held; await route.continue(); });
    await page.goto(path, { waitUntil: 'commit' });
    const boot = page.locator('#boot p.d1, #boot p.d2');
    await expect(boot, path).toBeVisible();
    // measure only once the style sheet has arrived
    await page.waitForFunction(() => getComputedStyle(document.body).marginTop === '0px');
    const before = (await boot.boundingBox())!;
    const card = path === '/' ? await page.locator('#boot .wallet-card').boundingBox() : null;
    const text = (await boot.innerText()).replace(/\s+/g, ' ');
    release();
    await expect(page.locator('#boot'), path).toHaveCount(0);
    await page.unroute('**/assets/*.js');
    const heading = page.locator('main h1');
    if (path !== '/') expect((await heading.innerText()).replace(/\s+/g, ' '), path).toBe(text);
    const after = (await (path === '/' ? page.locator('main .wallet-rig .wallet-card') : heading).boundingBox())!;
    const planned = path === '/' ? card! : before;
    expect(Math.abs(after.y - planned.y), path).toBeLessThanOrEqual(4);
    expect(Math.abs(after.x - planned.x), path).toBeLessThanOrEqual(4);
  }
});

test('Clear can be undone, and typing takes the offer away', async ({ page }) => {
  await page.goto('/check');
  const fields = page.locator('.check-page input');
  await fields.nth(3).fill('60000');
  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(fields.nth(3)).toHaveValue('');
  await expect(page.locator('.field-note')).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(fields.nth(0)).toHaveValue('50,000');
  await expect(fields.nth(3)).toHaveValue('60,000');
  await expect(page.getByTestId('check-reported')).toHaveText('+30.4%');
  await page.getByRole('button', { name: 'Clear' }).click();
  await fields.nth(0).fill('5');
  await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0);
});

for (const [width, height] of [[320, 800], [1280, 800], [844, 390]]) test(`a wrong amount says why under its own field at ${width} wide`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  await page.goto('/check');
  const fields = page.locator('.check-page input');
  await fields.nth(1).fill('0');
  await expect(page.locator('.field-note')).toHaveCount(0);
  await fields.nth(2).focus();
  await expect(fields.nth(1)).toHaveAccessibleDescription('Must be above zero.');
  await fields.nth(2).fill('abc');
  await expect(fields.nth(2)).toHaveAccessibleDescription('Use digits only, like 50,000.');
  await fields.nth(4).fill('-100');
  await fields.nth(4).blur();
  await expect(fields.nth(4)).toHaveAccessibleDescription('Must be greater than −100.');
  await expect(page.locator('.field-note')).toHaveCount(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  await page.locator('.field-note').evaluateAll(all => Promise.all(all.flatMap(e => e.getAnimations()).map(a => a.finished)));
  await noAxe(page);
  await fields.nth(1).fill('7');
  await expect(fields.nth(1)).not.toHaveAttribute('aria-invalid');
});

test('the wallet cards fill as the amounts arrive', async ({ page }) => {
  await page.goto('/check');
  const fields = page.locator('.check-page input');
  const level = (i: number) => page.locator('.fill-card').nth(i).evaluate(e => Number(getComputedStyle(e).getPropertyValue('--fill')));
  await page.getByRole('button', { name: 'Clear' }).click();
  await expect.poll(() => level(0)).toBe(0);
  await fields.nth(0).fill('100');
  await expect.poll(() => level(0)).toBe(.5);
  await fields.nth(1).fill('300');
  await expect.poll(() => level(0)).toBe(1);
  expect(await level(1)).toBe(0);
  await expect(page.getByRole('img', { name: 'Before, old version 25.0 percent, new version 75.0 percent' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'During, waiting for two amounts' })).toBeVisible();
});

test('the receipt button keeps the size of every other button', async ({ page }) => {
  for (const [width, height] of [[1600, 900], [390, 844], [844, 390]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/check');
    const box = await page.getByRole('button', { name: 'Print a receipt' }).boundingBox();
    expect(box!.height, String(width)).toBeLessThanOrEqual(56);
  }
});

test('the cards fill, then the money moves and leaves a mark where it was', async ({ page }) => {
  await page.goto('/check');
  const during = page.locator('.fill-card').nth(1), mark = during.locator('.fill-mark');
  await expect(mark).toHaveClass(/on/);
  expect(await during.evaluate(el => getComputedStyle(el).getPropertyValue('--from'))).toBe('50%');
  await expect(page.getByTestId('check-reported')).toHaveText('+19.6%');
  await expect(page.locator('.check-cards figcaption b')).toHaveText(['$100,000', '$101,000']);
  // the half being typed stays bright, the other steps back
  await page.locator('.check-page input').nth(3).focus();
  await expect(during).toHaveClass(/lit-new/);
  await expect(page.locator('.fill-card').first()).not.toHaveClass(/lit/);
  await page.locator('.check-page input').nth(3).blur();
  await expect(during).not.toHaveClass(/lit/);
  // no change in the split, so nothing to mark
  await page.locator('.check-page input').nth(2).fill('55000');
  await expect(mark).not.toHaveClass(/on/);
});

test('with reduced motion the check shows its end state at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/check');
  await expect(page.getByTestId('check-reported')).toHaveText('+19.6%');
  expect(await page.locator('.fill-card').first().evaluate(el => getComputedStyle(el).transitionDuration)).toBe('0s');
  expect(await page.locator('.check-verdict').evaluate(el => getComputedStyle(el).animationName)).toBe('none');
});
