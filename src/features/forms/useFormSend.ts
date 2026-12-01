'use client';

import { useEffect, useRef, useState } from 'react';
import { FILL_MIN_MS } from '../../lib/contact';

// What the contact form (Story 6.4) and the waiting-list form (Story 6.6) have in common: the time the form was open, the honeypot
// text, the status line, the summary shown after a try to send, and the sending itself. Each form keeps its own fields, its own
// checks and its own words.
//
// A form sent faster than a person fills it is quietly dropped by the server (a bot learns nothing). So a real visitor who is quick
// (a pasted message) waits out the minimum here instead of being thanked and lost: the server drops, the form waits.

export type SendStatus = { kind: 'idle' } | { kind: 'sending' } | { kind: 'sent' } | { kind: 'failed'; why: 'limited' | 'failed' };

export type SendOptions = {
  endpoint: string;
  /** The checks found a problem: show the summary and take focus to it instead of sending. */
  invalid: boolean;
  /** The fields to send; `website` and `elapsedMs` are added here. */
  body: Record<string, unknown>;
  /** The server accepted it: the form empties its own fields and errors. */
  onSent: () => void;
};

export function useFormSend() {
  const [status, setStatus] = useState<SendStatus>({ kind: 'idle' });
  // The summary at the top appears only after the visitor tries to send; a field left on its own shows its message in place.
  const [summaryShown, setSummaryShown] = useState(false);
  const [website, setWebsite] = useState('');
  const openedAt = useRef(0);
  const summary = useRef<HTMLDivElement>(null);

  useEffect(() => {
    openedAt.current = Date.now();
  }, []);

  async function send({ endpoint, invalid, body, onSent }: SendOptions) {
    if (invalid) {
      setSummaryShown(true);
      setStatus({ kind: 'idle' });
      // The summary is in the page by the next frame; focus goes to it so it is read first.
      requestAnimationFrame(() => summary.current?.focus());
      return;
    }
    setStatus({ kind: 'sending' });
    try {
      const wait = FILL_MIN_MS + 100 - (Date.now() - openedAt.current);
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, website, elapsedMs: Date.now() - openedAt.current }),
      });
      if (res.status === 204) {
        onSent();
        setSummaryShown(false);
        setStatus({ kind: 'sent' });
      } else if (res.status === 429) setStatus({ kind: 'failed', why: 'limited' });
      else setStatus({ kind: 'failed', why: 'failed' });
    } catch {
      setStatus({ kind: 'failed', why: 'failed' });
    }
  }

  return { status, summaryShown, website, setWebsite, summary, send, sending: status.kind === 'sending' };
}
