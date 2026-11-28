import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ usePathname: () => '/en/plans' }));
import { PlansScreen } from '../../src/features/plans';
import { checkWaitlistEmail } from '../../src/lib/waitlist';
import { waitlistBody } from '../../src/lib/waitlist/schema';
import en from '../../src/i18n/messages/en.json';
import ur from '../../src/i18n/messages/ur.json';

// Story 6.6: what the waiting list accepts, the body schema, and the Plans page as server HTML.

describe('checkWaitlistEmail: the address is required and must be one plain address', () => {
  it('accepts one plain address and trims it', () => {
    expect(checkWaitlistEmail(' ali@example.com ')).toEqual({ ok: true, email: 'ali@example.com' });
    expect(checkWaitlistEmail('a+b@mail.example.co.uk')).toEqual({ ok: true, email: 'a+b@mail.example.co.uk' });
  });
  it.each([undefined, null, '', '   '])('%j is required', (raw) => expect(checkWaitlistEmail(raw)).toEqual({ ok: false, why: 'required' }));
  it.each(['a b@c.com', 'a@b.c\nBcc: x@y.zz', 'plain', 'a@b@c.com', 'a@localhost', '@x.co', 'Ali <a@b.co>', 5, {}])('%j is invalid', (raw) => expect(checkWaitlistEmail(raw)).toEqual({ ok: false, why: 'invalid' }));
});

describe('the body schema', () => {
  const good = { email: 'a@b.co', consent: true, website: '', elapsedMs: 5000 };
  it('accepts a good body and one without a honeypot', () => {
    expect(waitlistBody.safeParse(good).success).toBe(true);
    expect(waitlistBody.safeParse({ email: 'a@b.co', consent: true, elapsedMs: 4000 }).success).toBe(true);
  });
  it('a consent of false parses (the route refuses it with its own code); anything else is not a boolean', () => {
    expect(waitlistBody.safeParse({ ...good, consent: false }).success).toBe(true);
    for (const consent of ['true', 1, null, undefined]) expect(waitlistBody.safeParse({ ...good, consent }).success).toBe(false);
  });
  it.each([
    ['an extra field', { ...good, language: 'en' }],
    ['no email field', { consent: true, elapsedMs: 4000 }],
    ['an email over 400', { ...good, email: 'a'.repeat(401) }],
    ['elapsed as text', { ...good, elapsedMs: '5000' }],
    ['elapsed negative', { ...good, elapsedMs: -1 }],
    ['a honeypot that is not text', { ...good, website: 5 }],
  ])('refuses %s', (_name, body) => expect(waitlistBody.safeParse(body).success).toBe(false));
});

const html = (locale: 'en' | 'ur') => renderToString(createElement(NextIntlClientProvider, { locale, messages: locale === 'en' ? en : ur, children: createElement(PlansScreen) }));

describe('the Plans page as server HTML', () => {
  it('has one h1, says free for now first, then the waiting list with its consent text, unticked (FR-8.11)', () => {
    const out = html('en');
    expect(out.match(/<h1/g)).toHaveLength(1);
    expect(out).toContain('>Plans</h1>');
    expect(out.indexOf('Visual Math is free for now.')).toBeGreaterThan(-1);
    expect(out.indexOf('Visual Math is free for now.')).toBeLessThan(out.indexOf('data-testid="waitlist-form"'));
    expect(out).toContain('I agree that Visual Math keeps my email address to tell me when plans open. I can ask to be removed at any time.');
    expect(out).toMatch(/<input[^>]*type="checkbox"/);
    expect(out).not.toMatch(/<input[^>]*type="checkbox"[^>]*\schecked/);
    expect(out).toContain('type="email"');
    expect(out).toContain('data-testid="waitlist-join"');
  });
  it('asks for nothing but an email and the consent: one text field is the honeypot, no name, no phone', () => {
    const out = html('en');
    const inputs = [...out.matchAll(/<input[^>]*name="(\w+)"/g)].map((m) => m[1]);
    expect(inputs.sort()).toEqual(['consent', 'email', 'website']);
    expect(out).toMatch(/aria-hidden="true" class="sr-only"><label for="waitlist-website">/);
  });
  it('links to Privacy and Contact, which exist, and promises nothing: no price, no date', () => {
    const out = html('en');
    expect(out).toContain('href="/en/privacy"');
    expect(out).toContain('href="/en/contact"');
    expect(JSON.stringify(en.plans)).not.toMatch(/[$€£]|\d{4}|per month|per year|price|discount|free forever/i);
  });
  it('in Urdu the page is Urdu and the email field stays left to right', () => {
    const out = html('ur');
    expect(out).toContain(`>${ur.plans.title}</h1>`);
    expect(out).toContain(ur.plans.intro1);
    expect(out).toMatch(/type="email"[^>]*dir="ltr"|dir="ltr"[^>]*type="email"/);
  });
  it('every new word exists in both languages, with no exclamation mark', () => {
    expect(Object.keys(ur.plans).sort()).toEqual(Object.keys(en.plans).sort());
    expect(Object.keys(ur.footer).sort()).toEqual(Object.keys(en.footer).sort());
    expect(Object.keys(ur.privacy).sort()).toEqual(Object.keys(en.privacy).sort());
    expect(Object.keys(ur.faq).sort()).toEqual(Object.keys(en.faq).sort());
    for (const v of Object.values(en.plans)) expect(v).not.toContain('!');
    for (const v of Object.values(ur.plans)) {
      expect(v).toMatch(/[؀-ۿ]/);
      expect(v).not.toMatch(/[!！]/);
    }
  });
});
