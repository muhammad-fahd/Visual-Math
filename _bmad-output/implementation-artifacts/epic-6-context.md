# Epic 6 Context: Progress on the device, help and contact pages

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

Visitors can see what they have viewed without an account, find help, and reach the owner. Progress lives on the visitor's device only; help, FAQ, contact and the legal and storage pages exist in both languages and say honestly what the site stores. This epic is where the privacy rules of version 1 become visible to the visitor.

## Stories

- Story 6.1: Viewed marks on the device
- Story 6.2: My progress page
- Story 6.3: Help page and FAQ
- Story 6.4: Contact form
- Story 6.5: About, Privacy, Terms and the storage notice
- Story 6.6: Plans page, free for now (S)

## Requirements & Constraints

- A topic is marked viewed when the visitor first interacts with its scene or reaches its last step. Marks are stored on the device only; no request is made when one is saved, and a test records the network to prove it. The visitor can clear their progress.
- A stored value that is corrupt, hostile or of another version is discarded whole and the page still works. Storage that is blocked or full is not an error the visitor sees.
- Visitors are never identified: no account, no device id, no cookie except the one functional `vm-locale` cookie. The server stores about visitors only what they submit (a problem report, a contact message). No third-party scripts, trackers, fonts or CAPTCHA.
- Browser storage is listed in a notice that offers "Save my progress on this device" on or off; declining turns progress off and removes the key. The notice can be shown or hidden by a setting (per country, decided by legal review).
- Contact messages are stored first, then emailed; a mail failure never loses the message. Spam is slowed by a honeypot, a minimum fill time and the limiter.
- Every page exists in English and Urdu; text through messages, layout with logical properties, no color alone.

## Technical Decisions

- Progress is one `localStorage` key `vm.progress.v1` with a versioned shape: topics keyed by id with a viewed time and last step, and `last` naming the last topic opened. Only the `features/progress` module reads and writes it; the value is checked by hand (the schema library stays out of the browser bundle), and anything that does not match is thrown away.
- My progress groups viewed topics by category from the catalog and ignores ids the catalog does not list; Continue opens `last`.
- Pages that every visitor shares stay static; per-device marks appear after hydration (the server and first client render show none).
- Contact and mail live on the server side (`server/mail`, the existing limiter and store); the audit and rate-limit rules of the foundation apply.

## UX & Interaction Patterns

- "Viewed" is a word with a check, never color alone. Empty states for My progress follow the experience document.
- The storage notice is a plain list with one switch for progress; Help explains drag, zoom, sliders and steps with short pictures.

## Cross-Story Dependencies

- 6.1 writes what 5.1's cards, search results and the learning map already read (`vm.progress.v1`); 6.2 reads it too and 6.5's switch gates the writing and deletes the key. 6.5's Privacy page names the storage 6.1 adds.
- 6.4 uses the stores, limiter and mail settings from Epics 1 and 2 (report a problem); 6.6 may add a waiting-list form only with explicit consent and a Privacy mention.
