import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import en from '../../src/i18n/messages/en.json';
import ur from '../../src/i18n/messages/ur.json';
import { ClearProgress, PROGRESS_EVENT, PROGRESS_KEY, clearProgress, markViewed, parseProgress, serializeProgress, viewedIds, withViewed } from '../../src/features/progress';

// Story 6.1: the viewed marks on the device (FR-5.1, 5.2, 5.4, AD-18): the value is checked whole by hand, the writer keeps the
// first time, a hostile id is data, blocked storage is silent, nothing touches the network, Clear deletes the key.

const T = '2026-11-28T10:00:00.000Z';
const value = (topics: unknown, last: unknown = null, v: unknown = 1) => JSON.stringify({ v, topics, last });

describe('parseProgress: the whole value or nothing', () => {
  it('reads a valid value', () => {
    const p = parseProgress(value({ a: { viewedAt: T, lastStep: 2 }, b: { viewedAt: T, lastStep: 0 } }, 'a'))!;
    expect([...p.topics.keys()]).toEqual(['a', 'b']);
    expect(p.topics.get('a')).toEqual({ viewedAt: T, lastStep: 2 });
    expect(p.last).toBe('a');
  });
  it('an empty value is valid and has no last', () => {
    expect(parseProgress(value({}))!.last).toBeNull();
    expect(parseProgress(JSON.stringify({ v: 1, topics: {} }))!.topics.size).toBe(0);
  });
  const big = Object.fromEntries(Array.from({ length: 5001 }, (_, i) => [`t${i}`, { viewedAt: T, lastStep: 0 }]));
  it.each([
    ['nothing stored', null],
    ['an empty string', ''],
    ['not JSON', '{"v":1,"topics":'],
    ['a number', '5'],
    ['null', 'null'],
    ['a list', '[]'],
    ['another version', value({ a: { viewedAt: T, lastStep: 0 } }, null, 2)],
    ['no version', JSON.stringify({ topics: {} })],
    ['topics as a list', value([{ viewedAt: T, lastStep: 0 }])],
    ['topics as text', value('a')],
    ['an entry that is text', value({ a: 'viewed' })],
    ['an entry without a time', value({ a: { lastStep: 0 } })],
    ['a time that is a number', value({ a: { viewedAt: 1764288000000, lastStep: 0 } })],
    ['an entry without a step', value({ a: { viewedAt: T } })],
    ['a negative step', value({ a: { viewedAt: T, lastStep: -1 } })],
    ['a fractional step', value({ a: { viewedAt: T, lastStep: 1.5 } })],
    ['a step that is text', value({ a: { viewedAt: T, lastStep: '2' } })],
    ['an enormous step', value({ a: { viewedAt: T, lastStep: 1e9 } })],
    ['an empty id', value({ '': { viewedAt: T, lastStep: 0 } })],
    ['an id over 200 characters', value({ ['x'.repeat(201)]: { viewedAt: T, lastStep: 0 } })],
    ['a time over 64 characters', value({ a: { viewedAt: 'x'.repeat(65), lastStep: 0 } })],
    ['a last that names no topic', value({ a: { viewedAt: T, lastStep: 0 } }, 'b')],
    ['a last that is a number', value({ a: { viewedAt: T, lastStep: 0 } }, 3)],
    ['5001 topics', value(big)],
  ])('discards the whole value when it is %s', (_name, raw) => expect(parseProgress(raw as string | null)).toBeNull());
  it('5000 topics are fine', () => {
    const ok = Object.fromEntries(Array.from({ length: 5000 }, (_, i) => [`t${i}`, { viewedAt: T, lastStep: 0 }]));
    expect(parseProgress(value(ok))!.topics.size).toBe(5000);
  });
  it('viewedIds is the ids of a valid value and nothing of an invalid one', () => {
    expect([...viewedIds(value({ a: { viewedAt: T, lastStep: 0 } }))]).toEqual(['a']);
    expect(viewedIds('{nope').size).toBe(0);
    expect(viewedIds(value({ a: { viewedAt: T, lastStep: 0 }, b: 'bad' })).size).toBe(0);
  });
  it('the key is the one the architecture names', () => expect(PROGRESS_KEY).toBe('vm.progress.v1'));
});

describe('a hostile id is plain data', () => {
  it('__proto__, constructor and toString read and write as ids and change no prototype', () => {
    const raw = '{"v":1,"topics":{"__proto__":{"viewedAt":"x","lastStep":0},"constructor":{"viewedAt":"y","lastStep":1}},"last":"__proto__"}';
    const p = parseProgress(raw)!;
    expect([...p.topics.keys()]).toEqual(['__proto__', 'constructor']);
    expect(p.last).toBe('__proto__');
    expect(({} as Record<string, unknown>).viewedAt).toBeUndefined();
    const next = withViewed(p, 'toString', 3, new Date(T));
    const text = serializeProgress(next);
    expect(JSON.parse(text).topics.toString).toEqual({ viewedAt: T, lastStep: 3 });
    expect(Object.keys(JSON.parse(text).topics)).toEqual(['__proto__', 'constructor', 'toString']);
    expect(({} as Record<string, unknown>).lastStep).toBeUndefined();
    expect(parseProgress(text)!.topics.size).toBe(3);
  });
});

describe('withViewed: the first time is kept, the step and the last follow', () => {
  it('a new topic gets now; a second visit keeps the first time and moves the step and last', () => {
    const one = withViewed(null, 'a', 0, new Date(T));
    expect(one.topics.get('a')).toEqual({ viewedAt: T, lastStep: 0 });
    expect(one.last).toBe('a');
    const two = withViewed(one, 'b', 2, new Date('2026-11-29T00:00:00.000Z'));
    const again = withViewed(two, 'a', 4, new Date('2026-11-30T00:00:00.000Z'));
    expect(again.topics.get('a')).toEqual({ viewedAt: T, lastStep: 4 });
    expect(again.topics.get('b')!.viewedAt).toBe('2026-11-29T00:00:00.000Z');
    expect(again.last).toBe('a');
    expect(one.topics.get('a')!.lastStep).toBe(0); // the old value is not changed
  });
  it('the step is a whole number from 0 to 1000', () => {
    expect(withViewed(null, 'a', -3, new Date(T)).topics.get('a')!.lastStep).toBe(0);
    expect(withViewed(null, 'a', 2.9, new Date(T)).topics.get('a')!.lastStep).toBe(2);
    expect(withViewed(null, 'a', 1e9, new Date(T)).topics.get('a')!.lastStep).toBe(1000);
  });
});

// A fake `window` with a storage and the one event, and a `fetch` that fails the test: marking is local only.
function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}
let heard = 0;
let network = 0;
function install(storage: unknown) {
  heard = 0;
  network = 0;
  const target = new EventTarget();
  target.addEventListener(PROGRESS_EVENT, () => heard++);
  vi.stubGlobal('window', { localStorage: storage, dispatchEvent: (e: Event) => target.dispatchEvent(e) });
  vi.stubGlobal('fetch', () => {
    network++;
    return Promise.reject(new Error('no network'));
  });
  vi.stubGlobal('XMLHttpRequest', function () {
    network++;
  });
  vi.stubGlobal('navigator', { sendBeacon: () => ((network++), false) });
}
beforeEach(() => vi.unstubAllGlobals());
afterEach(() => vi.unstubAllGlobals());

describe('markViewed and clearProgress on the device', () => {
  it('writes one value under the one key, tells this tab, and makes no network call', () => {
    const s = fakeStorage();
    install(s);
    markViewed('geo-cone-volume', 1, new Date(T));
    expect([...s.data.keys()]).toEqual([PROGRESS_KEY]);
    expect(JSON.parse(s.data.get(PROGRESS_KEY)!)).toEqual({ v: 1, topics: { 'geo-cone-volume': { viewedAt: T, lastStep: 1 } }, last: 'geo-cone-volume' });
    expect(heard).toBe(1);
    expect(network).toBe(0);
  });
  it('a second topic joins the first and the first time is kept', () => {
    const s = fakeStorage();
    install(s);
    markViewed('a', 0, new Date(T));
    markViewed('b', 2, new Date('2026-11-29T00:00:00.000Z'));
    markViewed('a', 3, new Date('2026-11-30T00:00:00.000Z'));
    const p = parseProgress(s.data.get(PROGRESS_KEY)!)!;
    expect(p.topics.get('a')).toEqual({ viewedAt: T, lastStep: 3 });
    expect(p.topics.get('b')!.lastStep).toBe(2);
    expect(p.last).toBe('a');
    expect(network).toBe(0);
  });
  it.each([['not JSON', '{"v":1,"topics":'], ['a hostile shape', '{"v":1,"topics":[1,2]}'], ['another version', '{"v":9}']])('a value that is %s is replaced by a fresh one', (_n, bad) => {
    const s = fakeStorage({ [PROGRESS_KEY]: bad });
    install(s);
    markViewed('a', 0, new Date(T));
    expect([...parseProgress(s.data.get(PROGRESS_KEY)!)!.topics.keys()]).toEqual(['a']);
  });
  it('an empty or over-long id is not stored', () => {
    const s = fakeStorage();
    install(s);
    markViewed('', 0);
    markViewed('x'.repeat(201), 0);
    expect(s.data.size).toBe(0);
    expect(heard).toBe(0);
  });
  it('blocked or full storage is silent: nothing thrown, nobody told', () => {
    install({ getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); }, removeItem: () => { throw new Error('blocked'); } });
    expect(() => markViewed('a', 0)).not.toThrow();
    expect(() => clearProgress()).not.toThrow();
    expect(heard).toBe(0);
    vi.unstubAllGlobals();
    const full = fakeStorage();
    full.setItem = () => { throw new Error('quota'); };
    install(full);
    expect(() => markViewed('a', 0)).not.toThrow();
    expect(heard).toBe(0);
  });
  it('a window whose localStorage getter throws is silent too', () => {
    install(null);
    vi.stubGlobal('window', Object.defineProperty({ dispatchEvent: () => true }, 'localStorage', { get() { throw new Error('denied'); } }));
    expect(() => markViewed('a', 0)).not.toThrow();
    expect(() => clearProgress()).not.toThrow();
  });
  it('clearProgress deletes the key, tells this tab, and leaves other keys alone', () => {
    const s = fakeStorage({ [PROGRESS_KEY]: value({ a: { viewedAt: T, lastStep: 0 } }, 'a'), 'vm.theme': 'dark' });
    install(s);
    clearProgress();
    expect(s.data.has(PROGRESS_KEY)).toBe(false);
    expect(s.data.get('vm.theme')).toBe('dark');
    expect(heard).toBe(1);
    expect(network).toBe(0);
  });
});

describe('ClearProgress', () => {
  const html = (locale: 'en' | 'ur') => renderToString(createElement(NextIntlClientProvider, { locale, messages: locale === 'en' ? en : ur, children: createElement(ClearProgress) }));
  it('starts as one button; the question and the confirmation come only after it is pressed', () => {
    const out = html('en');
    expect(out).toContain('data-testid="clear-open"');
    expect(out).toContain('Clear progress');
    expect(out).not.toContain('clear-confirm');
    expect(out).toContain('role="status"');
  });
  it('says its words in Urdu', () => expect(html('ur')).toContain(ur.progress.clear));
  it('every new word exists in both languages', () => expect(Object.keys(ur.progress).sort()).toEqual(Object.keys(en.progress).sort()));
});

describe('review fixes: the limit, the boolean, the order', () => {
  it('at the limit of topics the one viewed longest ago makes room, so the value stays valid', () => {
    const topics = Object.fromEntries(Array.from({ length: 5000 }, (_, i) => [`t${i}`, { viewedAt: `2026-01-01T00:00:${String(i % 60).padStart(2, '0')}.${String(i).padStart(4, '0')}Z`, lastStep: 0 }]));
    const full = parseProgress(JSON.stringify({ v: 1, topics, last: 't0' }))!;
    expect(full.topics.size).toBe(5000);
    const oldest = [...full.topics].sort((a, b) => (a[1].viewedAt < b[1].viewedAt ? -1 : 1))[0]![0];
    const next = withViewed(full, 'brand-new', 1, new Date('2026-11-28T00:00:00.000Z'));
    expect(next.topics.size).toBe(5000);
    expect(next.topics.has('brand-new')).toBe(true);
    expect(next.topics.has(oldest)).toBe(false);
    expect(parseProgress(serializeProgress(next))).not.toBeNull();
    // A topic already there is updated, nothing is evicted.
    const again = withViewed(full, 't5', 2, new Date('2026-11-28T00:00:00.000Z'));
    expect(again.topics.size).toBe(5000);
    expect(again.topics.has(oldest)).toBe(true);
  });
  it('markViewed says whether it wrote: true when written, false when off, blocked, or the id is not storable', () => {
    const s = fakeStorage();
    install(s);
    expect(markViewed('a', 0, new Date(T))).toBe(true);
    expect(markViewed('', 0)).toBe(false);
    expect(markViewed('x'.repeat(201), 0)).toBe(false);
    s.data.set('vm.progress.off', '1');
    expect(markViewed('b', 0)).toBe(false);
    s.data.delete('vm.progress.off');
    s.setItem = () => {
      throw new Error('quota');
    };
    expect(markViewed('c', 0)).toBe(false);
  });
});
