'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { NOTICE_KEY } from '../../lib/storage';
import { ProgressSwitch } from './ProgressSwitch';
import { StorageList } from './StorageList';

// The storage notice (Story 6.5, FR-12.4, AD-17): what the site keeps on this device, with "Save my progress on this device" on
// or off and a link to Privacy. It sits in the flow at the top of the page (never fixed over the content, no focus trap), stays
// until the visitor presses OK, and is not announced as an alert. The full list is one press away, so the question and the
// switch fit the first screen of a phone. Whether it shows is decided by the server setting through
// `/api/notice` (by country, default everyone); if that cannot be asked, it shows. Nothing is stored before the visitor presses
// OK, except what the progress switch does itself.

const answered = (): boolean => {
  try {
    return window.localStorage.getItem(NOTICE_KEY) === '1';
  } catch {
    return false;
  }
};

export function StorageNotice() {
  const t = useTranslations('notice');
  const locale = useLocale();
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (answered()) return;
    let cancelled = false;
    fetch('/api/notice', { cache: 'no-store' })
      .then((res) => (res.ok ? (res.json() as Promise<{ show?: unknown }>) : { show: true }))
      .then((body) => {
        if (!cancelled) setShow(body.show !== false);
      })
      .catch(() => {
        if (!cancelled) setShow(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!show) return null;
  return (
    <section role="region" aria-label={t('label')} className="mx-auto my-4 flex max-w-4xl flex-col gap-4 rounded-md border-2 border-border-strong bg-surface p-4" data-storage-notice="">
      <p className="m-0 text-lg font-semibold">{t('title')}</p>
      <ProgressSwitch idPrefix="notice" />
      <details data-testid="notice-list">
        <summary className="min-h-11 cursor-pointer py-2 font-semibold text-link underline">{t('list')}</summary>
        <div className="pt-2">
          <StorageList />
        </div>
      </details>
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="button"
          className="inline-flex min-h-11 min-w-24 items-center justify-center rounded-md border-2 border-primary bg-primary px-6 font-semibold text-on-primary"
          data-testid="notice-ok"
          onClick={() => {
            try {
              window.localStorage.setItem(NOTICE_KEY, '1');
            } catch {
              // blocked: it closes for this visit and will ask again next time
            }
            setShow(false);
          }}
        >
          {t('ok')}
        </button>
        <Link href={`/${locale}/privacy`} className="inline-flex min-h-11 items-center text-link underline" data-testid="notice-privacy">
          {t('privacy')}
        </Link>
      </div>
    </section>
  );
}
