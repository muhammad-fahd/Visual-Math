import { test, expect } from '@playwright/test';

// The Help page and the FAQ in a real browser (Story 6.3): readable in both languages, the answers open from the mouse and the
// keyboard and without a script, the pictures and text fit a phone and large text, and Home links to both.

test('Help (English): the five sections and four pictures, in order', async ({ page }) => {
  await page.goto('/en/help');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Help');
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Turn the picture', 'Change the numbers', 'Follow the steps', 'Words with a dotted underline', 'If the 3D picture does not show']);
  await expect(page.locator('[data-help-picture]')).toHaveCount(4);
  await expect(page.getByText('Drag the picture to turn it.')).toBeVisible();
  for (const pic of await page.locator('[data-help-picture]').all()) {
    const box = await pic.boundingBox();
    expect(box!.width).toBeGreaterThan(60);
  }
});

test('Help (Urdu): Urdu text, the page mirrors, the pictures stay as drawn', async ({ page }) => {
  await page.goto('/ur/help');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('مدد');
  await expect(page.getByRole('heading', { level: 2 })).toHaveCount(5);
  await expect(page.getByText('تصویر کو گھمانے کے لیے اسے کھینچیں۔')).toBeVisible();
  await expect(page.locator('[data-help-picture]')).toHaveCount(4);
});

test('the FAQ: nine closed questions; a click, Enter and Space each open one', async ({ page }) => {
  await page.goto('/en/faq');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Frequently asked questions');
  const items = page.locator('[data-faq-item]');
  await expect(items).toHaveCount(9);
  await expect(page.locator('details[open]')).toHaveCount(0);

  await page.locator('[data-faq-item="free"] summary').click();
  await expect(page.locator('[data-faq-item="free"]')).toHaveAttribute('open', '');
  await expect(page.getByText('Yes. Visual Math is free for now.')).toBeVisible();

  await page.locator('[data-faq-item="account"] summary').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-faq-item="account"]')).toHaveAttribute('open', '');
  await page.locator('[data-faq-item="urdu"] summary').focus();
  await page.keyboard.press('Space');
  await expect(page.locator('[data-faq-item="urdu"]')).toHaveAttribute('open', '');
  await page.keyboard.press('Space');
  await expect(page.locator('[data-faq-item="urdu"]')).not.toHaveAttribute('open', '');
  await expect(page.locator('details[open]')).toHaveCount(2);
});

test('the FAQ (Urdu): Urdu questions and answers', async ({ page }) => {
  await page.goto('/ur/faq');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('عمومی سوالات');
  await page.locator('[data-faq-item="free"] summary').click();
  await expect(page.getByText('جی ہاں۔ ویژول میتھ فی الحال مفت ہے۔')).toBeVisible();
});

test('the answers that point elsewhere link to pages that exist', async ({ page }) => {
  await page.goto('/en/faq');
  await page.locator('[data-faq-item="progress"] summary').click();
  await page.getByRole('link', { name: 'Open My progress' }).click();
  await expect(page).toHaveURL(/\/en\/progress$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('My progress');
  await page.goto('/en/faq');
  await page.locator('[data-faq-item="keyboard"] summary').click();
  await page.getByRole('link', { name: 'Read the Help page' }).click();
  await expect(page).toHaveURL(/\/en\/help$/);
  await page.getByRole('link', { name: 'More questions? Read the FAQ.' }).click();
  await expect(page).toHaveURL(/\/en\/faq$/);
  await page.getByRole('link', { name: 'Back to Home' }).click();
  await expect(page).toHaveURL(/\/en$/);
});

test('the Home footer links to Help and the FAQ in both languages', async ({ page }) => {
  await page.goto('/en');
  await expect(page.locator('[data-footer-link="help"]')).toHaveAttribute('href', '/en/help');
  await expect(page.locator('[data-footer-link="faq"]')).toHaveAttribute('href', '/en/faq');
  await page.goto('/ur');
  await expect(page.locator('[data-footer-link="help"]')).toHaveAttribute('href', '/ur/help');
  await expect(page.locator('[data-footer-link="faq"]')).toHaveText('عمومی سوالات');
});

test.describe('without a script', () => {
  test.use({ javaScriptEnabled: false });
  test('Help is fully readable and a FAQ answer opens natively', async ({ page }) => {
    await page.goto('/en/help');
    await expect(page.getByText('Press Next to go to the next step.')).toBeVisible();
    await page.goto('/en/faq');
    await page.locator('[data-faq-item="track"] summary').click();
    await expect(page.getByText('No ads. We do not sell your data.')).toBeVisible();
  });
});

for (const [name, path] of [['Help', '/en/help'], ['the FAQ', '/en/faq'], ['Help in Urdu', '/ur/help'], ['the FAQ in Urdu', '/ur/faq']] as const) {
  test(`${name}: nothing overflows sideways on a phone or at 200% text`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(path);
    if (path.endsWith('/faq')) for (const s of await page.locator('summary').all()) await s.click();
    const over = () => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(await over()).toBe(false);
    await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
    expect(await over()).toBe(false);
  });
}

test('the pages load nothing from another site and carry no script error', async ({ page }) => {
  const errors: string[] = [];
  const foreign: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (!r.url().startsWith('http://localhost:3100') && !r.url().startsWith('data:')) foreign.push(r.url());
  });
  for (const p of ['/en/help', '/en/faq', '/ur/help', '/ur/faq']) {
    await page.goto(p);
    await page.waitForLoadState('networkidle');
  }
  expect(errors).toEqual([]);
  expect(foreign).toEqual([]);
});
