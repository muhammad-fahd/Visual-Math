import { MAX_ID_LENGTH, MAX_STEP, MAX_TOPICS, PROGRESS_KEY, parseProgress, serializeProgress, type Progress } from './read';
import { PROGRESS_EVENT as EVENT, isProgressOff } from './setting';

// The only code that writes the device's progress (AD-18, FR-5.1, 5.2, 5.4). It touches `localStorage` and nothing else:
// no network, no cookie. Storage that is blocked, full or throws is ignored, so the page works the same without it.
// `markViewed` does nothing while "Save my progress on this device" is off (`setting.ts`); `clearProgress` removes the key.

/** Told to this tab after a write or a clear, so marks on mounted components update (other tabs hear `storage`). */
export { PROGRESS_EVENT } from './setting';

const read = (): string | null => {
  try {
    return window.localStorage.getItem(PROGRESS_KEY);
  } catch {
    return null;
  }
};
const told = () => window.dispatchEvent(new Event(EVENT));

/** The next value after `id` is viewed at `step`: the first `viewedAt` is kept, `lastStep` and `last` follow. */
export function withViewed(current: Progress | null, id: string, step: number, now: Date): Progress {
  const topics = new Map(current?.topics ?? []);
  // The list never grows past what the reader accepts: at the limit the topic viewed longest ago makes room, so one more mark can
  // never turn the whole value invalid and lose it all.
  if (!topics.has(id) && topics.size >= MAX_TOPICS) {
    let oldest: string | null = null;
    for (const [key, entry] of topics) if (oldest === null || entry.viewedAt < topics.get(oldest)!.viewedAt) oldest = key;
    if (oldest !== null) topics.delete(oldest);
  }
  topics.set(id, { viewedAt: topics.get(id)?.viewedAt ?? now.toISOString(), lastStep: Math.max(0, Math.min(MAX_STEP, Math.floor(step))) });
  return { topics, last: id };
}

/** Marks a topic viewed on this device and says whether it was written. A value on the device that is not valid is replaced by a fresh one. */
export function markViewed(id: string, step: number, now: Date = new Date()): boolean {
  if (!id || id.length > MAX_ID_LENGTH) return false;
  if (isProgressOff()) return false; // "Save my progress on this device" is off: nothing is written
  try {
    window.localStorage.setItem(PROGRESS_KEY, serializeProgress(withViewed(parseProgress(read()), id, step, now)));
  } catch {
    return false; // blocked or full: the visitor is not told, and nothing else changes
  }
  told();
  return true;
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
