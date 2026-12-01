import { notFound } from 'next/navigation';
import { ClearProgress, ViewedMark } from '../../../../features/progress';

// The progress harness (Story 6.1): `ClearProgress` and two viewed marks, for the browser tests, because the My progress page
// that mounts them is the real one now, but this keeps them testable on their own. Like the other harnesses it exists only when the server is started with VM_HARNESS=1.
export const dynamic = 'force-dynamic';

export default function Harness() {
  if (process.env.VM_HARNESS !== '1') notFound();
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 p-4">
      <div data-testid="mark-a">
        <ViewedMark id="geo-cone-volume" />
      </div>
      <div data-testid="mark-b">
        <ViewedMark id="alg-solve-steps" />
      </div>
      <ClearProgress />
    </main>
  );
}
