import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import en from '../../src/i18n/messages/en.json';
import ur from '../../src/i18n/messages/ur.json';
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE } from '../../src/i18n/locales';
import { NOTICE_KEY, STORAGE_ITEMS } from '../../src/lib/storage';
import { PROGRESS_KEY } from '../../src/features/progress';
import { THEME_KEY } from '../../src/lib/theme/resolve';
import { HINT_KEY } from '../../src/scenes/frame/hint';
import { TIER_KEY } from '../../src/scenes/solid3d/tier';

// Story 6.5: the list of what the site keeps in the browser is the one source the notice and the Privacy page read, and it must
// match the code: a new storage key that is not on the list fails here.

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : /\.(ts|tsx)$/.test(name) ? [path] : [];
  });

describe('STORAGE_ITEMS', () => {
  it('lists the one cookie and the keys the code really uses, with the names the code defines', () => {
    const keys = STORAGE_ITEMS.map((i) => i.key);
    expect(keys).toContain(LOCALE_COOKIE);
    expect(keys).toEqual(expect.arrayContaining([THEME_KEY, HINT_KEY, TIER_KEY, NOTICE_KEY, PROGRESS_KEY, 'vm.progress.off']));
    expect(new Set(keys).size).toBe(keys.length);
    expect(new Set(STORAGE_ITEMS.map((i) => i.id)).size).toBe(STORAGE_ITEMS.length);
  });
  it('has exactly one cookie, vm-locale, and it is essential', () => {
    const cookies = STORAGE_ITEMS.filter((i) => i.kind === 'cookie');
    expect(cookies.map((c) => c.key)).toEqual(['vm-locale']);
    expect(cookies[0]!.essential).toBe(true);
  });
  it('the cookie lasts one year, as the Privacy page and the notice say', () => expect(LOCALE_COOKIE_MAX_AGE).toBe(60 * 60 * 24 * 365));
  it('only the progress items are optional', () => {
    expect(STORAGE_ITEMS.filter((i) => !i.essential).map((i) => i.id)).toEqual(['progress', 'progressOff']);
  });
  it('every item has a purpose in both languages, and the language purpose names what the cookie is for', () => {
    for (const item of STORAGE_ITEMS) {
      expect((en.storage.purpose as Record<string, string>)[item.id], item.id).toBeTruthy();
      expect((ur.storage.purpose as Record<string, string>)[item.id], item.id).toBeTruthy();
    }
    expect(Object.keys(ur.storage.purpose).sort()).toEqual(Object.keys(en.storage.purpose).sort());
    expect(en.storage.purpose.language).toMatch(/only when you press the language button/);
    expect(en.storage.purpose.language).toMatch(/one year/);
    expect(en.storage.purpose.language).toMatch(/no personal data/);
  });
  it('the source uses no storage key that is not on the list (drift scan)', () => {
    const listed = new Set(STORAGE_ITEMS.map((i) => i.key));
    // Not storage: a Symbol registry name.
    const notStorage = new Set(['vm.localeObject']);
    const found = new Map<string, string>();
    for (const file of files('src')) {
      const text = readFileSync(file, 'utf8');
      for (const m of text.matchAll(/(?<!Symbol\.for\()['"`](vm\.[A-Za-z0-9_.]+)['"`]/g)) found.set(m[1]!, file);
      for (const m of text.matchAll(/(?:cookie|Cookie)[^\n]{0,80}['"`](vm-[a-z-]+)['"`]/g)) found.set(m[1]!, file);
    }
    const unlisted = [...found].filter(([key]) => !listed.has(key) && !notStorage.has(key)).map(([key, file]) => `${key} (${file})`);
    expect(unlisted).toEqual([]);
    // And the scan sees the keys it should, so it cannot pass by finding nothing.
    for (const key of ['vm.theme', 'vm.sceneHint', 'vm.tier', 'vm.progress.v1']) expect(found.has(key), key).toBe(true);
  });
  it('the only localStorage keys written are on the list: setItem calls use named keys or listed strings', () => {
    const listed = new Set(STORAGE_ITEMS.map((i) => i.key));
    for (const file of files('src')) {
      const text = readFileSync(file, 'utf8');
      for (const m of text.matchAll(/localStorage\.setItem\(\s*['"`]([^'"`]+)['"`]/g)) expect(listed.has(m[1]!), `${m[1]} in ${file}`).toBe(true);
    }
  });
});
