import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { LanguageSwitcher } from '../i18n/LanguageSwitcher';
import { WaitlistForm } from './WaitlistForm';

// The Plans page (Story 6.6, FR-8.11): Visual Math is free for now, and an optional waiting list with explicit consent. Static
// HTML for everyone; the form posts to /api/waitlist. The route renders this.
const link = 'inline-flex min-h-11 items-center text-link underline';

export function PlansScreen() {
  const t = useTranslations('plans');
  const locale = useLocale();
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 p-4" data-plans="">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link href={`/${locale}`} className={link}>
          {t('homeLink')}
        </Link>
        <LanguageSwitcher />
      </div>
      <header className="flex flex-col gap-2">
        <h1 className="m-0 text-3xl font-bold">{t('title')}</h1>
        <p className="m-0 text-xl font-semibold" data-testid="plans-free">
          {t('intro1')}
        </p>
        <p className="m-0">{t('intro2')}</p>
        <p className="m-0">{t('intro3')}</p>
      </header>
      <section className="flex flex-col gap-4" aria-labelledby="plans-waitlist" data-plans-waitlist="">
        <h2 id="plans-waitlist" className="m-0 text-2xl font-semibold">
          {t('formTitle')}
        </h2>
        <WaitlistForm />
        <p className="m-0 flex flex-wrap gap-x-6">
          <Link href={`/${locale}/privacy`} className={link} data-testid="plans-privacy">
            {t('privacyLink')}
          </Link>
          <Link href={`/${locale}/contact`} className={link} data-testid="plans-contact">
            {t('contactLink')}
          </Link>
        </p>
      </section>
    </main>
  );
}
