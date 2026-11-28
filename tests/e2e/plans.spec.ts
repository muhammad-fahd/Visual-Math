import { test, expect as baseExpect, type Page, type Route } from '@playwright/test';

// A real visitor who sends at once waits out the minimum fill time in the form (3 seconds), so the expectations allow for it.
const expect = baseExpect.configure({ timeout: 9000 });

// The Plans page and its waiting-list form in a real browser (Story 6.6). The test server has no database, so the real route
// answers 503 for a request that is not spam; the other answers are given by intercepting the request.

const open = async (page: Page, lang = 'en') => {
  await page.goto(`/${lang}/plans`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
};
const email = (page: Page) => page.locator('#waitlist-email');
const consent = (page: Page) => page.locator('#waitlist-consent');
const join = (page: Page) => page.getByTestId('waitlist-join');
const summary = (page: Page) => page.getByTestId('waitlist-summary');
const status = (page: Page) => page.getByTestId('waitlist-status');

interface Seen {
  bodies: Record<string, unknown>[];
}
const answer = async (page: Page, statusCode: number, delay = 0, headers: Record<string, string> = {}): Promise<Seen> => {
  const seen: Seen = { bodies: [] };
  await page.route('**/api/waitlist', async (route: Route) => {
    seen.bodies.push(route.request().postDataJSON() as Record<string, unknown>);
    if (delay) await new Promise((r) => setTimeout(r, delay));
    await route.fulfill({ status: statusCode, headers, body: statusCode === 204 ? '' : JSON.stringify({ error: { code: 'x', message: 'x' } }) });
  });
  return seen;
};

test('the page says free for now first, then offers the waiting list with its consent text, unticked', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Plans');
  await expect(page.getByTestId('plans-free')).toHaveText('Visual Math is free for now.');
  await expect(page.getByText('There is nothing to buy yet.')).toBeVisible();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('Waiting list');
  await expect(page.getByText('I agree that Visual Math keeps my email address to tell me when plans open. I can ask to be removed at any time.')).toBeVisible();
  await expect(consent(page)).not.toBeChecked();
  await expect(email(page)).toHaveAttribute('type', 'email');
  await expect(page.getByTestId('plans-privacy')).toHaveAttribute('href', '/en/privacy');
  await expect(page.getByTestId('plans-contact')).toHaveAttribute('href', '/en/contact');
});

test('joining sends the address and the consent only, thanks the visitor and clears the form', async ({ page }) => {
  const seen = await answer(page, 204);
  await open(page);
  await email(page).fill('ali@example.com');
  await consent(page).check();
  await join(page).click();
  await expect(status(page)).toContainText('Thank you. You are on the list.');
  expect(seen.bodies).toHaveLength(1);
  expect(Object.keys(seen.bodies[0]!).sort()).toEqual(['consent', 'elapsedMs', 'email', 'website']);
  expect(seen.bodies[0]).toMatchObject({ email: 'ali@example.com', consent: true, website: '' });
  await expect(email(page)).toHaveValue('');
  await expect(consent(page)).not.toBeChecked();
});

test('without the box ticked or an address: a summary links to each field, focus goes to it, nothing is sent', async ({ page }) => {
  const seen = await answer(page, 204);
  await open(page);
  await join(page).click();
  await expect(summary(page)).toBeVisible();
  await expect(summary(page)).toBeFocused();
  await expect(summary(page).getByRole('link')).toHaveText(['Write your email address.', 'Tick the box to agree.']);
  await expect(email(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(consent(page)).toHaveAttribute('aria-invalid', 'true');
  await summary(page).locator('[data-error-link="consent"]').click();
  await expect(consent(page)).toBeFocused();
  await summary(page).locator('[data-error-link="email"]').click();
  await expect(email(page)).toBeFocused();
  expect(seen.bodies).toHaveLength(0);
  await email(page).fill('ali@example.com');
  await consent(page).check();
  await expect(page.getByTestId('waitlist-consent-error')).toHaveCount(0);
  await join(page).click();
  await expect(status(page)).toContainText('Thank you.');
});

test('a bad address is named on leaving the field and on sending, never per keystroke, and the click on Join is not lost', async ({ page }) => {
  const seen = await answer(page, 204);
  await open(page);
  await email(page).focus();
  await page.keyboard.type('not an address');
  await expect(page.getByTestId('waitlist-email-error')).toHaveCount(0);
  await consent(page).focus();
  await expect(page.getByTestId('waitlist-email-error')).toHaveText('That email address does not look right. Check it.');
  await email(page).fill('a@b.co');
  await consent(page).check();
  await email(page).fill('bad@');
  await join(page).click(); // focus moves from the field to Join: the message must not push the button away
  await expect(summary(page)).toContainText('That email address does not look right. Check it.');
  expect(seen.bodies).toHaveLength(0);
});

test('too many tries (429) says to wait; the server cannot store it (503) or the network fails: not added, the text kept, a retry works', async ({ page }) => {
  let calls = 0;
  await page.route('**/api/waitlist', async (route) => {
    calls++;
    if (calls === 1) await route.fulfill({ status: 429, headers: { 'Retry-After': '90' }, body: '' });
    else if (calls === 2) await route.fulfill({ status: 503, body: '{"error":{"code":"unavailable","message":"x"}}' });
    else if (calls === 3) await route.abort('failed');
    else await route.fulfill({ status: 204, body: '' });
  });
  await open(page);
  await email(page).fill('ali@example.com');
  await consent(page).check();
  await join(page).click();
  await expect(page.getByTestId('waitlist-failed')).toHaveAttribute('data-why', 'limited');
  await expect(page.getByTestId('waitlist-failed')).toHaveText('Too many tries from this device. Wait a few minutes and try again.');
  await join(page).click();
  await expect(page.getByTestId('waitlist-failed')).toHaveAttribute('data-why', 'failed');
  await expect(page.getByTestId('waitlist-failed')).toHaveText('You were not added. Your text is still here. Try again.');
  await expect(email(page)).toHaveValue('ali@example.com');
  await expect(consent(page)).toBeChecked();
  await join(page).click();
  await expect(page.getByTestId('waitlist-failed')).toHaveAttribute('data-why', 'failed');
  await join(page).click();
  await expect(status(page)).toContainText('Thank you.');
});

test('while sending the button is disabled and says so; a second press sends nothing', async ({ page }) => {
  const seen = await answer(page, 204, 600);
  await open(page);
  await email(page).fill('once@example.com');
  await consent(page).check();
  await join(page).click();
  await expect(join(page)).toBeDisabled();
  await expect(join(page)).toHaveText('Joining…');
  await expect(status(page)).toContainText('Thank you.');
  expect(seen.bodies).toHaveLength(1);
});

test('the honeypot is out of sight and out of the tab order; a script that fills it is sent along', async ({ page }) => {
  const seen = await answer(page, 204);
  await open(page);
  const trap = page.getByTestId('waitlist-website');
  await expect(trap).toHaveAttribute('tabindex', '-1');
  await expect(trap.locator('xpath=ancestor::div[@aria-hidden="true"]')).toHaveCount(1);
  await email(page).focus();
  const visited: string[] = [];
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('Tab');
    visited.push(await page.evaluate(() => document.activeElement?.id ?? ''));
  }
  expect(visited).not.toContain('waitlist-website');
  expect(visited).toContain('waitlist-consent');
  await trap.evaluate((el) => {
    const input = el as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'https://spam.example');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await email(page).fill('bot@example.com');
  await consent(page).check();
  await join(page).click();
  await expect(status(page)).toContainText('Thank you.');
  expect(seen.bodies[0]).toMatchObject({ website: 'https://spam.example' });
});

test('the box can be ticked from the keyboard with Space, and the form sent with Enter in the address field', async ({ page }) => {
  const seen = await answer(page, 204);
  await open(page);
  await email(page).fill('key@example.com');
  await consent(page).focus();
  await page.keyboard.press('Space');
  await expect(consent(page)).toBeChecked();
  await email(page).focus();
  await page.keyboard.press('Enter');
  await expect(status(page)).toContainText('Thank you.');
  expect(seen.bodies[0]).toMatchObject({ email: 'key@example.com', consent: true });
});

test('a quick sender waits out the minimum in the form instead of being thanked and lost; the real route then meets the missing database (503)', async ({ page }) => {
  await open(page);
  await email(page).fill('fast@example.com');
  await consent(page).check();
  const before = Date.now();
  await join(page).click();
  await expect(join(page)).toHaveText('Joining…');
  await expect(page.getByTestId('waitlist-failed')).toHaveAttribute('data-why', 'failed'); // no database in the test server
  expect(Date.now() - before).toBeGreaterThanOrEqual(2500);
  await expect(email(page)).toHaveValue('fast@example.com');
});

test('the real route drops a post that is too fast or has the honeypot filled with a quiet 204, and stores nothing', async ({ request }) => {
  const headers = { origin: 'http://localhost:3100', 'content-type': 'application/json' };
  const body = { email: 'a@example.com', consent: true, website: '', elapsedMs: 100 };
  expect((await request.post('/api/waitlist', { headers, data: body })).status()).toBe(204);
  expect((await request.post('/api/waitlist', { headers, data: { ...body, elapsedMs: 9000, website: 'https://spam.example' } })).status()).toBe(204);
  expect((await request.post('/api/waitlist', { headers, data: { ...body, elapsedMs: 9000 } })).status()).toBe(503);
});

test('Urdu: Urdu words, the page mirrors, the email stays left to right', async ({ page }) => {
  await open(page, 'ur');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('منصوبے');
  await expect(page.getByTestId('plans-free')).toHaveText('ویژول میتھ فی الحال مفت ہے۔');
  await expect(email(page)).toHaveAttribute('dir', 'ltr');
  const seen = await answer(page, 204);
  await email(page).fill('ali@example.com');
  await consent(page).check();
  await join(page).click();
  await expect(status(page)).toContainText('شکریہ۔ آپ فہرست میں ہیں۔');
  expect(seen.bodies).toHaveLength(1);
  await join(page).click();
  await expect(summary(page)).toContainText('اپنا ای میل پتا لکھیں۔');
});

test('on a phone and at 200% text nothing overflows sideways, with and without errors', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await open(page);
  const over = () => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(await over()).toBe(false);
  await join(page).click();
  await expect(summary(page)).toBeVisible();
  expect(await over()).toBe(false);
  await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
  expect(await over()).toBe(false);
});

test('the footer and the FAQ link to Plans; the page loads nothing from another site and throws no error', async ({ page }) => {
  const errors: string[] = [];
  const foreign: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (!r.url().startsWith('http://localhost:3100') && !r.url().startsWith('data:')) foreign.push(r.url());
  });
  await page.goto('/en');
  await expect(page.locator('[data-footer-link="plans"]')).toHaveAttribute('href', '/en/plans');
  await page.goto('/ur');
  await expect(page.locator('[data-footer-link="plans"]')).toHaveAttribute('href', '/ur/plans');
  await page.goto('/en/faq');
  await page.locator('[data-faq-item="free"] summary').click();
  await page.getByRole('link', { name: 'Read about plans' }).click();
  await expect(page).toHaveURL(/\/en\/plans$/);
  await page.waitForLoadState('networkidle');
  expect(errors).toEqual([]);
  expect(foreign).toEqual([]);
});
