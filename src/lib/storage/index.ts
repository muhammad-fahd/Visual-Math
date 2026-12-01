// What the site keeps in the visitor's browser (FR-12.4, AD-17 item 5, Story 6.5): the one list the storage notice and the
// Privacy page both read, so what they say cannot drift from what the code does. A test scans the source for any key that starts
// with `vm.` (and the cookie name) and fails on one that is not here. Pure.
//
// Essential items make the site work or remember a choice the visitor made; the optional ones are the progress, which the
// visitor can switch off ("Save my progress on this device").

export type StorageKind = 'cookie' | 'localStorage';

export interface StorageItem {
  /** Names the purpose text (`storage.purpose.<id>`) and the notice row. */
  id: string;
  /** The cookie name or the localStorage key. */
  key: string;
  kind: StorageKind;
  essential: boolean;
}

export const STORAGE_ITEMS: readonly StorageItem[] = [
  { id: 'language', key: 'vm-locale', kind: 'cookie', essential: true },
  { id: 'theme', key: 'vm.theme', kind: 'localStorage', essential: true },
  { id: 'hint', key: 'vm.sceneHint', kind: 'localStorage', essential: true },
  { id: 'tier', key: 'vm.tier', kind: 'localStorage', essential: true },
  { id: 'notice', key: 'vm.notice', kind: 'localStorage', essential: true },
  { id: 'progress', key: 'vm.progress.v1', kind: 'localStorage', essential: false },
  { id: 'progressOff', key: 'vm.progress.off', kind: 'localStorage', essential: false },
];

/** The key that remembers the visitor answered the storage notice. */
export const NOTICE_KEY = 'vm.notice';
