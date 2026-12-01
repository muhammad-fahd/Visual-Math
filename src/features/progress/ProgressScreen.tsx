import { useTranslations } from 'next-intl';
import type { ProgressData } from '../../lib/progress';
import { LanguageSwitcher } from '../i18n/LanguageSwitcher';
import { ProgressPage } from './ProgressPage';

// The whole My progress screen (Story 6.2): the language switch, the heading and the page that reads this device. The route
// and the test harness page both render this; it is the same static HTML for everyone until the browser reads the device.
export function ProgressScreen({ data }: { data: ProgressData }) {
  const t = useTranslations('progress');
  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-6 p-4" data-progress-route="">
      <div className="flex justify-end">
        <LanguageSwitcher />
      </div>
      <h1 className="m-0 text-3xl font-bold">{t('title')}</h1>
      <ProgressPage data={data} />
    </main>
  );
}
