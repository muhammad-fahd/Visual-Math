// Whether the storage notice shows (FR-12.4, Story 6.5): "where the law requires it", a setting decided by the legal review
// (NFR-2.10). The setting is `STORAGE_NOTICE`: `all` (everyone, the default), `none`, or a list of two-letter country codes.
// Anything that is not one of those is `all`: a mistyped setting must never switch the notice off. A visitor whose country is not
// known sees it, the safe side. Pure; the route reads the environment and the host's country header and calls this.

export type NoticeSetting = { mode: 'all' } | { mode: 'none' } | { mode: 'countries'; countries: ReadonlySet<string> };

const CODE = /^[A-Za-z]{2}$/;

export function parseNoticeSetting(value: string | null | undefined): NoticeSetting {
  const text = (value ?? '').trim();
  const lower = text.toLowerCase();
  if (lower === '' || lower === 'all') return { mode: 'all' };
  if (lower === 'none') return { mode: 'none' };
  const parts = text.split(',').map((p) => p.trim());
  if (parts.length === 0 || !parts.every((p) => CODE.test(p))) return { mode: 'all' };
  return { mode: 'countries', countries: new Set(parts.map((p) => p.toUpperCase())) };
}

export function noticeShown(setting: NoticeSetting, country: string | null | undefined): boolean {
  if (setting.mode === 'all') return true;
  if (setting.mode === 'none') return false;
  const code = (country ?? '').trim();
  // No country, one that is not a code, or a placeholder the host uses for "unknown" (XX) or "Tor" (T1): show it.
  if (!CODE.test(code) || code.toUpperCase() === 'XX' || code.toUpperCase() === 'T1') return true;
  return setting.countries.has(code.toUpperCase());
}
