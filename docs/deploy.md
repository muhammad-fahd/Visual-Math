# Deploying Visual Math

The plan is the one in AD-23: **Vercel Pro with functions in `fra1` (Frankfurt)** and **Supabase Pro in `eu-central-1` (Frankfurt)**. One EU region serves Europe and Asia: pages, scripts, fonts and published topic files are served from the CDN near the visitor, and only a few requests (contact, waiting list, report a problem, the storage-notice check, the error log, the admin) reach Frankfurt. All data stays in the EU (AD-17). The reasons and the Cloudflare alternative are in AD-23.

Every step says who does it and how you know it is done. Do them in order. Steps marked **owner** cannot be done from code. Prices change: check the current plan prices before you buy.

## 1. Accounts and decisions (owner)

1. Choose the product domain and a sender subdomain for mail (for example `mail.<domain>`). SRS 1.6 still lists the name and its availability as open.
2. Create a **Vercel** account and upgrade to **Pro**. The free Hobby plan only allows personal, non-commercial use. Add a spend alert. Keep "Auto Approval of private-repo committers" off.
3. Create a **Supabase** organization and a **Pro** project in **`eu-central-1` (Frankfurt)**. The region is fixed when the project is created, so choose it carefully. Save the project URL, the anon key and the service-role key in a password manager.
4. Create a **Supabase project for previews** (a separate project, Free is fine) with only synthetic data. Preview deployments get this project's keys, never the production key (AD-24).
5. Create a **Resend** account. Add the sender domain and set its SPF, DKIM and DMARC records at your registrar. Choose the EU sending region (Ireland). Ask Resend, in writing, where account data and logs are kept (AD-28 says their documents do not confirm it).
6. Read both providers' data-processing terms (Vercel, Supabase, Resend) against `/en/privacy`. The page says "We store data in the European Union" and names all three.

Done when: you hold the production and preview project keys, the Resend domain shows as verified, and the residency answers are in hand.

## 2. Database (owner, with the migration check)

1. Run `npm run check` locally. It applies every migration on a throwaway Postgres and fails if any table lacks row level security.
2. On the **production** project run `supabase/migrations/0001` to `0009` **in order** (`docs/environments.md` still says 0001 to 0004; the list now ends at 0009: tree, rate limit and error log, problem report, catalog rows, published topic, contact message, waiting list). Use the reviewed, manual-approval path; never paste a migration you have not read.
3. In the Supabase dashboard enable MFA (TOTP) and create the **one** admin user by hand (no sign-up). This is spike 6 in `docs/spikes.md`: check that `aal2` is reached and that a server route reads it.
4. Have the Urdu category names in `0003_seed_categories.sql` read by a native speaker (NFR-6.4). Renaming later is done in the admin (Story 7.5).
5. Create the public Storage bucket `topics` as the architecture describes and run spike 2 (immutable headers, delete, the 30-second `max-age`) before Story 7.3.

Done when: the tables exist, `anon` and `authenticated` can read nothing, and the admin can sign in with the second step.

## 3. Vercel project (owner)

1. Import the repository. Set the **Node.js version to 24** (the repository pins `>=24 <25`; Vercel's default must be overridden).
2. Set the **function region to Frankfurt (`fra1`)** in Project Settings, Functions. Check that the region shown is `fra1` before the first deploy, so compute never drifts to a US default.
3. Turn off "automatic exposure of system environment variables".
4. Set the environment variables. Server-only ones must never start with `NEXT_PUBLIC_`.

| Variable | Production | Preview |
| --- | --- | --- |
| `APP_ENV` | `production` | `preview` |
| `SUPABASE_DB_SCHEMA` | `public` | `preview_<name>` (see `docs/environments.md`) |
| `NEXT_PUBLIC_SUPABASE_URL` | production project URL | preview project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | production anon key | preview anon key |
| `NEXT_PUBLIC_STORAGE_ORIGIN` | the production Storage origin (**required**: without it the CSP blocks topic files) | preview Storage origin |
| `SUPABASE_SERVICE_ROLE_KEY` | production key, **scoped to Production only** | the preview project's key |
| `RESEND_API_KEY`, `MAIL_FROM`, `CONTACT_TO` | real values (`MAIL_FROM` on the verified domain, `CONTACT_TO` one address) | leave empty: messages are stored, no mail is sent |
| `STORAGE_NOTICE` | `all`, `none` or country codes, as decided by the legal review (default `all`) | `all` |

5. **Never** set `VM_HARNESS` in Vercel: it switches on test pages. A test checks that no workflow or environment file sets it.
6. Add the domain, wait for the certificate, and make sure the site answers on both the bare and `www` names as you want.

Done when: a preview deployment of a pull request builds, shows the site, and refuses to start the admin if `APP_ENV` and the schema disagree.

## 4. First production deploy

1. Merge the epic branches into `main` (the owner merges; see the branch rules). CI (`.github/workflows/ci.yml`) must be green.
2. Deploy `main`. Open `/en`, `/ur`, a topic page and `/api/health` (it answers 200 when the database is reachable and 503 when it is not).
3. Check the headers: `curl -I http://<domain>` redirects to `https://`, and the HTTPS response carries `Strict-Transport-Security`, `Content-Security-Policy`, `X-Content-Type-Options` and a strict `Referrer-Policy`. Raise HSTS (`includeSubDomains`) only when every subdomain serves HTTPS.
4. Open the browser console on a topic page: no CSP violation and no request to another site (the tests assert this, but check the live domain once).
5. Send one message from `/en/contact`. It must arrive by email with the visitor's address as Reply-To, and `emailed` must be true on its row. If the mail does not arrive, the message is still stored; look at the Vercel log for a `mail.failed` line (it names a status or an error, never the key).
6. Join the waiting list with a test address on `/en/plans`, then remove it with `select public.waitlist_remove('<address>');`.
7. Point an external uptime monitor at `/api/health`.

Done when: every step above passes on the live domain.

## 5. Before the site is public

- Legal review of Privacy, Terms, About and the waiting-list consent; the `STORAGE_NOTICE` decision; a native reader for all Urdu text (`docs/spikes.md`, sections 7 to 9).
- Schedule the cleanup jobs. The functions `rate_limit_sweep()`, `error_log_purge()`, `problem_report_purge()` and `contact_purge()` exist but nothing calls them until Epic 7's daily job. Until then the tables grow; do not go public without that job.
- Spike 1 (3D on real phones) and the 30 fps target on a mid-range phone have not been measured.

## 6. After launch

- Measure real speed from Asia and from Europe (SRS 11.2; NFR-1.1: usable within 3 seconds on a mid-range phone on 4G). If South Asia is slow for the static pages, look at the CDN first; moving the database is the last resort and breaks the EU rule.
- Watch the Vercel spend alert and the Supabase usage page in the first weeks.
- Rotating `SUPABASE_SERVICE_ROLE_KEY` resets every rate-limit bucket (harmless, but know it).

## If something goes wrong

- The site answers 503 on `/api/health`: the database is unreachable or the keys are wrong; the visitor pages that are static keep working.
- The admin is disabled: `APP_ENV` and `SUPABASE_DB_SCHEMA` disagree (`src/db/env.ts`).
- Topic files do not load: `NEXT_PUBLIC_STORAGE_ORIGIN` is missing or wrong (the CSP blocks them).
- Forms answer 503: the service-role key or the database settings are missing on that environment.
