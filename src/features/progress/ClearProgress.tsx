'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { clearProgress } from './store';

// "Clear progress" with its confirmation (FR-5.4): the button asks first, Clear deletes the key and says so, Keep (or Escape)
// leaves everything as it was. Focus moves to the question and comes back to the button, so a keyboard or screen reader
// visitor is never lost. The My progress page mounts this and announces the result itself (it is unmounted once nothing is left).

const button = 'min-h-11 min-w-24 rounded-md border-2 border-border-strong bg-surface px-4 font-semibold text-text';

export function ClearProgress({ onCleared }: { onCleared?: () => void } = {}) {
  const t = useTranslations('progress');
  const [asking, setAsking] = useState(false);
  const [said, setSaid] = useState('');
  const opener = useRef<HTMLButtonElement>(null);
  const question = useRef<HTMLDivElement>(null);
  const wasAsking = useRef(false);

  useEffect(() => {
    if (asking) question.current?.focus();
    else if (wasAsking.current) opener.current?.focus();
    wasAsking.current = asking;
  }, [asking]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      setAsking(false);
    }
  };

  return (
    <div data-testid="clear-progress" data-asking={asking ? 'true' : 'false'}>
      {asking ? (
        <div ref={question} tabIndex={-1} role="group" aria-labelledby="clear-progress-ask" onKeyDown={onKeyDown} className="flex flex-col gap-3 rounded-md border-2 border-border-strong p-4">
          <p id="clear-progress-ask" className="m-0 font-semibold">
            {t('clearAsk')}
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className={button}
              data-testid="clear-confirm"
              onClick={() => {
                clearProgress();
                onCleared?.();
                setSaid(t('cleared'));
                setAsking(false);
              }}
            >
              {t('clearConfirm')}
            </button>
            <button type="button" className={button} data-testid="clear-keep" onClick={() => setAsking(false)}>
              {t('keep')}
            </button>
          </div>
        </div>
      ) : (
        <button
          ref={opener}
          type="button"
          className={button}
          data-testid="clear-open"
          onClick={() => {
            setSaid('');
            setAsking(true);
          }}
        >
          {t('clear')}
        </button>
      )}
      <div role="status" aria-live="polite" className="sr-only" data-testid="clear-live">
        {said}
      </div>
    </div>
  );
}
