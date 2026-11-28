'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { FILL_MIN_MS } from '../../lib/contact';
import { checkWaitlistEmail } from '../../lib/waitlist';
import { useDeferredBlur } from '../forms/useDeferredBlur';

// The waiting-list form (Story 6.6, FR-8.11): an email address and an explicit, unticked consent box; nothing else is asked or
// kept. Checked when the address field is left (a check caused by a press waits until the press ends, so a message cannot move
// the control being pressed and lose the click) and when the form is sent; with problems a summary at the top links to each field and takes
// focus. A hidden `website` field (the honeypot) and the time the form was open go along. A failure keeps the visitor's text.

type Field = 'email' | 'consent';
type Errors = Partial<Record<Field, 'emailRequired' | 'emailInvalid' | 'consentRequired'>>;
type Status = { kind: 'idle' } | { kind: 'sending' } | { kind: 'sent' } | { kind: 'failed'; why: 'limited' | 'failed' };

const input = 'min-h-11 w-full rounded-md border-2 border-border-strong bg-surface px-3 py-2 text-text';
const button = 'inline-flex min-h-11 items-center justify-center rounded-md border-2 border-primary bg-primary px-6 font-semibold text-on-primary';

function problems(email: string, consent: boolean): Errors {
  const out: Errors = {};
  const e = checkWaitlistEmail(email);
  if (!e.ok) out.email = e.why === 'required' ? 'emailRequired' : 'emailInvalid';
  if (!consent) out.consent = 'consentRequired';
  return out;
}

export function WaitlistForm() {
  const t = useTranslations('plans');
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [summaryShown, setSummaryShown] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const { onPointerDownCapture, defer } = useDeferredBlur();
  const openedAt = useRef(0);
  const summary = useRef<HTMLDivElement>(null);
  const emailBox = useRef<HTMLInputElement>(null);
  const consentBox = useRef<HTMLInputElement>(null);

  useEffect(() => {
    openedAt.current = Date.now();
  }, []);

  const listed = summaryShown ? (['email', 'consent'] as const).filter((f) => errors[f]) : [];

  const checkEmailField = () => {
    const found = problems(email, consent).email;
    defer(() => setErrors((prev) => ({ ...prev, email: found })));
  };

  const goTo = (field: Field) => (e: React.MouseEvent) => {
    e.preventDefault();
    (field === 'email' ? emailBox : consentBox).current?.focus();
  };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (status.kind === 'sending') return;
    const found = problems(email, consent);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setSummaryShown(true);
      setStatus({ kind: 'idle' });
      requestAnimationFrame(() => summary.current?.focus());
      return;
    }
    setStatus({ kind: 'sending' });
    try {
      // Faster than a person fills a form is quietly dropped by the server; a quick real visitor waits out the minimum here.
      const wait = FILL_MIN_MS + 100 - (Date.now() - openedAt.current);
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      const res = await fetch('/api/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, consent, website, elapsedMs: Date.now() - openedAt.current }),
      });
      if (res.status === 204) {
        setEmail('');
        setConsent(false);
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
    <form onSubmit={onSubmit} onPointerDownCapture={onPointerDownCapture} noValidate className="flex flex-col gap-5" data-testid="waitlist-form">
      {listed.length > 0 ? (
        <div ref={summary} tabIndex={-1} role="alert" className="flex flex-col gap-2 rounded-md border-2 border-error p-3" data-testid="waitlist-summary">
          <p className="m-0 font-semibold">{t('summaryTitle')}</p>
          <ul className="m-0 flex list-disc flex-col gap-1 ps-6">
            {listed.map((f) => (
              <li key={f}>
                <a href={`#waitlist-${f}`} onClick={goTo(f)} className="text-link underline" data-error-link={f}>
                  {t(errors[f]!)}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="flex flex-col gap-1">
        <label htmlFor="waitlist-email" className="font-semibold">
          {t('emailLabel')}
        </label>
        <p id="waitlist-email-help" className="m-0 text-muted">
          {t('emailHelp')}
        </p>
        <input
          ref={emailBox}
          id="waitlist-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          dir="ltr"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onBlur={checkEmailField}
          aria-invalid={errors.email ? 'true' : 'false'}
          aria-describedby={`waitlist-email-help${errors.email ? ' waitlist-email-error' : ''}`}
          className={input}
        />
        {errors.email ? (
          <p id="waitlist-email-error" className="m-0 font-semibold text-error" data-testid="waitlist-email-error">
            {t(errors.email)}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="waitlist-consent" className="flex min-h-11 cursor-pointer items-start gap-3">
          <input
            ref={consentBox}
            id="waitlist-consent"
            name="consent"
            type="checkbox"
            checked={consent}
            onChange={(e) => {
              setConsent(e.target.checked);
              if (e.target.checked) setErrors((prev) => ({ ...prev, consent: undefined }));
            }}
            aria-invalid={errors.consent ? 'true' : 'false'}
            aria-describedby={errors.consent ? 'waitlist-consent-error' : undefined}
            className="mt-1 size-6 shrink-0 accent-primary"
          />
          <span>{t('consent')}</span>
        </label>
        {errors.consent ? (
          <p id="waitlist-consent-error" className="m-0 font-semibold text-error" data-testid="waitlist-consent-error">
            {t(errors.consent)}
          </p>
        ) : null}
      </div>

      {/* The honeypot: a person never sees or reaches it; a script that fills every field does. */}
      <div aria-hidden="true" className="sr-only">
        <label htmlFor="waitlist-website">{t('honeypotLabel')}</label>
        <input id="waitlist-website" name="website" type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} data-testid="waitlist-website" />
      </div>

      <div className="flex flex-col items-start gap-3">
        <button type="submit" className={button} disabled={status.kind === 'sending'} data-testid="waitlist-join">
          {status.kind === 'sending' ? t('joining') : t('join')}
        </button>
        <div role="status" aria-live="polite" data-testid="waitlist-status">
          {status.kind === 'sent' ? <p className="m-0 font-semibold">{t('thanks')}</p> : null}
          {status.kind === 'failed' ? (
            <p className="m-0 font-semibold text-error" data-testid="waitlist-failed" data-why={status.why}>
              {t(status.why)}
            </p>
          ) : null}
        </div>
      </div>
    </form>
  );
}
