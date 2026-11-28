import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { HelpScreen } from '../../../features/help';

// Help (Story 6.3, FR-12.1). Static per locale: plain text from the messages, no catalog and nothing about the visitor.

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t('help.title')} | ${t('site.name')}` };
}

export default function HelpRoute() {
  return <HelpScreen />;
}
