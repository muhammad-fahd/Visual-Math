'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { checkEmail, checkMessage, cleanMessage, FILL_MIN_MS, MESSAGE_MAX, messageLength, RAW_MESSAGE_MAX, type ContactLocale } from '../../lib/contact';
import { useDeferredBlur } from '../forms/useDeferredBlur';

// The contact form (Story 6.4, FR-12.2). A message and an optional email. Checked when a field is left and when the form is
// sent, never per keystroke; with errors a summary at the top lists each problem as a link to its field and takes focus. A
// hidden `website` field (the honeypot) and the time the form was open go along; the server decides what to do with them.
// A failure keeps the visitor's text. Nothing here stores anything on the device.

type Field = 'message' | 'email';
type Errors = Partial<Record<Field, 'messageRequired' | 'messageTooLong' | 'emailInvalid'>>;
type Status = { kind: 'idle' } | { kind: 'sending' } | { kind: 'sent' } | { kind: 'failed'; why: 'limited' | 'failed' };

const input = 'min-h-11 w-full rounded-md border-2 border-border-strong bg-surface px-3 py-2 text-text';
const button = 'inline-flex min-h-11 items-center justify-center rounded-md border-2 border-primary bg-primary px-6 font-semibold text-on-primary';

function problems(message: string, email: string): Errors {
  const out: Errors = {};
  // What is counted, checked and stored is the same cleaned text; text too long to be cleaned at all is too long.
  const m = Array.from(message).length > RAW_MESSAGE_MAX ? 'too-long' : checkMessage(cleanMessage(message));
  if (m === 'required') out.message = 'messageRequired';
  else if (m === 'too-long') out.message = 'messageTooLong';
  if (!checkEmail(email).ok) out.email = 'emailInvalid';
  return out;
}

export function ContactForm() {
  const t = useTranslations('contact');
  const locale = useLocale() as ContactLocale;
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  // The summary at the top appears only after the visitor tries to send; a field left on its own shows its message in place.
  const [summaryShown, setSummaryShown] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const { onPointerDownCapture, defer } = useDeferredBlur();
  const openedAt = useRef(0);
  const summary = useRef<HTMLDivElement>(null);
  const messageBox = useRef<HTMLTextAreaElement>(null);
  const emailBox = useRef<HTMLInputElement>(null);

  useEffect(() => {
    openedAt.current = Date.now();
  }, []);

  const count = messageLength(cleanMessage(message));
  const listed = summaryShown ? (['message', 'email'] as const).filter((f) => errors[f]) : [];

  // Leaving a field checks it. A check caused by a press waits until the press ends: a message appearing or going away under the
  // field would move the next control between the press and the release and lose the click.
  const checkField = (field: Field) => () => {
    const found = problems(message, email);
    defer(() => setErrors((e) => ({ ...e, [field]: found[field] })));
  };

  const goTo = (field: Field) => (e: React.MouseEvent) => {
    e.preventDefault();
    (field === 'message' ? messageBox : emailBox).current?.focus();
  };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (status.kind === 'sending') return;
    const found = problems(message, email);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setSummaryShown(true);
      setStatus({ kind: 'idle' });
      // The summary is in the page by the next frame; focus goes to it so it is read first.
      requestAnimationFrame(() => summary.current?.focus());
      return;
    }
    setStatus({ kind: 'sending' });
    try {
      // A form sent faster than a person fills it is quietly dropped by the server (a bot learns nothing); so a real visitor who is
      // quick (a pasted message) waits out the minimum here instead of being thanked and lost.
      const wait = FILL_MIN_MS + 100 - (Date.now() - openedAt.current);
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, email, locale, website, elapsedMs: Date.now() - openedAt.current }),
      });
      if (res.status === 204) {
        setMessage('');
        setEmail('');
        setErrors({});
        setSummaryShown(false);
        setStatus({ kind: 'sent' });
      } else if (res.status === 429) setStatus({ kind: 'failed', why: 'limited' });
      else setStatus({ kind: 'failed', why: 'failed' });
    } catch {
      setStatus({ kind: 'failed', why: 'failed' });
    }
  }

  return (
    <form onSubmit={onSubmit} onPointerDownCapture={onPointerDownCapture} noValidate className="flex flex-col gap-5" data-testid="contact-form">
      {listed.length > 0 ? (
        <div ref={summary} tabIndex={-1} role="alert" className="flex flex-col gap-2 rounded-md border-2 border-error p-3" data-testid="contact-summary">
          <p className="m-0 font-semibold">{t('summaryTitle')}</p>
          <ul className="m-0 flex list-disc flex-col gap-1 ps-6">
            {listed.map((f) => (
              <li key={f}>
                <a href={`#contact-${f}`} onClick={goTo(f)} className="text-link underline" data-error-link={f}>
                  {t(errors[f]!, { max: MESSAGE_MAX })}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="flex flex-col gap-1">
        <label htmlFor="contact-message" className="font-semibold">
          {t('messageLabel')}
        </label>
        <p id="contact-message-help" className="m-0 text-muted">
          {t('messageHelp')}
        </p>
        <textarea
          ref={messageBox}
          id="contact-message"
          name="message"
          rows={7}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          onBlur={checkField('message')}
          aria-invalid={errors.message ? 'true' : 'false'}
          aria-describedby={`contact-message-help contact-message-count${errors.message ? ' contact-message-error' : ''}`}
          className={input}
        />
        <p id="contact-message-count" className="m-0 text-muted" data-testid="contact-count">
          {t('counter', { n: count, max: MESSAGE_MAX })}
        </p>
        {errors.message ? (
          <p id="contact-message-error" className="m-0 font-semibold text-error" data-testid="contact-message-error">
            {t(errors.message, { max: MESSAGE_MAX })}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="contact-email" className="font-semibold">
          {t('emailLabel')} <span className="font-normal text-muted">{t('optional')}</span>
        </label>
        <p id="contact-email-help" className="m-0 text-muted">
          {t('emailHelp')}
        </p>
        <input
          ref={emailBox}
          id="contact-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          dir="ltr"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onBlur={checkField('email')}
          aria-invalid={errors.email ? 'true' : 'false'}
          aria-describedby={`contact-email-help${errors.email ? ' contact-email-error' : ''}`}
          className={input}
        />
        {errors.email ? (
          <p id="contact-email-error" className="m-0 font-semibold text-error" data-testid="contact-email-error">
            {t(errors.email)}
          </p>
        ) : null}
      </div>

      {/* The honeypot: a person never sees or reaches it; a script that fills every field does. */}
      <div aria-hidden="true" className="sr-only">
        <label htmlFor="contact-website">{t('honeypotLabel')}</label>
        <input id="contact-website" name="website" type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} data-testid="contact-website" />
      </div>

      <div className="flex flex-col items-start gap-3">
        <button type="submit" className={button} disabled={status.kind === 'sending'} data-testid="contact-send">
          {status.kind === 'sending' ? t('sending') : t('send')}
        </button>
        <div role="status" aria-live="polite" data-testid="contact-status">
          {status.kind === 'sent' ? <p className="m-0 font-semibold">{t('thanks')}</p> : null}
          {status.kind === 'failed' ? (
            <p className="m-0 font-semibold text-error" data-testid="contact-failed" data-why={status.why}>
              {t(status.why)}
            </p>
          ) : null}
        </div>
      </div>
    </form>
  );
}
