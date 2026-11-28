# First-story spikes (AD-29)

Run 2026-11-26 for Story 1.1 on Windows, Node 26.4, Next.js 16.4.6. Throwaway code was deleted after measuring; the results are the record. A failed or pending spike blocks only the stories named in "Gates".

| # | Spike | Result | Gates |
| --- | --- | --- | --- |
| 1 | 3D and KaTeX on the build target and on devices | Bundle half **done**; device half **pending owner** | Stories 2.3, 2.4 |
| 2 | Supabase CDN: immutable headers, delete, `max-age=30` | **pending owner** | Story 7.3 |
| 3 | Static pages under a script-src that is SRI/hash only | **FAIL as assumed; owner chose `'self' 'unsafe-inline'`; built in Story 1.6** | none |
| 4 | Static topic pages with next-intl root params | **PASS** | Story 1.3 |
| 5 | Noto Nastaliq Urdu subset against 150 KB | **Decided: regular 400 only, 124 KB (Story 1.2 shipped it)** | none |
| 6 | Supabase TOTP, `aal2` on admin routes | **pending owner**; Story 1.4 is built behind the `AdminAuth` port and tested with fakes | Verify before the admin goes live |
| 7 | Contact form mail: Resend account, EU region, sender domain, three variables, migration 0008 | **pending owner**; Story 6.4 stores every message and sends no mail until the variables are set | Before launch |
| 8 | Legal review of the Privacy, Terms and About texts, the storage notice setting `STORAGE_NOTICE`, and a native read of the Urdu | **pending owner**; Story 6.5 ships drafts and shows the notice to everyone | Before launch (NFR-2.10) |
| 9 | Waiting list: migration 0009, legal review of the consent wording, how removal requests are handled | **pending owner**; Story 6.6 stores addresses once the migration is run | Before launch (NFR-2.10) |

Other pending owner steps (Vercel key scoping, a preview Supabase project, Urdu category names, running migrations 0001 to 0003) are in `docs/environments.md`.

## 1. Bundle sizes (done) and devices (pending owner)

A page with a lazy `@react-three/fiber` canvas (cone, `OrbitControls`, `frameloop="demand"`) and a server-rendered KaTeX formula, built with `next build`:

- The 3D chunk is **240 KB gzip** and is not in the initial HTML. Budget 450 KB: fits.
- Chunks referenced by the initial HTML: **172 KB gzip** with no application code yet (React and Next runtime). Budget 200 KB: only about 28 KB of headroom. Finding: the 200 KB seed budget is tight; decide in Story 9.1 whether to raise it. KaTeX renders on the server, so its JS is not in that number; its CSS and fonts are extra.
- KaTeX `strict: 'error'` rejected a malformed formula at build time, as the format relies on.

**Story 2.4 (built, 2026-11-27).** The real viewer's 3D chunk is **238 KB gzip** (three.js and react-three-fiber, no `drei`), under the 450 KB budget; `check-bundle` now fails above it. KaTeX now also runs in the browser, because a live formula must re-render when a slider moves, so its JS is part of a topic page's client code (measure it in Story 9.1 with the 200 KB initial budget). Headless Chrome and Edge on this machine run WebGL 2 in software; that says nothing about a phone. The 30 fps requirement (FR-3.13) is designed for (demand frameloop, dpr at most 1.5, no shadows, 32 segments) and **not measured**.

**Owner steps (devices).** Story 2.4 now exists: open `/en/dev/solid` of a preview or local build started with `VM_HARNESS=1` on a mid-range Android phone (Chrome) and an iPhone (Safari 16.4 or later), and also try the topic page when Story 2.6 lands. Check the cone rotates by touch and pinch-zoom, sliders redraw without lag, KaTeX renders, labels sit beside their lines. Then open `/en` of a preview build on a mid-range Android phone (Chrome) and an iPhone (Safari 16.4 or later): the cone must rotate by touch and pinch-zoom, KaTeX must render, and `chrome://gpu` or `about:support` must show WebGL 2. Record phone model, browser version and result here.

## 2. Supabase CDN (pending owner)

Needs a Supabase project in `eu-central-1` (not created yet).

1. Create a public bucket `topics`. Upload `topics/test/abc.json` with `Cache-Control: public, max-age=31536000, immutable`, then `curl -I` its public URL: expect that header returned and a CDN cache header.
2. Request it twice; expect a cache hit on the second. Delete the object; request again from the same network and from a second location (phone on mobile data). Record how long until it returns 404 everywhere (target: under 60 s).
3. Upload `catalog.json` with `max-age=30`; overwrite it; record how long the old copy is served.

If deletion takes longer than 60 s, Story 7.3 must purge by a different route (signed URLs or an uncached API route); tell me the numbers.

## 3. CSP and inline scripts (FAIL as assumed; decided, built in Story 1.6)

Built a static `[locale]` page with `experimental.sri` (sha256). Findings on `/en`:

- 15 `<script>` tags: 7 external (5 got an `integrity` attribute) and **8 inline**: the Turbopack bootstrap and several `self.__next_f.push([...])` calls that carry the page's own render data.
- The inline data scripts differ on every page and change when a topic is revalidated. So `script-src 'self'` plus a fixed hash list would block them and break hydration, and per-page hashes cannot be known ahead for pages created on demand.

**Decision (owner, 2026-11-26): option 1.** AD-17 is amended; Story 1.6 implements it. Options were:

1. **`script-src 'self' 'unsafe-inline'`** with every other directive strict (`object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`, `connect-src` limited). Risk is moderate here: visitors have no accounts, no untrusted HTML is ever rendered (AD-14), and topics are validated data. Keeps pages static. **Chosen.**
2. Nonce-based CSP: strictest, but forces every page dynamic, losing static delivery and the 3 s page target margin.
3. Hash allowlist generated per page at build and per revalidation: strict and static, but needs custom build and revalidation machinery for every published topic; fragile.

## 4. next-intl root params (PASS)

`/[locale]` and `/[locale]/topic/[id]` with `generateStaticParams` and `dynamicParams = true`, next-intl 4.16.2 reading the locale from `next/root-params`:

- Build output: `/en`, `/ur`, `/en/topic/a`, `/ur/topic/a` prerendered as SSG.
- `<html lang dir>` correct (`en`/`ltr`, `ur`/`rtl`).
- Topics not in `generateStaticParams` (`/en/topic/zzz`, `/ur/topic/new1`) render on demand with HTTP 200 and are then cached (`x-nextjs-cache: HIT`).
- Note: `experimental.rootParams` is no longer needed in 16.4; it prints a warning. Do not set it.

## 5. Noto Nastaliq Urdu subset (measured; decided)

**Decision (owner, Story 1.2):** regular weight 400 only, 124 KB, shipped in `public/fonts/`. The measurements below show why.

Font: Noto Nastaliq Urdu variable TTF from the google/fonts repository (OFL), 690 KB. Subsets used Arabic block U+0600-06FF, digits and basic punctuation, ZWNJ, with all layout features kept, as WOFF2:

| Subset | WOFF2 |
| --- | --- |
| Variable, tight (Arabic block + digits) | 195 KB |
| Variable, wider (adds Latin, presentation forms) | 219 KB |
| Static weight 400, tight | 125 KB |
| Static weight 700, tight | 121 KB |

Budget is 150 KB. One static weight fits; the variable font and 400 plus 700 (about 246 KB) do not. DESIGN.md uses regular for body and bold for Urdu headings. Options for Story 1.2: (a) body in 400 only, headings use the same weight with larger size, no bold file (fits, 125 KB) / (b) 400 first, load 700 later after first paint (about 246 KB total, but not on the critical path) / (c) raise the budget to about 250 KB. Fallback text shows first in every case. Tell me which; the design colors and sizes are unchanged by this.

Commands used (run in an empty scratch folder; needs `uv`):

```
curl -sL -o font.ttf "https://github.com/google/fonts/raw/main/ofl/notonastaliqurdu/NotoNastaliqUrdu%5Bwght%5D.ttf"
uv run --with fonttools --with brotli python -m fontTools.varLib.instancer font.ttf wght=400 -o w400.ttf
uv run --with fonttools --with brotli python -m fontTools.subset w400.ttf --unicodes="U+0600-06FF,U+0020-0039,U+060C,U+061F,U+200C" --layout-features='*' --flavor=woff2 --output-file=w400-tight.woff2
```

The bundle spike was a Next page with `dynamic(() => import('./Scene3D'), { ssr: false })` around an `@react-three/fiber` `Canvas`, `katex.renderToString` on the server, and `next build`; sizes are gzip of `.next/static/chunks/*.js`, initial set = chunks referenced by the built `index.html`. The CSP spike was `experimental: { sri: { algorithm: 'sha256' } }` and counting `<script>` tags in `.next/server/app/en.html`.

## 6. Supabase TOTP and `aal2` (pending owner)

Needs the same Supabase project as spike 2.

1. In the dashboard, enable MFA (TOTP) under Authentication. Create one admin user by SQL or dashboard (no sign-up).
2. In a scratch script with `supabase-js`, sign in with password, call `mfa.enroll({factorType: 'totp'})`, verify a code from an authenticator app, then confirm `getAuthenticatorAssuranceLevel()` returns `currentLevel: 'aal2'` and that a session without the code stays `aal1`.
3. Confirm a server route can read the level from the verified JWT claims (`aal` claim).

Story 1.4 shipped before this ran (owner decision 2026-11-26). The code to check is `src/server/admin/supabase-adapters.ts`: `getClaims()` must return `aal`, `email` and `sub`; `mfa.enroll`, `mfa.challengeAndVerify` and `auth.admin.mfa.deleteFactor` must behave as used. Also run the migration on the project (`supabase/migrations/0001_admin_and_audit.sql`), insert your user into `admin_user`, and sign in end to end. Also prove the takeover case: with only the password (aal1) and one verified factor, call `mfa.enroll` and `mfa.challengeAndVerify` for a second factor directly against the Auth API. Supabase must refuse, or the session must stay aal1. If it grants aal2, the admin is not safe until that is closed. Set the JWT expiry short (about 1 hour) in the dashboard. Record pass or fail. If the `aal` claim is not available server-side as assumed, Story 1.4 must check factors through the Auth API instead.

## 7. Contact form mail (pending owner)

Story 6.4 stores every contact message in `contact_message` and emails the owner through Resend (AD-28). Without the three variables below it still stores the message and sends nothing, so nothing is lost while this is pending.

1. Run migration `supabase/migrations/0008_contact_message.sql` on the Supabase project (with 0001 to 0007).
2. Create a Resend account. AD-28 records that the documented EU sending region is Ireland (eu-west-1) and that Resend's documents do not confirm where account data and logs are kept: do the data-processing and residency check before launch (NFR-2.6).
3. Add a product subdomain as the sender domain in Resend and set its SPF, DKIM and DMARC records at the registrar.
4. In Vercel (production and preview), set the server-only variables `RESEND_API_KEY`, `MAIL_FROM` (for example `Visual Math <contact@mail.example.com>`, an address on the verified domain) and `CONTACT_TO` (the owner's inbox). None is prefixed `NEXT_PUBLIC_`; `.env.example` lists them.
5. Send one message from the live Contact page and confirm it arrives with the visitor's address as Reply-To, and that `emailed` is true on its row.
6. The daily job of Epic 7 must call `contact_purge()` (handled messages are kept 12 months, AD-17); the admin list of messages is Story 7.6.

## 8. Legal review and the storage notice (pending owner)

Story 6.5 ships the About, Privacy and Terms pages and the storage notice as drafts written from what the architecture records. They are not legal advice.

1. Have the privacy and consumer-law review of NFR-2.10 read `/en/privacy` and `/en/terms` (and the Urdu pages) and correct them. Check especially: the data retention periods (12 months after handling, 1 hour for the limiter keys, 30 days for error notes), the named processors (Vercel, Supabase, Resend), and whether Resend's account and log residency allow the sentence "We store data in the European Union".
2. Decide where the storage notice is required and set `STORAGE_NOTICE` in Vercel: `all` (the default, everyone sees it), `none`, or country codes such as `DE,FR,GB`. A visitor whose country is unknown always sees it. The country comes from Vercel's `x-vercel-ip-country` header.
3. Have a native reader check the Urdu text of the three pages and the notice.
4. If the review wants a refund or cancellation policy or other pages, they join the footer list in `features/legal/SiteFooter.tsx` (version 2 adds a refund policy, FR-12.3).

## 9. Waiting list (pending owner)

Story 6.6 adds the waiting-list form on the Plans page (the owner chose to build it, PRD section 14 item 4).

1. Run migration `supabase/migrations/0009_waitlist.sql` on the Supabase project (with 0001 to 0008).
2. Have the legal review (section 8) read the consent sentence on `/en/plans` ("I agree that Visual Math keeps my email address to tell me when plans open. I can ask to be removed at any time.") and the Privacy sentence ("we keep your email address until you ask us to remove it"). Decide the real retention (for example, delete the list when plans open or after a fixed time) and change both texts if it differs.
3. Removal requests arrive through the Contact page. To remove an address, an administrator with the service role runs `select public.waitlist_remove('address@example.com');` (it returns 1 if a row was deleted). An admin button for this belongs to Story 7.6.
4. No confirmation or welcome email is sent. If the review wants double opt-in, it is a new story (mail template, token, confirm route).
