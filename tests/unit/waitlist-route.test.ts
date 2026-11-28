import { beforeEach, describe, expect, it, vi } from 'vitest';

// POST /api/waitlist with the server pieces mocked: what is limited first, what is quietly dropped, what is stored, and what
// comes back. Only the address is stored; a repeat is answered like a first time.
const state = vi.hoisted(() => ({
  limit: null as Response | null,
  limitCalls: [] as { name: string; limit: number; windowSeconds: number }[],
  saved: [] as string[],
  saveOk: true,
  order: [] as string[],
}));

vi.mock('@/server/ratelimit', () => ({
  ratelimit: async (_request: Request, rule: { name: string; limit: number; windowSeconds: number }) => {
    state.limitCalls.push(rule);
    state.order.push('limit');
    return state.limit;
  },
}));
vi.mock('@/server/waitlist', () => ({
  saveWaitlist: async (email: string) => {
    state.order.push('save');
    state.saved.push(email);
    return state.saveOk;
  },
}));

import { POST } from '../../src/app/api/waitlist/route';

const send = (body: unknown, headers: Record<string, string> = {}) =>
  POST(new Request('https://site.test/api/waitlist', { method: 'POST', headers: { origin: 'https://site.test', 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) }));
const good = { email: 'ali@example.com', consent: true, website: '', elapsedMs: 9000 };
const code = async (res: Response) => ((await res.json()) as { error: { code: string } }).error.code;

beforeEach(() => {
  state.limit = null;
  state.limitCalls = [];
  state.saved = [];
  state.saveOk = true;
  state.order = [];
});

describe('a good request', () => {
  it('is 204 with no body and no cache, and stores the address only', async () => {
    const res = await send({ ...good, email: '  Ali@Example.com ' });
    expect(res.status).toBe(204);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.text()).toBe('');
    expect(state.saved).toEqual(['Ali@Example.com']);
  });
  it('limits first, then stores; the limit is three in ten minutes', async () => {
    await send(good);
    expect(state.order).toEqual(['limit', 'save']);
    expect(state.limitCalls).toEqual([{ name: 'waitlist', limit: 3, windowSeconds: 600 }]);
  });
  it('a repeat is answered exactly like a first time (the database ignores it): the route cannot tell who is on the list', async () => {
    const a = await send(good);
    const b = await send({ ...good, email: 'ALI@example.com' });
    expect(b.status).toBe(a.status);
    expect([...b.headers.entries()].sort()).toEqual([...a.headers.entries()].sort());
    expect(state.saved).toHaveLength(2);
  });
  it('sets no cookie', async () => expect((await send(good)).headers.get('set-cookie')).toBeNull());
});

describe('consent and the address', () => {
  it.each([
    ['no consent', { ...good, consent: false }, 'consent_required'],
    ['a blank address', { ...good, email: '   ' }, 'email_required'],
    ['an address with a space', { ...good, email: 'a b@c.com' }, 'email_invalid'],
    ['an address with a header injection', { ...good, email: 'a@b.co\nBcc: x@y.zz' }, 'email_invalid'],
    ['an address with no domain dot', { ...good, email: 'a@localhost' }, 'email_invalid'],
  ])('%s is 400 %s and stores nothing', async (_name, body, expected) => {
    const res = await send(body);
    expect(res.status).toBe(400);
    expect(await code(res)).toBe(expected);
    expect(state.saved).toEqual([]);
  });
  it('consent is checked before the address: a missing box is named even when the address is bad', async () => {
    expect(await code(await send({ ...good, consent: false, email: '' }))).toBe('consent_required');
  });
});

describe('spam: the honeypot, the fill time and the limiter', () => {
  it('a filled honeypot is answered 204 and nothing is stored', async () => {
    const res = await send({ ...good, website: 'https://spam.example' });
    expect(res.status).toBe(204);
    expect(state.saved).toEqual([]);
  });
  it('under three seconds is answered 204 and nothing is stored; exactly three is fine', async () => {
    for (const elapsedMs of [0, 500, 2999]) expect((await send({ ...good, elapsedMs })).status).toBe(204);
    expect(state.saved).toEqual([]);
    await send({ ...good, elapsedMs: 3000 });
    expect(state.saved).toHaveLength(1);
  });
  it('a spam-like post is dropped even without consent: nothing is said to a bot', async () => {
    const res = await send({ ...good, consent: false, website: 'x' });
    expect(res.status).toBe(204);
  });
  it('past the limit it is the limiter answer (429) and the body is never read', async () => {
    state.limit = new Response(null, { status: 429, headers: { 'Retry-After': '90' } });
    const res = await send('not even json');
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('90');
    expect(state.order).toEqual(['limit']);
  });
});

describe('failures and bad bodies', () => {
  it('a store that fails is 503 (the visitor keeps the form)', async () => {
    state.saveOk = false;
    const res = await send(good);
    expect(res.status).toBe(503);
    expect(await code(res)).toBe('unavailable');
  });
  it.each([
    ['not JSON', 'not json'],
    ['an extra field (a language, a name)', { ...good, name: 'Ali' }],
    ['consent as text', { ...good, consent: 'true' }],
    ['no consent field', { email: 'a@b.co', elapsedMs: 5000 }],
    ['no email field', { consent: true, elapsedMs: 5000 }],
  ])('%s is a 400 and stores nothing', async (_name, body) => {
    expect((await send(body)).status).toBe(400);
    expect(state.saved).toEqual([]);
  });
  it('a body over 4 KB is refused', async () => {
    const res = await send({ ...good, website: 'x'.repeat(5000) });
    expect([400, 413]).toContain(res.status);
    expect(state.saved).toEqual([]);
  });
  it('a cross-origin post is refused', async () => {
    const res = await send(good, { origin: 'https://evil.test' });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(state.saved).toEqual([]);
  });
});
