import { beforeEach, describe, expect, it, vi } from 'vitest';

// POST /api/contact with the server pieces mocked: what is limited first, what is quietly dropped, what is stored, what is
// mailed, and what comes back. The message is stored before any mail, and a mail failure never changes the answer.
const state = vi.hoisted(() => ({
  limit: null as Response | null,
  limitCalls: [] as { name: string; limit: number; windowSeconds: number }[],
  saved: [] as { email: string | null; message: string; locale: string }[],
  saveId: 7 as number | null,
  mailed: [] as { email: string | null; message: string; locale: string }[],
  mailOk: true,
  mailThrows: false,
  marked: [] as number[],
  order: [] as string[],
}));

vi.mock('@/server/ratelimit', () => ({
  ratelimit: async (_request: Request, rule: { name: string; limit: number; windowSeconds: number }) => {
    state.limitCalls.push(rule);
    state.order.push('limit');
    return state.limit;
  },
}));
vi.mock('@/server/contact', () => ({
  saveContact: async (input: { email: string | null; message: string; locale: string }) => {
    state.order.push('save');
    state.saved.push(input);
    return state.saveId;
  },
  markEmailed: async (id: number) => {
    state.order.push('mark');
    state.marked.push(id);
  },
}));
vi.mock('@/server/mail', () => ({
  sendContactMail: async (input: { email: string | null; message: string; locale: string }) => {
    state.order.push('mail');
    state.mailed.push(input);
    if (state.mailThrows) throw new Error('mail down');
    return state.mailOk;
  },
}));

import { POST } from '../../src/app/api/contact/route';

const send = (body: unknown, headers: Record<string, string> = {}) =>
  POST(new Request('https://site.test/api/contact', { method: 'POST', headers: { origin: 'https://site.test', 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) }));
const good = { message: 'Your volume page is great', email: 'ali@example.com', locale: 'en', website: '', elapsedMs: 9000 };
const code = async (res: Response) => ((await res.json()) as { error: { code: string } }).error.code;

beforeEach(() => {
  state.limit = null;
  state.limitCalls = [];
  state.saved = [];
  state.saveId = 7;
  state.mailed = [];
  state.mailOk = true;
  state.mailThrows = false;
  state.marked = [];
  state.order = [];
});

describe('a message that is stored and mailed', () => {
  it('is 204 with no body and no cache; stores the cleaned text, the address and the language; mails it; marks it emailed', async () => {
    const res = await send({ ...good, message: '  Hello‮ there\n\n\n friend ' });
    expect(res.status).toBe(204);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.text()).toBe('');
    expect(state.saved).toEqual([{ email: 'ali@example.com', message: 'Hello there\n\nfriend', locale: 'en' }]);
    expect(state.mailed).toEqual(state.saved);
    expect(state.marked).toEqual([7]);
  });
  it('limits first, then stores, then mails: the message is safe before any mail goes out', async () => {
    await send(good);
    expect(state.order).toEqual(['limit', 'save', 'mail', 'mark']);
  });
  it('the limit is three posts in ten minutes', async () => {
    await send(good);
    expect(state.limitCalls).toEqual([{ name: 'contact', limit: 3, windowSeconds: 600 }]);
  });
  it('an empty address is stored as none; an Urdu message keeps its language', async () => {
    await send({ ...good, email: '', locale: 'ur', message: 'شکریہ' });
    expect(state.saved[0]).toEqual({ email: null, message: 'شکریہ', locale: 'ur' });
    await send({ message: 'no email field at all', locale: 'en', elapsedMs: 4000 });
    expect(state.saved[1]!.email).toBeNull();
  });
  it('text with markup is stored as text', async () => {
    await send({ ...good, message: '<img src=x onerror=alert(1)>' });
    expect(state.saved[0]!.message).toBe('<img src=x onerror=alert(1)>');
  });
});

describe('a mail failure never loses a message', () => {
  it('mail refused: still 204, stored, not marked', async () => {
    state.mailOk = false;
    const res = await send(good);
    expect(res.status).toBe(204);
    expect(state.saved).toHaveLength(1);
    expect(state.marked).toEqual([]);
  });
  it('mail throws: still 204, stored, not marked', async () => {
    state.mailThrows = true;
    const res = await send(good);
    expect(res.status).toBe(204);
    expect(state.saved).toHaveLength(1);
    expect(state.marked).toEqual([]);
  });
});

describe('a message that cannot be stored', () => {
  it('is 503, and nothing is mailed (the visitor keeps their text and tries again)', async () => {
    state.saveId = null;
    const res = await send(good);
    expect(res.status).toBe(503);
    expect(await code(res)).toBe('unavailable');
    expect(state.mailed).toEqual([]);
  });
});

describe('spam: the honeypot, the fill time and the limiter', () => {
  it('a filled honeypot is answered 204 and nothing is stored or mailed', async () => {
    const res = await send({ ...good, website: 'https://spam.example' });
    expect(res.status).toBe(204);
    expect(state.saved).toEqual([]);
    expect(state.mailed).toEqual([]);
  });
  it('a form sent in under three seconds is answered 204 and nothing is stored or mailed', async () => {
    for (const elapsedMs of [0, 500, 2999]) {
      const res = await send({ ...good, elapsedMs });
      expect(res.status).toBe(204);
    }
    expect(state.saved).toEqual([]);
    expect(state.mailed).toEqual([]);
  });
  it('exactly three seconds is fine', async () => {
    await send({ ...good, elapsedMs: 3000 });
    expect(state.saved).toHaveLength(1);
  });
  it('past the limit it is the limiter answer (429) and the body is never read', async () => {
    state.limit = new Response(null, { status: 429, headers: { 'Retry-After': '120' } });
    const res = await send('not even json');
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('120');
    expect(state.saved).toEqual([]);
    expect(state.order).toEqual(['limit']);
  });
});

describe('what is refused', () => {
  it.each([
    ['a blank message', { ...good, message: '   ' }, 'message_required'],
    ['invisible characters only', { ...good, message: '​‮' }, 'message_required'],
    ['a message over 2000 characters', { ...good, message: 'a'.repeat(2001) }, 'message_too_long'],
    ['an address with a space', { ...good, email: 'a b@c.com' }, 'email_invalid'],
    ['an address with a header injection', { ...good, email: 'a@b.co\nBcc: x@y.zz' }, 'email_invalid'],
    ['an address with no domain dot', { ...good, email: 'a@localhost' }, 'email_invalid'],
  ])('%s is 400 %s and stores nothing', async (_name, body, expected) => {
    const res = await send(body);
    expect(res.status).toBe(400);
    expect(await code(res)).toBe(expected);
    expect(state.saved).toEqual([]);
    expect(state.mailed).toEqual([]);
  });
  it.each([
    ['not JSON', 'not json'],
    ['an extra field', { ...good, role: 'admin' }],
    ['a missing language', { message: 'x', elapsedMs: 4000 }],
    ['a language that is not offered', { ...good, locale: 'fr' }],
  ])('%s is a 400 and stores nothing', async (_name, body) => {
    const res = await send(body);
    expect(res.status).toBe(400);
    expect(state.saved).toEqual([]);
  });
  it('a body over 8 KB is refused', async () => {
    const res = await send({ ...good, message: 'x'.repeat(9000) });
    expect([400, 413]).toContain(res.status);
    expect(state.saved).toEqual([]);
  });
  it('a cross-origin post is refused', async () => {
    const res = await send(good, { origin: 'https://evil.test' });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(state.saved).toEqual([]);
  });
});
