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

test('a plain wheel over the picture scrolls the page and marks nothing; Ctrl+wheel (a zoom) or a wheel while the picture has focus marks it', async ({ page }) => {
  await open(page);
  const picture = page.locator('[data-scene-frame]').first();
  const box = (await picture.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 120);
  await page.waitForTimeout(300);
  expect(await stored(page)).toBeNull();
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -120);
  await page.keyboard.up('Control');
  await expect.poll(() => progress(page)).not.toBeNull();
});

test('a wheel while the picture has focus marks it', async ({ page }) => {
  await open(page);
  const picture = page.locator('[data-scene-frame] [tabindex="0"]').first();
  await picture.focus();
  const box = (await picture.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 120);
  await expect.poll(() => progress(page)).not.toBeNull();
});

test('Escape in the picture marks nothing', async ({ page }) => {
  await open(page);
  await page.locator('[data-scene-frame] [tabindex="0"]').first().focus();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  expect(await stored(page)).toBeNull();
});

test('an address that carries slider values is not a view; changing one afterwards is', async ({ page }) => {
  await open(page, '&p.a=2&p.b=1');
  await expect(page.locator('#param-a')).toHaveValue('2');
  await page.waitForTimeout(400);
  expect(await stored(page)).toBeNull();
  await slide(page, 'a', 3);
  await expect.poll(() => progress(page)).not.toBeNull();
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

// ---- Story 6.2: the My progress page, through the harness page with the fixture catalog (3 algebra topics, 5 geometry topics) ----

const page62 = '/en/dev/my-progress';
const OFF_KEY = 'vm.progress.off';
const T0 = '2026-11-28T00:00:00.000Z';
const seed = (topics: Record<string, number>, last: string | null) =>
  JSON.stringify({ v: 1, topics: Object.fromEntries(Object.entries(topics).map(([id, lastStep]) => [id, { viewedAt: T0, lastStep }])), last });
const withSeed = (page: Page, raw: string) => page.addInitScript(([k, v]) => { if (!window.localStorage.getItem(k!)) window.localStorage.setItem(k!, v!); }, [KEY, raw]);
const state = (page: Page) => page.locator('[data-progress-state]');

test('My progress groups the viewed topics per category with counts, a bar and links', async ({ page }) => {
  await withSeed(page, seed({ 'alg-balance-scale': 0, 'alg-solve-steps': 1, 'geo-cone-volume': 2 }, 'geo-cone-volume'));
  await page.goto(page62);
  await expect(state(page)).toHaveAttribute('data-progress-state', 'viewed');
  await expect(page.getByTestId('progress-summary')).toHaveText('3 of 11 topics viewed');
  await expect(page.locator('[data-progress-group]')).toHaveCount(2);
  await expect(page.getByTestId('progress-count-algebra')).toHaveText('2 of 3 viewed');
  await expect(page.getByTestId('progress-count-geometry')).toHaveText('1 of 5 viewed');
  const bar = page.locator('[data-progress-group="algebra"] [role="progressbar"]');
  await expect(bar).toHaveAttribute('aria-valuenow', '2');
  await expect(bar).toHaveAttribute('aria-valuemax', '3');
  await expect(bar).toHaveAttribute('aria-label', /2 of 3 topics viewed/);
  await expect(page.locator('[data-progress-topic]')).toHaveCount(3);
  await expect(page.locator('[data-progress-topic="alg-solve-steps"]')).toHaveAttribute('href', '/en/topic/alg-solve-steps');
  await expect(page.locator('[data-progress-topic="alg-solve-steps"] [data-level="foundation"]')).toBeVisible();
});

test('Continue opens the last topic at the step the visitor was on', async ({ page }) => {
  await withSeed(page, seed({ 'alg-balance-scale': 0, 'geo-cone-volume': 2 }, 'geo-cone-volume'));
  await page.goto(page62);
  const link = page.locator('[data-continue-link]');
  await expect(link).toHaveAttribute('data-continue-link', 'geo-cone-volume');
  await expect(link).toHaveAttribute('href', '/en/topic/geo-cone-volume?step=3');
  await expect(page.getByTestId('progress-continue')).toContainText('Last topic:');
  await link.click();
  await expect(page).toHaveURL(/\/topic\/geo-cone-volume\?step=3/);
  await expect(page.getByTestId('steps')).toHaveAttribute('data-step', '3');
});

test('Continue for a topic left at its first step has no step in the address', async ({ page }) => {
  await withSeed(page, seed({ 'alg-balance-scale': 0 }, 'alg-balance-scale'));
  await page.goto(page62);
  await expect(page.locator('[data-continue-link]')).toHaveAttribute('href', '/en/topic/alg-balance-scale');
});

test('a stored id the catalog does not list is ignored, and as the last topic it gives no Continue', async ({ page }) => {
  await withSeed(page, seed({ 'alg-balance-scale': 0, 'stats-dice': 0, 'no-such-topic': 3 }, 'stats-dice'));
  await page.goto(page62);
  await expect(page.getByTestId('progress-summary')).toHaveText('1 of 11 topics viewed');
  await expect(page.locator('[data-progress-topic]')).toHaveCount(1);
  await expect(page.locator('[data-progress-topic="stats-dice"]')).toHaveCount(0);
  await expect(page.getByTestId('progress-continue')).toHaveCount(0);
});

test('nothing viewed: the empty state with a link to Topics, and no Clear button', async ({ page }) => {
  await page.goto(page62);
  await expect(state(page)).toHaveAttribute('data-progress-state', 'empty');
  await expect(page.getByText('You have not viewed any topic yet. Pick your first one.')).toBeVisible();
  await expect(page.getByTestId('progress-topics-link')).toHaveAttribute('href', '/en');
  await expect(page.getByTestId('clear-open')).toHaveCount(0);
});

test('progress off: the off state, a turn-on button, nothing written while it is off', async ({ page }) => {
  await page.goto(page62);
  await page.evaluate(([k, o, v]) => { window.localStorage.setItem(o!, '1'); window.localStorage.setItem(k!, v!); }, [KEY, OFF_KEY, seed({ 'alg-balance-scale': 0 }, 'alg-balance-scale')]);
  await page.reload();
  await expect(state(page)).toHaveAttribute('data-progress-state', 'off');
  await expect(page.getByText('Progress is off. Turn it on to see what you have viewed.')).toBeVisible();
  // Marking a topic while it is off writes nothing new (the old marks stay until the visitor turns progress off properly).
  await page.evaluate((k) => window.localStorage.removeItem(k), KEY);
  await open(page);
  await slide(page, 'a', 2);
  await next(page).click();
  await next(page).click();
  await page.waitForTimeout(300);
  expect(await stored(page)).toBeNull();
  expect(await page.evaluate((o) => window.localStorage.getItem(o), OFF_KEY)).toBe('1');
  // Turning it on removes the flag and shows the empty state.
  await page.goto(page62);
  await page.getByTestId('progress-turn-on').click();
  await expect(state(page)).toHaveAttribute('data-progress-state', 'empty');
  expect(await page.evaluate((o) => window.localStorage.getItem(o), OFF_KEY)).toBeNull();
  await open(page);
  await slide(page, 'a', 2);
  await expect.poll(() => progress(page)).not.toBeNull();
});

test('a topic marked in the topic page shows up on My progress', async ({ page }) => {
  await open(page, '', 'graph');
  await slide(page, 'a', 2);
  await expect.poll(() => progress(page)).not.toBeNull();
  await page.goto(page62);
  await expect(page.locator('[data-progress-topic="alg-quadratic-graph"]')).toBeVisible();
  await expect(page.locator('[data-continue-link]')).toHaveAttribute('data-continue-link', 'alg-quadratic-graph');
});

test('Clear progress on the page shows the empty state and deletes the key', async ({ page }) => {
  await withSeed(page, seed({ 'alg-balance-scale': 0 }, 'alg-balance-scale'));
  await page.goto(page62);
  await expect(state(page)).toHaveAttribute('data-progress-state', 'viewed');
  await page.getByTestId('clear-open').click();
  await page.getByTestId('clear-confirm').click();
  await expect(state(page)).toHaveAttribute('data-progress-state', 'empty');
  expect(await stored(page)).toBeNull();
  // Clear unmounted the list and its button: the page says so itself and puts focus on what is left.
  await expect(page.getByTestId('progress-cleared')).toHaveText('Your progress on this device is cleared.');
  await expect(state(page)).toBeFocused();
});

test('a corrupt stored value reads as nothing viewed and the page works', async ({ page }) => {
  await page.addInitScript((k) => window.localStorage.setItem(k, '{"v":1,"topics":'), KEY);
  await page.goto(page62);
  await expect(state(page)).toHaveAttribute('data-progress-state', 'empty');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('My progress');
});

test('blocked storage reads as nothing viewed and throws no error', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
  });
  await page.goto(page62);
  await expect(state(page)).toHaveAttribute('data-progress-state', 'empty');
  expect(errors).toEqual([]);
});

test('reading progress makes no network call', async ({ page }) => {
  await withSeed(page, seed({ 'alg-balance-scale': 0 }, 'alg-balance-scale'));
  await page.goto(page62);
  await page.waitForLoadState('networkidle');
  const calls: string[] = [];
  page.on('request', (r) => calls.push(`${r.method()} ${r.url()}`));
  await page.reload();
  await expect(state(page)).toHaveAttribute('data-progress-state', 'viewed');
  // Next prefetches the links it can see (a GET with `_rsc`, to this site); nothing else may leave, and nothing is posted.
  expect(calls.filter((c) => !c.includes('/_next/') && !c.endsWith('/en/dev/my-progress') && !c.includes('_rsc='))).toEqual([]);
  expect(calls.filter((c) => !c.startsWith('GET '))).toEqual([]);
});

test('Urdu: the page is Urdu and mirrors, the bars stay left to right', async ({ page }) => {
  await withSeed(page, seed({ 'alg-balance-scale': 0, 'geo-cone-volume': 1 }, 'geo-cone-volume'));
  await page.goto('/ur/dev/my-progress');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('میری پیش رفت');
  await expect(page.getByTestId('progress-summary')).toContainText('11');
  await expect(page.locator('[data-continue-link]')).toHaveAttribute('href', '/ur/topic/geo-cone-volume?step=2');
  const bar = page.locator('[role="progressbar"]').first();
  await expect(bar).not.toHaveAttribute('dir', 'ltr');
  // The fill starts at the reading start: in Urdu that is the right edge.
  const barBox = (await bar.boundingBox())!;
  const fillBox = (await bar.locator('div').first().boundingBox())!;
  expect(Math.abs(fillBox.x + fillBox.width - (barBox.x + barBox.width))).toBeLessThan(4);
});

test('on a phone with viewed topics nothing overflows sideways', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await withSeed(page, seed({ 'alg-balance-scale': 0, 'alg-solve-steps': 0, 'geo-cone-volume': 1, 'geo-cone-section': 0 }, 'geo-cone-volume'));
  await page.goto(page62);
  await expect(state(page)).toHaveAttribute('data-progress-state', 'viewed');
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
});

test('the real route and the footer link exist', async ({ page }) => {
  await page.goto('/en/progress');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('My progress');
  await page.goto('/en');
  await expect(page.locator('[data-footer-link="progress"]')).toHaveAttribute('href', '/en/progress');
});
