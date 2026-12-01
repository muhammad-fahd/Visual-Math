'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { topicHref, treeHref } from '../../lib/library';
import { groupProgress, type ProgressData } from '../../lib/progress';
import { plainText } from '../../lib/text';
import { ClearProgress } from './ClearProgress';
import { setProgressOff } from './setting';
import { useProgress } from './useProgress';

// My progress (Story 6.2, FR-5.3): the topics viewed on this device grouped per category with counts, a Continue button for the
// last topic opened, and Clear progress. The server and the first client render say nothing about the device (`aria-busy`);
// after hydration the page reads the one progress key. An id the catalog does not list is ignored. Two empty states from the
// experience document: nothing viewed yet, and progress turned off.

const button = 'inline-flex min-h-11 items-center rounded-md border-2 border-border-strong bg-surface px-4 font-semibold text-text no-underline';

export function ProgressPage({ data }: { data: ProgressData }) {
  const t = useTranslations('progress');
  const tt = useTranslations('topic');
  const locale = useLocale();
  const { ready, off, progress } = useProgress();
  const summary = useMemo(() => groupProgress(data, progress, locale), [data, progress, locale]);
  // Clear unmounts the list and the Clear button with it, so this page says the result itself and puts focus on what is left.
  const [cleared, setCleared] = useState('');
  const emptyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (cleared && ready && !off && summary.viewed === 0) emptyRef.current?.focus();
  }, [cleared, ready, off, summary.viewed]);

  if (data.categories.length === 0) {
    return (
      <p className="m-0" data-progress-state="no-topics">
        {t('noTopics')}
      </p>
    );
  }
  if (!ready) return <div aria-busy="true" data-progress-state="loading" />;
  if (off) {
    return (
      <div className="flex flex-col items-start gap-3" data-progress-state="off">
        <p className="m-0">{t('off')}</p>
        <button type="button" className={button} onClick={() => setProgressOff(false)} data-testid="progress-turn-on">
          {t('turnOn')}
        </button>
      </div>
    );
  }
  if (summary.viewed === 0) {
    return (
      <div ref={emptyRef} tabIndex={-1} className="flex flex-col items-start gap-3" data-progress-state="empty">
        <p className="m-0">{t('empty')}</p>
        <div role="status" aria-live="polite" className="sr-only" data-testid="progress-cleared">
          {cleared}
        </div>
        <Link href={treeHref(locale)} className={button} data-testid="progress-topics-link">
          {t('emptyLink')}
        </Link>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-6" data-progress-state="viewed">
      <p className="m-0 text-xl font-semibold" data-testid="progress-summary">
        {t('summary', { viewed: summary.viewed, total: summary.total })}
      </p>
      {summary.continueTo ? (
        <div className="flex flex-col items-start gap-2" data-testid="progress-continue">
          <Link
            href={summary.continueTo.href}
            className="inline-flex min-h-12 items-center rounded-md border-2 border-primary bg-primary px-6 text-lg font-semibold text-on-primary no-underline"
            data-continue-link={summary.continueTo.id}
          >
            {t('continue')}
          </Link>
          <p className="m-0 text-muted">{t('continueHint', { title: plainText(summary.continueTo.title) })}</p>
        </div>
      ) : null}
      {summary.groups.map((g) => {
        const label = t('categoryCount', { name: g.name, viewed: g.viewed, total: g.total });
        return (
          <section key={g.id} className="flex flex-col gap-3" aria-labelledby={`progress-${g.id}`} data-progress-group={g.id}>
            <h2 id={`progress-${g.id}`} className="m-0 text-2xl font-semibold">
              {g.name}
            </h2>
            <p className="m-0 text-muted" data-testid={`progress-count-${g.id}`}>
              {t('count', { viewed: g.viewed, total: g.total })}
            </p>
            <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={g.total} aria-valuenow={g.viewed} className="h-3 w-full overflow-hidden rounded-full border border-border-strong bg-surface">
              <div className="h-full bg-primary" style={{ inlineSize: `${Math.round((g.viewed / g.total) * 100)}%` }} />
            </div>
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {g.topics.map((topic) => (
                <li key={topic.id}>
                  <Link href={topicHref(locale, topic.id)} className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-1 rounded-md border border-border bg-surface p-3 text-text no-underline" data-progress-topic={topic.id}>
                    <span className="font-semibold">{plainText(topic.title)}</span>
                    <span className="rounded-full border border-border-strong px-3" data-level={topic.level}>
                      {tt(`level.${topic.level}`)}
                    </span>
                    <span>{tt('minutes', { n: topic.minutes })}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <ClearProgress onCleared={() => setCleared(t('cleared'))} />
    </div>
  );
}
