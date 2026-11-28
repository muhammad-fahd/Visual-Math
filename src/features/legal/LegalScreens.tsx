import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { treeHref } from '../../lib/library';
import { LanguageSwitcher } from '../i18n/LanguageSwitcher';
import { ProgressSwitch } from './ProgressSwitch';
import { StorageList } from './StorageList';

// The About, Privacy and Terms pages (Story 6.3 pattern, Story 6.5, FR-12.3): plain server HTML from messages, one h1, short
// sections. The Privacy page says only what the architecture records (AD-17) and carries the same storage list and progress switch
// as the notice. These are drafted texts, not legal advice: the legal review of NFR-2.10 is an owner step (docs/spikes.md).

interface Section {
  id: string;
  keys: readonly string[];
  /** Links under the section: message key and page. */
  links?: readonly { key: string; to: string }[];
  extra?: 'storage' | 'switch';
}

const link = 'inline-flex min-h-11 items-center text-link underline';

function Page({ ns, sections, marker }: { ns: 'about' | 'privacy' | 'terms'; sections: readonly Section[]; marker: string }) {
  const t = useTranslations(ns);
  const locale = useLocale();
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-8 p-4" {...{ [marker]: '' }}>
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
      {sections.map((s) => (
        <section key={s.id} className="flex flex-col gap-3" aria-labelledby={`${ns}-${s.id}`} data-legal-section={s.id}>
          <h2 id={`${ns}-${s.id}`} className="m-0 text-2xl font-semibold">
            {t(`${s.id}Title`)}
          </h2>
          {s.keys.length > 0 ? (
            <ul className="m-0 flex list-disc flex-col gap-1 ps-6">
              {s.keys.map((k) => (
                <li key={k}>{t(k)}</li>
              ))}
            </ul>
          ) : null}
          {s.extra === 'storage' ? <StorageList /> : null}
          {s.extra === 'switch' ? <ProgressSwitch idPrefix="privacy" /> : null}
          {s.links?.map((l) => (
            <Link key={l.key} href={treeHref(locale, l.to)} className={link}>
              {t(l.key)}
            </Link>
          ))}
        </section>
      ))}
    </main>
  );
}

export function AboutScreen() {
  return (
    <Page
      ns="about"
      marker="data-about"
      sections={[
        { id: 'what', keys: ['what1', 'what2', 'what3'] },
        { id: 'free', keys: ['free1', 'free2'] },
        { id: 'more', keys: [], links: [{ key: 'helpLink', to: 'help' }, { key: 'faqLink', to: 'faq' }, { key: 'contactLink', to: 'contact' }] },
      ]}
    />
  );
}

export function PrivacyScreen() {
  return (
    <Page
      ns="privacy"
      marker="data-privacy"
      sections={[
        { id: 'device', keys: ['device1', 'device2'], extra: 'storage' },
        { id: 'server', keys: ['server1', 'server2', 'server3', 'server4', 'server5'] },
        { id: 'never', keys: ['never1', 'never2'] },
        { id: 'helpers', keys: ['helpers1', 'helpers2', 'helpers3'] },
        { id: 'choices', keys: ['choices1', 'choices2'], extra: 'switch', links: [{ key: 'progressLink', to: 'progress' }, { key: 'contactLink', to: 'contact' }] },
      ]}
    />
  );
}

export function TermsScreen() {
  return (
    <Page
      ns="terms"
      marker="data-terms"
      sections={[
        { id: 'use', keys: ['use1', 'use2'] },
        { id: 'accuracy', keys: ['accuracy1', 'accuracy2', 'accuracy3'] },
        { id: 'promises', keys: ['promises1', 'promises2'] },
        { id: 'fair', keys: ['fair1', 'fair2'] },
        { id: 'changes', keys: ['changes1'], links: [{ key: 'privacyLink', to: 'privacy' }] },
      ]}
    />
  );
}
