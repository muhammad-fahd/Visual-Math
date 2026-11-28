---
title: 'Story 6.1: Viewed marks on the device'
type: 'feature'
created: '2026-11-28'
status: 'done'
baseline_commit: '8a3bbb51c295bc53bd26faa2a21d5b892c15c5ec'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-6-context.md'
  - '{project-root}/docs/coding-standard.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The cards, search results and learning map already show a "Viewed" mark (Story 5.1 reads `vm.progress.v1`), but nothing ever writes it, so no topic is ever marked. There is also no way to clear progress (FR-5.1, 5.2, 5.4, AD-18).

**Approach:** `features/progress` gets the writer and the clear action next to the reader. A pure module validates the whole stored value by hand (no zod in the browser), builds the next value and writes it. The topic page marks a topic viewed on the visitor's first interaction with the scene (a pointer, key or wheel event inside the picture, or any slider, typed box or drag that changes a parameter) or when the visitor moves to the last step. A `ClearProgress` component asks for confirmation and then deletes the key. Nothing here touches the network.

## Boundaries & Constraints

**Always:** The one key is `vm.progress.v1`, shape `{v: 1, topics: {id: {viewedAt, lastStep}}, last: id}`; only `features/progress` reads or writes it. `viewedAt` is an ISO time string; `lastStep` a whole number from 0. A value is valid only if the whole of it is: any other `v`, a non-object, an array for `topics`, a bad entry, a `last` that names no topic in `topics`, a topic id that is empty or over 200 characters, or more than 5000 topics, discards the whole value (the writer then starts a new one; the reader shows no marks). A topic id such as `__proto__` or `constructor` is handled as plain data (a Map, then `Object.fromEntries`) and never changes a prototype. `markViewed(id, step)` keeps the first `viewedAt`, sets `lastStep` and `last`. A topic is marked at the first interaction (once per page visit), and when the visitor reaches the last step by Next, Back or the step list (not by an address with `?step=` alone, and a topic with one step is marked only by interaction). After that, a visitor's step change updates `lastStep`. Storage that is blocked, full or throws is ignored silently; the page works the same. After a write or a clear the same tab is told (a `vm-progress` window event) so marks on other mounted components update, and other tabs hear `storage`. `ClearProgress`: a button opens a confirmation with "Clear" and "Keep" buttons (focus moves to the confirmation and back, Escape keeps), Clear deletes the key and says so in a polite live region. It lives in `features/progress`; Story 6.2 mounts it. Text through messages in English and Urdu; logical CSS; no color alone; buttons at least 44 px.

**Never:** No network call, no cookie, no server code. No zod in the browser bundle. No second key and no other shape. No gate for "Save my progress on this device" yet (Story 6.5 adds the switch and the key's removal through the one module here). No My progress page (6.2).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| First interaction | slider moved, or a drag, key or wheel in the picture | topic written with viewedAt now and lastStep, `last` set | N/A |
| Last step | Next to the last of 3 steps | marked viewed, lastStep 2 | N/A |
| Deep link | `?step=2` on load, no action | not marked | N/A |
| Single step | one step, no action | not marked; marked by interaction | N/A |
| Already viewed | second topic visit | viewedAt kept, lastStep and `last` updated | N/A |
| Network | any marking | zero requests | N/A |
| Clear | Clear then confirm | key removed, marks gone, message said | Keep or Escape leaves the key |
| Corrupt | not JSON, wrong v, bad entry, bad `last`, 5001 topics | discarded whole; next write starts fresh; page works | N/A |
| Hostile id | `__proto__` topic id | stored as data, prototype untouched | N/A |
| Blocked | `localStorage` throws | silent, no crash | N/A |

</frozen-after-approval>

## Code Map

- `src/features/progress/store.ts` (new, pure + storage) -- `parseProgress(raw)`, `markViewed(id, step)`, `clearProgress()`, `PROGRESS_EVENT`; `read.ts` -- `viewedIds` reuses `parseProgress`; `useViewedIds.ts` -- also subscribe to `PROGRESS_EVENT`
- `src/features/progress/useViewedTracker.ts` (new hook) -- `{interacted, stepped}` for one topic, once-per-visit logic
- `src/features/progress/ClearProgress.tsx` (new) and `index.ts` exports
- `src/features/topic/TopicPage.tsx` -- wrap the picture in a capture wrapper (pointer, key, wheel), call the tracker from `onChanged` and from the step changes
- `src/i18n/messages/{en,ur}.json` -- `progress.*`; a dev harness page `src/app/[locale]/dev/progress/page.tsx` for the e2e of `ClearProgress`
- Tests: `tests/unit/progress.test.ts`, `tests/e2e/progress.spec.ts`, `scene-frame-harness` allowlist; docs: `docs/coding-standard.md` "Progress on the device"

## Tasks & Acceptance

**Execution:**
- [x] `store.ts` and `read.ts` -- validation, write, clear, event; `viewedIds` on the same parser
- [x] `useViewedTracker.ts`, `TopicPage.tsx` -- the marking rules
- [x] `ClearProgress.tsx`, messages, harness page -- confirm and delete
- [x] unit tests (every matrix row), e2e (marking, no network, clear, corrupt value), docs, sprint status

**Acceptance Criteria:**
- Given a visitor interacts with the scene or reaches the last step, when it happens, then the topic is marked viewed in `localStorage` only (FR-5.1, 5.2).
- Given a test that records network calls, when a topic is marked viewed, then no request is made (FR-5.2).
- Given Clear progress and its confirmation, when confirmed, then the key is deleted; when kept, it stays (FR-5.4).
- Given a corrupt or hostile stored value, when the page loads, then it is discarded and the page works (AD-18).

## Implementation Notes

## Spec Change Log

## Review Triage Log

## Verification

**Commands:**
- `npm run check` -- expected: typecheck, lint, unit tests, build, static-route and bundle checks pass
- `npx playwright test --project=chrome-111 --project=edge-111` -- expected: all pass
