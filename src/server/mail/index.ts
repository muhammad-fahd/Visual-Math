import 'server-only';
import { checkEmail, type ContactLocale } from '../../lib/contact';

// Email through Resend (AD-28), only for the contact message to the owner (and, later, admin alerts). Best effort by design: the
// message is already stored, so `sendMail` never throws and answers true or false. It needs three server-only variables and
// makes no request at all when one is missing, so a development machine or a preview without them just stores the message.

const ENDPOINT = 'https://api.resend.com/emails';
const TIMEOUT_MS = 5000;

export interface MailInput {
  to: string;
  subject: string;
  text: string;
  /** A visitor's address, already checked; becomes Reply-To so the owner can answer. */
  replyTo?: string | null;
}

export interface MailEnv {
  RESEND_API_KEY?: string;
  MAIL_FROM?: string;
  CONTACT_TO?: string;
}

const clean = (v: string | undefined): string | null => {
  const t = v?.trim();
  return t && !/[\r\n\u0000]/.test(t) ? t : null; // a line break in a setting could add a header
};

export async function sendMail(input: MailInput, env: MailEnv = process.env as MailEnv, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  const key = clean(env.RESEND_API_KEY);
  const from = clean(env.MAIL_FROM);
  if (!key || !from) return false;
  const reply = input.replyTo ? checkEmail(input.replyTo) : null;
  const payload: Record<string, unknown> = { from, to: [input.to], subject: input.subject, text: input.text };
  if (reply?.ok && reply.email) payload['reply_to'] = reply.email;
  try {
    const res = await fetchImpl(ENDPOINT, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: 'no-store',
    });
    if (!res.ok) console.error(JSON.stringify({ level: 'error', event: 'mail.failed', status: res.status }));
    return res.ok;
  } catch (error) {
    console.error(JSON.stringify({ level: 'error', event: 'mail.failed', error: error instanceof Error ? error.name : 'unknown' }));
    return false;
  }
}

const LANGUAGE: Record<ContactLocale, string> = { en: 'English', ur: 'Urdu' };

/** The message to the owner: a fixed subject, and a plain-text body (the visitor's words are never HTML and never in the subject). */
export async function sendContactMail(input: { message: string; email: string | null; locale: ContactLocale }, env: MailEnv = process.env as MailEnv, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  const to = clean(env.CONTACT_TO);
  if (!to) return false;
  const text = [`Language: ${LANGUAGE[input.locale]}`, `Reply to: ${input.email ?? '(no address given)'}`, '', input.message].join('\n');
  return sendMail({ to, subject: 'New message from the Visual Math contact form', text, replyTo: input.email }, env, fetchImpl);
}
