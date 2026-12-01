import { test, expect as baseExpect, type Page, type Route } from '@playwright/test';

// A real visitor who sends at once waits out the minimum fill time in the form (3 seconds), so the expectations allow for it.
const expect = baseExpect.configure({ timeout: 9000 });

// The contact form in a real browser (Story 6.4). The test server has no database, so the real route answers 503 for a message
// that is not spam; the other answers are given by intercepting the request. Two tests use the real route to show what a bot
// that sends too fast and a person who waits each get.

const open = async (page: Page, lang = 'en') => {
  await page.goto(`/${lang}/contact`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
};
const message = (page: Page) => page.locator('#contact-message');
const email = (page: Page) => page.locator('#contact-email');
const send = (page: Page) => page.getByTestId('contact-send');
const summary = (page: Page) => page.getByTestId('contact-summary');
const status = (page: Page) => page.getByTestId('contact-status');

interface Seen {
  bodies: Record<string, unknown>[];
}
/** Answers /api/contact with `status` (after `delay` ms) and records what was sent. */
const answer = async (page: Page, statusCode: number, delay = 0, headers: Record<string, string> = {}): Promise<Seen> => {
  const seen: Seen = { bodies: [] };
  await page.route('**/api/contact', async (route: Route) => {
    seen.bodies.push(route.request().postDataJSON() as Record<string, unknown>);
    if (delay) await new Promise((r) => setTimeout(r, delay));
    await route.fulfill({ status: statusCode, headers, body: statusCode === 204 ? '' : JSON.stringify({ error: { code: 'x', message: 'x' } }) });
  });
  return seen;
};

test('the page: a labelled message box, an optional email with its help, a counter, and a Send button', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Contact');
  await expect(page.getByLabel('Your message')).toBeVisible();
  await expect(page.getByText('Only if you want an answer.')).toBeVisible();
  await expect(email(page)).toHaveAttribute('type', 'email');
  await expect(page.getByTestId('contact-count')).toHaveText('0 of 2000 characters');
  await message(page).fill('Hello there');
  await expect(page.getByTestId('contact-count')).toHaveText('11 of 2000 characters');
  await expect(send(page)).toBeEnabled();
});

test('a message is sent with the language, the email, an empty honeypot and the time the form was open; the form says thank you and clears', async ({ page }) => {
  const seen = await answer(page, 204);
  await open(page);
  await message(page).fill('Your cone page is clear.');
  await email(page).fill('ali@example.com');
  await send(page).click();
  await expect(status(page)).toContainText('Thank you. We will read it.');
  expect(seen.bodies).toHaveLength(1);
  const body = seen.bodies[0]!;
  expect(body).toMatchObject({ message: 'Your cone page is clear.', email: 'ali@example.com', locale: 'en', website: '' });
  expect(typeof body['elapsedMs']).toBe('number');
  expect(body['elapsedMs'] as number).toBeGreaterThanOrEqual(0);
  await expect(message(page)).toHaveValue('');
  await expect(email(page)).toHaveValue('');
});

test('the email is optional', async ({ page }) => {
  const seen = await answer(page, 204);
  await open(page);
  await message(page).fill('No address here.');
  await send(page).click();
  await expect(status(page)).toContainText('Thank you.');
  expect(seen.bodies[0]).toMatchObject({ email: '' });
});

test('sending with errors: a summary lists each problem as a link to its field, focus goes to it, nothing is sent', async ({ page }) => {
  const seen = await answer(page, 204);
  await open(page);
  await email(page).fill('not an address');
  await send(page).click();
  await expect(summary(page)).toBeVisible();
  await expect(summary(page)).toBeFocused();
  await expect(summary(page).getByRole('link')).toHaveText(['Write a message first.', 'That email address does not look right. Check it or leave it empty.']);
  await expect(message(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(email(page)).toHaveAttribute('aria-invalid', 'true');
  expect(seen.bodies).toHaveLength(0);
  await summary(page).locator('[data-error-link="email"]').click();
  await expect(email(page)).toBeFocused();
  await summary(page).locator('[data-error-link="message"]').click();
  await expect(message(page)).toBeFocused();
});

test('fields are checked when left, not on every keystroke', async ({ page }) => {
  await open(page);
  await message(page).focus();
  await page.keyboard.type('abc');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await expect(page.getByTestId('contact-message-error')).toHaveCount(0); // empty, but still being typed in
  await email(page).focus(); // leaving the box checks it
  await expect(page.getByTestId('contact-message-error')).toHaveText('Write a message first.');
  await email(page).fill('a@b');
  await expect(page.getByTestId('contact-email-error')).toHaveCount(0);
  await message(page).focus();
  await expect(page.getByTestId('contact-email-error')).toBeVisible();
});

test('pressing on the next field after leaving an empty one is not lost: the error appears after the click, not before', async ({ page }) => {
  await open(page);
  await message(page).focus();
  await email(page).click(); // the press leaves the empty message box; its error must not push the email field away
  await expect(email(page)).toBeFocused();
  await expect(page.getByTestId('contact-message-error')).toHaveText('Write a message first.');
  await page.keyboard.type('a@b.co');
  await expect(email(page)).toHaveValue('a@b.co');
});

test('a message over 2000 characters is refused before sending', async ({ page }) => {
  const seen = await answer(page, 204);
  await open(page);
  await message(page).fill('a'.repeat(2001));
  await expect(page.getByTestId('contact-count')).toHaveText('2001 of 2000 characters');
  await send(page).click();
  await expect(summary(page)).toContainText('The message is too long. Use 2000 characters or fewer.');
  expect(seen.bodies).toHaveLength(0);
  await message(page).fill('a'.repeat(2000));
  await send(page).click();
  await expect(status(page)).toContainText('Thank you.');
});

test('too many messages (429): it says to wait and keeps the text', async ({ page }) => {
  await answer(page, 429, 0, { 'Retry-After': '120' });
  await open(page);
  await message(page).fill('Please keep this text');
  await send(page).click();
  await expect(page.getByTestId('contact-failed')).toHaveAttribute('data-why', 'limited');
  await expect(page.getByTestId('contact-failed')).toHaveText('Too many messages from this device. Wait a few minutes and try again.');
  await expect(message(page)).toHaveValue('Please keep this text');
});

test('the server cannot store it (503) or the network fails: it says it was not sent and keeps the text, and a retry works', async ({ page }) => {
  let calls = 0;
  await page.route('**/api/contact', async (route) => {
    calls++;
    if (calls === 1) await route.fulfill({ status: 503, body: '{"error":{"code":"unavailable","message":"x"}}' });
    else if (calls === 2) await route.abort('failed');
    else await route.fulfill({ status: 204, body: '' });
  });
  await open(page);
  await message(page).fill('Keep me');
  await email(page).fill('ali@example.com');
  await send(page).click();
  await expect(page.getByTestId('contact-failed')).toHaveAttribute('data-why', 'failed');
  await expect(page.getByTestId('contact-failed')).toHaveText('The message was not sent. Your text is still here. Try again.');
  await expect(message(page)).toHaveValue('Keep me');
  await expect(email(page)).toHaveValue('ali@example.com');
  await send(page).click();
  await expect(page.getByTestId('contact-failed')).toHaveAttribute('data-why', 'failed'); // network error
  await send(page).click();
  await expect(status(page)).toContainText('Thank you.');
  await expect(message(page)).toHaveValue('');
});

test('while sending the button is disabled and says so; a second press sends nothing', async ({ page }) => {
  const seen = await answer(page, 204, 600);
  await open(page);
  await message(page).fill('Once only');
  await send(page).click();
  await expect(send(page)).toBeDisabled();
  await expect(send(page)).toHaveText('Sending…');
  await page.keyboard.press('Enter');
  await expect(status(page)).toContainText('Thank you.');
  expect(seen.bodies).toHaveLength(1);
});

test('the honeypot is out of sight and out of the tab order; a script that fills it is sent along', async ({ page }) => {
  const seen = await answer(page, 204);
  await open(page);
  const trap = page.getByTestId('contact-website');
  await expect(trap).toHaveAttribute('tabindex', '-1');
  await expect(trap.locator('xpath=ancestor::div[@aria-hidden="true"]')).toHaveCount(1);
  await message(page).focus();
  const visited: string[] = [];
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    visited.push(await page.evaluate(() => document.activeElement?.id ?? ''));
  }
  expect(visited).not.toContain('contact-website');
  expect(visited).toContain('contact-email');
  await trap.evaluate((el) => {
    const input = el as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'https://spam.example');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await message(page).fill('Bot text');
  await send(page).click();
  await expect(status(page)).toContainText('Thank you.');
  expect(seen.bodies[0]).toMatchObject({ website: 'https://spam.example' });
});

test('a quick sender waits out the minimum in the form instead of being thanked and lost; the real route then meets the missing database (503)', async ({ page }) => {
  await open(page);
  await message(page).fill('Pasted at once');
  const before = Date.now();
  await send(page).click();
  await expect(send(page)).toHaveText('Sending…');
  await expect(page.getByTestId('contact-failed')).toHaveAttribute('data-why', 'failed'); // no database in the test server
  expect(Date.now() - before).toBeGreaterThanOrEqual(2500); // it did not send at once
  await expect(message(page)).toHaveValue('Pasted at once');
});

test('the real route drops a post that is too fast or has the honeypot filled with a quiet 204, and stores nothing', async ({ request }) => {
  const headers = { origin: 'http://localhost:3100', 'content-type': 'application/json' };
  const body = { message: 'Hello', email: '', locale: 'en', website: '', elapsedMs: 100 };
  expect((await request.post('/api/contact', { headers, data: body })).status()).toBe(204);
  expect((await request.post('/api/contact', { headers, data: { ...body, elapsedMs: 9000, website: 'https://spam.example' } })).status()).toBe(204);
  // Not spam: it reaches the store, which the test server does not have.
  expect((await request.post('/api/contact', { headers, data: { ...body, elapsedMs: 9000 } })).status()).toBe(503);
});

test('line breaks the visitor typed are sent as they are', async ({ page }) => {
  const seen = await answer(page, 204);
  await open(page);
  await message(page).fill('First line\n\nSecond paragraph\n- a list item');
  await send(page).click();
  await expect(status(page)).toContainText('Thank you.');
  expect(seen.bodies[0]!['message']).toBe('First line\n\nSecond paragraph\n- a list item');
});

test('Urdu: Urdu words, the page mirrors, the email stays left to right', async ({ page }) => {
  await open(page, 'ur');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('رابطہ');
  await expect(page.getByLabel('آپ کا پیغام')).toBeVisible();
  await expect(email(page)).toHaveAttribute('dir', 'ltr');
  const seen = await answer(page, 204);
  await message(page).fill('شکریہ');
  await send(page).click();
  await expect(status(page)).toContainText('شکریہ۔ ہم اسے پڑھیں گے۔');
  expect(seen.bodies[0]).toMatchObject({ locale: 'ur' });
  await send(page).click();
  await expect(summary(page)).toContainText('پہلے پیغام لکھیں۔');
});

test('on a phone and at 200% text nothing overflows sideways, with and without errors', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await open(page);
  const over = () => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(await over()).toBe(false);
  await send(page).click();
  await expect(summary(page)).toBeVisible();
  expect(await over()).toBe(false);
  await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
  expect(await over()).toBe(false);
});

test('Home and the FAQ link to the page; the page loads nothing from another site and throws no error', async ({ page }) => {
  const errors: string[] = [];
  const foreign: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (!r.url().startsWith('http://localhost:3100') && !r.url().startsWith('data:')) foreign.push(r.url());
  });
  await page.goto('/en');
  await expect(page.locator('[data-footer-link="contact"]')).toHaveAttribute('href', '/en/contact');
  await page.goto('/ur');
  await expect(page.locator('[data-footer-link="contact"]')).toHaveAttribute('href', '/ur/contact');
  await page.goto('/en/faq');
  await page.locator('[data-faq-item="contact"] summary').click();
  await page.getByRole('link', { name: 'Open Contact' }).click();
  await expect(page).toHaveURL(/\/en\/contact$/);
  await page.waitForLoadState('networkidle');
  expect(errors).toEqual([]);
  expect(foreign).toEqual([]);
});
