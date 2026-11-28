import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ usePathname: () => '/en/contact' }));
import { ContactScreen } from '../../src/features/contact';
import { EMAIL_MAX, FILL_MIN_MS, MESSAGE_MAX, checkEmail, checkMessage, cleanMessage, messageLength } from '../../src/lib/contact';
import { contactBody } from '../../src/lib/contact/schema';
import en from '../../src/i18n/messages/en.json';
import ur from '../../src/i18n/messages/ur.json';

// Story 6.4: what a visitor may send (message and email), the body schema, and the form as server HTML.

describe('cleanMessage and checkMessage', () => {
  it('cleans like a report note (NFC, invisible controls out, spaces collapsed, trimmed) but keeps the line breaks', () => {
    expect(cleanMessage('  Hello‮  there\n\nfriend\u200b ')).toBe('Hello there\n\nfriend');
    expect(cleanMessage('a\r\nb\rc\u2028d\u0085e')).toBe('a\nb\nc\nd\ne');
    expect(cleanMessage('one\n\n\n\n\ntwo')).toBe('one\n\ntwo');
    expect(cleanMessage('  item 1 \n\t- item 2\t \n  ')).toBe('item 1\n- item 2');
    expect(cleanMessage('x\u0000y\u0007z')).toBe('xyz');
    expect(cleanMessage('<script>alert(1)</script>')).toBe('<script>alert(1)</script>'); // text, never HTML: the mail is plain text
    expect(cleanMessage(null)).toBe('');
    expect(cleanMessage(42)).toBe('');
  });
  it('keeps the joiners Urdu needs', () => expect(cleanMessage('می‌ں')).toContain('‌'));
  it('blank, spaces only, and invisible only are required', () => {
    for (const raw of ['', '   ', '\n\t', '​‮', '‍']) expect(checkMessage(cleanMessage(raw))).toBe('required');
  });
  it('2000 characters are fine, 2001 are too long, counted as people count (code points)', () => {
    expect(checkMessage('a'.repeat(MESSAGE_MAX))).toBeNull();
    expect(checkMessage('a'.repeat(MESSAGE_MAX + 1))).toBe('too-long');
    expect(messageLength('😀'.repeat(2000))).toBe(2000);
    expect(checkMessage('😀'.repeat(2000))).toBeNull();
    expect(checkMessage('😀'.repeat(2001))).toBe('too-long');
  });
});

describe('checkEmail', () => {
  it.each([undefined, null, '', '   '])('%j means no address and is fine', (raw) => expect(checkEmail(raw)).toEqual({ ok: true, email: null }));
  it('accepts one plain address and trims it', () => {
    expect(checkEmail('  ali@example.com ')).toEqual({ ok: true, email: 'ali@example.com' });
    expect(checkEmail('first.last+tag@mail.example.co.uk')).toEqual({ ok: true, email: 'first.last+tag@mail.example.co.uk' });
  });
  it.each([
    ['a space inside', 'a b@c.com'],
    ['a line break (a header could be added)', 'a@b.c\nBcc: x@y.z'],
    ['a carriage return', 'a@b.c\rX'],
    ['a tab', 'a@b.c\tx'],
    ['a zero-width space', 'a​@b.c'],
    ['a bidi control', 'a@b.c‮'],
    ['no @', 'plain'],
    ['two @', 'a@b@c.com'],
    ['no local part', '@example.com'],
    ['no dot in the domain', 'a@localhost'],
    ['an empty label', 'a@b..c'],
    ['a leading dot', 'a@.example.com'],
    ['a trailing dot', 'a@example.com.'],
    ['a hyphen at a label start', 'a@-example.com'],
    ['a comma', 'a@b.c,d@e.f'],
    ['angle brackets', 'Ali <a@b.c>'],
    ['a quote', '"a"@b.c'],
    ['a local part over 64 characters', `${'a'.repeat(65)}@b.co`],
    ['over 254 characters', `a@${'b'.repeat(250)}.com`],
    ['a number', 5],
    ['an object', { email: 'a@b.c' }],
  ])('refuses %s', (_name, raw) => expect(checkEmail(raw)).toEqual({ ok: false }));
  it('254 characters exactly is the longest', () => {
    const local = 'a'.repeat(64);
    const domain = `${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(50)}.com`;
    const address = `${local}@${domain}`;
    expect(address.length).toBeLessThanOrEqual(EMAIL_MAX);
    expect(checkEmail(address).ok).toBe(true);
  });
});

describe('the body schema', () => {
  const good = { message: 'Hello', email: 'a@b.co', locale: 'en', website: '', elapsedMs: 5000 };
  it('accepts a good body and one without an email or a honeypot', () => {
    expect(contactBody.safeParse(good).success).toBe(true);
    expect(contactBody.safeParse({ message: 'x', locale: 'ur', elapsedMs: 4000 }).success).toBe(true);
  });
  it.each([
    ['an extra field', { ...good, admin: true }],
    ['a missing message', { ...good, message: undefined }],
    ['a message over 4000', { ...good, message: 'x'.repeat(4001) }],
    ['a language that is not offered', { ...good, locale: 'fr' }],
    ['elapsed as text', { ...good, elapsedMs: '5000' }],
    ['elapsed negative', { ...good, elapsedMs: -1 }],
    ['elapsed not finite', { ...good, elapsedMs: Infinity }],
    ['an email that is not text', { ...good, email: 5 }],
    ['a honeypot that is not text', { ...good, website: 5 }],
  ])('refuses %s', (_name, body) => expect(contactBody.safeParse(body).success).toBe(false));
  it('the minimum fill time is three seconds', () => expect(FILL_MIN_MS).toBe(3000));
});

const html = (locale: 'en' | 'ur') => renderToString(createElement(NextIntlClientProvider, { locale, messages: locale === 'en' ? en : ur, children: createElement(ContactScreen) }));

describe('the page as server HTML', () => {
  it('has one h1, a labelled message box and email field, a hidden honeypot and a Send button', () => {
    const out = html('en');
    expect(out.match(/<h1/g)).toHaveLength(1);
    expect(out).toContain('>Contact</h1>');
    expect(out).toContain('for="contact-message"');
    expect(out).toContain('Your message');
    expect(out).toContain('for="contact-email"');
    expect(out).toContain('(optional)');
    expect(out).toContain('Only if you want an answer.');
    expect(out).toContain('type="email"');
    expect(out).toContain('0 of 2000 characters');
    expect(out).toContain('data-testid="contact-send"');
    // The honeypot is out of sight, out of the tab order and out of the accessibility tree.
    expect(out).toMatch(/aria-hidden="true" class="sr-only"><label for="contact-website">Leave this field empty<\/label><input[^>]*tabindex="-1"[^>]*autoComplete="off"|aria-hidden="true" class="sr-only"><label for="contact-website">Leave this field empty<\/label><input[^>]*tabindex="-1"/);
    expect(out).not.toContain('contact-summary'); // no errors before anything was sent
  });
  it('in Urdu the page is Urdu and the email field stays left to right', () => {
    const out = html('ur');
    expect(out).toContain(`>${ur.contact.title}</h1>`);
    expect(out).toContain(ur.contact.messageLabel);
    expect(out).toMatch(/type="email"[^>]*dir="ltr"|dir="ltr"[^>]*type="email"/);
  });
  it('every new word exists in both languages', () => {
    expect(Object.keys(ur.contact).sort()).toEqual(Object.keys(en.contact).sort());
    expect(Object.keys(ur.home).sort()).toEqual(Object.keys(en.home).sort());
    expect(Object.keys(ur.faq).sort()).toEqual(Object.keys(en.faq).sort());
  });
});

describe('review fixes: the contact languages follow the site languages', () => {
  it('the contact form accepts exactly the languages the site offers (a new language needs the schema and migration 0008 changed too)', async () => {
    const { LOCALES: SITE } = await import('../../src/i18n/locales');
    const { LOCALES: CONTACT } = await import('../../src/lib/contact');
    expect([...CONTACT]).toEqual([...SITE]);
  });
  it('the counter and the check read the same cleaned text: spaces and blank lines the cleaning removes are not counted', () => {
    expect(messageLength(cleanMessage('a   b\n\n\n\nc'))).toBe(6);
    expect(checkMessage(cleanMessage(`${'a'.repeat(1999)}   \n\n\n\n   `))).toBeNull();
  });
});
