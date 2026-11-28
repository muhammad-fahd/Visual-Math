import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ContactScreen } from '../../../features/contact';

// Contact (Story 6.4, FR-12.2). Static per locale: the page carries the form and nothing about the visitor; the form posts to
// /api/contact.

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t('contact.title')} | ${t('site.name')}` };
}

export default function ContactRoute() {
  return <ContactScreen />;
}
