import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { treeHref } from '../../lib/library';
import { LanguageSwitcher } from '../i18n/LanguageSwitcher';
import { DragPicture, FlatPicture, SlidersPicture, StepsPicture } from './Pictures';

// The Help page (Story 6.3, FR-12.1): how to use a topic page, one short section per thing a visitor does, each with a
// small picture where a picture helps. Plain server HTML from messages: nothing to load, nothing stored, readable without a
// script. Sentences are short on purpose (voice rules, Foundation length).

const SECTIONS: readonly { id: string; keys: readonly string[]; picture?: () => React.ReactNode }[] = [
  { id: 'turn', keys: ['turn1', 'turn2', 'turn3', 'turn4', 'turn5', 'turn6'], picture: DragPicture },
  { id: 'sliders', keys: ['sliders1', 'sliders2', 'sliders3', 'sliders4', 'sliders5'], picture: SlidersPicture },
  { id: 'steps', keys: ['steps1', 'steps2', 'steps3', 'steps4'], picture: StepsPicture },
  { id: 'words', keys: ['words1', 'words2'] },
  { id: 'flat', keys: ['flat1', 'flat2', 'flat3', 'flat4'], picture: FlatPicture },
];

const link = 'inline-flex min-h-11 items-center text-link underline';

export function HelpScreen() {
  const t = useTranslations('help');
  const locale = useLocale();
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-8 p-4" data-help="">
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
      {SECTIONS.map(({ id, keys, picture: Picture }) => (
        <section key={id} className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-6" aria-labelledby={`help-${id}`} data-help-section={id}>
          {Picture ? <Picture /> : null}
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <h2 id={`help-${id}`} className="m-0 text-2xl font-semibold">
              {t(`${id}Title`)}
            </h2>
            <ul className="m-0 flex list-disc flex-col gap-1 ps-6">
              {keys.map((k) => (
                <li key={k}>{t(k)}</li>
              ))}
            </ul>
          </div>
        </section>
      ))}
      <p className="m-0">
        <Link href={treeHref(locale, 'faq')} className={link} data-faq-link="">
          {t('faqLink')}
        </Link>
      </p>
    </main>
  );
}
