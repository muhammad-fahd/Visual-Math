import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PlansScreen } from '../../../features/plans';

// Plans (Story 6.6, FR-8.11). Static per locale: free for now, and the waiting-list form, which posts to /api/waitlist.

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t('plans.title')} | ${t('site.name')}` };
}

export default function PlansRoute() {
  return <PlansScreen />;
}
