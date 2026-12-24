import { expect, test } from '@playwright/test';
import { pages } from '../../src/data/pages';

test('every page is served with its own tags before any script runs', async ({ request }) => {
  for (const [path, page] of Object.entries(pages)) {
    const html = await (await request.get(path)).text();
    expect(html, path).toContain(`<title>${page.title}</title>`);
    expect(html, path).toContain(`property="og:image" content="${page.image}"`);
    expect((await request.get(page.image)).headers()['content-type'], path).toBe('image/png');
  }
  expect(await (await request.get('/robots.txt')).text()).toContain('User-agent: *');
});

test('the tab title follows the page and errors stay out of search', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(pages['/'].title);
  await page.locator('header').getByRole('link', { name: 'Check', exact: true }).click();
  await expect(page).toHaveTitle(pages['/check'].title);
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await page.goto('/no/such/page');
  await expect(page).toHaveTitle('Page not found | Same Wallet');
  await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute('content', 'noindex');
});
