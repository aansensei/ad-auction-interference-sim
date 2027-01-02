import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import path from 'node:path';
import findings from '../../public/data/findings.json' with { type: 'json' };

async function open(page: Page) {
  await page.goto('/research#findings');
  await expect(page.locator('#finding-split')).toBeVisible();
}

test('findings load near the screen, and the split follows every budget and size', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', r => { if (r.url().includes('findings.json') || /\/assets\/Findings-.*\.js$/.test(r.url())) requests.push(r.url()); });
  await page.goto('/research');
  await expect(page.locator('main h1')).toBeVisible();
  expect(requests).toHaveLength(0);
  const reserved = await page.locator('#findings').evaluate(el => el.getBoundingClientRect().height);
  await page.locator('#findings').evaluate(e => e.scrollIntoView({ block: 'start' }));
  const slider = page.getByRole('slider', { name: 'Budget level' });
  await expect(slider).toBeVisible();
  expect(requests.filter(url => url.includes('findings.json'))).toHaveLength(1);
  expect(requests.filter(url => url.includes('Findings-'))).toHaveLength(1);
  expect(Math.abs(await page.locator('#findings').evaluate(el => el.getBoundingClientRect().height) - reserved)).toBeLessThanOrEqual(8);
  await slider.focus();
  await slider.press('Home');
  for (const [i, b] of findings.split.budget.entries()) {
    await expect(slider).toHaveAttribute('aria-valuetext', b.level.toFixed(1) + ' times past spending');
    await expect(page.getByTestId('split-percent')).toHaveText(b.lostPct.toFixed(2) + '%');
    if (b.level === 1) {
      for (const size of findings.split.sizes) {
        await page.getByRole('button', { name: size.auctions.toLocaleString('en-US'), exact: true }).click();
        await expect(page.getByTestId('split-percent')).toHaveText(size.lostPct.toFixed(2) + '%');
      }
      await page.getByRole('button', { name: findings.split.baseAuctions.toLocaleString('en-US'), exact: true }).click();
      await slider.focus();
    } else {
      await expect(page.locator('.findings-size')).toHaveAttribute('inert', '');
    }
    if (i < findings.split.budget.length - 1) await slider.press('ArrowRight');
  }
});

test('horizon pins and bad idea share match the published break even values', async ({ page }) => {
  await open(page);
  const panel = page.locator('#finding-worth');
  await panel.scrollIntoViewIfNeeded();
  const slider = panel.getByRole('slider', { name: 'Your share of bad ideas' });
  for (const [i, horizon] of findings.money.horizons.entries()) {
      await panel.getByRole('button', { name: horizon + ' days' }).press('Enter');
    for (const design of findings.designs) {
      const threshold = findings.money.breakEven[design.id as keyof typeof findings.money.breakEven][i];
      await expect(panel.locator('.findings-rail-row').filter({ hasText: design.label })).toContainText(threshold + '%');
    }
    await expect(panel.locator('.findings-answer')).toContainText(findings.money.breakEven.naive_user[i] + '%');
  }
  await slider.press('Home');
  await expect(panel.locator('[data-worth="true"]')).toHaveCount(0);
  await slider.press('End');
  await expect(panel.locator('[data-worth="true"]')).toHaveCount(findings.designs.length);
  await expect(slider).toHaveAttribute('aria-valuetext', '100% bad ideas');
  await slider.press('Home');
  const box = (await slider.boundingBox())!;
  await page.mouse.move(box.x + 15, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * .65, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  expect(Number(await slider.inputValue())).toBeGreaterThan(50);
});

test('every market and design has exactly the published marks and calls', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  const panel = page.locator('#finding-stress');
  for (const market of findings.stress) {
    await panel.getByRole('button', { name: market.label, exact: true }).click();
    for (const design of findings.designs) {
      const decision = market.decisions[design.id as keyof typeof market.decisions];
      await panel.getByRole('button', { name: design.label, exact: true }).press('Enter');
      await expect(panel.getByTestId('bad-shipped')).toHaveText(String(decision.badShipped));
      await expect(panel.getByTestId('good-missed')).toHaveText(String(decision.goodMissed));
      await expect(panel.locator('[data-kind="bad"]')).toHaveCount(decision.badShipped);
      await expect(panel.locator('[data-kind="missed"]')).toHaveCount(decision.goodMissed);
      await expect(panel.locator('[data-kind="right"]')).toHaveCount(market.good + market.bad - decision.badShipped - decision.goodMissed);
    }
  }
  const result = await new AxeBuilder({ page }).include('#findings').analyze();
  expect(result.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) }))).toEqual([]);
});

for (const width of [320, 390, 768, 1280, 1920]) {
  test(`findings fit at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 600 ? 852 : 900 });
    await open(page);
    for (const id of ['finding-split', 'finding-worth', 'finding-stress']) {
      const exhibit = page.locator('#' + id);
      await exhibit.scrollIntoViewIfNeeded();
      await expect(exhibit).toHaveAttribute('data-seen', 'true');
      await page.waitForTimeout(1150);
      const dimensions = await exhibit.evaluate(el => {
        const control = [...el.querySelectorAll('button,input')].filter(e => !e.closest('[inert]'));
        return {
          overflow: document.documentElement.scrollWidth - innerWidth,
          controlTooSmall: control.filter(e => {
            const box = e.getBoundingClientRect();
            return box.width < 44 || box.height < 44;
          }).map(e => e.textContent),
          running: el.getAnimations({ subtree: true }).filter(a => a.playState === 'running').length,
        };
      });
      if (process.env.FINDINGS_SHOTS && (width === 390 || width === 1280)) {
        if (id === 'finding-stress') {
          await exhibit.getByRole('button', { name: 'Large advertisers' }).click();
          await expect(exhibit.getByTestId('good-missed')).toHaveText(String(findings.stress[2].decisions.budget_split.goodMissed));
          await exhibit.scrollIntoViewIfNeeded();
          await page.waitForTimeout(1150);
        }
        const chrome = await page.addStyleTag({ content: 'header, .contents-pill, .method-rail, [aria-label="Back to top"] { opacity: 0 !important; visibility: hidden !important; transition: none !important; }' });
        await exhibit.screenshot({ path: path.resolve(process.env.FINDINGS_SHOTS, `${id}-${width}.png`) });
        await chrome.evaluate(e => { e.parentNode?.removeChild(e); });
      }
      expect(dimensions, id).toEqual({ overflow: 0, controlTooSmall: [], running: 0 });
    }
  });
}

test('touch drag changes share without scrolling and rapid market changes settle', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 852 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  try {
    await open(page);
    const slider = page.getByRole('slider', { name: 'Your share of bad ideas' });
    await slider.scrollIntoViewIfNeeded();
    const client = await context.newCDPSession(page);
    const box = (await slider.boundingBox())!;
    const y = box.y + box.height / 2;
    const before = await page.evaluate(() => scrollY);
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width * .3, y }] });
    for (let i = 1; i <= 8; i++) {
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: box.x + box.width * (.3 + .06 * i), y: y + i }] });
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    expect(Number(await slider.inputValue())).toBeGreaterThan(65);
    expect(await page.evaluate(() => scrollY)).toBe(before);
    await page.getByRole('button', { name: '365 days' }).tap();
    await expect(page.locator('#finding-worth .findings-answer')).toContainText('365 days');
    const budget = page.locator('#finding-budget');
    await budget.scrollIntoViewIfNeeded();
    const bb = (await budget.boundingBox())!;
    await page.touchscreen.tap(bb.x + bb.width * .5, bb.y + bb.height / 2);
    await page.getByRole('button', { name: '25,000' }).tap();
    await expect(page.getByTestId('split-percent')).toHaveText(findings.split.sizes[0].lostPct.toFixed(2) + '%');
    const panel = page.locator('#finding-stress');
    await panel.getByRole('button', { name: 'Large advertisers' }).tap();
    await panel.getByRole('button', { name: 'Sharp peaks' }).tap();
    await panel.getByRole('button', { name: 'Large advertisers' }).tap();
    await expect(panel.getByTestId('good-missed')).toHaveText(String(findings.stress[2].decisions.budget_split.goodMissed));
    await panel.getByRole('button', { name: 'Naive A/B' }).tap();
    await expect(panel.getByTestId('bad-shipped')).toHaveText(String(findings.stress[2].decisions.naive_user.badShipped));
    await page.waitForTimeout(1150);
    expect(await panel.evaluate(el => el.getAnimations({ subtree: true }).filter(a => a.playState === 'running').length)).toBe(0);
  } finally { await context.close(); }
});

test('slowed flips can be interrupted and finish on the right face', async ({ page }) => {
  await open(page);
  const panel = page.locator('#finding-stress');
  await panel.scrollIntoViewIfNeeded();
  await expect(panel).toHaveAttribute('data-seen', 'true');
  await page.waitForTimeout(1100);
  await panel.getByRole('button', { name: 'Large advertisers' }).click();
  await panel.evaluate(el => el.getAnimations({ subtree: true }).forEach(a => a.updatePlaybackRate(.2)));
  await page.waitForTimeout(150);
  await panel.getByRole('button', { name: 'Naive A/B' }).click();
  await panel.evaluate(el => el.getAnimations({ subtree: true }).forEach(a => a.updatePlaybackRate(.2)));
  await page.waitForTimeout(150);
  await panel.getByRole('button', { name: 'Sharp peaks' }).click();
  await panel.evaluate(el => el.getAnimations({ subtree: true }).forEach(a => a.updatePlaybackRate(5)));
  await page.waitForTimeout(1200);
  const wrongFaces = await panel.locator('.findings-mark').evaluateAll(marks => marks.filter(mark => {
    const turn = mark.querySelector('.findings-mark-turn')!;
    const transform = getComputedStyle(turn).transform;
    const matrix = transform === 'none' ? new DOMMatrix() : new DOMMatrix(transform);
    const visible = turn.children[matrix.m11 < 0 ? 1 : 0];
    return !visible.classList.contains((mark as HTMLElement).dataset.kind!);
  }).length);
  expect(wrongFaces).toBe(0);
  await expect(panel.getByTestId('bad-shipped')).toHaveText(String(findings.stress[1].decisions.naive_user.badShipped));
});
