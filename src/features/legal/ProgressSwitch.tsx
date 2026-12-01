'use client';

import { useTranslations } from 'next-intl';
import { setProgressOff, useProgress } from '../progress';

// "Save my progress on this device", on or off (FR-12.4, AD-17). On by default; switching it off removes the marks at once (the
// `setProgressOff` of Story 6.2), switching it on lets the site mark topics again. The notice and the Privacy page both show it,
// and it reads the one setting, so the two always agree.
export function ProgressSwitch({ idPrefix }: { idPrefix: string }) {
  const t = useTranslations('notice');
  const { ready, off } = useProgress();
  const on = ready ? !off : true;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={`${idPrefix}-progress`} className="inline-flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
        <input
          id={`${idPrefix}-progress`}
          type="checkbox"
          role="switch"
          checked={on}
          onChange={(e) => setProgressOff(!e.target.checked)}
          aria-describedby={`${idPrefix}-progress-help`}
          className="size-6 shrink-0 accent-primary"
          data-testid={`${idPrefix}-progress-switch`}
        />
        {t('switch')}
      </label>
      <p id={`${idPrefix}-progress-help`} className="m-0 ps-9 text-muted">
        {t('switchHelp')}
      </p>
    </div>
  );
}
