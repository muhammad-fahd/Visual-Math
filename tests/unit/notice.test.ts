import { beforeEach, describe, expect, it, vi } from 'vitest';
import { noticeShown, parseNoticeSetting } from '../../src/lib/notice';

// Story 6.5: whether the storage notice shows, by the STORAGE_NOTICE setting and the visitor's country (a mistyped setting never
// switches it off; an unknown country sees it), and the route that answers.

describe('parseNoticeSetting', () => {
  it.each([undefined, null, '', '   ', 'all', 'ALL', ' All '])('%j is all', (v) => expect(parseNoticeSetting(v)).toEqual({ mode: 'all' }));
  it.each(['none', 'NONE', ' none '])('%j is none', (v) => expect(parseNoticeSetting(v)).toEqual({ mode: 'none' }));
  it('a list of country codes is a set, upper-cased, spaces ignored', () => {
    expect(parseNoticeSetting('de,FR, gb ')).toEqual({ mode: 'countries', countries: new Set(['DE', 'FR', 'GB']) });
    expect(parseNoticeSetting('pk')).toEqual({ mode: 'countries', countries: new Set(['PK']) });
  });
  it('a two-letter word is a country code, even if it reads like a word: no is Norway', () => expect(parseNoticeSetting('no')).toEqual({ mode: 'countries', countries: new Set(['NO']) }));
  it.each(['maybe', 'de,xx1', 'de;fr', 'germany', 'de,,fr', 'de,', ',de', '1,2', 'off', 'false', 'DEU'])('%j is not a setting, so it is all (never off by a typo)', (v) => expect(parseNoticeSetting(v)).toEqual({ mode: 'all' }));
});

describe('noticeShown', () => {
  const countries = parseNoticeSetting('DE,FR');
  it('all shows to everyone, none to no one', () => {
    for (const c of ['US', 'DE', null, undefined, '']) {
      expect(noticeShown({ mode: 'all' }, c)).toBe(true);
      expect(noticeShown({ mode: 'none' }, c)).toBe(false);
    }
  });
  it('a country list shows to the listed countries, in any case, and hides from the others', () => {
    expect(noticeShown(countries, 'DE')).toBe(true);
    expect(noticeShown(countries, 'fr')).toBe(true);
    expect(noticeShown(countries, ' De ')).toBe(true);
    expect(noticeShown(countries, 'US')).toBe(false);
    expect(noticeShown(countries, 'PK')).toBe(false);
  });
  it('a missing or odd country shows it, the safe side', () => {
    for (const c of [null, undefined, '', '  ', 'XX1', 'GERMANY', '??']) expect(noticeShown(countries, c), String(c)).toBe(true);
  });
});

const state = vi.hoisted(() => ({ limit: null as Response | null, calls: [] as { name: string; limit: number; windowSeconds: number }[] }));
vi.mock('@/server/ratelimit', () => ({
  ratelimit: async (_request: Request, rule: { name: string; limit: number; windowSeconds: number }) => {
    state.calls.push(rule);
    return state.limit;
  },
}));
import { GET } from '../../src/app/api/notice/route';

const ask = (country?: string) => GET(new Request('https://site.test/api/notice', { headers: country ? { 'x-vercel-ip-country': country } : {} }));

describe('GET /api/notice', () => {
  beforeEach(() => {
    state.limit = null;
    state.calls = [];
    vi.unstubAllEnvs();
  });
  it('is limited first, answers JSON that is never cached, sets no cookie', async () => {
    const res = await ask('DE');
    expect(state.calls).toEqual([{ name: 'notice', limit: 60, windowSeconds: 600 }]);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('set-cookie')).toBeNull();
    expect(await res.json()).toEqual({ show: true });
  });
  it('with no setting everyone sees it', async () => {
    expect(await (await ask('US')).json()).toEqual({ show: true });
    expect(await (await ask()).json()).toEqual({ show: true });
  });
  it('none hides it; a list hides it from other countries and shows it to listed ones and to unknown ones', async () => {
    vi.stubEnv('STORAGE_NOTICE', 'none');
    expect(await (await ask('DE')).json()).toEqual({ show: false });
    vi.stubEnv('STORAGE_NOTICE', 'DE,FR');
    expect(await (await ask('de')).json()).toEqual({ show: true });
    expect(await (await ask('US')).json()).toEqual({ show: false });
    expect(await (await ask()).json()).toEqual({ show: true });
  });
  it('a mistyped setting shows it', async () => {
    vi.stubEnv('STORAGE_NOTICE', 'maybe');
    expect(await (await ask('US')).json()).toEqual({ show: true });
  });
  it('past the limit it is the limiter answer', async () => {
    state.limit = new Response(null, { status: 429, headers: { 'Retry-After': '30' } });
    const res = await ask('DE');
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('30');
  });
  it('the answer carries nothing about the visitor: only the one field', async () => {
    vi.stubEnv('STORAGE_NOTICE', 'DE');
    const body = (await (await ask('DE')).json()) as Record<string, unknown>;
    expect(Object.keys(body)).toEqual(['show']);
  });
});

describe('review fixes: a placeholder country, locales, mail failures', () => {
  it('a country of XX (unknown) or T1 (Tor) is no country: the notice shows in country mode', () => {
    const list = parseNoticeSetting('DE,FR');
    for (const c of ['XX', 'xx', 'T1', 't1', ' XX ']) expect(noticeShown(list, c), c).toBe(true);
    expect(noticeShown(list, 'US')).toBe(false);
  });
});
