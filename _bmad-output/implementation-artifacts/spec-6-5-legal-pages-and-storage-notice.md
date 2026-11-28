---
title: 'Story 6.5: About, Privacy, Terms and the storage notice'
type: 'feature'
created: '2026-11-28'
status: 'done'
baseline_commit: 'b537c01f3d5c47ab6bbb779deb2ef4c425bb8a5c'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-6-context.md'
  - '{project-root}/docs/coding-standard.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The site stores things on the visitor's device and a little on the server, but says so nowhere. There are no About, Privacy or Terms pages, no notice of what is stored, and no way to turn progress saving on or off except the My progress page (FR-12.3, FR-12.4, AD-17, NFR-2.10).

**Approach:** Three static pages per language (About, Privacy, Terms), a footer that links every site page, and a storage notice shown by the layout. One list in code, `STORAGE_ITEMS`, names every item the site keeps in the browser; the notice and the Privacy page both read it, and a test fails if the code uses a storage key that is not on it. A server setting `STORAGE_NOTICE` (`all`, `none` or a list of country codes, default `all`) decides whether the notice shows; a tiny no-store route `GET /api/notice` reads the host's country header and answers. "Save my progress on this device" is a switch in the notice and on the Privacy page; it uses the `setProgressOff` of Story 6.2.

## Boundaries & Constraints

**Always:** Routes `src/app/[locale]/{about,privacy,terms}/page.tsx`, prerendered per locale, so the three join `PAGES` in `scripts/check-static-routes.mjs`; screens in `src/features/legal`. Plain language, short sentences, English and Urdu (the Urdu is drafted by Claude and flagged for a native and a legal reader; docs/spikes.md gets the legal-review step of NFR-2.10). No sentence may claim what is not true: the Privacy page states only what the architecture records (AD-17): visitors are never identified and have no accounts; the server keeps only what a visitor sends (a problem report: topic, reason, note; a contact message: text, optional email, language) until handled plus 12 months, a sender's salted hash for an hour, and scrubbed error logs for 30 days; data is stored in the EU; no ads, no trackers, no third-party scripts or fonts; mail to the owner goes through Resend; hosting and database are named; browser storage is listed; "Ask us to delete a message" goes through the Contact page. Terms are short and factual (free for now; no accounts; the math is made with care and mistakes can be reported; no warranty beyond that; use for learning). About says what Visual Math is, that it is free, in English and Urdu, and links Help, FAQ and Contact. Privacy names the one cookie exactly: `vm-locale`, the saved language, set only when the visitor presses the language switcher, one year, no personal data. `src/lib/storage/index.ts` (pure): `STORAGE_ITEMS`, each `{ id, key, kind: 'cookie' | 'localStorage', essential: boolean, purposeKey }` for `vm-locale` (cookie), `vm.theme`, `vm.sceneHint`, `vm.tier`, `vm.notice` (all essential) and `vm.progress.v1`, `vm.progress.off` (optional, the progress); a test scans `src` for string keys beginning `vm.` and the cookie name and fails on one that is not listed. Notice: `StorageNotice` (client) in the locale layout above the page content, in the page flow (not fixed over the page), `role="region"` with a label, polite, never auto-dismissed, no heading element; it shows only when the visitor has not answered (`vm.notice` unset) and `/api/notice` says show (a failed request shows it); it lists the items with plain purposes, has the switch "Save my progress on this device" (on unless `vm.progress.off` is set; switching off calls `setProgressOff(true)` and removes the marks at once; on calls `setProgressOff(false)`), a link to Privacy, and one "OK" button that stores `vm.notice` = `1` and closes it; it never writes anything before the visitor presses OK except what the switch does by itself. `lib/notice` (pure): `parseNoticeSetting(value)` (unset, empty, `all` or anything invalid is `all`; `none`; otherwise a comma list of two-letter country codes, case-insensitive, spaces ignored) and `noticeShown(setting, country)` (a missing or unknown country shows it, the safe side). `GET /api/notice`: `ratelimit` first (`notice`, 60 per 600 s), reads `x-vercel-ip-country` and the `STORAGE_NOTICE` environment variable, answers `{ "show": boolean }` with `Cache-Control: no-store`, stores and logs nothing about the visitor. `SiteFooter` (server component, in the locale layout under the page) links Home, Help, FAQ, Contact, About, Privacy, Terms, and "My progress". The Privacy page has the same progress switch. Home needs no new link. The FAQ answer "Do you track me?" links to Privacy. Messages in both languages; logical CSS; controls at least 44 px; the pages and the notice fit 320 px and 200% text. The Playwright configuration marks the notice answered for every test except the notice tests, so the rest keep their layout (a `storageState` with `vm.notice` set).

**Never:** No cookie other than `vm-locale`; no new storage key outside `STORAGE_ITEMS`. No third-party script, font or image. No tracking of the visitor's country: the route answers from the header and keeps nothing. No fixed overlay that hides page content, no focus trap. No dark pattern: declining progress is one switch, as easy as accepting. No claim of legal compliance on the pages.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| First visit, setting all | `STORAGE_NOTICE` unset | notice shows with the list, the switch on, Privacy link | N/A |
| Answered | press OK | closes; `vm.notice` = 1; stays closed after reload | N/A |
| Switch off | progress switch off | `vm.progress.off` set, marks removed, My progress shows "off" | N/A |
| Switch on | on again | flag removed; marking works again | N/A |
| Setting none | `STORAGE_NOTICE=none` | route says false; no notice | N/A |
| Country list | `STORAGE_NOTICE=DE,FR`, header `de` or `FR` | show; header `US`: hide; no header: show | N/A |
| Bad setting | `STORAGE_NOTICE=maybe`, `de,xx1` | treated as `all` | N/A |
| Route fails | network error, 500, bad JSON | notice shows (safe side) | N/A |
| Blocked storage | `localStorage` throws | notice still works for the visit; no error | N/A |
| Privacy page | `/en/privacy`, `/ur/privacy` | cookie `vm-locale`, every key of `STORAGE_ITEMS`, what the server keeps, switch | N/A |
| Drift | a new `vm.` key in code, not in the list | unit test fails | names the key |
| Pages | `/en/about`, `/terms` and Urdu | one h1, short sections, links that exist | N/A |
| Footer | any page | links to all eight pages in the page language | N/A |
| Static | after the build | the six new routes prerendered | check fails otherwise |
| Phone | 360 px, 200% text | no sideways scroll, notice readable | N/A |

</frozen-after-approval>

## Code Map

- `src/lib/storage/index.ts` (new), `src/lib/notice/index.ts` (new), `src/app/api/notice/route.ts` (new, pattern of `api/report/route.ts`)
- `src/features/legal/{index,AboutScreen,PrivacyScreen,TermsScreen,StorageNotice,ProgressSwitch,SiteFooter}.tsx` (new); `src/features/progress` (reuses `setProgressOff`, `isProgressOff`, a small `useProgress`)
- `src/app/[locale]/layout.tsx` (notice and footer), `src/app/[locale]/{about,privacy,terms}/page.tsx`, `scripts/check-static-routes.mjs`, `playwright.config.ts`, `.env.example`, `docs/spikes.md`, `src/features/help/FaqScreen.tsx`, `src/i18n/messages/{en,ur}.json`
- Tests: `tests/unit/storage.test.ts` (the drift scan), `notice.test.ts`, `notice-route.test.ts`, `legal.test.ts`; `tests/e2e/legal.spec.ts`; update `help.test.ts`, `i18n.test.ts`

## Tasks & Acceptance

**Execution:**
- [x] `lib/storage`, `lib/notice`, `/api/notice`, setting in `.env.example`
- [x] legal screens and messages (English first, Urdu native), footer, routes, static list
- [x] `StorageNotice`, `ProgressSwitch`, layout, Playwright default state
- [x] unit tests (every matrix row), e2e, screenshots in both languages, docs, sprint status

**Acceptance Criteria:**
- Given the About, Privacy and Terms pages, when opened in English or Urdu, then they exist (FR-12.3).
- Given the Privacy page, when read, then it names the one functional cookie `vm-locale` (the saved language, set only when the visitor presses the language switcher, one year, no personal data) next to the other browser storage (AD-17).
- Given the storage notice, when it shows, then it lists what is stored including the `vm-locale` cookie, offers "Save my progress on this device" on or off, and declining removes the saved marks; and a setting turns the notice on or off by country (FR-12.4, AD-17).
- Given a new storage key in the code that is not in `STORAGE_ITEMS`, when the tests run, then they fail.

## Implementation Notes

## Spec Change Log

## Review Triage Log

## Verification

**Commands:**
- `npm run check` -- expected: typecheck, lint, unit tests, migration check, build, static-route and bundle checks pass
- `npx playwright test --project=chrome-111 --project=edge-111` -- expected: all pass
