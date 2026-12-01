---
title: 'Story 6.2: My progress page'
type: 'feature'
created: '2026-11-28'
status: 'done'
baseline_commit: '2d552f929e1a344956d9dcc64073fd8df321dd65'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-6-context.md'
  - '{project-root}/docs/coding-standard.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Story 6.1 records which topics a visitor viewed, but nothing shows it. There is no My progress page, no Continue button, and no state for "progress is turned off" (FR-5.3, AD-18, EXPERIENCE empty states).

**Approach:** A static page `/{locale}/progress` carries the catalog's categories and topics as plain data (a pure `lib/progress` model built at build time); a client component reads the device's progress after hydration and groups the viewed topics per category with counts, a bar plus text, and a Continue button for the last topic opened. A small "progress off" setting (one flag key, read and written only by `features/progress`) lets the page show the off state and lets Story 6.5's notice switch progress on and off; while it is off, `markViewed` writes nothing.

## Boundaries & Constraints

**Always:** Route `src/app/[locale]/progress/page.tsx`, prerendered per locale like search and map, so `progress` joins `PAGES` in `scripts/check-static-routes.mjs`; a harness page `dev/my-progress` renders the same screen with the fixture catalog for browser tests. Pure `lib/progress` (`lib` imports only `lib`): `buildProgressData(catalog, locale)` gives `{ categories: [{ id, name, topics: [{ id, title, level, minutes }] }] }` in reading order, only published topics; `groupProgress(data, progress)` gives `{ total, viewed, groups: [{ id, name, total, viewed, topics }], continueTo }`, where `topics` are only the viewed ones (in reading order), ids the catalog does not list are ignored and not counted, and `continueTo` is `{ id, title, step }` when `last` is a listed topic, else null. The page shows: the heading, a summary "{viewed} of {total} topics viewed", per category an h2 with its name, "{viewed} of {total}" and a bar made of tokens (a div with `role="progressbar"`, value, min, max and a text label, never color alone), the viewed topics as links to `/{locale}/topic/{id}` with their level as a word, a Continue button (a link) that opens the last topic at `?step={lastStep + 1}` when `lastStep` is above 0 and at the topic itself otherwise, and `ClearProgress` (Story 6.1). Before hydration and on the server the page shows the heading and no empty state (the state arrives after the first client read; `aria-busy` is set until then). Empty states, from EXPERIENCE: no viewed topic: "You have not viewed any topic yet. Pick your first one." with a link to Topics (the language home); progress off: "Progress is off. Turn it on to see what you have viewed." with a button that turns it on. The setting: key `vm.progress.off` holding `1`; `isProgressOff()`, `setProgressOff(off)` (turning it off also deletes `vm.progress.v1`), the same `vm-progress` event as 6.1; `markViewed` returns without writing while it is off. Home gets a "My progress" link beside the map link. English and Urdu through messages; logical CSS; links and buttons at least 44 px; the picture-free page works without scripts as the heading plus a note that progress needs scripts is not required (the page is client-read by design, as marks are).

**Never:** No network call, no cookie, no server read of progress. No "Save my progress on this device" notice or Privacy page (6.5 builds the notice on `setProgressOff`). No account or sync. No Home "Continue" block (deferred). No topic text beyond title and level.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Viewed topics | 2 viewed in algebra, 1 in geometry | summary 3 of N; two category groups with counts, bars and links | N/A |
| Continue | `last` is a listed topic with lastStep 2 | button to that topic with `?step=3` | N/A |
| Continue, step 0 | lastStep 0 | button to the topic without `?step` | N/A |
| Unpublished id | stored id not in the catalog | ignored, not counted, not listed; if it is `last`, no Continue | N/A |
| Nothing viewed | no key or empty | empty state "not viewed any topic" and a link to Topics; no Clear button | N/A |
| Progress off | `vm.progress.off` is 1 | off state with a turn-on button; marking writes nothing | N/A |
| Turn on | press the button | flag removed, page shows the empty state | N/A |
| Turn off | `setProgressOff(true)` | flag set, progress key deleted | N/A |
| Corrupt value | bad JSON, wrong shape | treated as nothing viewed; page works | N/A |
| Clear | Clear and confirm | groups vanish, empty state shows | N/A |
| Blocked storage | `localStorage` throws | empty state, no error | N/A |
| Urdu | `/ur/progress` | Urdu text, counts and bars read left to right where numeric | N/A |
| No topics yet | empty catalog | the page says there are no topics yet | N/A |

</frozen-after-approval>

## Code Map

- `src/lib/progress/{index,build}.ts` (new) -- `buildProgressData`, `groupProgress`, types; uses `lib/library` (`loc`, `readingOrder`, `categories`, `topicHref`) and `lib/topic-schema/catalog` types; `Progress` shape comes in as a structural type (lib imports no `features`)
- `src/features/progress/setting.ts` (new) -- `PROGRESS_OFF_KEY`, `isProgressOff`, `setProgressOff`; `store.ts` -- gate in `markViewed`; `useProgress.ts` (new) -- `{ ready, off, progress }` through `useSyncExternalStore` (server snapshot null); `ProgressPage.tsx`, `ProgressScreen.tsx` (new); `index.ts`
- `src/app/[locale]/progress/page.tsx` (new), `src/app/[locale]/dev/my-progress/page.tsx` (harness), `scripts/check-static-routes.mjs`
- `src/features/library/HomePage.tsx` -- the link; `src/i18n/messages/{en,ur}.json` -- `progress.*` additions, `home.progressLink`
- Tests: `tests/unit/progress-page.test.ts`, `tests/e2e/progress.spec.ts` (page cases) and the harness allowlist; docs: `docs/coding-standard.md`

## Tasks & Acceptance

**Execution:**
- [x] `lib/progress` -- the model with the matrix rows
- [x] `setting.ts`, `store.ts` gate, `useProgress.ts`
- [x] `ProgressPage`, `ProgressScreen`, route, harness, static-route list, Home link, messages
- [x] unit tests (every matrix row), e2e (groups, Continue, empty, off and on, clear, corrupt, Urdu, phone, no network), docs, sprint status

**Acceptance Criteria:**
- Given viewed topics, when the page opens, then it lists them per category with counts and a Continue button for the last topic opened (FR-5.3).
- Given no viewed topics or progress turned off, when the page opens, then the empty state of EXPERIENCE for that case appears.
- Given a stored id the catalog does not list, when the page opens, then it is ignored (AD-18).
- Given Clear progress confirmed on the page, when it finishes, then the page shows the empty state.

## Implementation Notes

## Spec Change Log

## Review Triage Log

## Verification

**Commands:**
- `npm run check` -- expected: typecheck, lint, unit tests, build, static-route and bundle checks pass
- `npx playwright test --project=chrome-111 --project=edge-111` -- expected: all pass
