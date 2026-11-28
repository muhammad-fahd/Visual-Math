---
title: 'Story 6.4: Contact form'
type: 'feature'
created: '2026-11-28'
status: 'done'
baseline_commit: 'cc6f834be3daecf2d467a04275eb75f7d1282ba4'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-6-context.md'
  - '{project-root}/docs/coding-standard.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A visitor has no way to write to the owner except "Report a problem" on a topic. There is no contact page, nothing stores a message, and no mail leaves the site (FR-12.2, AD-28, NFR-2.8).

**Approach:** A static page `/{locale}/contact` with a small form, a public route `POST /api/contact`, one table written through one function, and `server/mail` that emails the owner through Resend. The message is stored first; the email is best effort, so a mail failure never loses a message. Spam is slowed by a honeypot field, a minimum fill time and the limiter, with no third-party CAPTCHA.

## Boundaries & Constraints

**Always:** Migration `0008_contact_message.sql`: table `public.contact_message(id, email, message, locale, emailed, created_at, handled, handled_at)`, `message` 1 to 2000 characters, `email` null or 3 to 254 characters, `locale` `en` or `ur`, row level security with no policy, nothing for anon or authenticated, `service_role` may select; writes only through `contact_save(p_email, p_message, p_locale) returns bigint` and `contact_mark_emailed(p_id)`, both security definer with `search_path = ''` and executable by `service_role` only; `contact_purge()` deletes messages handled more than 12 months ago (AD-17 retention; the daily job of Epic 7 calls it). `lib/contact` (pure, no zod): `cleanMessage` (the same cleaning as `cleanNote` of `lib/report`, limit 2000 characters counted as code points), `checkEmail` (empty is fine; otherwise one address without spaces, control characters or line breaks, 254 characters at most, one `@`, a dot in the domain), `FILL_MIN_MS = 3000`, `MESSAGE_MAX = 2000`; the body schema (zod) is server only in `lib/contact/schema.ts`. Route `src/app/api/contact/route.ts`, dynamic, in this order: `ratelimit` (`contact`, 3 per 600 s per sender) first; `readBody` strict `{ message, email, locale, website, elapsedMs }` (8 KB); a filled `website` or `elapsedMs` under 3000 is answered 204 and nothing is stored or sent (a bot learns nothing); clean the message, 400 `message_required` if empty, 400 `message_too_long`; 400 `email_invalid`; store with `saveContact` (503 `unavailable` when it cannot, the visitor keeps their text); then send the mail with `sendContactMail` inside a try so that any failure only leaves `emailed` false; answer 204 with `Cache-Control: no-store`. `server/mail`: `sendMail({ to, subject, text, replyTo? })` posts to the Resend API with `fetch` and a 5 second timeout, never throws, returns true or false, needs `RESEND_API_KEY`, `MAIL_FROM` and `CONTACT_TO` (all server only, listed in `.env.example`, none prefixed `NEXT_PUBLIC_`) and returns false without any request when one is missing; the subject is a fixed text, `replyTo` is set only to a validated email, the body is plain text with the message, the language and the sender's email. Page: `ContactForm` (client) with a visible-label message box (counter in characters, limit 2000) and an optional email field with a help line ("Only if you want an answer"), a honeypot field named `website` (out of sight, `aria-hidden`, `tabIndex` -1, `autoComplete="off"`), the time the form opened sent as `elapsedMs`; validation on blur and on submit, never per keystroke; on submit with errors a summary banner at the top lists each problem as a link to its field and focus goes to it; sending disables the button and says so; success says "Thank you. We will read it." in a polite live region and clears the form; failures keep the text and say what to do (429: too many, wait a few minutes; 503 or network: not sent, try again). No third-party CAPTCHA, script or font. Home and the Help and FAQ pages link to the page; the FAQ gets a ninth question "How can I contact you?" with a link; `contact` joins `PAGES` of `scripts/check-static-routes.mjs`; `docs/spikes.md` lists the owner steps (Resend account and region check, sender domain with SPF, DKIM, DMARC, the three variables). Messages in English and Urdu; logical CSS; controls at least 44 px.

**Never:** No account, no cookie, no stored IP or user agent (the limiter's salted hash only). No third-party script or CAPTCHA. No email to anyone but `CONTACT_TO`. No admin list of messages (Story 7.6). No HTML in the email. No attachment. No trust in the browser's `elapsedMs` beyond slowing a naive bot.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Message | text only | stored, mailed, 204; form says thank you | N/A |
| With email | valid address | stored with it; mail has reply-to | N/A |
| Mail fails | Resend down, key missing | stored, `emailed` false, still 204 | message never lost |
| Store fails | no database | 503, visitor keeps text | form says try again |
| Honeypot | `website` filled | 204, nothing stored or sent | N/A |
| Too fast | `elapsedMs` 500 | 204, nothing stored or sent | N/A |
| Limited | 4th post in 10 minutes | 429 with Retry-After | form says wait |
| Empty | message blank or only spaces | 400 `message_required`, form lists it | N/A |
| Too long | 2001 characters | 400 `message_too_long` | counter shows it before sending |
| Bad email | `a b@c`, line break, no dot | 400 `email_invalid` | form lists it |
| Hostile text | bidi controls, `<script>`, newlines | cleaned; stored as text; email is plain text | N/A |
| Header injection | email `a@b.c\nBcc: x` | refused as invalid | N/A |
| Bad body | extra field, wrong type, over 8 KB | 400 or 413 | N/A |
| Urdu | `/ur/contact` | Urdu labels and messages, page mirrors | N/A |

</frozen-after-approval>

## Code Map

- `supabase/migrations/0008_contact_message.sql` (pattern of `0005_problem_report.sql`); `src/server/contact.ts` (`saveContact`, `markEmailed` through `adminClient`, pattern of `reports.ts`); `src/server/mail/index.ts`
- `src/lib/contact/{index,schema}.ts`; reuse `cleanNote` from `lib/report`
- `src/app/api/contact/route.ts` (pattern of `api/report/route.ts`); `src/app/[locale]/contact/page.tsx`; `src/features/contact/{ContactForm,ContactScreen,index}.tsx`
- `src/features/library/HomePage.tsx`, `src/features/help/FaqScreen.tsx` (ninth question), `scripts/check-static-routes.mjs`, `.env.example`, `docs/spikes.md`, `src/i18n/messages/{en,ur}.json`
- Tests: `tests/unit/contact-lib.test.ts`, `contact-route.test.ts`, `mail.test.ts`, `contact-migration.test.ts`; `tests/e2e/contact.spec.ts` (answers intercepted as in `report.spec.ts`); update `help.test.ts` (nine questions, drop the "contact" ban), `i18n.test.ts` route lists, `help.spec.ts`

## Tasks & Acceptance

**Execution:**
- [x] migration and `server/contact.ts`, `lib/contact`, `server/mail`
- [x] route with the order above; `.env.example`, `docs/spikes.md`
- [x] page, form, messages (English and Urdu), links, FAQ question, static route list
- [x] unit tests (every matrix row), e2e, screenshots in both languages, docs, sprint status

**Acceptance Criteria:**
- Given a message with an optional email, when it is sent, then it is stored first and then emailed to the owner; a mail failure never loses the message (FR-12.2, AD-28).
- Given a spam-like post, when it has a filled honeypot, a fill time under 3 seconds, or exceeds the limit, then it is not stored or mailed (or is answered 429), with no third-party CAPTCHA (NFR-2.8).
- Given hostile text or a bad email, when it is sent, then it is cleaned or refused and no header can be injected.
- Given the form with errors, when submitted, then a summary lists each problem as a link to its field.

## Implementation Notes

## Spec Change Log

## Review Triage Log

## Verification

**Commands:**
- `npm run check` -- expected: typecheck, lint, unit tests, migration check, build, static-route and bundle checks pass
- `npx playwright test --project=chrome-111 --project=edge-111` -- expected: all pass
