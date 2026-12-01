import { existsSync } from 'node:fs';
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ usePathname: () => '/en/privacy' }));
import { AboutScreen, PrivacyScreen, SiteFooter, StorageNotice, TermsScreen } from '../../src/features/legal';
import en from '../../src/i18n/messages/en.json';
import ur from '../../src/i18n/messages/ur.json';
import { STORAGE_ITEMS } from '../../src/lib/storage';

// Story 6.5: the About, Privacy and Terms pages, the footer and the notice as server HTML, in both languages, and the words they use.

const html = (locale: 'en' | 'ur', screen: ComponentType) => renderToStaticMarkup(createElement(NextIntlClientProvider, { locale, messages: locale === 'en' ? en : ur, children: createElement(screen) }));
const sections = (out: string) => [...out.matchAll(/data-legal-section="(\w+)"/g)].map((m) => m[1]);

describe('About', () => {
  it('has one h1 and three short sections, with links to pages that exist (FR-12.3)', () => {
    const out = html('en', AboutScreen);
    expect(out.match(/<h1/g)).toHaveLength(1);
    expect(out).toContain('>About Visual Math</h1>');
    expect(sections(out)).toEqual(['what', 'free', 'more']);
    for (const to of ['help', 'faq', 'contact']) {
      expect(out).toContain(`href="/en/${to}"`);
      expect(existsSync(`src/app/[locale]/${to}/page.tsx`)).toBe(true);
    }
    expect(out).toContain('Visual Math is free for now.');
  });
  it('in Urdu the page is Urdu and links keep the language', () => {
    const out = html('ur', AboutScreen);
    expect(out).toContain(`>${ur.about.title}</h1>`);
    expect(out).toContain('href="/ur/help"');
  });
});

describe('Privacy', () => {
  it('has one h1 and the five sections in order', () => {
    const out = html('en', PrivacyScreen);
    expect(out.match(/<h1/g)).toHaveLength(1);
    expect(out).toContain('>Privacy</h1>');
    expect(sections(out)).toEqual(['device', 'server', 'never', 'helpers', 'choices']);
  });
  it('names the one cookie, vm-locale, with what it is for, next to every other item of browser storage (AD-17)', () => {
    const out = html('en', PrivacyScreen);
    expect(out).toContain('vm-locale');
    expect(out).toContain('Remembers your language. It is set only when you press the language button. It lasts one year. It holds no personal data.');
    for (const item of STORAGE_ITEMS) expect(out, item.key).toContain(`data-storage-item="${item.key}"`);
    expect(out.match(/data-storage-item=/g)).toHaveLength(STORAGE_ITEMS.length);
    expect(out).toContain('(cookie, essential)');
    expect(out).toContain('(browser storage, optional)');
  });
  it('says what the server keeps and for how long, as the architecture records it', () => {
    const out = html('en', PrivacyScreen);
    for (const s of ['the topic, the reason and your note', 'your email if you gave one', 'If you join the waiting list, we keep your email address until you ask us to remove it.', 'until we handle it, then 12 months', 'for one hour', '30 days', 'No ads. We do not sell your data.', 'third-party scripts or third-party fonts', 'European Union', 'Vercel', 'Supabase', 'Resend']) expect(out, s).toContain(s);
  });
  it('has the progress switch, on by default, and links to pages that exist', () => {
    const out = html('en', PrivacyScreen);
    expect(out).toContain('role="switch"');
    expect(out).toMatch(/role="switch"[^>]*checked|checked[^>]*role="switch"/);
    expect(out).toContain('Save my progress on this device');
    expect(out).toContain('href="/en/progress"');
    expect(out).toContain('href="/en/contact"');
  });
  it('makes no claim it cannot keep: no "no cookies", no claim of legal compliance', () => {
    const text = JSON.stringify([en.privacy, en.terms, en.about]).toLowerCase();
    expect(text).not.toMatch(/no cookies|cookie-free|gdpr|compliant|certified|guarantee/);
  });
  it('in Urdu the page is Urdu, the key names stay left to right, and every key is listed', () => {
    const out = html('ur', PrivacyScreen);
    expect(out).toContain(`>${ur.privacy.title}</h1>`);
    expect(out).toContain(ur.storage.purpose.language);
    expect(out.match(/<code dir="ltr"/g)).toHaveLength(STORAGE_ITEMS.length);
    for (const item of STORAGE_ITEMS) expect(out).toContain(`>${item.key}</code>`);
  });
});

describe('Terms', () => {
  it('has one h1 and five short sections, and links to Privacy', () => {
    const out = html('en', TermsScreen);
    expect(out.match(/<h1/g)).toHaveLength(1);
    expect(sections(out)).toEqual(['use', 'accuracy', 'promises', 'fair', 'changes']);
    expect(out).toContain('href="/en/privacy"');
    expect(out).toContain('Visual Math is free for now.');
  });
  it('in Urdu the page is Urdu', () => expect(html('ur', TermsScreen)).toContain(`>${ur.terms.title}</h1>`));
});

describe('the footer', () => {
  it('links the nine site pages in the page language, with a label', () => {
    for (const locale of ['en', 'ur'] as const) {
      const out = html(locale, SiteFooter);
      expect(out).toContain('<footer');
      expect(out).toContain(`aria-label="${(locale === 'en' ? en : ur).footer.label}"`);
      expect([...out.matchAll(/data-footer-link="(\w+)"/g)].map((m) => m[1])).toEqual(['home', 'help', 'faq', 'contact', 'progress', 'plans', 'about', 'privacy', 'terms']);
      expect(out).toContain(`href="/${locale}"`);
      for (const to of ['help', 'faq', 'contact', 'progress', 'plans', 'about', 'privacy', 'terms']) {
        expect(out).toContain(`href="/${locale}/${to}"`);
        expect(existsSync(`src/app/[locale]/${to}/page.tsx`)).toBe(true);
      }
    }
  });
});

describe('the notice as server HTML', () => {
  it('shows nothing before the browser has asked: the static page is the same for everyone', () => expect(html('en', StorageNotice)).toBe(''));
});

describe('the words', () => {
  const ns = ['about', 'privacy', 'terms', 'storage', 'notice', 'footer'] as const;
  const flat = (o: unknown, prefix = ''): Record<string, string> =>
    Object.fromEntries(Object.entries(o as Record<string, unknown>).flatMap(([k, v]) => (typeof v === 'string' ? [[`${prefix}${k}`, v]] : Object.entries(flat(v, `${prefix}${k}.`)))));
  it('every key exists in both languages', () => {
    for (const n of ns) expect(Object.keys(flat(ur[n])).sort(), n).toEqual(Object.keys(flat(en[n])).sort());
    expect(typeof ur.faq.trackLink).toBe('string');
  });
  it('English has no exclamation mark; Urdu has none, no empty text, and is not the English', () => {
    for (const n of ns) {
      for (const [k, v] of Object.entries(flat(en[n]))) expect(v, `${n}.${k}`).not.toContain('!');
      for (const [k, v] of Object.entries(flat(ur[n]))) {
        expect(v.trim().length, `${n}.${k}`).toBeGreaterThan(0);
        expect(v, `${n}.${k}`).not.toMatch(/[!！]/);
        expect(v, `${n}.${k}`).toMatch(/[؀-ۿ]/);
      }
    }
  });
  it('the FAQ answer about tracking links to Privacy', async () => {
    const { FaqScreen } = await import('../../src/features/help');
    expect(html('en', FaqScreen)).toContain('href="/en/privacy"');
    expect(html('ur', FaqScreen)).toContain('href="/ur/privacy"');
  });
});
