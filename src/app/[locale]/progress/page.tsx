import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ProgressScreen } from '../../../features/progress';
import { buildProgressData } from '../../../lib/progress';
import { getCatalog } from '../../../server/catalog-source';

// My progress (Story 6.2, FR-5.3). Static per locale: the page carries the published topics per category and nothing about
// the visitor; the browser reads this device's progress after hydration, so the server never sees it (FR-5.2).

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t('progress.title')} | ${t('site.name')}` };
}

export default async function ProgressRoute({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <ProgressScreen data={buildProgressData(await getCatalog(), locale)} />;
}
