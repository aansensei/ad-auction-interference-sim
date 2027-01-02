import { expect, test } from '@playwright/test';
import data from '../../public/data/results.json' with { type: 'json' };
import { percent } from '../../src/lib/format';
import { noAxe } from './axe';

const stops = ['loose', 'medium', 'tight'] as const;
const marks = ['truth', 'naive_user', 'switchback_4h', 'budget_split'] as const;
const designs = ['naive_user', 'switchback_4h', 'budget_split'] as const;

for (const width of [1440, 390]) test(`the budget slider follows the keyboard at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 852 : 900 });
  await page.goto('/');
  const panel = page.locator('.budget-slider');
  const slider = panel.getByRole('slider', { name: 'Budget level' });
  await panel.scrollIntoViewIfNeeded();
  await slider.focus();
  await slider.press('Home');
  for (const [i, budget] of stops.entries()) {
    if (i) await slider.press('ArrowRight');
    const row = data.results[budget];
    await expect(slider).toHaveValue(String(i));
    await expect(slider).toHaveAttribute('aria-valuetext', new RegExp(`^${budget} budgets$`, 'i'));
    for (const mark of marks) await expect(panel.getByTestId(`slider-${mark}`)).toHaveText(percent(row[mark], 2));
    for (const design of designs) await expect(panel.getByTestId(`slider-wrong-${design}`)).toHaveText(`${row.wrong_calls[design]} of ${data.seeds}`);
    if (budget === 'medium') {
      await expect(panel.getByTestId('slider-answer')).toHaveText('The usual A/B test says ship it. Revenue would fall.');
      const chart = await panel.locator('.budget-slider-chart').evaluate(el => {
        const lane = el.querySelector('.budget-slider-lane')!.getBoundingClientRect();
        const zero = parseFloat(getComputedStyle(el).getPropertyValue('--zero')) * lane.width / 100 + lane.left;
        const center = (name: string) => { const box = el.querySelector(`.budget-slider-mark.${name}`)!.getBoundingClientRect(); return box.x + box.width / 2; };
        const stem = el.querySelector('.budget-slider-stem.truth')!.getBoundingClientRect();
        const ticks = [...el.querySelectorAll('.budget-slider-tick-line span')].map(t => t.getBoundingClientRect());
        return { zero, truth: center('truth'), naive: center('naive_user'), stem: [stem.left, stem.right], ticksFit: ticks[0].right <= ticks[1].left && ticks[1].right <= ticks[2].left };
      });
      expect(chart.truth).toBeLessThan(chart.zero);
      expect(chart.naive).toBeGreaterThan(chart.zero);
      expect(chart.stem[0]).toBeCloseTo(chart.truth, 0);
      expect(chart.stem[1]).toBeCloseTo(chart.zero, 0);
      expect(chart.ticksFit).toBe(true);
      await expect(panel.locator('.budget-slider-tick-line span').first()).toBeVisible();
      await expect(panel.locator('.budget-slider-tick-line span').last()).toBeVisible();
      await expect(panel.locator('.budget-slider-wallets i.wrong')).toHaveCount(row.wrong_calls.naive_user + row.wrong_calls.switchback_4h + row.wrong_calls.budget_split);
    }
    if (budget === 'loose') await expect(panel.getByTestId('slider-answer')).toContainText('Revenue really would rise.');
    await slider.blur();
    await panel.evaluate(el => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - document.querySelector('header')!.getBoundingClientRect().height - 4));
    await page.screenshot({ path: `../handoff/slider-shots/${budget}-${width}.png`, animations: 'disabled' });
    await slider.focus();
  }
  await slider.press('ArrowRight');
  await expect(slider).toHaveValue('2');
  await slider.press('ArrowLeft');
  await expect(slider).toHaveValue('1');
  await noAxe(page);
});

test('the slider fits narrow phones and reduced motion shows the measured point immediately', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const width of [320, 344, 375, 393, 430, 670]) {
    await page.setViewportSize({ width, height: 852 });
    await page.goto('/');
    const panel = page.locator('.budget-slider');
    const slider = panel.getByRole('slider');
    await slider.press('End');
    await expect(panel.getByTestId('slider-truth')).toHaveText(percent(data.results.tight.truth, 2));
    const size = await panel.evaluate(el => ({
      overflow: document.documentElement.scrollWidth - innerWidth,
      clipped: [...el.querySelectorAll('.budget-slider-label, .budget-slider-value, .budget-slider-count')].filter(e => e.scrollWidth > e.clientWidth + 1).length,
      target: el.querySelector('input')!.getBoundingClientRect().height,
      height: el.getBoundingClientRect().height,
    }));
    expect([width, size.overflow, size.clipped]).toEqual([width, 0, 0]);
    expect(size.target).toBeGreaterThanOrEqual(44);
    if (width === 393) expect(size.height).toBeLessThan(852);
  }
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto('/');
  await page.addStyleTag({ content: 'html {font-size: 200% !important}' });
  const panel = page.locator('.budget-slider');
  await panel.getByRole('slider').press('ArrowRight');
  await expect(panel.getByTestId('slider-truth')).toHaveText(percent(data.results.medium.truth, 2));
  expect(await panel.evaluate(el => [...el.querySelectorAll('.budget-slider-label, .budget-slider-value, .budget-slider-count')].filter(e => e.scrollWidth > e.clientWidth + 1).length)).toBe(0);
});
