import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { TermsScreen } from '../../../features/legal';

// Terms (Story 6.5, FR-12.3). Static per locale: plain text from the messages, nothing about the visitor.

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t('terms.title')} | ${t('site.name')}` };
}

export default function TermsRoute() {
  return <TermsScreen />;
}
