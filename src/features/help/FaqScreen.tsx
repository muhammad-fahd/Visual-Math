import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { treeHref } from '../../lib/library';
import { LanguageSwitcher } from '../i18n/LanguageSwitcher';

// The FAQ page (Story 6.3, FR-12.5): the common questions with short answers, each a native disclosure (`details`), so it
// works from the keyboard and without a script. Answers say only what is true of version 1; the ones that point to another
// page link to a page that exists.

const QUESTIONS: readonly { id: string; link?: { key: string; to: string } }[] = [
  { id: 'free', link: { key: 'plansLink', to: 'plans' } },
  { id: 'account' },
  { id: 'progress', link: { key: 'progressLink', to: 'progress' } },
  { id: 'urdu' },
  { id: 'keyboard', link: { key: 'helpLink', to: 'help' } },
  { id: 'flat' },
  { id: 'mistake' },
  { id: 'contact', link: { key: 'contactLink', to: 'contact' } },
  { id: 'track', link: { key: 'trackLink', to: 'privacy' } },
];

const link = 'inline-flex min-h-11 items-center text-link underline';

export function FaqScreen() {
  const t = useTranslations('faq');
  const locale = useLocale();
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 p-4" data-faq="">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link href={`/${locale}`} className={link}>
          {t('homeLink')}
        </Link>
        <LanguageSwitcher />
      </div>
      <header className="flex flex-col gap-2">
        <h1 className="m-0 text-3xl font-bold">{t('title')}</h1>
        <p className="m-0 text-lg">{t('intro')}</p>
      </header>
      <div className="flex flex-col gap-3">
        {QUESTIONS.map(({ id, link: more }) => (
          <details key={id} className="rounded-md border border-border bg-surface p-3" data-faq-item={id}>
            <summary className="min-h-11 cursor-pointer py-2 text-lg font-semibold">{t(`${id}Q`)}</summary>
            <div className="flex flex-col items-start gap-1 pb-2">
              <p className="m-0">{t(`${id}A`)}</p>
              {more ? (
                <Link href={treeHref(locale, more.to)} className={link}>
                  {t(more.key)}
                </Link>
              ) : null}
            </div>
          </details>
        ))}
      </div>
    </main>
  );
}
