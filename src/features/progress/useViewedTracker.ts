'use client';

import { useMemo, useRef } from 'react';
import { markViewed } from './store';

// When a topic counts as viewed (FR-5.1): on the visitor's first interaction with the scene, or when the visitor reaches the
// last step. Once per page visit the topic is marked; after that a step change updates the step the visitor was on. An
// address that opens a later step does not count, and neither does a topic with one step until the visitor acts.

export function useViewedTracker(topicId: string) {
  const marked = useRef<string | null>(null);
  return useMemo(
    () => ({
      /** The first interaction with the scene (a pointer, a key, a slider, a drag). */
      interacted(step: number) {
        if (marked.current === topicId) return;
        if (markViewed(topicId, step)) marked.current = topicId; // not while progress is off or storage is blocked
      },
      /** The visitor moved to `step`; `atLast` is true on the last of several steps. */
      stepped(step: number, atLast: boolean) {
        if (marked.current !== topicId && !atLast) return;
        if (markViewed(topicId, step)) marked.current = topicId;
      },
    }),
    [topicId],
  );
}
