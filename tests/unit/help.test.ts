import { existsSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ usePathname: () => '/en/help' }));
import { FaqScreen, HelpScreen } from '../../src/features/help';
import en from '../../src/i18n/messages/en.json';
import ur from '../../src/i18n/messages/ur.json';

// Story 6.3: the Help page and the FAQ as server HTML, both languages, and the words they use (voice rules, honest claims).

const html = (locale: 'en' | 'ur', screen: typeof HelpScreen) =>
  renderToStaticMarkup(createElement(NextIntlClientProvider, { locale, messages: locale === 'en' ? en : ur, children: createElement(screen) }));

describe('the Help page', () => {
  it('has one h1, the five sections in order and four pictures (FR-12.1)', () => {
    const out = html('en', HelpScreen);
    expect(out.match(/<h1/g)).toHaveLength(1);
    expect(out).toContain('>Help</h1>');
    expect([...out.matchAll(/data-help-section="(\w+)"/g)].map((m) => m[1])).toEqual(['turn', 'sliders', 'steps', 'words', 'flat']);
    expect([...out.matchAll(/data-help-picture="(\w+)"/g)].map((m) => m[1])).toEqual(['drag', 'sliders', 'steps', 'flat']);
    expect(out.match(/<h2/g)).toHaveLength(5);
  });
  it('says how to turn, zoom, use the sliders and follow the steps, with the labels the page really has', () => {
    const out = html('en', HelpScreen);
    for (const s of ['Drag the picture to turn it.', 'pinch with two fingers to zoom', 'press Tab', 'arrow keys', 'Zoom in, Zoom out and Move picture', 'Reset view', 'type a number in the box beside a slider', 'Reset all', 'Press Next', 'Press Back', 'The sliders always work.', 'light picture'])
      expect(out, s).toContain(s);
    // The names it quotes are the real button labels.
    expect(en.scene.zoomIn).toBe('Zoom in');
    expect(en.scene.zoomOut).toBe('Zoom out');
    expect(en.scene.movePicture).toBe('Move picture');
    expect(en.scene.resetView).toBe('Reset view');
    expect(en.topic.reset).toBe('Reset all');
    expect(en.topic.next).toBe('Next');
    expect(en.topic.back).toBe('Back');
  });
  it('the pictures are decorative, drawn with tokens only, no image file and no hex color', () => {
    const out = html('en', HelpScreen);
    expect(out.match(/<svg/g)).toHaveLength(4);
    expect(out.match(/aria-hidden="true"/g)!.length).toBeGreaterThanOrEqual(4);
    expect(out).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(out).not.toMatch(/<img|<image|\.png|\.jpg|\.svg"/);
  });
  it('links home and to the FAQ, both of which exist', () => {
    const out = html('en', HelpScreen);
    expect(out).toContain('href="/en"');
    expect(out).toContain('href="/en/faq"');
    expect(existsSync('src/app/[locale]/faq/page.tsx')).toBe(true);
  });
  it('in Urdu the page is Urdu and uses the Urdu button names', () => {
    const out = html('ur', HelpScreen);
    expect(out).toContain(`>${ur.help.title}</h1>`);
    expect(out).toContain('href="/ur/faq"');
    expect(ur.help.turn5).toContain(ur.scene.zoomIn);
    expect(ur.help.turn5).toContain(ur.scene.zoomOut);
    expect(ur.help.turn5).toContain(ur.scene.movePicture);
    expect(ur.help.turn6).toContain(ur.scene.resetView);
    expect(ur.help.sliders5).toContain(ur.topic.reset);
    expect(ur.help.steps2).toContain(ur.topic.next);
    expect(ur.help.steps3).toContain(ur.topic.back);
  });
});

describe('the FAQ page', () => {
  it('has one h1 and nine questions, each a closed disclosure with a summary (FR-12.5)', () => {
    const out = html('en', FaqScreen);
    expect(out.match(/<h1/g)).toHaveLength(1);
    expect(out.match(/<details/g)).toHaveLength(9);
    expect(out.match(/<summary/g)).toHaveLength(9);
    expect(out).not.toMatch(/<details[^>]*\sopen/);
    expect([...out.matchAll(/data-faq-item="(\w+)"/g)].map((m) => m[1])).toEqual(['free', 'account', 'progress', 'urdu', 'keyboard', 'flat', 'mistake', 'contact', 'track']);
  });
  it('answers the common questions in short, true words', () => {
    const out = html('en', FaqScreen);
    for (const s of ['Is Visual Math free?', 'Yes. Visual Math is free for now.', 'No. There are no visitor accounts.', 'Only on this device, in your browser.', 'We do not sell your data.', 'press Report a problem']) expect(out, s).toContain(s);
    expect(en.report.open).toBe('Report a problem');
  });
  it('links to the pages it names, and they exist', () => {
    const out = html('en', FaqScreen);
    expect(out).toContain('href="/en/progress"');
    expect(out).toContain('href="/en/help"');
    expect(out).toContain('href="/en/contact"');
    expect(out).toContain('href="/en"');
    for (const p of ['progress', 'help', 'contact']) expect(existsSync(`src/app/[locale]/${p}/page.tsx`)).toBe(true);
  });
  it('in Urdu the page is Urdu and links keep the language', () => {
    const out = html('ur', FaqScreen);
    expect(out).toContain(`>${ur.faq.title}</h1>`);
    expect(out).toContain('href="/ur/progress"');
    expect(out).toContain('href="/ur/help"');
    expect(ur.faq.mistakeA).toContain(ur.report.open);
  });
});

describe('the words', () => {
  const all = (messages: typeof en) => ({ ...messages.help, ...Object.fromEntries(Object.entries(messages.faq).map(([k, v]) => [`faq.${k}`, v])) });
  it('every key exists in both languages, and the Home links too', () => {
    expect(Object.keys(ur.help).sort()).toEqual(Object.keys(en.help).sort());
    expect(Object.keys(ur.faq).sort()).toEqual(Object.keys(en.faq).sort());
    expect(Object.keys(ur.home).sort()).toEqual(Object.keys(en.home).sort());
  });
  it('no raw message key leaks into either page, in either language', () => {
    for (const locale of ['en', 'ur'] as const) for (const screen of [HelpScreen, FaqScreen]) expect(html(locale, screen)).not.toMatch(/\b(help|faq)\.[a-zA-Z0-9]+/);
  });
  it('English has no exclamation mark and no sentence over 12 words (voice rules, Foundation length)', () => {
    for (const [key, value] of Object.entries(all(en))) {
      if (typeof value !== 'string') continue;
      expect(value, key).not.toContain('!');
      for (const sentence of value.split(/(?<=[.?])\s+/)) expect(sentence.trim().split(/\s+/).length, `${key}: ${sentence}`).toBeLessThanOrEqual(12);
    }
  });
  it('Urdu has no exclamation mark, no empty text, and is not the English', () => {
    for (const [key, value] of Object.entries(all(ur))) {
      if (typeof value !== 'string') continue;
      expect(value.trim().length, key).toBeGreaterThan(0);
      expect(value, key).not.toMatch(/[!！]/);
      expect(value, key).toMatch(/[؀-ۿ]/);
    }
  });
  it('makes no claim the product does not keep: no "no cookies", no page that does not exist (About and Privacy come in Story 6.5)', () => {
    const text = JSON.stringify([en.help, en.faq]).toLowerCase();
    expect(text).not.toContain('cookie');
    expect(text).not.toContain('privacy');
  });
});
