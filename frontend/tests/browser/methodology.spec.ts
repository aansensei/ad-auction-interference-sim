import { test, expect, type Page } from '@playwright/test';
import { equations } from '../../src/pages/Methodology/equations';
import { plain } from '../../src/pages/Methodology/plain';

const ids = ['market','truth','designs','lift','range','score','early','check','today'];
const open = async (page: Page, path = '/methodology') => {
  await page.goto(path);
  await expect(page.getByRole('heading', { name:'Every number has a receipt.', level:1 })).toBeVisible();
};
test('door prints once, opens with mouse, restores scroll and cannot scroll internally', async ({ page }) => {
  await page.goto('/research');
  const door = page.locator('.receipt-door');
  await door.scrollIntoViewIfNeeded();
  await expect(door.locator('.door-device')).toHaveClass(/printed/);
  expect(await door.evaluate(e => getComputedStyle(e).overflowX)).toBe('clip');
  const before = await page.evaluate(() => scrollY);
  await door.click();
  await expect(page).toHaveURL(/methodology$/);
  await page.goBack();
  await expect(page).toHaveURL(/research$/);
  await expect.poll(() => page.evaluate(y => Math.abs(scrollY-y), before)).toBeLessThan(80);
  await expect(door.locator('.door-device')).toHaveClass(/printed/);
  expect(await door.evaluate(e => e.scrollTop)).toBe(0);
});
for (const [path, link] of [['/research', '.receipt-door'], ['/plan', '.calculation-link']]) {
  test('Back and reload keep the place on ' + path + ' when chart data is slow', async ({ page }) => {
    await page.route('**/data/*.json', async route => {
      await new Promise(done => setTimeout(done, 400));
      await route.continue().catch(() => {});
    });
    const moved = (from: number) => page.evaluate(y => Math.abs(scrollY - y), from);
    await page.goto(path);
    const target = page.locator(link);
    if (path === '/research') {
      // the chart loads when the reader gets near it
      await page.locator('.balance-space, .balance-chart').first().scrollIntoViewIfNeeded();
      await expect(page.locator('.balance-chart')).toBeVisible();
    }
    await target.scrollIntoViewIfNeeded();
    await expect(page.locator('.balance-space, .call-map-space')).toHaveCount(0);
    await target.scrollIntoViewIfNeeded();
    // the click may scroll a little more, so the place to return to is read at the click itself
    await target.evaluate(el => el.addEventListener('click', () => { document.documentElement.dataset.left = String(scrollY); }));
    await target.click();
    const before = await page.evaluate(() => Number(document.documentElement.dataset.left));
    // the old page stays until the new one is ready
    await expect(page.getByRole('heading', { name: 'Every number has a receipt.', level: 1 })).toBeVisible();
    await page.goBack();
    await expect(target).toBeVisible();
    await page.waitForTimeout(900);
    expect(await moved(before)).toBeLessThan(80);

    const again = await page.evaluate(() => scrollY);
    await page.reload();
    await expect(target).toBeVisible();
    await page.waitForTimeout(900);
    expect(await moved(again)).toBeLessThan(80);
  });
}
test('door opens with Enter before printing finishes', async ({ page }) => {
  await page.goto('/research');
  const door = page.locator('.receipt-door');
  await door.focus();
  await door.press('Enter');
  await expect(page).toHaveURL(/methodology$/);
  await expect(page.locator('.method-opening .math-receipt')).toBeVisible();
});
test('door opens via touch and symbol tap highlights only matching copies', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport:{ width:393,height:852 }, isMobile:true, hasTouch:true, reducedMotion:'reduce' });
  const page = await context.newPage();
  await page.goto('/research');
  await page.locator('.receipt-door').tap();
  await expect(page).toHaveURL(/methodology$/);
  const lab = page.locator('[data-equation="lift"]');
  await lab.getByRole('button', { name:/Log lift/ }).tap();
  await expect(lab.locator('.equation-box .sym-0.symbol-lit')).toHaveCount(2);
  await expect(lab.locator('.lab-code .sym-0.symbol-lit')).not.toHaveCount(0);
  await expect(lab.locator('.equation-box .sym-1.symbol-lit')).toHaveCount(0);
  await context.close();
});
test('all contents and receipt links work, direct range link and focus', async ({ page }) => {
  await page.emulateMedia({ reducedMotion:'reduce' });
  await open(page, '/methodology#range');
  await expect(page.locator('#range-heading')).toBeFocused();
  await expect(page.locator('.contents-pill')).toBeHidden();
  for (const id of ids) {
    await page.locator('.method-rail a[href$="#' + id + '"]').click();
    await expect(page).toHaveURL(new RegExp('#' + id + '$'));
    await expect(page.locator('#' + id + '-heading')).toBeFocused();
  }
  for (const row of await page.locator('.method-opening .receipt-row').all()) {
    const id = (await row.getAttribute('href'))!.split('#')[1];
    await row.click();
    await expect(page.locator('#' + id + '-heading')).toBeFocused();
  }
});
test('range changes call with buttons and slider by keyboard', async ({ page }) => {
  await open(page);
  const fig = page.locator('.range-figure');
  await expect(fig.locator('.range-answer')).toContainText('+0.9% to +9.3%');
  await fig.getByRole('button',{name:'14 days'}).click();
  await expect(fig.locator('.range-answer')).toContainText('+0.6% to +9.6%');
  await fig.getByRole('button',{name:'20 categories'}).press('Enter');
  await expect(fig.locator('.range-answer')).toContainText('Do not launch yet.');
  await fig.getByRole('slider').press('ArrowLeft');
  await expect(fig.locator('.range-answer')).toContainText('Launch.');
  await fig.getByRole('button',{name:'100 visitor groups'}).click();
  await fig.getByRole('slider').fill('2.5');
  await expect(fig.locator('.range-answer')).toContainText('Do not launch yet.');
});
test('symbol hover and focus, number switch and exact clipboard', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read','clipboard-write']);
  await open(page);
  const lab = page.locator('[data-equation="lift"]');
  const key = lab.getByRole('button',{name:/Log lift/});
  await key.hover();
  await expect(lab.locator('.equation-box .sym-0.symbol-lit')).toHaveCount(2);
  await expect(lab.locator('.lab-code .sym-0.symbol-lit')).not.toHaveCount(0);
  await expect(lab.locator('.equation-box .sym-1.symbol-lit')).toHaveCount(0);
  await page.mouse.move(1,1);
  await key.focus();
  await expect(lab.locator('.equation-box .sym-0.symbol-lit')).toHaveCount(2);
  await lab.getByRole('button',{name:'Numbers'}).click();
  await expect(lab.locator('.lab-key')).toHaveCount(0);
  await expect(lab.locator('math')).toHaveCount(2);
  await lab.getByRole('button',{name:'Letters'}).press('Enter');
  await expect(lab.locator('.lab-key')).toHaveCount(1);
  await lab.getByRole('button',{name:/Copy LaTeX/}).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(equations[7][2]);
});
test('reduced motion and every equation fits at 344px', async ({ page }) => {
  await page.setViewportSize({width:344,height:882});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/research');
  const door = page.locator('.receipt-door');
  expect(await door.locator('.math-receipt').evaluate(e => getComputedStyle(e).viewTransitionName)).toBe('none');
  expect(await door.locator('.paper-motion').evaluate(e => getComputedStyle(e).transform)).toBe('none');
  await open(page);
  await page.locator('.method-details summary').click();
  const check = async () => expect(await page.locator('.equation-box').evaluateAll(boxes => boxes.filter(e => e.scrollWidth > e.clientWidth + 1).map(e => [e.getAttribute('aria-label'),e.scrollWidth,e.clientWidth]))).toEqual([]);
  await check();
  for (const b of await page.getByRole('button',{name:'Numbers',exact:true}).all()) await b.click();
  await check();
});
test('every equation has a visible plain line right under it', async ({ page }) => {
  await page.emulateMedia({ reducedMotion:'reduce' });
  await open(page);
  await page.locator('.method-details summary').click();
  for (const [,name] of equations) {
    const eq = page.locator('[data-equation="' + name + '"]');
    await expect(eq.locator('.equation-plain')).toHaveText(plain[name]);
    const gap = await eq.evaluate(e => e.querySelector('.equation-plain')!.getBoundingClientRect().top - e.querySelector('.equation-box')!.getBoundingClientRect().bottom);
    expect(Math.abs(gap)).toBeLessThan(16);
  }
});
test('phones get a contents pill and sheet instead of the rail', async ({ page }) => {
  await page.setViewportSize({ width:393, height:852 });
  await page.emulateMedia({ reducedMotion:'reduce' });
  await open(page);
  const pill = page.getByRole('button', { name:/^Contents, section/ });
  await expect(page.locator('.method-rail')).toBeHidden();
  await expect(pill).toBeHidden();
  await page.locator('#lift-heading').evaluate(e => e.scrollIntoView());
  await expect(pill).toHaveText(/4 \/ 9/);
  await pill.click();
  const sheet = page.getByRole('dialog', { name:'Contents' });
  await expect(sheet.locator('[aria-current]')).toHaveText(/Measured lift/);
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await expect(pill).toBeFocused();
  await pill.click();
  await sheet.getByRole('link', { name:'Scoring a test' }).click();
  await expect(sheet).toBeHidden();
  await expect(page.locator('#score-heading')).toBeFocused();
  await expect(pill).toHaveText(/6 \/ 9/);
  await pill.click();
  await sheet.getByRole('button', { name:'Back to top' }).click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
});
test('next visitor changes the taste bars and the chance', async ({ page }) => {
  await open(page);
  const figure = page.locator('.taste-figure');
  await expect(figure.getByRole('status')).toHaveText('9.1%');
  await figure.getByRole('button', { name:'Next visitor' }).click();
  await expect(figure.getByRole('status')).not.toHaveText('9.1%');
});

test('the opening receipt prints on load and is still with reduced motion', async ({ page }) => {
  await page.goto('/methodology');
  const paper = page.locator('.method-opening .paper-motion');
  expect(await paper.evaluate(e => getComputedStyle(e).animationName)).toBe('receipt-print');
  await expect.poll(() => paper.evaluate(e => e.getAnimations().every(a => a.playState === 'finished'))).toBe(true);
  await expect(page.locator('.method-opening').getByText('Launch', { exact: true })).toBeInViewport();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  expect(await paper.evaluate(e => getComputedStyle(e).animationName)).toBe('none');
});

test('a receipt that flew in from Research does not print twice', async ({ page }) => {
  await page.goto('/research');
  await page.locator('.receipt-door').click();
  await expect(page.locator('.method-opening')).toHaveClass(/flown/);
});

test('the current card in the rail fills while reading', async ({ page }) => {
  await page.goto('/methodology#lift');
  const read = () => page.locator('.method-rail').evaluate(e => Number(getComputedStyle(e).getPropertyValue('--read')));
  await expect(page.locator('.method-rail a[aria-current]')).toHaveText('Measured lift');
  const before = await read();
  await page.mouse.move(640, 400);
  await page.mouse.wheel(0, 500);
  await expect.poll(read).toBeGreaterThan(before);
});
