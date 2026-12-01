'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useRef, useState, type FormEvent } from 'react';
import { checkEmail, checkMessage, cleanMessage, MESSAGE_MAX, messageLength, RAW_MESSAGE_MAX, type ContactLocale } from '../../lib/contact';
import { ErrorSummary, Honeypot, inputClass, SendRow } from '../forms/FormParts';
import { useDeferredBlur } from '../forms/useDeferredBlur';
import { useFormSend } from '../forms/useFormSend';

// The contact form (Story 6.4, FR-12.2). A message and an optional email. Checked when a field is left and when the form is
// sent, never per keystroke; with errors a summary at the top lists each problem as a link to its field and takes focus. A
// hidden `website` field (the honeypot) and the time the form was open go along; the server decides what to do with them.
// A failure keeps the visitor's text. Nothing here stores anything on the device. What it shares with the waiting-list form
// (summary, honeypot, status line, the wait before sending) is in `features/forms`.

type Field = 'message' | 'email';
type Errors = Partial<Record<Field, 'messageRequired' | 'messageTooLong' | 'emailInvalid'>>;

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
  const [errors, setErrors] = useState<Errors>({});
  const { status, summaryShown, website, setWebsite, summary, send, sending } = useFormSend();
  const { onPointerDownCapture, defer } = useDeferredBlur();
  const messageBox = useRef<HTMLTextAreaElement>(null);
  const emailBox = useRef<HTMLInputElement>(null);

  const count = messageLength(cleanMessage(message));
  const listed = summaryShown ? (['message', 'email'] as const).filter((f) => errors[f]) : [];

  // Leaving a field checks it. A check caused by a press waits until the press ends: a message appearing or going away under the
  // field would move the next control between the press and the release and lose the click.
  const checkField = (field: Field) => () => {
    const found = problems(message, email);
    defer(() => setErrors((e) => ({ ...e, [field]: found[field] })));
  };

  const goTo = (field: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    (field === 'message' ? messageBox : emailBox).current?.focus();
  };

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (sending) return;
    const found = problems(message, email);
    setErrors(found);
    void send({
      endpoint: '/api/contact',
      invalid: Object.keys(found).length > 0,
      body: { message, email, locale },
      onSent: () => {
        setMessage('');
        setEmail('');
        setErrors({});
      },
    });
  }

  return (
    <form onSubmit={onSubmit} onPointerDownCapture={onPointerDownCapture} noValidate className="flex flex-col gap-5" data-testid="contact-form">
      <ErrorSummary
        name="contact"
        title={t('summaryTitle')}
        items={listed.map((f) => ({ field: f, text: t(errors[f]!, { max: MESSAGE_MAX }) }))}
        summaryRef={summary}
        onGo={goTo}
      />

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
          className={inputClass}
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
          className={inputClass}
        />
        {errors.email ? (
          <p id="contact-email-error" className="m-0 font-semibold text-error" data-testid="contact-email-error">
            {t(errors.email)}
          </p>
        ) : null}
      </div>

      <Honeypot name="contact" label={t('honeypotLabel')} value={website} onChange={setWebsite} />

      <SendRow
        name="contact"
        status={status}
        buttonTestId="contact-send"
        words={{ send: t('send'), sending: t('sending'), thanks: t('thanks'), limited: t('limited'), failed: t('failed') }}
      />
    </form>
  );
}
