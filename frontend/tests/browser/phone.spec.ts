import { test, expect, type Page, type Locator } from '@playwright/test';
import { noAxe } from './axe';
import benchmark from '../fixtures/benchmark.json' with { type: 'json' };
import data from '../../public/data/results.json' with { type: 'json' };
import { percent } from '../../src/lib/format';

const routes = ['/', '/today', '/play', '/check', '/plan', '/research', '/methodology', '/about', '/authors', '/not-found'];
const upright = [[360, 640], [344, 882], [393, 852], [440, 956], [466, 678], [669, 951], [720, 800], [884, 690]];
const sizes = [...upright, ...upright.map(([w,h]) => [h,w])];
test.use({ isMobile: true, hasTouch: true });

async function ready(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator('main h1')).toBeVisible();
  if (path === '/play') await expect(page.getByRole('button', { name: 'Ship it', exact: true })).toBeVisible();
  if (path === '/') await expect(page.getByRole('slider', { name: 'Dollars the new version takes from the old version' })).toHaveAttribute('aria-valuetext', 'New version 55 dollars, old version 45 dollars');
}

async function layout(page: Page, largeText = false) {
  const problems = await page.evaluate(largeText => {
    const issues: string[] = [];
    if (document.documentElement.scrollWidth > innerWidth + 1) issues.push('Horizontal overflow');
    for (const el of document.querySelectorAll<HTMLElement>('button, a[href], input, select')) {
      if (el.closest('[aria-hidden="true"], .sr-only') || el.classList.contains('skip-link')) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (r.width < 43.5 || r.height < 43.5) issues.push('Small target: ' + (el.textContent?.trim() || el.getAttribute('aria-label') || el.tagName) + ' ' + r.width.toFixed(1) + 'x' + r.height.toFixed(1));
    }
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const el = node.parentElement!;
      if (!node.textContent?.trim() || el.closest('script, style, .sr-only, [aria-hidden="true"], .skip-link, pre')) continue;
      // a closed panel hides its text on purpose
      if (el.closest('.katex-mathml') || (largeText && el.closest('.equation-box'))) continue;
      if (!el.checkVisibility({ visibilityProperty: true })) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const r of Array.from(range.getClientRects())) {
        if (!r.width || !r.height) continue;
        if (r.left < -1 || r.right > innerWidth + 1) issues.push('Text outside viewport: ' + node.textContent.trim());
        for (let parent: HTMLElement | null = el; parent; parent = parent.parentElement) {
          const style = getComputedStyle(parent);
          if (style.overflowX !== 'hidden' && style.overflowY !== 'hidden' && style.overflowX !== 'clip' && style.overflowY !== 'clip') continue;
          const box = parent.getBoundingClientRect();
          if (r.left < box.left - 2 || r.right > box.right + 2 || r.top < box.top - 2 || r.bottom > box.bottom + 2) issues.push('Clipped text: ' + node.textContent.trim());
        }
      }
    }
    return [...new Set(issues)];
  }, largeText);
  expect(problems).toEqual([]);
}

async function openDisclaimer(page: Page) {
  await page.getByRole('button', { name: /^Disclaimer/ }).tap();
  await expect(page.getByText('Limit of liability', { exact: true })).toBeVisible();
  await layout(page);
}

for (const [width, height] of sizes) {
  test(`phone layouts ${width}x${height}, every page`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.route('**/data/benchmark.json', route => route.fulfill({ json: benchmark }));
    for (const path of routes) {
      await ready(page, path);
      if (path === '/plan') await expect(page.locator('.length-count').first()).toHaveText('10 of 10 wrong');
      if (path === '/research') await expect(page.getByText('Test estimator')).toBeVisible();
      await layout(page);
      if (path === '/about') await openDisclaimer(page);
    }
  });
}

async function fullyVisible(locator: Locator, page: Page) {
  await expect(locator).toBeVisible();
  const box = (await locator.boundingBox())!;
  const { width, height } = page.viewportSize()!;
  expect(box.x).toBeGreaterThanOrEqual(-1);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
  expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
}

for (const [width,height] of [[852,393],[678,466],[640,360],[882,344],[956,440]]) {
  test(`all six rounds fit in short landscape ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width,height });
    await ready(page, '/play');
    for (let i = 1; i <= 6; i++) {
      await expect(page.locator('h1')).toHaveText(`Test ${i} of 6`);
      const ship = page.getByRole('button', { name: 'Ship it', exact: true });
      await fullyVisible(ship, page);
      await fullyVisible(page.getByRole('button', { name: "Don't ship" }), page);
      await fullyVisible(page.locator('.deck'), page);
      await ship.tap();
      await page.waitForTimeout(750);
      const next = page.getByRole('button', { name: i === 6 ? 'See your score' : 'Next test' });
      await fullyVisible(next, page);
      await fullyVisible(page.locator('.play-say'), page);
      await next.tap();
    }
    await expect(page.getByRole('heading', { name: 'Your score' })).toBeVisible();
  });
}

test('fold and rotate preserve Check values and Play round and score', async ({ page }) => {
  await page.setViewportSize({ width:466, height:678 });
  await ready(page, '/check');
  const input = page.getByRole('group', { name: 'During' }).getByRole('textbox', { name: 'New version' });
  await input.fill('60000');
  for (const [width,height] of [[669,951],[951,669],[466,678]]) {
    await page.setViewportSize({ width,height });
    await expect(input).toHaveValue('60,000');
    await expect(page.getByTestId('check-reported')).toHaveText('+30.4%');
  }
  await ready(page, '/play');
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: 'Ship it', exact: true }).tap();
    await page.getByRole('button', { name: 'Next test' }).tap();
  }
  await expect(page.locator('h1')).toHaveText('Test 3 of 6');
  for (const [width,height] of [[669,951],[951,669],[466,678]]) {
    await page.setViewportSize({ width,height });
    await expect(page.locator('h1')).toHaveText('Test 3 of 6');
  }
  for (let i = 3; i <= 6; i++) {
    await page.getByRole('button', { name: 'Ship it', exact: true }).tap();
    await page.getByRole('button', { name: i === 6 ? 'See your score' : 'Next test' }).tap();
  }
  await expect(page.locator('.score-number')).toHaveText('2 of 6');
});

test('Check typing: Next, Done, decimal keyboard and sign', async ({ page }) => {
  await page.setViewportSize({ width:852,height:393 });
  await ready(page, '/check');
  const fields = page.locator('form input');
  for (let i = 0; i < 5; i++) {
    await expect(fields.nth(i)).toHaveAttribute('inputmode', 'decimal');
    await expect(fields.nth(i)).toHaveAttribute('enterkeyhint', i === 4 ? 'done' : 'next');
  }
  await fields.nth(0).focus();
  await fullyVisible(page.getByTestId('check-reported'), page);
  await fullyVisible(page.getByTestId('check-total'), page);
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('Enter');
    await expect(fields.nth(i+1)).toBeFocused();
  }
  await fields.nth(4).fill('5');
  await page.getByRole('button', {name: 'Make growth negative'}).tap();
  await expect(fields.nth(4)).toHaveValue('-5');
  await page.getByRole('button', {name: 'Make growth positive'}).tap();
  await expect(fields.nth(4)).toHaveValue('5');
  await fields.nth(4).focus();
  await page.keyboard.press('Enter');
  await expect(fields.nth(4)).not.toBeFocused();
});

for (const [width,height] of [[393,852],[852,393]]) {
  test(`axe phone ${width}x${height}, all routes and Play back`, async ({ page }) => {
    await page.setViewportSize({ width,height });
    for (const path of routes) {
      await ready(page, path);
      await noAxe(page);
      if (path==='/play') {
        await page.getByRole('button',{name:'Ship it',exact:true}).tap();
        await page.waitForTimeout(800);
        await noAxe(page);
      }
    }
  });
}

test('short landscape cut uses both still states', async ({ page }) => {
  await page.setViewportSize({width:852,height:393});
  await ready(page,'/');
  await page.getByTestId('cut-story').scrollIntoViewIfNeeded();
  await expect(page.locator('.cut-static .cut-stage')).toHaveCount(2);
  await expect(page.getByTestId('cut-reported').first()).toHaveText(percent(data.results.medium.naive_user));
  await expect(page.getByTestId('cut-reported').last()).toHaveText(percent(data.results.medium.budget_split));
});

test('About metro map reads both routes in order at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 852 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await ready(page, '/about');
  await expect(page.getByRole('heading', { name: 'How it is built' })).toBeVisible();
  for (const [name, titles] of [
    ['The numbers on this site', ['A made up market', 'Simulator', 'Analytics', 'This website']],
    ['The experiment service', ['Send a setup', 'Job queue', 'Worker', 'Simulator', 'Results']],
  ] as const) {
    const lane = page.getByRole('list', { name, exact: true });
    await expect(lane).toHaveJSProperty('tagName', 'OL');
    await expect(lane.getByRole('listitem')).toHaveCount(titles.length);
    await expect(lane.locator('li b')).toHaveText([...titles]);
    const positions = await lane.locator('.build-map-stop').evaluateAll(items => items.map(item => item.getBoundingClientRect().top));
    expect(positions.every((top, i) => i === 0 || top > positions[i - 1])).toBe(true);
    const button = page.getByRole('button', { name, exact: true });
    const keySize = () => button.locator('.build-map-key').evaluate(el => {
      const style = getComputedStyle(el, '::before');
      return [parseFloat(style.width), parseFloat(style.height)];
    });
    const resting = await keySize();
    await button.tap();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(button).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    const pressed = await keySize();
    expect(pressed[0]).toBeGreaterThan(resting[0]);
    expect(pressed[1]).toBeGreaterThan(resting[1]);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

for (const [width,height] of [[393,852],[852,393]]) {
  test(`large text reflows at 200 percent ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({width,height});
    await page.emulateMedia({reducedMotion:'reduce'});
    for (const path of routes) {
      await ready(page,path);
      await page.addStyleTag({content:'html {font-size: 200% !important}'});
      await layout(page, true);
      if (path === '/about') await openDisclaimer(page);
      if (path === '/play') {
        await page.getByRole('button', { name: 'Ship it', exact: true }).tap();
        await layout(page);
      }
    }
  });
}

