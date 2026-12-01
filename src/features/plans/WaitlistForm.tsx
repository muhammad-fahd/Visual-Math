'use client';

import { useTranslations } from 'next-intl';
import { useRef, useState, type FormEvent } from 'react';
import { checkWaitlistEmail } from '../../lib/waitlist';
import { ErrorSummary, Honeypot, inputClass, SendRow } from '../forms/FormParts';
import { useDeferredBlur } from '../forms/useDeferredBlur';
import { useFormSend } from '../forms/useFormSend';

// The waiting-list form (Story 6.6, FR-8.11): an email address and an explicit, unticked consent box; nothing else is asked or
// kept. Checked when the address field is left (a check caused by a press waits until the press ends, so a message cannot move
// the control being pressed and lose the click) and when the form is sent; with problems a summary at the top links to each field and takes
// focus. A hidden `website` field (the honeypot) and the time the form was open go along. A failure keeps the visitor's text.
// What it shares with the contact form (summary, honeypot, status line, the wait before sending) is in `features/forms`.

type Field = 'email' | 'consent';
type Errors = Partial<Record<Field, 'emailRequired' | 'emailInvalid' | 'consentRequired'>>;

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
  const [errors, setErrors] = useState<Errors>({});
  const { status, summaryShown, website, setWebsite, summary, send, sending } = useFormSend();
  const { onPointerDownCapture, defer } = useDeferredBlur();
  const emailBox = useRef<HTMLInputElement>(null);
  const consentBox = useRef<HTMLInputElement>(null);

  const listed = summaryShown ? (['email', 'consent'] as const).filter((f) => errors[f]) : [];

  const checkEmailField = () => {
    const found = problems(email, consent).email;
    defer(() => setErrors((prev) => ({ ...prev, email: found })));
  };

  const goTo = (field: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    (field === 'email' ? emailBox : consentBox).current?.focus();
  };

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (sending) return;
    const found = problems(email, consent);
    setErrors(found);
    void send({
      endpoint: '/api/waitlist',
      invalid: Object.keys(found).length > 0,
      body: { email, consent },
      onSent: () => {
        setEmail('');
        setConsent(false);
        setErrors({});
      },
    });
  }

  return (
    <form onSubmit={onSubmit} onPointerDownCapture={onPointerDownCapture} noValidate className="flex flex-col gap-5" data-testid="waitlist-form">
      <ErrorSummary
        name="waitlist"
        title={t('summaryTitle')}
        items={listed.map((f) => ({ field: f, text: t(errors[f]!) }))}
        summaryRef={summary}
        onGo={goTo}
      />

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
          className={inputClass}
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

      <Honeypot name="waitlist" label={t('honeypotLabel')} value={website} onChange={setWebsite} />

      <SendRow
        name="waitlist"
        status={status}
        buttonTestId="waitlist-join"
        words={{ send: t('join'), sending: t('joining'), thanks: t('thanks'), limited: t('limited'), failed: t('failed') }}
      />
    </form>
  );
}
