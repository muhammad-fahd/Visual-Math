---
title: 'Story 6.6: Plans page, free for now (S)'
type: 'feature'
created: '2026-11-28'
status: 'done'
baseline_commit: '219732c5bd0399d17f42e2ca68a834b09172fb81'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-6-context.md'
  - '{project-root}/docs/coding-standard.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Visitors who ask "what will this cost?" find nothing. There is no Plans page that says Visual Math is free for now, and no way to ask to hear when plans open (FR-8.11, PRD section 14 item 4).

**Approach:** A static page `/{locale}/plans` that says Visual Math is free for now, with an optional waiting-list form. The owner chose to build the form: it asks for an email address and an explicit consent, stores only the email in a new table `waitlist`, is protected like the contact form (honeypot, fill time, limiter, no CAPTCHA), and is named in the Privacy page.

## Boundaries & Constraints

**Always:** Migration `0009_waitlist.sql`: table `public.waitlist(id, email, created_at)`, `email` 3 to 254 characters, unique on `lower(email)`, row level security with no policy, nothing for anon or authenticated, `service_role` may select; writes only through `waitlist_join(p_email text) returns void` (inserts, and does nothing when the address is already there, so a repeat looks the same as a first time and an address cannot be probed) and `waitlist_remove(p_email text) returns integer` (deletes one address, case-insensitive, for a removal request; used by the owner or the admin later); both security definer, `search_path = ''`, executable by `service_role` only. Nothing else is stored: no language, no IP, no consent flag (the row exists only because consent was given, and the time is `created_at`). `lib/waitlist` reuses `checkEmail` of `lib/contact` and requires a non-empty address; the body schema (zod, server only) is strict `{ email, consent, website, elapsedMs }` with `consent` the literal `true`. Route `POST /api/waitlist` in this order: `ratelimit` (`waitlist`, 3 per 600 s); strict body (4 KB); a filled `website` or `elapsedMs` under 3000 is answered 204 and nothing is stored; `consent` missing or false is 400 `consent_required`; empty email 400 `email_required`; invalid 400 `email_invalid`; store with `saveWaitlist` (503 `unavailable` when it cannot, the visitor keeps the form); 204 with `Cache-Control: no-store`. No email is sent to the visitor (no confirmation mail in this story). Page: `PlansScreen` with an h1 "Plans"; "Visual Math is free for now." as the first sentence; two short sentences that there is nothing to buy yet and that a visitor can join a waiting list to hear when that changes; a `WaitlistForm` (client) with a visible-label email field (`type=email`, `dir=ltr`), a required consent checkbox with the explicit text "I agree that Visual Math keeps my email address to tell me when plans open. I can ask to be removed at any time.", a honeypot, the time the form opened, and a Join button; validation on blur and on submit (not on keystroke, not when focus moves to the button), a summary of problems with links to the fields, focus to it, a polite "Thank you. You are on the list." on success and the form cleared, failures keep the text (429: too many, wait; 503 or network: not saved, try again). Links under the form to Privacy and Contact. The Privacy page names the waiting list in the server section ("If you join the waiting list, we keep your email address until you ask us to remove it."). Footer gets a Plans link (nine links); the FAQ answer "Is Visual Math free?" links to Plans; `plans` joins `PAGES` of `scripts/check-static-routes.mjs`; `docs/spikes.md` lists the owner steps (run migration 0009; legal review of the consent wording and the retention sentence; how a removal request is handled with `waitlist_remove`). English and Urdu (Urdu drafted by Claude, flagged); logical CSS; controls at least 44 px; fits 320 px and 200% text.

**Never:** No third-party CAPTCHA, script or form service. No stored data beyond the email. No pre-ticked consent box. No claim of prices, dates or plans that do not exist. No confirmation or marketing email in this story. No subscription or payment code (version 2). The form never shows whether an address was already on the list.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Join | valid email, consent ticked | stored, 204, "Thank you. You are on the list." | N/A |
| Again | the same address, other case | still 204, one row | looks like a first time |
| No consent | box not ticked | 400 `consent_required`; form lists it; nothing sent from the browser | summary link to the box |
| No email | blank | 400 `email_required` | form lists it |
| Bad email | `a b@c`, line break, no dot | 400 `email_invalid` | form lists it |
| Honeypot | `website` filled | 204, nothing stored | N/A |
| Too fast | `elapsedMs` 500 | 204, nothing stored | N/A |
| Limited | 4th post in 10 minutes | 429 with Retry-After | form says wait |
| Store fails | no database | 503, visitor keeps the form | form says try again |
| Remove | `waitlist_remove('A@B.co')` after joining `a@b.co` | one row deleted | N/A |
| Bad body | extra field, consent as text, over 4 KB | 400 or 413 | N/A |
| Urdu | `/ur/plans` | Urdu text, page mirrors, email stays left to right | N/A |
| Privacy | `/en/privacy` | names the waiting list and what is kept | N/A |

</frozen-after-approval>

## Code Map

- `supabase/migrations/0009_waitlist.sql` (pattern of `0008`); `src/server/waitlist.ts` (`saveWaitlist` through `adminClient`); `src/lib/waitlist/{index,schema}.ts`; `src/app/api/waitlist/route.ts` (pattern of `api/contact/route.ts`)
- `src/features/plans/{index,PlansScreen,WaitlistForm}.tsx` (pattern of `features/contact`); `src/app/[locale]/plans/page.tsx`
- `src/features/legal/{SiteFooter,LegalScreens}.tsx` (link, `server5`), `src/features/help/FaqScreen.tsx` (link), `scripts/check-static-routes.mjs`, `docs/spikes.md`, `docs/coding-standard.md`, `src/i18n/messages/{en,ur}.json`
- Tests: `tests/unit/waitlist-lib.test.ts`, `waitlist-route.test.ts`, `waitlist-migration.test.ts`; `tests/e2e/plans.spec.ts`; update `legal.test.ts` and `legal.spec.ts` (nine footer links, the Privacy line), `help.test.ts`, `i18n.test.ts`, `storage.test.ts` if needed

## Tasks & Acceptance

**Execution:**
- [x] migration, `server/waitlist.ts`, `lib/waitlist`, route
- [x] page, form, messages (English first, Urdu native), footer, FAQ and Privacy lines, static list
- [x] unit tests (every matrix row), e2e, screenshots in both languages, docs, owner steps, sprint status

**Acceptance Criteria:**
- Given the Plans page, when it opens, then it says Visual Math is free for now (FR-8.11).
- Given the waiting-list form, when it is shown, then it has explicit consent text, stores only an email in `waitlist`, and is named in the Privacy page (PRD section 14 item 4).
- Given a spam-like post (honeypot, fill time under 3 seconds, over the limit), when it is sent, then nothing is stored.
- Given an address already on the list, when it is sent again, then the answer is the same and there is one row.

## Implementation Notes

## Spec Change Log

## Review Triage Log

## Verification

**Commands:**
- `npm run check` -- expected: typecheck, lint, unit tests, migration check, build, static-route and bundle checks pass
- `npx playwright test --project=chrome-111 --project=edge-111` -- expected: all pass
