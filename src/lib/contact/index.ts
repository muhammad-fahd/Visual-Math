import { cleanNote } from '../report';

// The contact form (FR-12.2, Story 6.4): what a visitor may send and how it is made safe. Pure; the browser uses it to count and
// check, the server uses it to decide (the server never trusts the browser's checks). No zod here: the browser imports this
// file (the body schema is in ./schema).

export const MESSAGE_MAX = 2000;
/** What the route accepts before cleaning: junk characters may be removed, so the raw text may be longer. */
export const RAW_MESSAGE_MAX = 4000;
export const EMAIL_MAX = 254;
/** A form sent faster than this was not filled by a person (a quiet answer, nothing stored). The browser's number is only a speed bump. */
export const FILL_MIN_MS = 3000;
export const LOCALES = ['en', 'ur'] as const;
export type ContactLocale = (typeof LOCALES)[number];

/** The message as it is stored: NFC, invisible controls removed, spaces collapsed and trimmed (the same cleaning as a report note). */
export const cleanMessage = (raw: unknown): string => cleanNote(raw);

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
