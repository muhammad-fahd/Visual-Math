import { PROGRESS_KEY, parseProgress, serializeProgress, type Progress } from './read';
import { isProgressOff } from './setting';

// The only code that writes the device's progress (AD-18, FR-5.1, 5.2, 5.4). It touches `localStorage` and nothing else:
// no network, no cookie. Storage that is blocked, full or throws is ignored, so the page works the same without it.
// Story 6.5 puts the "Save my progress on this device" switch in front of `markViewed` and removes the key through `clearProgress`.

/** Told to this tab after a write or a clear, so marks on mounted components update (other tabs hear `storage`). */
export const PROGRESS_EVENT = 'vm-progress';

const read = (): string | null => {
  try {
    return window.localStorage.getItem(PROGRESS_KEY);
  } catch {
    return null;
  }
};
const told = () => window.dispatchEvent(new Event(PROGRESS_EVENT));

/** The next value after `id` is viewed at `step`: the first `viewedAt` is kept, `lastStep` and `last` follow. */
export function withViewed(current: Progress | null, id: string, step: number, now: Date): Progress {
  const topics = new Map(current?.topics ?? []);
  topics.set(id, { viewedAt: topics.get(id)?.viewedAt ?? now.toISOString(), lastStep: Math.max(0, Math.min(1000, Math.floor(step))) });
  return { topics, last: id };
}

/** Marks a topic viewed on this device. A value on the device that is not valid is replaced by a fresh one. */
export function markViewed(id: string, step: number, now: Date = new Date()): void {
  if (!id || id.length > 200) return;
  if (isProgressOff()) return; // "Save my progress on this device" is off: nothing is written
  try {
    window.localStorage.setItem(PROGRESS_KEY, serializeProgress(withViewed(parseProgress(read()), id, step, now)));
  } catch {
    return; // blocked or full: the visitor is not told, and nothing else changes
  }
  told();
}

/** Deletes the key (FR-5.4). */
export function clearProgress(): void {
  try {
    window.localStorage.removeItem(PROGRESS_KEY);
  } catch {
    return;
  }
  told();
}
