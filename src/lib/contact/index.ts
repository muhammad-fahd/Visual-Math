// The contact form (FR-12.2, Story 6.4): what a visitor may send and how it is made safe. Pure; the browser uses it to count and
// check, the server uses it to decide (the server never trusts the browser's checks). No zod here: the browser imports this
// file (the body schema is in ./schema).

// The cleaning keeps what a message needs and nothing a message must not carry (AD-14, the same rules as a report note): NFC, lone
// surrogates and invisible controls out, the joiners Urdu needs kept, spaces collapsed. Unlike a one-line note, line breaks are kept
// (a paragraph, a list, a line of math), with runs of blank lines cut to one.
const LONE_SURROGATE = /\p{Cs}/gu;
const INVISIBLE = /[\p{Cc}\p{Cf}]/gu;
const KEEP = new Set([0x200c, 0x200d]);
const HAS_WORD = /[^\s\p{Cc}\p{Cf}]/u;

export const MESSAGE_MAX = 2000;
/** What the route accepts before cleaning: junk characters may be removed, so the raw text may be longer. */
export const RAW_MESSAGE_MAX = 4000;
export const EMAIL_MAX = 254;
/** A form sent faster than this was not filled by a person (a quiet answer, nothing stored). The browser's number is only a speed bump. */
export const FILL_MIN_MS = 3000;
export const LOCALES = ['en', 'ur'] as const;
export type ContactLocale = (typeof LOCALES)[number];

/** The message as it is stored: cleaned as above, line breaks kept, trimmed; an empty one when nothing but spaces and controls is left. */
export function cleanMessage(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw
    .slice(0, RAW_MESSAGE_MAX * 2)
    .replace(LONE_SURROGATE, '')
    .normalize('NFC')
    .replace(/\r\n?|\u2028|\u2029|\u0085/g, '\n')
    .replace(INVISIBLE, (ch) => (ch === '\n' || KEEP.has(ch.codePointAt(0)!) ? ch : ch === '\t' ? ' ' : ''))
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return HAS_WORD.test(cleaned) ? cleaned : '';
}

/** Length in characters (code points), the way a person counts them. */
export const messageLength = (message: string): number => Array.from(message).length;

export type MessageProblem = 'required' | 'too-long' | null;
export function checkMessage(cleaned: string): MessageProblem {
  if (cleaned.length === 0) return 'required';
  return messageLength(cleaned) > MESSAGE_MAX ? 'too-long' : null;
}

// One address: no spaces, no control or format characters (a line break would let a visitor add a header), no quotes, brackets or
// separators; one @, a local part of at most 64 characters, and a domain of dotted labels.
const FORBIDDEN = /[\s\p{Cc}\p{Cf}<>()[\],;:"\\]/u;
const DOMAIN = /^[^\s@.]+(\.[^\s@.]+)+$/u;

export type EmailCheck = { ok: true; email: string | null } | { ok: false };

/** An empty address is fine (the visitor wants no answer). Anything else must be one plain address. */
export function checkEmail(raw: unknown): EmailCheck {
  if (raw === undefined || raw === null) return { ok: true, email: null };
  if (typeof raw !== 'string') return { ok: false };
  const email = raw.trim();
  if (email === '') return { ok: true, email: null };
  if (email.length > EMAIL_MAX || FORBIDDEN.test(email)) return { ok: false };
  const parts = email.split('@');
  if (parts.length !== 2) return { ok: false };
  const [local, domain] = parts as [string, string];
  if (local.length < 1 || local.length > 64 || !DOMAIN.test(domain) || domain.startsWith('-') || domain.includes('.-') || domain.includes('-.')) return { ok: false };
  return { ok: true, email };
}
