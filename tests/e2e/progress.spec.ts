import { test, expect, type Page } from '@playwright/test';

// The viewed marks on the device in a real browser (Story 6.1), through the topic harness page (VM_HARNESS=1): a topic is
// marked on the first interaction with the scene or on reaching the last step, never by an address alone, with no network
// call; a corrupt value or blocked storage never breaks the page; Clear progress asks first and then deletes the key.

const KEY = 'vm.progress.v1';
const TOPIC = 'graph'; // fixture alg-quadratic-graph: three steps, sliders a, b, c
const ID = 'alg-quadratic-graph';

const open = async (page: Page, query = '', topic = TOPIC, lang = 'en') => {
  await page.goto(`/${lang}/dev/topic?topic=${topic}${query}`);
  await expect(page.getByTestId('topic-page')).toBeVisible();
  await page.waitForLoadState('networkidle');
};
const stored = (page: Page) => page.evaluate((k) => window.localStorage.getItem(k), KEY);
const progress = async (page: Page) => {
  const raw = await stored(page);
  return raw === null ? null : (JSON.parse(raw) as { v: number; topics: Record<string, { viewedAt: string; lastStep: number }>; last: string });
};
const next = (page: Page) => page.getByRole('button', { name: 'Next', exact: true });
const slide = (page: Page, id: string, value: number) =>
  page.locator(`#param-${id}`).evaluate((el, v) => {
    const input = el as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, String(v));
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);

test('nothing is stored just by opening a topic', async ({ page }) => {
  await open(page);
  expect(await stored(page)).toBeNull();
});

test('moving a slider marks the topic viewed, with the step and as the last topic', async ({ page }) => {
  await open(page);
  await slide(page, 'a', 2);
  await expect.poll(() => progress(page)).not.toBeNull();
  const p = (await progress(page))!;
  expect(p.v).toBe(1);
  expect(Object.keys(p.topics)).toEqual([ID]);
  expect(p.topics[ID]!.lastStep).toBe(0);
  expect(Number.isNaN(Date.parse(p.topics[ID]!.viewedAt))).toBe(false);
  expect(p.last).toBe(ID);
});

test('a pointer press in the picture marks it', async ({ page }) => {
  await open(page);
  await page.locator('[data-scene-frame]').first().click({ position: { x: 20, y: 120 } });
  await expect.poll(() => progress(page)).not.toBeNull();
  expect((await progress(page))!.last).toBe(ID);
});

test('Tab into the picture does not mark it, an arrow key in it does', async ({ page }) => {
  await open(page);
  const picture = page.locator('[data-scene-frame] [tabindex="0"]').first();
  await picture.focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  expect(await stored(page)).toBeNull();
  await picture.focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => progress(page)).not.toBeNull();
});

test('reaching the last step by Next marks it with that step; the middle step does not', async ({ page }) => {
  await open(page);
  await next(page).click();
  await expect(page.getByTestId('steps')).toHaveAttribute('data-step', '2');
  expect(await stored(page)).toBeNull();
  await next(page).click();
  await expect(page.getByTestId('steps')).toHaveAttribute('data-step', '3');
  await expect.poll(() => progress(page)).not.toBeNull();
  expect((await progress(page))!.topics[ID]!.lastStep).toBe(2);
});

test('an address that opens the last step does not mark it by itself', async ({ page }) => {
  await open(page, '&step=3');
  await expect(page.getByTestId('steps')).toHaveAttribute('data-step', '3');
  expect(await stored(page)).toBeNull();
});

test('after the first mark, going back updates the step and the first time is kept', async ({ page }) => {
  await open(page);
  await slide(page, 'a', 2);
  await expect.poll(() => progress(page)).not.toBeNull();
  const first = (await progress(page))!.topics[ID]!.viewedAt;
  await next(page).click();
  await expect.poll(async () => (await progress(page))!.topics[ID]!.lastStep).toBe(1);
  expect((await progress(page))!.topics[ID]!.viewedAt).toBe(first);
});

test('a second topic joins the first, and the last is the newest', async ({ page }) => {
  await open(page);
  await slide(page, 'a', 2);
  await expect.poll(() => progress(page)).not.toBeNull();
  await open(page, '', 'fractions');
  await page.locator('[data-scene-frame], [data-testid="scene-block"]').first().click({ position: { x: 10, y: 10 } });
  await expect.poll(async () => Object.keys((await progress(page))!.topics).length).toBe(2);
  const p = (await progress(page))!;
  expect(p.last).not.toBe(ID);
  expect(p.topics[ID]).toBeDefined();
});

test('marking a topic viewed makes no network call (FR-5.2)', async ({ page }) => {
  await open(page);
  const calls: string[] = [];
  page.on('request', (r) => calls.push(`${r.method()} ${r.url()}`));
  page.on('websocket', (w) => calls.push(`ws ${w.url()}`));
  await slide(page, 'a', 2);
  await next(page).click();
  await next(page).click();
  await expect.poll(() => progress(page)).not.toBeNull();
  await page.waitForTimeout(500);
  expect(calls.filter((c) => !c.includes('/_next/'))).toEqual([]);
});

test('a corrupt stored value is discarded: the page works and the next mark starts a fresh value', async ({ page }) => {
  await page.addInitScript((k) => window.localStorage.setItem(k, '{"v":1,"topics":'), KEY);
  await open(page);
  await expect(page.getByTestId('steps')).toBeVisible();
  await slide(page, 'a', 2);
  await expect.poll(async () => (await progress(page))?.last).toBe(ID);
});

test('a hostile stored value is discarded the same way', async ({ page }) => {
  await page.addInitScript((k) => window.localStorage.setItem(k, '{"v":1,"topics":{"__proto__":{"viewedAt":1,"lastStep":"x"}},"last":"nope"}'), KEY);
  await open(page);
  await slide(page, 'a', 2);
  await expect.poll(async () => (await progress(page))?.last).toBe(ID);
  expect(Object.keys((await progress(page))!.topics)).toEqual([ID]);
});

test('blocked storage: the page works and nothing is shown to the visitor', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('blocked');
      },
    });
  });
  await open(page);
  await slide(page, 'a', 2);
  await next(page).click();
  await expect(page.getByTestId('steps')).toHaveAttribute('data-step', '2');
  expect(errors).toEqual([]);
});

const SEED = JSON.stringify({ v: 1, topics: { 'geo-cone-volume': { viewedAt: '2026-11-28T00:00:00.000Z', lastStep: 1 }, 'alg-solve-steps': { viewedAt: '2026-11-28T00:00:00.000Z', lastStep: 0 } }, last: 'alg-solve-steps' });

test('Clear progress asks first; Keep and Escape leave the key; Clear confirmed deletes it and says so', async ({ page }) => {
  await page.addInitScript(([k, v]) => { if (!window.localStorage.getItem(k!)) window.localStorage.setItem(k!, v!); }, [KEY, SEED]);
  await page.goto('/en/dev/progress');
  await expect(page.getByTestId('mark-a').locator('[data-viewed]')).toBeVisible();
  await expect(page.getByTestId('mark-b').locator('[data-viewed]')).toBeVisible();
  await expect(page.getByTestId('clear-confirm')).toHaveCount(0);

  await page.getByTestId('clear-open').click();
  await expect(page.getByTestId('clear-progress')).toHaveAttribute('data-asking', 'true');
  await expect(page.getByRole('group', { name: /Clear the topics you have viewed/ })).toBeFocused();
  await page.getByTestId('clear-keep').click();
  await expect(page.getByTestId('clear-open')).toBeFocused();
  expect(await stored(page)).not.toBeNull();

  await page.getByTestId('clear-open').click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('clear-progress')).toHaveAttribute('data-asking', 'false');
  await expect(page.getByTestId('clear-open')).toBeFocused();
  expect(await stored(page)).not.toBeNull();

  await page.getByTestId('clear-open').click();
  await page.getByTestId('clear-confirm').click();
  expect(await stored(page)).toBeNull();
  await expect(page.getByTestId('clear-live')).toHaveText('Your progress on this device is cleared.');
  await expect(page.locator('[data-viewed]')).toHaveCount(0);
  await expect(page.getByTestId('clear-open')).toBeFocused();
});

test('Urdu: the words are Urdu and the buttons stay usable', async ({ page }) => {
  await page.goto('/ur/dev/progress');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByTestId('clear-open')).toHaveText('پیش رفت صاف کریں');
  await page.getByTestId('clear-open').click();
  await expect(page.getByTestId('clear-confirm')).toHaveText('صاف کریں');
  await expect(page.getByTestId('clear-keep')).toHaveText('رہنے دیں');
});

test('on a phone nothing overflows sideways', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/en/dev/progress');
  await page.getByTestId('clear-open').click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
});
