import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';

// The links to every site page, at the foot of every page (Story 6.5): so Help, Contact and the legal pages can be found from
// anywhere. A server component; the links keep the page language.
const LINKS = [
  { id: 'home', to: '' },
  { id: 'help', to: 'help' },
  { id: 'faq', to: 'faq' },
  { id: 'contact', to: 'contact' },
  { id: 'progress', to: 'progress' },
  { id: 'plans', to: 'plans' },
  { id: 'about', to: 'about' },
  { id: 'privacy', to: 'privacy' },
  { id: 'terms', to: 'terms' },
] as const;

export function SiteFooter() {
  const t = useTranslations('footer');
  const locale = useLocale();
  return (
    <footer className="mx-auto mt-8 max-w-7xl border-t border-border p-4" data-site-footer="">
      <nav aria-label={t('label')}>
        <ul className="m-0 flex list-none flex-wrap gap-x-6 gap-y-1 p-0">
          {LINKS.map(({ id, to }) => (
            <li key={id}>
              <Link href={`/${locale}${to ? `/${to}` : ''}`} className="inline-flex min-h-11 items-center text-link underline" data-footer-link={id}>
                {t(id)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </footer>
  );
}
