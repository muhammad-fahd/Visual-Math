import { categories, loc, readingOrder, topicHref } from '../library';
import type { Catalog, Level } from '../topic-schema/catalog';

// The model of the My progress page (Story 6.2, FR-5.3, AD-18). `buildProgressData` is what the server knows: the published
// topics per category, in reading order, as plain data the page carries. `groupProgress` is what the browser adds: the viewed
// topics from the device grouped per category with counts, and where Continue goes. Pure; a stored id the catalog does not list
// (an unpublished topic) is ignored everywhere.

export interface ProgressTopic {
  id: string;
  title: string;
  level: Level;
  minutes: number;
}
export interface ProgressCategory {
  id: string;
  name: string;
  topics: ProgressTopic[];
}
export interface ProgressData {
  categories: ProgressCategory[];
}

/** The progress as the device holds it; `features/progress` produces this shape, so `lib` names it without importing it. */
export interface DeviceProgress {
  topics: ReadonlyMap<string, { viewedAt: string; lastStep: number }>;
  last: string | null;
}

export interface ProgressGroup {
  id: string;
  name: string;
  /** All published topics in the category. */
  total: number;
  /** How many of them are viewed. */
  viewed: number;
  /** The viewed ones, in reading order. */
  topics: ProgressTopic[];
}
export interface ProgressSummary {
  total: number;
  viewed: number;
  /** Only the categories with a viewed topic. */
  groups: ProgressGroup[];
  /** The topic opened last, when the catalog lists it, and the step it was on (0 first). */
  continueTo: { id: string; title: string; step: number; href: string } | null;
}

export function buildProgressData(catalog: Catalog, locale: string): ProgressData {
  const order = readingOrder(catalog);
  const out: ProgressCategory[] = [];
  for (const node of categories(catalog)) {
    const topics = order
      .filter((t) => t.path.category === node.category)
      .map((t) => ({ id: t.id, title: loc(t.title, locale), level: t.level, minutes: t.estimatedMinutes }));
    if (topics.length > 0) out.push({ id: node.category, name: loc(node.name, locale), topics });
  }
  return { categories: out };
}

export function groupProgress(data: ProgressData, progress: DeviceProgress | null, locale: string): ProgressSummary {
  const viewedIds = progress ? new Set(progress.topics.keys()) : new Set<string>();
  const groups: ProgressGroup[] = [];
  let total = 0;
  let viewed = 0;
  let listed: ProgressTopic | undefined;
  for (const c of data.categories) {
    total += c.topics.length;
    const seen = c.topics.filter((t) => viewedIds.has(t.id));
    viewed += seen.length;
    if (progress?.last) listed ??= c.topics.find((t) => t.id === progress.last);
    if (seen.length > 0) groups.push({ id: c.id, name: c.name, total: c.topics.length, viewed: seen.length, topics: seen });
  }
  const step = listed && progress ? (progress.topics.get(listed.id)?.lastStep ?? 0) : 0;
  const continueTo = listed ? { id: listed.id, title: listed.title, step, href: topicHref(locale, listed.id) + (step > 0 ? `?step=${step + 1}` : '') } : null;
  return { total, viewed, groups, continueTo };
}
