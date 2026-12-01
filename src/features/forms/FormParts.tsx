'use client';

import type { MouseEvent, Ref } from 'react';
import type { SendStatus } from './useFormSend';

// The pieces both forms draw the same way. `name` is the form's short name ("contact", "waitlist"): it makes the ids, the anchors
// and the test ids, so a form's markup and tests stay as they were.

export const inputClass = 'min-h-11 w-full rounded-md border-2 border-border-strong bg-surface px-3 py-2 text-text';
export const buttonClass = 'inline-flex min-h-11 items-center justify-center rounded-md border-2 border-primary bg-primary px-6 font-semibold text-on-primary';

// The summary at the top: each problem is a link to its field; the summary takes focus when it appears.
export function ErrorSummary({
  name,
  title,
  items,
  summaryRef,
  onGo,
}: {
  name: string;
  title: string;
  items: { field: string; text: string }[];
  summaryRef: Ref<HTMLDivElement>;
  onGo: (field: string) => (e: MouseEvent) => void;
}) {
  if (items.length === 0) return null;
  return (
    <div ref={summaryRef} tabIndex={-1} role="alert" className="flex flex-col gap-2 rounded-md border-2 border-error p-3" data-testid={`${name}-summary`}>
      <p className="m-0 font-semibold">{title}</p>
      <ul className="m-0 flex list-disc flex-col gap-1 ps-6">
        {items.map(({ field, text }) => (
          <li key={field}>
            <a href={`#${name}-${field}`} onClick={onGo(field)} className="text-link underline" data-error-link={field}>
              {text}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

// The honeypot: a person never sees or reaches it; a script that fills every field does.
export function Honeypot({ name, label, value, onChange }: { name: string; label: string; value: string; onChange: (value: string) => void }) {
  return (
    <div aria-hidden="true" className="sr-only">
      <label htmlFor={`${name}-website`}>{label}</label>
      <input id={`${name}-website`} name="website" type="text" tabIndex={-1} autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} data-testid={`${name}-website`} />
    </div>
  );
}

// The send button and the line that says what happened (a live region, so it is read).
export function SendRow({
  name,
  status,
  words,
  buttonTestId,
}: {
  name: string;
  status: SendStatus;
  words: { send: string; sending: string; thanks: string; limited: string; failed: string };
  buttonTestId: string;
}) {
  return (
    <div className="flex flex-col items-start gap-3">
      <button type="submit" className={buttonClass} disabled={status.kind === 'sending'} data-testid={buttonTestId}>
        {status.kind === 'sending' ? words.sending : words.send}
      </button>
      <div role="status" aria-live="polite" data-testid={`${name}-status`}>
        {status.kind === 'sent' ? <p className="m-0 font-semibold">{words.thanks}</p> : null}
        {status.kind === 'failed' ? (
          <p className="m-0 font-semibold text-error" data-testid={`${name}-failed`} data-why={status.why}>
            {words[status.why]}
          </p>
        ) : null}
      </div>
    </div>
  );
}
