import { checkEmail } from '../contact';

// The waiting list (FR-8.11, Story 6.6): the one thing a visitor gives is an email address, with explicit consent. Pure; the
// browser uses it to check, the server uses it to decide. No zod here (the body schema is in ./schema).

export type WaitlistEmail = { ok: true; email: string } | { ok: false; why: 'required' | 'invalid' };

/** The address must be given (unlike the contact form, where it is optional) and must be one plain address. */
export function checkWaitlistEmail(raw: unknown): WaitlistEmail {
  const checked = checkEmail(raw);
  if (!checked.ok) return { ok: false, why: 'invalid' };
  if (checked.email === null) return { ok: false, why: 'required' };
  return { ok: true, email: checked.email };
}
