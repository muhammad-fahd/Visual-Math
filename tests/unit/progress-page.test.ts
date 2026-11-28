import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ usePathname: () => '/en/progress' }));
import { PROGRESS_KEY, PROGRESS_OFF_KEY, ProgressScreen, isProgressOff, markViewed, parseProgress, setProgressOff } from '../../src/features/progress';
import { buildProgressData, groupProgress, type DeviceProgress, type ProgressData } from '../../src/lib/progress';
import { buildCatalog, type CatalogRows, type TopicRow, type TreeRow } from '../../src/lib/topic-schema/catalog';
import en from '../../src/i18n/messages/en.json';
import ur from '../../src/i18n/messages/ur.json';

// Story 6.2: the My progress page: the model (published topics per category, viewed ones grouped, Continue), the "progress off"
// setting, and the page as server HTML (it says nothing about the device until the browser reads it).

const NOW = new Date('2026-11-28T00:00:00Z');
const tree = (id: string, parent: string | null, position = 1): TreeRow => ({ id, parent, nameEn: id.toUpperCase(), nameUr: `${id}-ur`, position });
const topic = (id: string, chapter: string, level: 'foundation' | 'intermediate' | 'advanced' = 'foundation', live = true): TopicRow => ({
  id,
  chapter,
  level,
  chapterOrder: 1,
  publishedHash: live ? `sha256:${'a'.repeat(64)}` : null,
  deleted: false,
  everPublished: true,
  meta: live ? { title: { en: `${id} title`, ur: `${id} عنوان` }, summary: { en: 's', ur: 's' }, tags: { en: ['t'], ur: ['ٹ'] }, estimatedMinutes: 7, prerequisites: [] } : null,
});
const rows = (topics: TopicRow[]): CatalogRows => ({
  categories: [tree('a', null, 1), tree('b', null, 2), tree('empty', null, 3)],
  subcategories: [tree('sa', 'a'), tree('sb', 'b'), tree('se', 'empty')],
  chapters: [tree('ca1', 'sa', 1), tree('ca2', 'sa', 2), tree('cb1', 'sb', 1)],
  topics,
});
const catalog = (t: TopicRow[]) => buildCatalog(rows(t), NOW).catalog;
const TOPICS = [topic('a1', 'ca1'), topic('a2', 'ca1'), topic('a3', 'ca2', 'advanced'), topic('b1', 'cb1', 'intermediate'), topic('gone', 'cb1', 'foundation', false)];
const data = (): ProgressData => buildProgressData(catalog(TOPICS), 'en');

const T = '2026-11-28T10:00:00.000Z';
const device = (ids: Record<string, number>, last: string | null): DeviceProgress => ({
  topics: new Map(Object.entries(ids).map(([id, lastStep]) => [id, { viewedAt: T, lastStep }])),
  last,
});

describe('buildProgressData: the published topics per category, in reading order', () => {
  it('lists each category with its published topics and leaves out an empty category and an unpublished topic', () => {
    const d = data();
    expect(d.categories.map((c) => c.id)).toEqual(['a', 'b']);
    expect(d.categories[0]!.topics.map((t) => t.id)).toEqual(['a1', 'a2', 'a3']);
    expect(d.categories[1]!.topics.map((t) => t.id)).toEqual(['b1']);
    expect(d.categories[0]!.topics[2]).toEqual({ id: 'a3', title: 'a3 title', level: 'advanced', minutes: 7 });
  });
  it('names and titles come in the visitor language', () => {
    const d = buildProgressData(catalog(TOPICS), 'ur');
    expect(d.categories[0]!.name).toBe('a-ur');
    expect(d.categories[0]!.topics[0]!.title).toBe('a1 عنوان');
  });
  it('an empty catalog has no categories', () => expect(buildProgressData(catalog([]), 'en').categories).toEqual([]));
});

describe('groupProgress: viewed topics per category, counts and Continue', () => {
  it('groups the viewed topics with counts and the overall total', () => {
    const s = groupProgress(data(), device({ a1: 0, a3: 1, b1: 0 }, 'b1'), 'en');
    expect(s.total).toBe(4);
    expect(s.viewed).toBe(3);
    expect(s.groups.map((g) => [g.id, g.viewed, g.total, g.topics.map((t) => t.id)])).toEqual([['a', 2, 3, ['a1', 'a3']], ['b', 1, 1, ['b1']]]);
  });
  it('Continue opens the last topic at its step (counted from 1 in the address), and with no step when it was the first', () => {
    const s = groupProgress(data(), device({ a1: 0, a3: 2 }, 'a3'), 'en');
    expect(s.continueTo).toEqual({ id: 'a3', title: 'a3 title', step: 2, href: '/en/topic/a3?step=3' });
    const first = groupProgress(data(), device({ a1: 0 }, 'a1'), 'ur');
    expect(first.continueTo!.href).toBe('/ur/topic/a1');
  });
  it('a stored id the catalog does not list is ignored: not counted, not listed, and no Continue when it is the last', () => {
    const s = groupProgress(data(), device({ a1: 0, gone: 3, 'never-existed': 0 }, 'gone'), 'en');
    expect(s.viewed).toBe(1);
    expect(s.groups.flatMap((g) => g.topics.map((t) => t.id))).toEqual(['a1']);
    expect(s.continueTo).toBeNull();
  });
  it('nothing viewed: no groups and no Continue', () => {
    for (const p of [null, device({}, null)]) {
      const s = groupProgress(data(), p, 'en');
      expect(s.viewed).toBe(0);
      expect(s.groups).toEqual([]);
      expect(s.continueTo).toBeNull();
    }
  });
  it('a category with no viewed topic is not listed, and each viewed topic counts once', () => {
    const s = groupProgress(data(), device({ b1: 0 }, 'b1'), 'en');
    expect(s.groups.map((g) => g.id)).toEqual(['b']);
    expect(s.total).toBe(4);
  });
});

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
}
let heard = 0;
function install(storage: unknown) {
  heard = 0;
  const target = new EventTarget();
  target.addEventListener('vm-progress', () => heard++);
  vi.stubGlobal('window', { localStorage: storage, dispatchEvent: (e: Event) => target.dispatchEvent(e) });
}
afterEach(() => vi.unstubAllGlobals());

describe('the "progress off" setting', () => {
  const saved = JSON.stringify({ v: 1, topics: { a1: { viewedAt: T, lastStep: 0 } }, last: 'a1' });
  it('is on by default; turning it off sets the flag, deletes the marks and tells this tab', () => {
    const s = fakeStorage({ [PROGRESS_KEY]: saved, 'vm.theme': 'dark' });
    install(s);
    expect(isProgressOff()).toBe(false);
    setProgressOff(true);
    expect(isProgressOff()).toBe(true);
    expect(s.data.get(PROGRESS_OFF_KEY)).toBe('1');
    expect(s.data.has(PROGRESS_KEY)).toBe(false);
    expect(s.data.get('vm.theme')).toBe('dark');
    expect(heard).toBe(1);
  });
  it('while it is off, marking a topic writes nothing', () => {
    const s = fakeStorage({ [PROGRESS_OFF_KEY]: '1' });
    install(s);
    markViewed('a1', 0, NOW);
    expect(s.data.has(PROGRESS_KEY)).toBe(false);
    expect(heard).toBe(0);
  });
  it('turning it on removes the flag; marking works again', () => {
    const s = fakeStorage({ [PROGRESS_OFF_KEY]: '1' });
    install(s);
    setProgressOff(false);
    expect(s.data.has(PROGRESS_OFF_KEY)).toBe(false);
    markViewed('a1', 0, NOW);
    expect(parseProgress(s.data.get(PROGRESS_KEY)!)!.topics.has('a1')).toBe(true);
  });
  it('any value but 1 means on, and blocked storage is silent', () => {
    install(fakeStorage({ [PROGRESS_OFF_KEY]: 'yes' }));
    expect(isProgressOff()).toBe(false);
    install({ getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => { throw new Error('blocked'); } });
    expect(isProgressOff()).toBe(false);
    expect(() => setProgressOff(true)).not.toThrow();
    expect(heard).toBe(0);
  });
});

const html = (locale: 'en' | 'ur', d: ProgressData) => renderToString(createElement(NextIntlClientProvider, { locale, messages: locale === 'en' ? en : ur, children: createElement(ProgressScreen, { data: d }) }));

describe('the page as server HTML', () => {
  it('says only the heading before the browser reads the device: busy, no empty state, no groups', () => {
    const out = html('en', data());
    expect(out).toContain('My progress');
    expect(out).toContain('aria-busy="true"');
    expect(out).toContain('data-progress-state="loading"');
    expect(out).not.toContain('You have not viewed any topic yet');
    expect(out).not.toContain('data-progress-group');
    expect(out).not.toContain('clear-progress');
  });
  it('with no topics at all it says so', () => {
    const out = html('en', { categories: [] });
    expect(out).toContain('No topics yet, so there is nothing to track.');
    expect(out).toContain('data-progress-state="no-topics"');
  });
  it('in Urdu the heading is Urdu', () => expect(html('ur', data())).toContain(ur.progress.title));
  it('every new word exists in both languages', () => {
    expect(Object.keys(ur.progress).sort()).toEqual(Object.keys(en.progress).sort());
    expect(typeof ur.home.progressLink).toBe('string');
    expect(Object.keys(ur.home).sort()).toEqual(Object.keys(en.home).sort());
  });
});
