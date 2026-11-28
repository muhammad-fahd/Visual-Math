import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { LanguageSwitcher } from '../i18n/LanguageSwitcher';
import { ContactForm } from './ContactForm';

// The Contact page (Story 6.4, FR-12.2): a heading, one sentence and the form. Static HTML for everyone; the form posts to
// /api/contact. The route renders this.
export function ContactScreen() {
  const t = useTranslations('contact');
  const locale = useLocale();
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 p-4" data-contact="">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link href={`/${locale}`} className="inline-flex min-h-11 items-center text-link underline">
          {t('homeLink')}
        </Link>
        <LanguageSwitcher />
      </div>
      <header className="flex flex-col gap-2">
        <h1 className="m-0 text-3xl font-bold">{t('title')}</h1>
        <p className="m-0 text-lg">{t('intro')}</p>
      </header>
      <ContactForm />
    </main>
  );
}
