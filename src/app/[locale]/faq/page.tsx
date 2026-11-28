import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { FaqScreen } from '../../../features/help';

// The FAQ (Story 6.3, FR-12.5). Static per locale: plain text from the messages, no catalog and nothing about the visitor.

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t('faq.title')} | ${t('site.name')}` };
}

export default function FaqRoute() {
  return <FaqScreen />;
}
