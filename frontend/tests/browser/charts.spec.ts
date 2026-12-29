import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { noAxe } from './axe';
import plan from '../fixtures/plan.json' with { type: 'json' };

// the map loads only when the reader comes near, so scroll to the space it keeps first
async function showMap(page: Page) {
  await page.locator('.call-map-space, .call-map').first().scrollIntoViewIfNeeded();
  await page.locator('.call-map').scrollIntoViewIfNeeded();
}

// the chart loads when the reader gets near its part
async function showChart(page: Page) {
  await page.locator('.balance-space, .balance-chart').first().scrollIntoViewIfNeeded();
  const chart = page.locator('.balance-chart');
  await expect(chart).toBeVisible();
  return chart;
}

test('call map switches designs, keeps URL state, opens trays and table, and passes axe', async ({ page }) => {
  await page.goto('/plan');
  const map = page.locator('.call-map');
  await showMap(page);
  await expect(map.locator('.cm-slot')).toHaveCount(600);
  await expect(map.locator('.call-map-answer')).toHaveText(
    'In 600 simulated tests, Usual A/B shipped 86 updates that did not help and missed 4 that did.',
  );
  await expect(map.locator('.call-map-reason')).toHaveText('66 of the 86 bad launches came where wallets follow past spend.');
  await expect(map.locator('.cm-tray').first()).toContainText('21 bad launches');
  await expect(map.locator('.cm-slot.is-bad')).toHaveCount(86);
  await expect(map.locator('.cm-slot.is-missed')).toHaveCount(4);
  await expect(map.locator('.call-map-totals')).toContainText('86bad launches');
  await noAxe(page);

  await map.getByRole('button', { name: /Past spend, Tight \(0\.4\)/ }).click();
  const detail = map.locator('.cm-detail');
  await expect(detail).toBeVisible();
  await expect(detail).toContainText('21 bad launches, 0 good ones missed, 29 right');
  const chips = detail.locator('.cm-detail-card .sr-only');
  await expect(chips).toHaveCount(50);
  expect((await chips.allTextContents()).slice(0, 10)).toEqual([
    ' Bad launch',
    ' Bad launch',
    ' Bad launch',
    ' Right call',
    ' Bad launch',
    ' Right call',
    ' Bad launch',
    ' Right call',
    ' Bad launch',
    ' Bad launch',
  ]);
  await noAxe(page);

  await page.keyboard.press('Escape');
  await expect(detail).toHaveCount(0);
  await expect(map.locator('.cm-tray').first()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(detail).toBeVisible();

  await map.getByRole('button', { name: 'Category split' }).click();
  await expect(map.locator('.call-map-answer')).toHaveText(
    'In 600 simulated tests, Category split shipped 0 updates that did not help and missed 384 that did.',
  );
  await expect(map.locator('.cm-slot.is-missed')).toHaveCount(384);
  await expect(page).toHaveURL(/map=cluster/);

  await page.reload();
  await expect(page.locator('.call-map')).toContainText('missed 384 that did');

  await map.getByRole('button', { name: 'Show the numbers' }).click();
  await expect(map.locator('.cm-table tbody tr')).toHaveCount(12);
  await map.locator('.cm-table').scrollIntoViewIfNeeded();
  // only the map, the see-through header loses contrast while it sits over a black panel
  // a card halfway through its fade has less contrast than the finished one
  await map.evaluate(el => Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished.catch(() => {}))));
  const { violations } = await new AxeBuilder({ page }).include('.call-map').analyze();
  expect(violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) }))).toEqual([]);
});

test('call map preserves plan.json query parameters', async ({ page }) => {
  await page.route('**/data/plan.json', route => route.fulfill({ json: plan }));
  await page.goto('/plan?budget=medium&leak=medium&days=14');
  await showMap(page);
  await page.locator('.call-map').getByRole('button', { name: 'Split budget' }).click();
  await expect(page).toHaveURL(/budget=medium/);
  await expect(page).toHaveURL(/days=14/);
  await expect(page).toHaveURL(/map=budget_split/);
});

test('split balance covers all six stops across all three budgets and hides unmeasured parts', async ({ page }) => {
  await page.goto('/research');
  const chart = await showChart(page);
  await expect(chart.locator('.balance-answer')).toContainText('3.6 points');
  const low = chart.locator('.balance-pan').nth(0);
  const high = chart.locator('.balance-pan').nth(1);
  await expect(low.locator('strong')).toHaveText('−18.5 pts');
  await expect(low.locator('.slab-big')).toHaveCount(18);
  await expect(high.locator('strong')).toHaveText('+21.8 pts');
  await expect(high.locator('.slab-rest')).toHaveCount(22);
  await expect(chart.locator('.balance-together')).toHaveText('Together, the test says 3.4 points too much.');
  await noAxe(page);

  for (const [label, expected] of [
    ['10 wallets split', 'grows from 3.6 to 12.8'],
    ['50 wallets split', 'grows from 3.6 to 9.7'],
    ['100 wallets split', 'grows from 3.6 to 4.3'],
  ] as const) {
    await chart.getByRole('button', { name: new RegExp(`${label}$`) }).click();
    await expect(chart.locator('.balance-answer')).toContainText(expected);
    await expect(chart.locator('.balance-key')).toContainText('parts not measured');
    await expect(chart.locator('.slab-big, .slab-rest')).toHaveCount(0);
    await expect(low.locator('strong')).toHaveCount(0);
  }
  await noAxe(page);

  await chart.getByRole('button', { name: /25 wallets split$/ }).click();
  await expect(chart.locator('.balance-answer')).toBeVisible();
  await expect(chart.locator('.balance-answer')).toContainText('grows from 3.6 to 13.1');
  await expect(chart.locator('.balance-key')).not.toContainText('not measured');
  await expect(chart.locator('.balance-stack .slab-big')).toHaveCount(0);
  await expect(high.locator('.slab-rest')).toHaveCount(13);
  await expect(high.locator('strong')).toHaveText('+13.3 pts');

  await chart.getByRole('button', { name: /200 wallets split$/ }).click();
  await expect(chart.locator('.balance-answer')).toContainText('shrinks from 3.6 to 0.5');

  await chart.getByRole('button', { name: /, 0 wallets split$/ }).press('ArrowRight');
  await expect(chart.getByRole('button', { name: /, 10 wallets split$/ })).toBeFocused();
  await expect(chart.locator('.balance-answer')).toContainText('grows from 3.6 to 12.8');
  await chart.getByRole('button', { name: /200 wallets split$/ }).click();

  await chart.getByRole('button', { name: 'Tight', exact: true }).click();
  await expect(chart.locator('.balance-answer')).toContainText('shrinks from 15.7 to 0.2');
  await chart.getByRole('button', { name: 'Loose', exact: true }).click();
  await expect(chart.locator('.balance-answer')).toContainText('shrinks from 3.7 to 1.0');
  await chart.getByRole('button', { name: /50 wallets split$/ }).click();
  await expect(chart.locator('.balance-answer')).toContainText('shrinks from 3.7 to 1.4');

  await chart.getByRole('button', { name: 'Show the numbers' }).click();
  await expect(chart.locator('.balance-table tbody tr')).toHaveCount(18);
  await noAxe(page);
});

test('missing and broken early.json degrade cleanly', async ({ page }) => {
  await page.route('**/data/early.json', route => route.fulfill({ status: 404 }));
  await page.goto('/plan');
  await expect(page.getByText('Not run yet.')).toBeVisible();
  await expect(page.locator('.design-panel')).toHaveCount(4);

  await page.unroute('**/data/early.json');
  await page.route('**/data/early.json', route => route.fulfill({ json: { version: 2 } }));
  await page.goto('/research');
  await expect(page.getByText(/results file is not valid/)).toBeVisible();
  await expect(page.locator('.worlds')).toBeVisible();
});

test('reduced motion shows the final state at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/plan');
  const map = page.locator('.call-map');
  await showMap(page);
  const cardDuration = await map.locator('.cm-card').first().evaluate(el => getComputedStyle(el).transitionDuration);
  expect(cardDuration).toBe('0s');

  await page.goto('/research');
  const chart = await showChart(page);
  const stemDuration = await chart.locator('.balance-stem').first().evaluate(el => getComputedStyle(el).transitionDuration);
  expect(stemDuration).toBe('0s');
  const slabDuration = await chart.locator('.balance-stack .slab').first().evaluate(el => getComputedStyle(el).transitionDuration);
  expect(slabDuration).toMatch(/^0s(, 0s)*$/);
  await chart.getByRole('button', { name: /25 wallets split$/ }).click();
  const beamTransform = await chart.locator('.balance-beam').evaluate(el => el.getAttribute('style') ?? '');
  expect(beamTransform).toContain('rotate(8.528deg)');
});

for (const width of [320, 375, 768, 1280, 1920]) {
  test(`no sideways scroll on Plan and Research charts at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ['/plan', '/research']) {
      await page.goto(path);
      if (path === '/plan') await showMap(page);
      const target = path === '/plan' ? page.locator('.call-map') : await showChart(page);
      await target.scrollIntoViewIfNeeded();
      await expect(target).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  });
}
