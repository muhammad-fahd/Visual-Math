import { PROGRESS_KEY } from './read';

// "Save my progress on this device" on or off (AD-17 item 5, Story 6.2; Story 6.5's storage notice is the control for it). The
// choice is one flag, `vm.progress.off` = `1`; while it is set `markViewed` writes nothing, and turning progress off deletes the
// saved marks. Storage that is blocked reads as "on" and writes nothing, like everything else here.

export const PROGRESS_OFF_KEY = 'vm.progress.off';
/** Told to this tab after a write, a clear or a switch, so every mounted component rereads (other tabs hear `storage`). */
export const PROGRESS_EVENT = 'vm-progress';

export function isProgressOff(): boolean {
  try {
    return window.localStorage.getItem(PROGRESS_OFF_KEY) === '1';
  } catch {
    return false;
  }
}

export function setProgressOff(off: boolean): void {
  try {
    if (off) {
      window.localStorage.setItem(PROGRESS_OFF_KEY, '1');
      window.localStorage.removeItem(PROGRESS_KEY);
    } else {
      window.localStorage.removeItem(PROGRESS_OFF_KEY);
    }
  } catch {
    return;
  }
  window.dispatchEvent(new Event(PROGRESS_EVENT));
}
