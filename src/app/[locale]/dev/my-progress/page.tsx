import { notFound } from 'next/navigation';
import { ProgressScreen } from '../../../../features/progress';
import { buildProgressData } from '../../../../lib/progress';
import { getCatalog } from '../../../../server/catalog-source';

// The My progress harness (Story 6.2): the real `ProgressScreen` with the fixture catalog, for the browser tests, because
// the built page is prerendered without a database. Like the other harnesses it exists only when the server is started with
// VM_HARNESS=1.
export const dynamic = 'force-dynamic';

export default async function Harness({ params }: { params: Promise<{ locale: string }> }) {
  if (process.env.VM_HARNESS !== '1') notFound();
  const { locale } = await params;
  return <ProgressScreen data={buildProgressData(await getCatalog(), locale)} />;
}
