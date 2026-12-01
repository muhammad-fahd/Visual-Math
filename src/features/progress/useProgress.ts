'use client';

import { useMemo, useSyncExternalStore } from 'react';
import { parseProgress, PROGRESS_KEY, type Progress } from './read';
import { PROGRESS_OFF_KEY } from './setting';
import { PROGRESS_EVENT } from './store';

// What this device holds, for the My progress page: whether progress is off and the validated progress. The server and the
// first client render see `ready: false` (so the page is the same static HTML for everyone and says nothing about this
// device); the real value arrives after hydration. Blocked or damaged storage reads as nothing viewed.

const subscribe = (notify: () => void) => {
  window.addEventListener('storage', notify);
  window.addEventListener(PROGRESS_EVENT, notify);
  return () => {
    window.removeEventListener('storage', notify);
    window.removeEventListener(PROGRESS_EVENT, notify);
  };
};
const read = (): string => {
  try {
    return `${window.localStorage.getItem(PROGRESS_OFF_KEY) === '1' ? '1' : '0'}|${window.localStorage.getItem(PROGRESS_KEY) ?? ''}`;
  } catch {
    return '0|';
  }
};

export function useProgress(): { ready: boolean; off: boolean; progress: Progress | null } {
  const raw = useSyncExternalStore(subscribe, read, () => null);
  return useMemo(() => {
    if (raw === null) return { ready: false, off: false, progress: null };
    const bar = raw.indexOf('|');
    return { ready: true, off: raw.slice(0, bar) === '1', progress: parseProgress(raw.slice(bar + 1) || null) };
  }, [raw]);
}
