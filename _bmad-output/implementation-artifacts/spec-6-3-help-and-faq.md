---
title: 'Story 6.3: Help page and FAQ'
type: 'feature'
created: '2026-11-28'
status: 'done'
baseline_commit: '1499a34b7ee580aebd4508c4e084aa3b76d2cfa1'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-6-context.md'
  - '{project-root}/docs/coding-standard.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A visitor who cannot turn a picture, does not know the sliders can be typed into, or wonders where their progress is kept has nowhere to look. There is no Help page and no FAQ (FR-12.1, FR-12.5 S).

**Approach:** Two static pages per language, `/{locale}/help` and `/{locale}/faq`, written as plain server components from messages (no catalog, no database, no script needed to read them). Help has one short section per thing a visitor does with a topic page: turn and zoom the picture, change the numbers, follow the steps, open a marked word, and what to expect when the 3D picture is flat. Each section has a small inline SVG picture. The FAQ lists the common questions as question and answer pairs. Home links to both.

## Boundaries & Constraints

**Always:** Routes `src/app/[locale]/help/page.tsx` and `faq/page.tsx`, prerendered per locale, so `help` and `faq` join `PAGES` in `scripts/check-static-routes.mjs`. Components `HelpScreen` and `FaqScreen` in `src/features/help` (`features` may import `features`, `lib`, `i18n`). Each page has the language switcher, one h1, sections as h2 with the text under them, a link back to Home, and a link between the two pages. Help sections, in this order: "Turn the picture" (drag; two-finger pinch on a phone; Tab to the picture and use the arrow keys, Esc leaves; Zoom in, Zoom out, Move picture, Reset view, Full screen), "Change the numbers" (slider; type in the box beside it; arrow keys on a slider; Reset all), "Follow the steps" (Next, Back; a step is only advice, the sliders always work), "Words with a dotted underline" (press one for a short explanation), "If the 3D picture does not show" (flat picture and a short message; same numbers and words; the offer to use the light picture). Each of the first three and the last has one inline SVG picture (drag, sliders, steps, flat picture) drawn with theme tokens only (`stroke-*`, `fill-*` and `text-*` classes, no hex), `aria-hidden`, `focusable="false"`, never carrying meaning the text does not; they must fit 320 px. The FAQ answers: Is it free; Do I need an account; Where is my progress saved (links to My progress); Can I use it in Urdu; Can I use it without a mouse (links to Help); Why is my 3D picture flat; I found a mistake (Report a problem on a topic page); Do you track me ("No ads. We do not sell your data."). Each answer is at most three sentences, shown with `details` and `summary` (a native disclosure, summary at least 44 px, works without scripts), all closed at first except none open. Sentences follow the voice rules: short, everyday words, no exclamation marks, no shaming, Foundation length (12 words or fewer per sentence, one idea each); Urdu written natively. No claim the product does not make true: no "no cookies" (the language cookie exists), no link to a page that does not exist yet (Contact, About, Privacy come in 6.4 and 6.5). Home gets two links, Help and FAQ, beside "My progress". All text through messages (`help.*`, `faq.*`, `home.helpLink`, `home.faqLink`); logical CSS; links at least 44 px; pages scroll without horizontal overflow at 360 px and at 200% text size.

**Never:** No third-party script, font or image file (SVG inline only). No form, no storage read or write, no network call. No contact form (6.4). No new colors or tokens.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Help in English | `/en/help` | h1 Help, the five sections in order, four pictures | N/A |
| Help in Urdu | `/ur/help` | the same sections in Urdu, page mirrors, pictures unmirrored | N/A |
| FAQ in English | `/en/faq` | h1 and eight questions, each a closed disclosure | N/A |
| Open an answer | press a question (mouse, Enter, Space) | the answer shows; others unchanged | N/A |
| No script | scripts disabled | both pages fully readable, answers open natively | N/A |
| Links | progress answer, keyboard answer, Home, between pages | each goes to an existing page | N/A |
| Phone | 360 px wide | no sideways scroll; pictures scale | N/A |
| Static | after the build | `/en/help`, `/ur/help`, `/en/faq`, `/ur/faq` are prerendered | check fails otherwise |
| Words | every message key | exists in both languages, no `!` in English, no sentence over 12 words in Help and FAQ English | test fails otherwise |

</frozen-after-approval>

## Code Map

- `src/features/help/{index,HelpScreen,FaqScreen,Pictures}.tsx` (new) -- screens, inline SVG pictures
- `src/app/[locale]/help/page.tsx`, `src/app/[locale]/faq/page.tsx` (new, pattern of `search/page.tsx`); `scripts/check-static-routes.mjs` (`PAGES`); `tests/unit/i18n.test.ts` route lists
- `src/features/library/HomePage.tsx` -- two links; `src/i18n/messages/{en,ur}.json` -- `help.*`, `faq.*`, `home.helpLink`, `home.faqLink`
- Tests: `tests/unit/help.test.ts` (server HTML, both languages, word parity, sentence length, no `!`), `tests/e2e/help.spec.ts` (pages, disclosure, links, Urdu, phone, no script, static); docs: `docs/coding-standard.md` (static content pages)

## Tasks & Acceptance

**Execution:**
- [x] messages (English first, Urdu native), `Pictures.tsx`, `HelpScreen`, `FaqScreen`
- [x] routes, static-route list, Home links
- [x] unit tests (every matrix row), e2e, screenshots in both languages, docs, sprint status

**Acceptance Criteria:**
- Given the Help page, when it opens in English or Urdu, then it explains drag, zoom, sliders and steps with short pictures (FR-12.1).
- Given the FAQ page, when it opens, then it answers the common questions (FR-12.5, S).
- Given a keyboard or no script, when a visitor reads either page, then every section and answer can be reached and read.
- Given the built site, when the static route check runs, then Help and FAQ are prerendered for both languages.

## Implementation Notes

## Spec Change Log

## Review Triage Log

## Verification

**Commands:**
- `npm run check` -- expected: typecheck, lint, unit tests, build, static-route and bundle checks pass
- `npx playwright test --project=chrome-111 --project=edge-111` -- expected: all pass
