import { test, expect, type Page } from '@playwright/test';

// The storage notice, the About, Privacy and Terms pages and the footer in a real browser (Story 6.5). The suite marks the notice
// answered for every test (playwright.config.ts); the notice tests start from a clean device instead.

const KEY = 'vm.progress.v1';
const OFF = 'vm.progress.off';
const NOTICE = 'vm.notice';
const KEYS = ['vm-locale', 'vm.theme', 'vm.sceneHint', 'vm.tier', 'vm.notice', 'vm.progress.v1', 'vm.progress.off'];
const SEED = JSON.stringify({ v: 1, topics: { 'alg-balance-scale': { viewedAt: '2026-11-28T00:00:00.000Z', lastStep: 0 } }, last: 'alg-balance-scale' });

const notice = (page: Page) => page.locator('[data-storage-notice]');
const get = (page: Page, key: string) => page.evaluate((k) => window.localStorage.getItem(k), key);

test.describe('the notice, first visit', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('shows the list of what is stored, the progress switch (on), the OK button and the Privacy link', async ({ page }) => {
    await page.goto('/en');
    await expect(notice(page)).toBeVisible();
    await expect(notice(page)).toHaveAttribute('role', 'region');
    await expect(notice(page)).toHaveAttribute('aria-label', 'Storage on this device');
    await expect(notice(page).getByText('This site keeps a few things on your device.')).toBeVisible();
    await expect(page.getByTestId('notice-list')).not.toHaveAttribute('open', '');
    await page.getByTestId('notice-list').locator('summary').click();
    await expect(notice(page).locator('[data-storage-item]')).toHaveCount(7);
    for (const key of KEYS) await expect(notice(page).locator(`[data-storage-item="${key}"]`)).toBeVisible();
    await expect(notice(page).locator('[data-storage-item="vm-locale"]')).toContainText('(cookie, essential)');
    await expect(notice(page).locator('[data-storage-item="vm-locale"]')).toContainText('only when you press the language button');
    await expect(page.getByTestId('notice-progress-switch')).toBeChecked();
    await expect(page.getByTestId('notice-ok')).toHaveText('OK');
    await expect(page.getByTestId('notice-privacy')).toHaveAttribute('href', '/en/privacy');
  });

  test('is part of the page, not laid over it: it is not fixed, has no heading and is not an alert', async ({ page }) => {
    await page.goto('/en');
    await expect(notice(page)).toBeVisible();
    expect(await notice(page).evaluate((el) => getComputedStyle(el).position)).not.toBe('fixed');
    await expect(notice(page).getByRole('heading')).toHaveCount(0);
    await expect(notice(page).getByRole('alert')).toHaveCount(0);
    await expect(notice(page).locator('[aria-live="assertive"]')).toHaveCount(0);
    // The page under it is reachable: its h1 is there and the notice comes before it in the page.
    expect(await page.evaluate(() => document.querySelector('[data-storage-notice]')!.compareDocumentPosition(document.querySelector('h1')!) & Node.DOCUMENT_POSITION_FOLLOWING)).toBeTruthy();
  });

  test('stores nothing before OK is pressed', async ({ page }) => {
    await page.goto('/en');
    await expect(notice(page)).toBeVisible();
    for (const key of [NOTICE, KEY, OFF]) expect(await get(page, key)).toBeNull();
  });

  test('OK closes it, remembers the answer, and it stays closed on reload and on other pages', async ({ page }) => {
    await page.goto('/en');
    await page.getByTestId('notice-ok').click();
    await expect(notice(page)).toHaveCount(0);
    expect(await get(page, NOTICE)).toBe('1');
    await page.reload();
    await page.waitForLoadState('networkidle');
    await expect(notice(page)).toHaveCount(0);
    await page.goto('/en/help');
    await page.waitForLoadState('networkidle');
    await expect(notice(page)).toHaveCount(0);
  });

  test('the switch off removes the saved marks at once; on lets topics be marked again; OK is not needed for it', async ({ page }) => {
    await page.goto('/en');
    await page.evaluate(([k, v]) => window.localStorage.setItem(k!, v!), [KEY, SEED]);
    await page.getByTestId('notice-progress-switch').uncheck();
    expect(await get(page, KEY)).toBeNull();
    expect(await get(page, OFF)).toBe('1');
    await page.goto('/en/dev/my-progress');
    await page.getByTestId('notice-ok').click();
    await expect(page.locator('[data-progress-state="off"]')).toBeVisible();
    await page.goto('/en/privacy');
    await page.getByTestId('privacy-progress-switch').check();
    expect(await get(page, OFF)).toBeNull();
  });

  test('the Privacy link in the notice goes to the Privacy page', async ({ page }) => {
    await page.goto('/en');
    await page.getByTestId('notice-privacy').click();
    await expect(page).toHaveURL(/\/en\/privacy$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Privacy');
  });

  test('the server says hide: no notice; it says show, or fails, or answers badly: the notice shows', async ({ page }) => {
    await page.route('**/api/notice', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"show":false}' }));
    await page.goto('/en');
    await page.waitForLoadState('networkidle');
    await expect(notice(page)).toHaveCount(0);
    await page.unroute('**/api/notice');

    for (const answer of [
      { status: 200, body: '{"show":true}' },
      { status: 500, body: 'oops' },
      { status: 200, body: 'not json' },
      { status: 429, body: '' },
    ]) {
      await page.route('**/api/notice', (route) => route.fulfill({ status: answer.status, contentType: 'application/json', body: answer.body }));
      await page.goto('/en');
      await expect(notice(page), `${answer.status} ${answer.body}`).toBeVisible();
      await page.unroute('**/api/notice');
    }
    await page.route('**/api/notice', (route) => route.abort('failed'));
    await page.goto('/en');
    await expect(notice(page)).toBeVisible();
  });

  test('the real route, with no setting, says show and is never cached', async ({ request }) => {
    const res = await request.get('/api/notice');
    expect(res.status()).toBe(200);
    expect(res.headers()['cache-control']).toBe('no-store');
    expect(res.headers()['set-cookie']).toBeUndefined();
    expect(await res.json()).toEqual({ show: true });
  });

  test('blocked storage: the notice still shows, OK closes it for the visit, and nothing throws', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
    });
    await page.goto('/en');
    await expect(notice(page)).toBeVisible();
    await page.getByTestId('notice-ok').click();
    await expect(notice(page)).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('in Urdu the notice is Urdu, the page mirrors, and the key names stay left to right', async ({ page }) => {
    await page.goto('/ur');
    await expect(notice(page)).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(notice(page).getByText('یہ سائٹ آپ کے آلے پر چند چیزیں رکھتی ہے۔')).toBeVisible();
    await page.getByTestId('notice-list').locator('summary').click();
    await expect(notice(page).locator('[data-storage-item="vm-locale"] code')).toHaveAttribute('dir', 'ltr');
    await expect(page.getByTestId('notice-ok')).toHaveText('ٹھیک ہے');
    await expect(page.getByTestId('notice-privacy')).toHaveAttribute('href', '/ur/privacy');
  });

  test('on a phone and at 200% text nothing overflows sideways with the notice showing', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/en');
    await expect(notice(page)).toBeVisible();
    const over = () => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(await over()).toBe(false);
    await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
    expect(await over()).toBe(false);
  });

  test('the notice loads nothing from another site and throws no error', async ({ page }) => {
    const errors: string[] = [];
    const foreign: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (r) => {
      if (!r.url().startsWith('http://localhost:3100') && !r.url().startsWith('data:')) foreign.push(r.url());
    });
    await page.goto('/en');
    await expect(notice(page)).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(errors).toEqual([]);
    expect(foreign).toEqual([]);
  });
});

test('with the notice answered, nothing asks the server about it', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/api/notice')) asked.push(r.url());
  });
  await page.goto('/en');
  await page.waitForLoadState('networkidle');
  expect(asked).toEqual([]);
  await expect(notice(page)).toHaveCount(0);
});

for (const [lang, title, cookieText] of [['en', 'Privacy', 'Remembers your language. It is set only when you press the language button.'], ['ur', 'رازداری', 'آپ کی زبان یاد رکھتی ہے۔']] as const) {
  test(`Privacy (${lang}): the cookie vm-locale and every other item, what the server keeps, and the working switch`, async ({ page }) => {
    await page.goto(`/${lang}/privacy`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    await expect(page.getByRole('heading', { level: 2 })).toHaveCount(5);
    await expect(page.locator('[data-storage-item]')).toHaveCount(7);
    await expect(page.locator('[data-storage-item="vm-locale"]')).toContainText(cookieText);
    for (const key of KEYS) await expect(page.locator(`[data-storage-item="${key}"]`)).toBeVisible();
    await page.evaluate(([k, v]) => window.localStorage.setItem(k!, v!), [KEY, SEED]);
    const sw = page.getByTestId('privacy-progress-switch');
    await expect(sw).toBeChecked();
    await sw.uncheck();
    expect(await get(page, KEY)).toBeNull();
    expect(await get(page, OFF)).toBe('1');
    await sw.check();
    expect(await get(page, OFF)).toBeNull();
  });
}

test('Privacy in English says what the server keeps and who helps', async ({ page }) => {
  await page.goto('/en/privacy');
  for (const s of ['until we handle it, then 12 months', 'for one hour', 'for 30 days', 'If you join the waiting list', 'No ads. We do not sell your data.', 'European Union', 'Vercel', 'Supabase', 'Resend']) await expect(page.getByText(s, { exact: false }).first()).toBeVisible();
});

for (const [path, h1, h2count] of [['/en/about', 'About Visual Math', 3], ['/en/terms', 'Terms', 5], ['/ur/about', 'ویژول میتھ کے بارے میں', 3], ['/ur/terms', 'شرائط', 5]] as const) {
  test(`${path}: one heading, ${h2count} sections, no sideways scroll on a phone`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(h1);
    await expect(page.getByRole('heading', { level: 2 })).toHaveCount(h2count);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
  });
}

test('the footer links every site page in the page language, on Home, a topic and the legal pages', async ({ page }) => {
  for (const [path, lang] of [['/en', 'en'], ['/ur', 'ur'], ['/en/privacy', 'en'], ['/en/dev/topic?topic=cone', 'en']] as const) {
    await page.goto(path);
    const links = page.locator('[data-site-footer] a');
    await expect(links).toHaveCount(9);
    await expect(page.locator('[data-footer-link="privacy"]')).toHaveAttribute('href', `/${lang}/privacy`);
    await expect(page.locator('[data-footer-link="home"]')).toHaveAttribute('href', `/${lang}`);
  }
  await page.goto('/en');
  await page.locator('[data-footer-link="terms"]').click();
  await expect(page).toHaveURL(/\/en\/terms$/);
  await page.locator('[data-footer-link="about"]').click();
  await expect(page).toHaveURL(/\/en\/about$/);
});

test('the FAQ answer about tracking links to Privacy', async ({ page }) => {
  await page.goto('/en/faq');
  await page.locator('[data-faq-item="track"] summary').click();
  await page.getByRole('link', { name: 'Read the Privacy page' }).click();
  await expect(page).toHaveURL(/\/en\/privacy$/);
});
