import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AboutScreen } from '../../../features/legal';

// About (Story 6.5, FR-12.3). Static per locale: plain text from the messages, nothing about the visitor.

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t('about.title')} | ${t('site.name')}` };
}

export default function AboutRoute() {
  return <AboutScreen />;
}
