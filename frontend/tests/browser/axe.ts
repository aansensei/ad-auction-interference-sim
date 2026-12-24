import { expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

export async function noAxe(page: Page) {
  // text that is still fading in reads as low contrast, so wait for one time animations
  await page.evaluate(() => Promise.allSettled(document.getAnimations()
    .filter(a => a.timeline === document.timeline && a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime)).map(a => a.finished)));
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) }))).toEqual([]);
}
