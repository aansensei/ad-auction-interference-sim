import { expect, test } from '@playwright/test';
import { noAxe } from './axe';

test('an unknown address prints a 404 receipt', async ({ page }) => {
  await page.goto('/no/such/page');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found.');
  await expect(page.locator('.error-receipt')).toContainText('/no/such/page');
  await page.locator('#main').getByRole('link', { name: 'Go home' }).click();
  await expect(page).toHaveURL('/');
});

test('index.html opens the home page', async ({ page }) => {
  await page.goto('/index.html');
  await expect(page).toHaveURL('/');
  await expect(page.getByText('Page not found.')).toHaveCount(0);
});

test('a page whose files fail keeps the menu and offers a retry', async ({ page }) => {
  await page.goto('/');
  await page.route('**/assets/Plan-*.js', route => route.abort());
  await page.locator('header').getByRole('link', { name: 'Plan', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Something broke.');
  await expect(page.locator('header')).toBeVisible();
  await noAxe(page);
  await page.unroute('**/assets/Plan-*.js');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Something broke.');
});

test('losing the connection says so', async ({ page, context }) => {
  await page.goto('/');
  await context.setOffline(true);
  await page.locator('header').getByRole('link', { name: 'Plan', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('You are offline.');
});
