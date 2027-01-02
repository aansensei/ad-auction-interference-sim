import { test, expect, type Page } from '@playwright/test';
import { noAxe } from './axe';
import plan from '../fixtures/plan.json' with { type: 'json' };
import benchmark from '../fixtures/benchmark.json' with { type: 'json' };
import data from '../../public/data/results.json' with { type: 'json' };
import { percent } from '../../src/lib/format';

const { medium, tight } = data.results;
const usual = percent(medium.naive_user), split = percent(medium.budget_split);

const routes = ['/', '/today', '/play', '/check', '/plan', '/research', '/methodology', '/about', '/authors', '/not-found'];

async function ready(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator('main h1')).toBeVisible();
  if (path === '/play') await expect(page.getByRole('button', { name: 'Ship it', exact: true })).toBeVisible();
}
async function scrollCut(page: Page, progress: number) {
  await page.getByTestId('cut-story').evaluate((e, p) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY + (e.clientHeight - innerHeight) * p), progress);
  await expect(page.locator('.cut-stage h2')).toBeVisible();
  await page.waitForTimeout(800);
}

test('the back to top button shows after one screen and returns to the top', async ({ page }) => {
  await ready(page, '/methodology');
  const button = page.getByRole('button', { name: 'Back to top' });
  await expect(button).toBeHidden();
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
  await button.click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(button).toBeHidden();
});

test('disclaimer opens and closes from the footer with mouse and keyboard', async ({ page }) => {
  for (const path of ['/about', '/play']) {
    await ready(page, path);
    const button = page.getByRole('button', { name: /^Disclaimer/ });
    const advice = page.getByRole('heading', { name: 'Not professional advice', level: 3 });
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(advice).toHaveCount(0);
    await button.click();
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('.disclaimer-items h3')).toHaveCount(9);
    await expect(advice).toBeInViewport();
    await page.waitForTimeout(1300);
    // the page scrolls, the footer itself must not
    expect(await page.locator('.footer').evaluate(e => e.scrollTop)).toBe(0);
    await expect.poll(async () => (await button.boundingBox())!.y).toBeLessThan(160);
    await noAxe(page);
    await button.press('Enter');
    await expect(advice).toHaveCount(0);
  }
});

test('wallet follows pointer, limits, catches moving seam and keyboard', async ({ page }) => {
  await ready(page, '/');
  const slider = page.getByRole('slider', { name: 'Dollars the new version takes from the old version' });
  await expect(slider).toHaveAttribute('aria-valuetext', 'New version 55 dollars, old version 45 dollars');
  const card = page.locator('.wallet-grab');
  const b = (await card.boundingBox())!;
  await page.mouse.move(b.x + b.width * .45, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * .1, b.y + b.height / 2, { steps: 15 });
  await expect(slider).toHaveAttribute('aria-valuetext', 'New version 75 dollars, old version 25 dollars');
  await expect(page.getByTestId('hero-reported')).toHaveText('+200.0%');
  await page.mouse.up();
  await page.mouse.move(b.x + b.width * .25, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * .85, b.y + b.height / 2, { steps: 15 });
  await page.mouse.up();
  await expect(slider).toHaveAttribute('aria-valuetext', 'New version 50 dollars, old version 50 dollars');
  await expect(page.locator('h1')).toHaveText('Two versions.One wallet.');
  await slider.focus();
  await page.keyboard.press('ArrowRight');
  await expect(slider).toHaveAttribute('aria-valuetext', 'New version 51 dollars, old version 49 dollars');
  await expect(page.getByTestId('hero-reported')).toHaveText('+4.1%');
});

test('cut reverses with scroll and restores Home position', async ({ page }) => {
  await ready(page, '/');
  // Bring the loading marker into view before testing the pinned stage.
  await page.getByTestId('cut-story').evaluate(e => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY));
  for (const [p, value] of [[0, usual], [.37, usual], [.6, split], [1, split], [.6, split], [.37, usual], [0, usual]] as const) {
    await scrollCut(page, p);
    await expect(page.getByTestId('cut-reported')).toHaveText(value);
  }
  const door = page.getByRole('link', { name: /Would you ship it\? Play six tests/ });
  await door.scrollIntoViewIfNeeded();
  const oldY = await page.evaluate(() => window.scrollY);
  await door.click();
  await expect(page).toHaveURL(/\/play$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect.poll(() => page.evaluate(y => Math.abs(window.scrollY - y), oldY)).toBeLessThan(80);
});

test('plays all rounds by keyboard, with no answer on front, and copies score', async ({ page, context }) => {
  await ready(page, '/play');
  const ship = page.getByRole('button', { name: 'Ship it', exact: true });
  for (let i = 0; i < 12 && !(await ship.evaluate(e => e === document.activeElement)); i++) await page.keyboard.press('Tab');
  await expect(ship).toBeFocused();
  for (let i = 0; i < 6; i++) {
    await expect(page.locator('h1')).toHaveText(`Test ${i+1} of 6`);
    await expect(page.getByText('The real effect', { exact: true })).toHaveCount(0);
    await expect(ship).toBeFocused();
    if (i >= 4) await page.keyboard.press('Tab');
    await page.keyboard.press('Space');
    const next = page.getByRole('button', { name: i === 5 ? 'See your score' : 'Next test' });
    await expect(next).toBeFocused();
    await expect(page.getByText('The real effect', { exact: true })).toBeVisible();
    await page.keyboard.press('Space');
  }
  await expect(page.locator('h1')).toHaveText('Your score');
  await expect(page.locator('.score-number')).toHaveText('4 of 6');
  await expect(page.getByText(/Someone who believed every test would get 4 of 6/)).toBeVisible();
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Copy score' }).click();
  await expect(page.getByRole('status')).toHaveText('Score copied.');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Same Wallet: 4 of 6 right calls. ' + page.url());
});

test('check updates, formats pasted currency and rejects invalid inputs', async ({ page }) => {
  await ready(page, '/check');
  await expect(page.getByTestId('check-reported')).toHaveText('+19.6%');
  await expect(page.getByTestId('check-total')).toHaveText('+1.0%');
  const field = page.getByRole('group', { name: 'During' }).getByRole('textbox', { name: 'New version' });
  await field.fill('$60000');
  await expect(field).toHaveValue('$60,000');
  await expect(page.getByTestId('check-reported')).toHaveText('+30.4%');
  await expect(page.getByText(/These are example numbers/)).toHaveCount(0);
  await field.fill('zero');
  await expect(page.getByRole('heading', { name: 'Enter four amounts above zero.' })).toBeVisible();
  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(field).toHaveValue('');
  await expect(page.getByText(/A warning sign, not proof/)).toBeVisible();
  await expect(page).toHaveURL(/\/check$/);
});

test('plan missing, fixture data and shared query', async ({ page }) => {
  await page.route('**/data/plan.json', route => route.fulfill({ status: 404 }));
  await ready(page, '/plan');
  await expect(page.getByText(/The picker shows averages over 50 simulated markets/)).toBeVisible();
  await expect(page.locator('.design-panel')).toHaveCount(4);
  await expect(page.locator('.length')).toHaveCount(0);
  await page.unroute('**/data/plan.json');
  await page.route('**/data/plan.json', route => route.fulfill({ json: plan }));
  await ready(page, '/plan?budget=medium&leak=medium&days=14');
  const rows = page.locator('.length-row');
  await expect(rows.filter({ hasText: 'Usual A/B' })).toContainText('1 of 2 wrong');
  await expect(rows.filter({ hasText: 'Usual A/B' }).locator('.turned')).toHaveCount(1);
  await expect(rows.filter({ hasText: 'Category split' })).toContainText('Not run yet.');
  await page.getByRole('group', { name: 'Days you can run' }).getByRole('button', { name: '7 days' }).click();
  await expect(page).toHaveURL(/budget=medium&leak=medium&days=7/);
  await expect(page.getByText('Not run yet.')).toHaveCount(4);
});
test('one budget choice moves both parts of the Plan page', async ({ page }) => {
  await ready(page, '/plan');
  const answer = page.locator('.length-answer');
  await expect(answer).toHaveText('At medium budgets, no. After 14 days the usual test is wrong in 10 of 10 markets.');
  await page.locator('.length').getByRole('button', { name: '28 days' }).click();
  await expect(answer).toContainText('After 28 days');
  await page.locator('.picker').getByRole('button', { name: 'Loose' }).click();
  await expect(answer).toHaveText('At loose budgets there is nothing to fix. The usual test makes 0 wrong calls of 10.');
  await expect(page.locator('.length').getByRole('button', { name: 'Loose' })).toHaveAttribute('aria-pressed', 'true');
});

test('benchmark file and malformed data', async ({ page }) => {
  await page.route('**/data/benchmark.json', route => route.fulfill({ json: benchmark }));
  await ready(page, '/research');
  await expect(page.getByText('Test estimator')).toBeVisible();
  await page.route('**/data/results.json', route => route.fulfill({ json: { version: 2 } }));
  await ready(page, '/');
  await expect(page.getByText(/results file is not valid/).first()).toBeVisible();
});

for (const width of [320, 375, 768, 1280, 1920]) {
  test(`direct routes and no sideways scroll at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const path of routes) {
      await ready(page, path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  });
}

for (const path of routes) {
  test(`axe on ${path}`, async ({ page }) => {
    await ready(page, path);
    await noAxe(page);
    if (path === '/') {
      await scrollCut(page, .6);
      await noAxe(page);
      await page.locator('.home-findings').scrollIntoViewIfNeeded();
      await expect(page.locator('.wall-card')).toHaveCount(50);
      await noAxe(page);
    }
    if (path === '/play') {
      await page.getByRole('button', { name: 'Ship it', exact: true }).click();
      await page.waitForTimeout(850);
      await noAxe(page);
    }
    if (path === '/plan') {
      await page.locator('.length-rows').scrollIntoViewIfNeeded();
      await expect(page.locator('.length-rows')).toHaveClass(/on/);
      await page.waitForTimeout(1200);
      await noAxe(page);
    }
  });
}

test('reduced motion shows still cut and immediate result', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await ready(page, '/');
  await expect(page.getByRole('slider', { name: 'Dollars the new version takes from the old version' })).toHaveAttribute('aria-valuetext', 'New version 55 dollars, old version 45 dollars');
  await page.getByTestId('cut-story').evaluate(e => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY));
  await expect(page.locator('.cut-static .cut-stage')).toHaveCount(2);
  await ready(page, '/play');
  await page.getByRole('button', { name: 'Ship it', exact: true }).click();
  await expect(page.getByText('The real effect', { exact: true })).toBeVisible();
});


test('touch swipes scroll vertically and move the seam horizontally', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 375, height: 800 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const client = await context.newCDPSession(page);
  await ready(page, '/');
  const slider = page.getByRole('slider', { name: 'Dollars the new version takes from the old version' });
  await expect(slider).toHaveAttribute('aria-valuetext', 'New version 55 dollars, old version 45 dollars');
  const box = (await page.locator('.wallet-grab').boundingBox())!;
  async function swipe(dx: number, dy: number) {
    const x = box.x + box.width * .5, y = box.y + box.height * .5 - await page.evaluate(() => scrollY);
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 12; i++) {
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx*i/12, y: y + dy*i/12 }] });
      await page.waitForTimeout(18);
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  await swipe(-box.width * .12, 0);
  await expect(slider).toHaveAttribute('aria-valuetext', 'New version 67 dollars, old version 33 dollars');
  await swipe(0, -140);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(80);
  await expect(slider).toHaveAttribute('aria-valuetext', 'New version 67 dollars, old version 33 dollars');
  await context.close();
});

test('navigation focuses the new heading without focusing on direct load', async ({ page }) => {
  await ready(page, '/check');
  await expect(page.locator('h1')).not.toBeFocused();
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Play' }).click();
  const heading = page.getByRole('heading', { name: 'Test 1 of 6' });
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
});

test('typing a new address after scrolling opens the page at the top', async ({ page }) => {
  await ready(page, '/');
  await page.evaluate(() => window.scrollTo(0, 3000));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(2000);
  await ready(page, '/check');
  await expect(page.locator('h1')).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test('phone menu opens and closes, the footer leads to the authors', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await ready(page, '/');
  await page.getByRole('button', { name: 'Open menu' }).click();
  // half faded text fails the contrast check, so wait for the fade to end
  await page.getByRole('dialog').evaluate(el => Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished)));
  await noAxe(page);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.getByRole('button', { name: 'Open menu' }).click();
  await expect(page.getByRole('dialog').getByRole('link', { name: 'Authors' })).toHaveCount(0);
  await page.getByRole('dialog').getByRole('link', { name: 'About' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.getByRole('link', { name: 'Meet the authors' }).click();
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { level: 1 })).toHaveText(/Two authors/);
  await expect(main.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(main.getByRole('link', { name: /An Nguyen.*aansensei/ })).toHaveAttribute('href', 'https://github.com/aansensei');
  await expect(main.getByRole('link', { name: /Toan Nguyen.*kitgcoat118/ })).toHaveAttribute('href', 'https://github.com/kitgcoat118');
});

test('author cards turn over and keep hidden links out of reach', async ({ page }) => {
  await ready(page, '/about');
  const cards = page.locator('.author-card');
  await expect(cards).toHaveCount(2);
  const turn = page.getByRole('button', { name: 'Turn over the card of An Nguyen' });
  await turn.scrollIntoViewIfNeeded();
  await expect(page.locator('.author-cards')).toHaveClass(/ on/);
  const github = cards.first().locator('a').last();
  const canFocus = () => github.evaluate((a: HTMLElement) => { a.focus({ preventScroll: true }); return document.activeElement === a; });
  expect(await canFocus()).toBe(false);
  await turn.click();
  expect(await canFocus()).toBe(true);
  await expect(github).toHaveAttribute('href', 'https://github.com/aansensei');
  await expect(github).toHaveAttribute('target', '_blank');
  await page.waitForTimeout(1100);
  await noAxe(page);
});

test('budget picker changes both reported effects and the verdict', async ({ page }) => {
  await ready(page, '/plan');
  const picker = page.locator('.picker');
  await expect(picker).toContainText(usual);
  await expect(picker).toContainText('Would ship a loss');
  await picker.getByRole('button', { name: 'Tight' }).click();
  await expect(picker).toContainText(percent(tight.naive_user));
  await expect(picker).toContainText('Would ship no gain');
  await picker.getByRole('button', { name: 'Loose' }).click();
  await expect(picker.getByText('Right call')).toHaveCount(2);
});

test('every icon in the page head and manifest exists', async ({ page, request }) => {
  await page.goto('/');
  const links = await page.locator('link[rel="icon"], link[rel="apple-touch-icon"], link[rel="manifest"]').evaluateAll(all => all.map(el => el.getAttribute('href')!));
  expect(links).toHaveLength(4);
  const manifest = await (await request.get('/site.webmanifest')).json();
  for (const path of [...links.filter(path => path !== '/site.webmanifest'), ...manifest.icons.map((icon: { src: string }) => icon.src)]) {
    const reply = await request.get(path);
    // missing files fall back to index.html, so check the type too
    expect(reply.headers()['content-type'], path).toMatch(/^image\//);
  }
});

test('dragging across a page never highlights pictures or controls', async ({ page }) => {
  for (const path of routes) {
    await ready(page, path);
    const wrong = await page.evaluate(() => {
      const art = 'header, nav, button, .button, summary, label, svg, img, canvas, figure, [role="img"], [aria-hidden="true"], .wallet-card';
      const reading = 'main h1, main .lead, pre, input, .equation-plain';
      const mode = (e: Element) => getComputedStyle(e).userSelect;
      const name = (e: Element) => e.tagName + ' ' + (e.textContent ?? '').trim().slice(0, 30);
      return [
        ...[...document.querySelectorAll(art)].filter(e => mode(e) !== 'none').map(e => 'can be highlighted: ' + name(e)),
        ...[...document.querySelectorAll(reading)].filter(e => !e.closest('main a, .play-page') && mode(e) === 'none').map(e => 'cannot be copied: ' + name(e)),
      ];
    });
    expect(wrong, path).toEqual([]);
  }
});
