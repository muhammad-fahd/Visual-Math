// The one place the device's progress key is named and its value is checked (AD-18). Story 5.1 reads it to show the
// "Viewed" mark on a topic card; Story 6.1 adds writing (`store.ts`) on the same parser. The value is checked by hand,
// not with Zod, so the schema library stays out of the browser bundle, and anything that does not match is thrown away whole.

export const PROGRESS_KEY = 'vm.progress.v1';

/** Limits on what a stored value may hold: a hostile or damaged value past them is discarded, never trimmed. */
export const MAX_TOPICS = 5000;
export const MAX_ID_LENGTH = 200;
export const MAX_STEP = 1000;

export interface ProgressEntry {
  /** An ISO time. */
  viewedAt: string;
  /** The step the visitor was on, counted from 0. */
  lastStep: number;
}

export interface Progress {
  /** A Map, so a topic id such as `__proto__` is plain data and never reaches a prototype. */
  topics: Map<string, ProgressEntry>;
  /** The topic opened last; always one of `topics`. */
  last: string | null;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The progress in a raw stored value, or null when it is missing or any part of it is not valid. */
export function parseProgress(raw: string | null): Progress | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(value) || value.v !== 1 || !isRecord(value.topics)) return null;
  const entries = Object.entries(value.topics);
  if (entries.length > MAX_TOPICS) return null;
  const topics = new Map<string, ProgressEntry>();
  for (const [id, entry] of entries) {
    if (id.length === 0 || id.length > MAX_ID_LENGTH || !isRecord(entry)) return null;
    const { viewedAt, lastStep } = entry;
    if (typeof viewedAt !== 'string' || viewedAt.length === 0 || viewedAt.length > 64) return null;
    if (typeof lastStep !== 'number' || !Number.isInteger(lastStep) || lastStep < 0 || lastStep > MAX_STEP) return null;
    topics.set(id, { viewedAt, lastStep });
  }
  const last = value.last;
  if (last !== undefined && last !== null && (typeof last !== 'string' || !topics.has(last))) return null;
  return { topics, last: typeof last === 'string' ? last : null };
}

/** The value to store for these topics: written with `Object.fromEntries`, which defines own properties and never a prototype. */
export function serializeProgress(progress: Progress): string {
  return JSON.stringify({ v: 1, topics: Object.fromEntries(progress.topics), last: progress.last });
}

/** The ids of the topics marked viewed in a raw stored value; empty when the value is missing or not valid. */
export function viewedIds(raw: string | null): ReadonlySet<string> {
  const progress = parseProgress(raw);
  return progress ? new Set(progress.topics.keys()) : NONE;
}

const NONE: ReadonlySet<string> = new Set();
