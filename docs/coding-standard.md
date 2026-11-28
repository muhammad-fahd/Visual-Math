# Coding standard

Short rules. Each one is enforced by a check, not by memory. Source of the rules: `_bmad-output/planning-artifacts/architecture/architecture-Visual Math-2026-11-26/ARCHITECTURE-SPINE.md` (AD numbers below).

## Layers (AD-1)

`src/lib` (pure) <- `src/scenes` <- `src/features` <- `src/app`; `src/server` and `src/db` are server only.

| Layer | May import |
| --- | --- |
| lib | lib |
| scenes | scenes, lib |
| features | features, scenes, lib |
| server | server, lib, db |
| db | db, lib |
| app | app, features, scenes, server, lib |

Enforced by `eslint-plugin-boundaries` (`boundaries/dependencies`), including through the `@/` alias. A client layer never imports `server` or `db`.

## Forbidden in `src/` (lint)

- `eval`, `new Function`, implied eval, and `import()` of a non-literal path (a topic is data and is never executed, AD-1).
- Hex color literals. Use tokens from DESIGN.md (AD-11). Generated files in `src/styles/generated/` are exempt.
- Physical CSS: `ml-`, `mr-`, `pl-`, `pr-`, `left-`, `right-`, `text-left`, `text-right`, `border-l`, `border-r`, `rounded-l`, `rounded-r` and properties `marginLeft`, `paddingRight`, `left`, `right`. Use logical equivalents (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`, `text-end`) so Urdu mirrors (AD-12).

- Literal user-facing text in `.tsx` files: JSX text, string children and the attributes `aria-label`, `title`, `alt`, `placeholder`, `label` must come from message files (`local/no-literal-text`, FR-6.5). Symbols and digits are allowed.
- Every new language: add it to `src/i18n/locales.ts` and add its message file plus one line in `src/i18n/messages/index.ts`. A parity test fails if an English key is missing in another language.

## Admin and the database (AD-8, AD-9, AD-17)

- Admin pages call `requireAdminPage()` in the layout and in the page; admin handlers call `requireAdmin()` first and return its `Response` if it is one. Never trust a client flag.
- Admin writes are Postgres functions that call `record_audit()` in the same transaction. `audit_log` is append-only for every role (`tests/unit/audit-migration.test.ts` runs the migration on PGlite).
- Every new table gets row level security and no grants to `anon` or `authenticated`. `scripts/check-migrations.mjs` (part of `npm run check`) applies every migration on PGlite, in `public` and in a `preview_ci` schema, and fails on a table without RLS, a browser-role grant, policy or executable function, or a view that is not `security_invoker`.
- Migrations are forward-only: never edit an applied one. Write SQL with `public.` qualified names so the check can retarget it to the preview schema.
- Admin text lives in `src/i18n/messages/admin.en.json` (English only), not in components.

## Expressions (AD-3)

- `src/lib/expr/` is the only code that parses or evaluates an expression string: topic formulas, slider ranges, curves, and the typed value beside a slider. Do not add another evaluator, and never `mathjs` or `expr-eval`. `tests/unit/expr-reject.test.ts` also scans the module's own source for `eval`, `new Function`, dynamic import and outside imports.
- Changes to the grammar, whitelist or caps change `topic-format.md` section 3 first, and need updated property tests (`tests/unit/expr-property.test.ts`, AD-27).
- A parsed expression can be re-checked cheaply: `staticCost(expression)` is the worst-case steps and feeds the scene cost of Story 2.2 (E_SCENE_COST above 3,000,000).

## Topics, schema and scenes (AD-2, AD-19, AD-27)

- `src/lib/topic-schema/` is the topic format as code; `topic-format.md` is its contract, and `tests/unit/topic-format-doc.test.ts` diffs the generated field table against it. Change the schema and the document together; the schema wins a disagreement.
- A scene type is one registry entry: its meta (`lib/topic-schema/scenes/meta.ts`, no imports), its schema (`lib/topic-schema/scenes/<type>.ts`), and later its renderers in `src/scenes`. Never edit the topic schema to add a scene type. A `type@v` used by a stored topic is never removed or changed: a contract change is a new `v`.
- The viewer registry (`src/scenes/registry.ts`) imports only `scenes/meta`, so zod and yaml never reach a visitor's browser through it. Keep it so.
- Every author-chosen key is checked: ids that name a function, a constant or `__proto__`/`constructor`/`prototype` are refused, and an own `__proto__` key anywhere is a problem.
- Hashing: `contentHash(doc)` is `sha256:` of `canonicalize(doc)` (NFC, sorted keys, no whitespace). Add golden vectors, never edit one.
- Regexes in parsers must be linear: no lazy `.*?` followed by `\s*$`. `tests/unit/topic-md.test.ts` times a hostile line.

## Scene input (AD-15)

- `src/scenes/frame/` is the only code that listens to the pointer, wheel and keyboard for a scene, and the only place a camera control may be imported. Outside it, `src/scenes` may not import `OrbitControls` and its relatives, `three/examples|addons/controls`, `three-stdlib` or `@use-gesture`, may not call `addEventListener`, assign `on...` properties, or put input handler props on elements (lint). A renderer gets the view from the frame's render prop.
- A scene type's view toggles go through `FrameToggle` (`extraControls`). Every gesture has a button with an icon and a visible word.
- The frame's props are: `title`, `caption`, optional `description`, `camera`, `capabilities`, `extraControls`, `onEscapeFromToolbar`, `onViewChange`, and the render prop. Pass `capabilities` and `camera` as stable values.
- Never call `setTimeout` or `clearTimeout` as a method of another object (a browser throws "Illegal invocation"); wrap them. Never let a hint or label collapse its space when focus moves: a click that moves under the pointer is lost.
- The harness page (`VM_HARNESS=1`) is for the browser tests only (docs/environments.md).

## Solids, tiers and live formulas (AD-13, AD-14, Story 2.4)

- A solid is data in `src/lib/solid/` (vertices, faces, edges, labelled dimensions, exact volume and area, projection). Tier A (`src/scenes/solid3d/Solid3D.tsx`, three.js) and Tier B and C (`Solid2D.tsx`, SVG) read the same geometry and the same projection, so they cannot disagree. A new solid kind is one entry in `kinds.ts` with a known-value test for its volume and area.
- three.js and react-three-fiber come in only through the `next/dynamic` import of `Solid3D` in `src/features/scene/SolidViewer.tsx`. Do not export `Solid3D` from an index, and do not import it anywhere else: `scripts/check-bundle.mjs` fails above 450 KB gzip for the chunk that carries `WebGLRenderer`, and the browser tests fail if a page without a 3D picture downloads it.
- Tier A is chosen after mount (a device's WebGL is unknown on the server). B is remembered in `localStorage` key `vm.tier`; C is for no WebGL 2 or a lost context. Anything that listens to the canvas (`webglcontextlost`) lives in `features`, attached the moment the canvas exists.
- Colors in three.js are read from the CSS tokens (`--vm-color-*`) and re-read when `data-theme` changes; never write a color in a scene.
- Every number on the page comes from `createProgram` (parameters, then `derived`, then one expression): a value that cannot be computed is NaN and is shown as a dash or "undefined", never an error. A typed value goes through `checkTyped`, a slider through `snap`.
- Formulas: `fillFormula` (placeholders take only a plain number, a real minus, `\text{undefined}` or a dash), then `renderMath` (one frozen options object), then `MathHtml` (the only `dangerouslySetInnerHTML` of math; `tests/unit/inner-html.test.ts` keeps that list). The LaTeX command allowlist is an upload-stage check (Story 7.1).
- Labels are written beside their line, away from the solid, and radii run along x so the front view shows them at full length.

## Cross-section, net and fill (FR-3.10 to 3.12, Story 2.5)

- `lib/solid/layers.ts` (`compose`) is the one place that decides what a solid scene is made of at a moment: the solid or its net, the cutting plane and cut face, the liquid. Both renderers draw those layers; a renderer never decides geometry. A color is a token on the layer (`fill`, `section`, `curve1`), never a value.
- The net is a hinge tree over the solid's real faces (`panels` in `kinds.ts`); `netPose` turns each child about its hinge by `progress` times the angle that lays it flat. A new kind with a net needs its `panels`, its exact `netParts`, and passes the net tests (folded is the solid, flat is one plane, no overlap, parts add up to the surface area).
- A cut is the plane's intersection with the convex mesh (`clipBelow`); the shape name comes from the polygon (`section.ts`). Offsets are measured from the centre of the solid. A curved cut is named only for curved solids.
- Play animates the parameter a field names, only when the field is a bare parameter id (`play` in `SolidViewer`); an expression has no Play. `requestAnimationFrame` lives in `features`, never in `src/scenes`. Reduced motion (read at start and at each press) starts at the finished state and jumps instead of animating.
- A section or a fill makes the solid see-through (`glass`), otherwise the cut and the liquid would be hidden.
- To build beside a running `next dev`, use a second build folder: `NEXT_DIST_DIR=.next-e2e npm run build`, then the same variable for `playwright test`. Building into `.next` while `next dev` runs breaks the dev server ("unexpected Turbopack error").

## The topic page (FR-2.1 to 2.3, FR-4, UX-DR7, Story 2.6)

- `src/features/topic/TopicPage.tsx` is the page; routes only pass it a validated topic, the tree names, the hrefs and the neighbours (Epics 5 and 7). Until then `/[locale]/dev/topic` (`VM_HARNESS=1`) shows the fixtures.
- The layout is CSS only and uses logical properties, so Urdu mirrors by itself. Phone: one column in the order picture, sliders, cut and parts, step, results, formulas (`order-*`, wrappers are `contents`); the picture is `sticky` and at most `--vm-space-scene-ratio-phone` high. It un-sticks by media queries in `rem` (`max-height: 40rem`, so a larger text size un-sticks it) and below `22.5rem` wide; "Back to picture" links to `#scene`. Laptop: `lg:grid-cols-3`, the picture two thirds.
- A step is advice, not a gate. `sceneAtStep` rebuilds the scene at step N from step 1 (Back is exact); `enterStep` applies it only to parameters the visitor has not touched (`useNumberFields` records a slider, a typed value or a choice as touched; code and Play do not). The first step is applied in the initial state, so server and client agree.
- Prose is tokens, never HTML: `tokenize` knows `**bold**` and `{{term:id}}` only; `fillText` and `fillFormula` take only formatted numbers. Next and Back are `aria-disabled` at the ends, not `disabled`, so a press never drops focus; the new step title is said once, politely.
- The wheel zooms a picture only with focus, Ctrl or full screen (`SceneFrame`); otherwise it scrolls the page, so the picture is never a scroll trap.

- Place in the address (AD-6, FR-2.7, Story 2.8): `parseUrlState` (`lib/params/url`) reads only `step` and `p.<id>`; it is hostile-input safe (first of a repeated key, one finite number in either digit set, clamped and snapped, unknown and inherited names dropped, 2000-character cap, no prototype) and fuzzed. It is read on the client after mount, never on the server. `mergeUrlState` writes back only what the visitor changed (and the step) with `history.replaceState`, leaving every other key and the hash alone, so the language switcher (which carries query and hash) keeps the place. Values from the address are restored as touched, so a step does not override them; `resetAll` clears them.
- Reset all is a counter (`resetSeq`) that the viewer, the frame and the worked example react to; the page does not reach into their state. An effect that applies values must run after the step effect (the address wins over a step), and a queued animation frame is cancelled by `playId`, not only by cleanup.
- Marked terms: `TermProvider` is one native modal sheet for the page; `RichText` turns a defined `{{term:id}}` into a button, an undefined one into nothing. Everything beside the sticky picture that the visitor presses (Play, the cut, the parts) is in the right column; anything below a sticky element in the same column is hidden by it.

## Visitor submissions (FR-2.4, Story 2.7; later the contact form)

- Visitor text is cleaned on the server by `lib/report` (`cleanNote`): NFC, control and format characters removed (the Urdu joiners kept), spaces collapsed, then counted in characters. The browser only counts. It is stored and shown as text, never as HTML, in the admin under the stricter CSP.
- A public route limits first and validates second, with a strict Zod body; the database is reached only through a `security definer` function granted to `service_role`. Repeats are grouped by a key in the database, not in the handler, so two sends at the same moment cannot make two rows.
- A sheet over the page is a native modal `<dialog>` (`showModal()`): the browser gives the focus trap, Esc and the inert page. A failure never clears what the visitor typed.

## Handlers, rate limits, logs and the bundle (AD-9, AD-26, AD-28)

- Every `src/app/api/**/route.ts` handler calls `requireAdmin()` or `ratelimit()`; lint fails otherwise (`local/require-handler-guard`). Put `ratelimit()` first: `const limited = await ratelimit(request, { name, limit, windowSeconds }); if (limited) return limited;`. It is the only limiter in app code; the key is a salted daily hash, never the address.
- Errors go to `/api/log` and `recordError()`, which scrub first. Do not log request bodies, headers, cookies or addresses. `guarded()` prints the request id and the error class only.
- The CSP is built in `src/lib/security/csp.ts`. Never add a hash or nonce to `script-src`, never a third-party origin. A new admin-only relaxation needs the same review as `img-src data:`.
- `scripts/check-bundle.mjs` (in `npm run check`, after the build) fails on a service-role key, `eval` or `new Function` in the client bundle. A vendor exception goes in its `ALLOWED` list with the exact context and a reason.

## Scene viewers (Story 3.1)

A scene type is one registry entry in `lib/topic-schema/scenes`, one pure renderer in `scenes/<type>`, and one line in `features/scene/viewers.tsx`. A viewer takes its parameters, steps, address and Reset all from `useSceneState`. Pointer code lives only in `scenes/frame` and in feature-layer handles that stop the event and have a keyboard form. Curves differ by dash and marker as well as color.

Geometry shapes (Story 3.2) name `point` elements by id, so the one drag mechanism moves every shape built on them. A measure (length, angle in degrees, perimeter, area) is a pure function in `lib/graph/geometry`, drawn beside the shape and listed as text; a transform image is dashed and never draggable.

Number and fraction models (Story 3.3) are `number-model@1`: `lib/numbermodel` lays the picture out as prims, controls and sentences. Drag and drop is a control with discrete positions: the pointer picks the nearest, the keyboard the next, and the value is written to the parameter the field is exactly bound to. A step's `hide` is cumulative, so a later step must `show` a part an earlier one hid.

Algebra tools (Story 3.4) are `algebra-tool@1` with one `tool: {kind, ...}`; every move is a parameter. The balance scale, tiles and machine are prims drawn by the shared `NumberModel` renderer; the step solver is HTML. A scene type may register a `check` (stage S5) that runs after the schema passes: the solver's evaluates each line at its solution and a false line is E_SOLVER_LINE.

Trigonometry (Story 3.5): `unit-circle@1` and `right-triangle@1` are laid out by `lib/trig` as prims for the shared renderer (a `path` prim draws the wave). The unit circle's point is dragged by `AngleHandle`: the pointer's direction about the centre is the angle, snapped to special angles near them. Values shown are computed (4 decimals) with exact forms at multiples of 30 and 45 degrees; a tangent at a pole is "undefined", never a number.

Statistics (Story 3.6): `stats@1` is laid out by `lib/stats` as prims for the shared renderer (a `poly` prim fills a shaded area). Chance is `mulberry32` from an integer `seed`, never `Math.random`; a longer run extends a shorter one. Quartiles are the medians of the halves (middle value left out when n is odd), outliers lie 1.5 IQR beyond a quartile, and probabilities come from `normcdf`, `normpdf` and `binompmf` in `lib/expr`.

Static pictures (Epic 3 goal): `static2D` in `src/features/scene/static2d.tsx` draws any scene type at its start values as a pure React element (no `'use client'`, no hook, no browser API), from the same `lib` layouts and `src/scenes` renderers as the viewer, so a thumbnail is the picture the visitor first sees. A new scene type is one case there and one line in `viewers.tsx`; `tests/unit/static2d.test.ts` fails when the lists drift from the scene registry.

## Catalog and tree pages (AD-20, FR-1.2, 1.3, 1.9, Story 5.1)

- The catalog is built whole from rows, never patched: `buildCatalog` in `lib/topic-schema/catalog.ts` is pure (rows in, catalog out, same bytes except `generatedAt`); `rebuildCatalog(port)` in `server/catalog.ts` reads the rows through a port. The database port is one call to `catalog_rows()` (migration 0006), so the catalog is one snapshot; Story 7.3 calls `rebuildCatalog` and writes the result to Storage.
- Only a topic with `published_hash` set and `deleted_at` null is in a list, a count or a link (FR-1.9). One published once and not now is a tombstone. A published topic the catalog cannot describe is left out and named in `skipped`, never guessed.
- Pages read the catalog only through `getCatalog()` (`server/catalog-source.ts`): the database when configured, the fixtures only under `VM_HARNESS=1`, else empty; a configured database that fails is an error. The fixture rows are loaded by a literal dynamic import only under the flag: they sit in the server build, but nothing runs them without it.
- Addresses (owner decision): `/{locale}/{category}/{subcategory}/{chapter}` for the tree and `/{locale}/topic/{id}` for a topic, built only by `treeHref` and `topicHref` in `lib/library`. The words in `RESERVED_SLUGS` are never a category slug: `buildCatalog` leaves such a category (and its topics) out and names it in `skipped`.
- The `[locale]` layout leaves `dynamicParams` on, so a tree address added after the build renders on demand (AD-10); a `false` there would 404 every such address. An address in a language that does not exist (`/fr/...`) is answered by `proxy.ts`, which rewrites it to a path no route matches, so the global 404 shows; `tests/unit/proxy-locales.test.ts` keeps the matcher equal to `LOCALES`.
- The viewed mark is client-side: `features/progress/read.ts` is the one place that names `vm.progress.v1`; it validates by hand (no Zod in the browser) and throws a bad value away whole. Server and first client render show no mark, so the page is the same static HTML for everyone.

## Home and the nothing-found page (FR-1.1, FR-1.10, Story 5.2)

- `HomePage` takes the catalog as a prop and is static per locale; the route passes `getCatalog()`. The built home is prerendered without a database, so browser tests use the harness page `/{locale}/dev/home` (same component, fixture catalog, `?empty=1` for no topic).
- Featured topics and Start are derived, never stored: `featuredTopics` (up to 6, one per category in tree order, Foundation first) and `startTopic` (first Foundation topic in reading order), both built on `readingOrder`, in `lib/library`. A real featured flag waits for the admin tools.
- The search box is a plain `GET` form to `/{locale}/search?q=` with a required field, so it works without JavaScript; the results page is Story 5.3.
- `NothingFound` is the one friendly page for a link or search that finds nothing: a search box, the categories and a way home. An unsupported language is still the global 404 from `proxy.ts`.
- Nothing on Home or in the nothing-found page may mention an account, login or password; `tests/unit/home.test.ts` checks both languages.

## Search and filters (AD-21, FR-1.4, 1.5, Story 5.3)

- `normalizeSearch` in `lib/text` is the one normalization: it builds the catalog's `searchTokens` and reads what a visitor types, so they always agree (Arabic yeh and kaf folded to the Persian forms, diacritics, tatweel and ZWNJ dropped, Eastern digits to Western, Latin accents stripped, case-folded). Never fold text anywhere else.
- `searchTopics` in `lib/library/search.ts` is pure: every query word must be part of a topic's words, topics with every word in the title first, then reading order; filters narrow by category and level; a blank query matches all. `buildSearchData` reduces the catalog to what the page needs, per language.
- `/{locale}/search` is a static page that carries that data; the browser does the matching, runs it on Enter or after a 400 ms pause, makes no request, and keeps `q`, `cat` and `level` in the address (`parseSearchAddress`, `formatSearchAddress`), read safely. The server never reads the query. `search` is in the static-route check.
- Result links set `prefetch={false}`: a long list must not fetch every topic page it shows.
- Browser tests use the harness page `/{locale}/dev/search` (same `SearchScreen`, fixture catalog), because the built page has no database.

## Direct links, prerequisites and sharing (FR-1.6, 1.8, 1.9, 1.11, Story 5.4)

- `/{locale}/topic/{id}` is the one address of a topic. `loadTopic(id)` in `server/topic-source.ts` is the only place a visitor's topic document is read (a version 2 gate attaches there): the database's published version through `published_topic()` (migration 0007), the fixtures under `VM_HARNESS=1`, null with neither. An id is checked with `isTopicId` before anything is read; anything unpublished, deleted, unknown or malformed is the friendly 404.
- Prerequisites and "what to learn next" are links to published topics only (`linkedTopics`), in the order the topic lists them. A prerequisite is a suggestion: never a gate, never a disabled state.
- Previous and Next topic are the neighbours within the chapter (`chapterNeighbours`).
- Share copies `{origin}/{locale}/topic/{id}` without the step or slider values and confirms in a polite toast; if copying is refused the link is shown to copy by hand. It sends nothing.
- The built catalog has no database in tests, so topic routes render on demand with the fixtures under the harness, like the tree pages.

## The learning map (FR-1.7, Story 5.5)

- `layoutMap` in `lib/map` is pure and deterministic: chapters are rows in tree order, a topic's column is one more than its deepest prerequisite in the category (a cycle's closing edge is ignored, so it cannot loop), arrows run from a prerequisite to the topic that needs it, and topics of other categories that touch the category are outside nodes in a last row. A prerequisite that is not published is never drawn or listed (FR-1.9). The same layout also gives the list.
- `/{locale}/map` is a static page that carries every category's layout; the category is the `cat` in the address, read in the browser, unknown values ignored. `map` is in the static-route check.
- The graph is a picture: `aria-hidden`, its links `tabIndex={-1}`, and it scrolls sideways inside its own box on a phone. The list beside it is the full map for keyboard and screen reader use; keep the two in step. The picture stays left to right in Urdu; the words inside a node follow their own direction. Level is a word in each node, and a viewed topic has a check, never color alone.
- `useViewedIds` in `features/progress` is the one hook that reads the device's viewed topics (cards, search results, map).
- Browser tests use the harness page `/{locale}/dev/map` (same `MapScreen`, fixture catalog).

## 3D vectors, lines and planes (FR-3.22, Story 4.1)

- `space3d@1` is a list of `elements` (`point`, `vector`, `op` add/scale/cross, `dot`, `line`, `plane`) in math coordinates (z up). `lib/space/build.ts` turns the scene and the parameters into one drawing model (segments, patches, marks, labels) and the numbers behind it (`facts`); nothing else computes geometry. Both renderers and the text read that model, so the tiers and the words cannot disagree.
- Coordinates: math (x, y, z) is drawn at (y, z, x) (`toScene`), a rotation, so a right-handed cross product stays right-handed on the screen. Facts keep the math coordinates.
- Hostile numbers: every coordinate is clamped to fifty ranges of the origin, a non-finite value leaves its element out (a `skipped` fact the text reads aloud), a zero direction or normal is left out, a plane and a line are clipped to the axes box (`planeInBox`, `clipLine`). Nothing may be NaN in the model.
- The picture is edited only through parameters (sliders and typed boxes), by decision. Nothing under `src/scenes` listens to input; the frame turns the view. A drag handle in 3D, if ever added, goes in `features/scene` as an overlay.
- Tier A is `Space3D.tsx`, the only new file that imports three.js, loaded by `next/dynamic` and never exported from `src/scenes/space3d/index.ts`. Lines are one pixel in WebGL, so a vector (a solid line of weight 2) is a thin prism; thin and dashed lines are lines. Tiers B and C and `static2D` use `Space2D` with the same `project()`. `useTier` in `features/scene` is the one tier state machine (solid and space viewers).
- An element's look (color and dash) comes from its order, so two never differ by color alone.

## The Argand diagram (FR-3.24, Story 4.2)

- Complex numbers are two elements of `canvas2d@1`, as the architecture plans, not a scene type: `complex` (an arrow and a draggable marker, with `polar` for the argument arc) and `complexOp` (`add`, `mul`, `conj`, `power`, `roots`). `lib/graph/complex.ts` is the one place complex numbers are computed; `lib/expr` stays real-valued.
- `buildDrawables` resolves every `complex` and every single-valued op before it draws, on or off, in any order, so a step may show only the product while the numbers it is built on stay hidden. A missing id, a cycle, a value that is not finite, a zero for `roots`, a bad `n` or a result past 1e6 leaves the element out and gives a `skipped` fact; the text list says so.
- `Drawables.complex` holds the numbers (facts); `Canvas2DViewer` turns them into sentences and the live announcement, so the picture, the text and the voice read the same numbers. The modulus and argument written on the picture are `texts`, not measures, so the text list does not say them twice.
- A `line` shape with `arrow: true` has a head at its far end, only when the tip is inside the window. A number is draggable by the same rule and the same keyboard handle as a `point`.
- `n` is a number or an expression and must come out a whole number (2 to 12 for powers, 2 to 16 for roots).

## Calculus on the graph (FR-3.25, Story 4.3)

- The calculus elements (`tangent`, `derivative`, `secant`, `limitProbe`, `riemann`, and `measure` on `region`) are elements of `canvas2d@1`; all numerics are in `lib/graph/calculus.ts`, pure, with null or NaN for what cannot be computed. Symbolic calculus is out: expressions stay `lib/expr`.
- `Drawables.calculus` holds the numbers (facts); `Canvas2DViewer` turns them into sentences, so the picture and the text read the same numbers. An element that cannot be drawn is named in the text, never silently dropped.
- Known values are tests: x^2 on [0, 3] is 9 exact, 5 / 14 / 8.75 / 9.5 for 3 left / right / mid / trapezoid slices.
- A tangent exists only where the slopes from both sides agree and the curve is continuous.

## Matrix transformations (FR-3.27, Story 4.4)

- `matrix-transform@1` is its own scene type. `lib/matrix` is pure: the arithmetic (determinant, morph I + p (M - I), 2 by 2 eigen in closed form) and one drawing model. The picture is always M(p), so the area on screen is det M(p) times the original; the determinant is signed (negative flips, zero flattens) and the area is its absolute value.
- 2D is a flat SVG (`scenes/matrix/Matrix2D`). 3D builds a `SpaceModel` and goes through the `space3d` renderers (`Space3D` lazy, `Space2D` static), so `Space3D.tsx` stays the only file that imports three. A step part named `grid` is the background grid in both.
- Matrix entries are Num (numbers or expressions of parameters); they are edited by sliders and typed boxes only. A matrix is data and never evaluated as code. An entry that is not a finite number leaves the scene out and the text says so.
- Eigenvectors are 2D only and closed form; complex eigenvalues give a sentence, not a line; a multiple of the identity says every direction once.

## Surfaces (FR-3.23, Story 4.5)

- `surface3d@1` is its own scene type. `lib/surface` is pure: it samples z = f(x, y) on a grid (6 to 32 cells), leaves holes where f is not a number, clamps z to the axes box and counts both, and builds a `SpaceModel`; the `space3d` renderers draw it, so `Space3D.tsx` stays the only file that imports three.
- The expression has two variables, `x` and `y`, through `program.fn2`; the topic's parameters are the rest. It is data and never evaluated as code. The probe's slopes use `slopeAt` of `lib/graph` (central difference, no slope at a corner or a jump).

## Progress on the device (FR-5.1 to 5.4, Story 6.1, AD-18)

- One key, `vm.progress.v1`, read and written only by `features/progress`. `read.ts` checks the whole value by hand (no zod in the browser): any bad part, a `last` that names no topic, an id over 200 characters or more than 5000 topics discards all of it. Topic ids are kept in a `Map` and written with `Object.fromEntries`, so `__proto__` is data.
- `store.ts` is the only writer: `markViewed` keeps the first `viewedAt` and updates `lastStep` and `last`; `clearProgress` deletes the key. Blocked or full storage is ignored. The same tab is told with the `vm-progress` window event. Story 6.5's "Save my progress on this device" switch goes in front of `markViewed`.
- A topic is viewed on the first interaction with the scene (pointer or key in the picture, the wheel when the picture has focus or Ctrl is held, any parameter change) or when the visitor reaches the last step; an address with `?step=` does not count. Nothing in this feature calls the network; `tests/e2e/progress.spec.ts` records requests to prove it.

### My progress page (Story 6.2)

- `/{locale}/progress` is static: the server sends the published topics per category (`lib/progress` `buildProgressData`) and nothing about the visitor; the browser reads the device after hydration (`useProgress`, server snapshot null, so the first render says nothing about the device and is `aria-busy`). `groupProgress` ignores ids the catalog does not list and gives Continue only when `last` is listed.
- "Save my progress on this device" is the flag `vm.progress.off` (`features/progress/setting.ts`). While it is set `markViewed` writes nothing; `setProgressOff(true)` also deletes the marks. Story 6.5's notice calls `setProgressOff` and adds no other storage logic.
- New visitor pages join `PAGES` in `scripts/check-static-routes.mjs` and get a `dev/` harness page with the fixture catalog (the allowlist in `tests/unit/scene-frame-harness.test.ts` names each).

### Help and FAQ (Story 6.3)

- `/{locale}/help` and `/{locale}/faq` are static content pages in `features/help`: plain server components from messages (`help.*`, `faq.*`), no catalog, no storage, no network. They are listed in `PAGES` of `scripts/check-static-routes.mjs`. Add a page of this kind by adding its component, its route, its messages in both languages and its entry in `PAGES`.
- Wording follows the voice rules: `tests/unit/help.test.ts` fails on an exclamation mark or an English sentence over 12 words, on a message that exists in one language only, on the words "cookie", "contact" or "privacy" (until 6.4 and 6.5 build those pages), and on a quoted button name that is no longer the real label. The pictures are inline SVG with theme tokens, `aria-hidden`, and never carry meaning the text lacks.

### Contact form (Story 6.4, FR-12.2, AD-28)

- `POST /api/contact` is limited first (`contact`, 3 per 10 minutes), reads a strict body, answers a filled honeypot or a fill time under 3 seconds with a quiet 204 and stores and sends nothing, cleans the text with `lib/contact`, stores through `contact_save`, and only then mails. The message is always stored before any mail; a mail failure (missing variable, Resend down, timeout) only leaves `emailed` false and never changes the answer.
- `server/mail` is the only code that talks to Resend. It never throws, makes no request when a variable is missing, never puts visitor text in the subject or the recipient, and sets Reply-To only to an address that passed `checkEmail` (no line breaks, so no header injection). The body is plain text.
- A form validates a field when it is left, except when focus moves to the submit button (a message appearing there would push the button away between press and release and lose the click); the summary at the top appears only after a submit attempt.

### Legal pages, storage notice and footer (Story 6.5, FR-12.3, FR-12.4, AD-17)

- `STORAGE_ITEMS` in `lib/storage` is the one list of what the site keeps in the browser (the `vm-locale` cookie and the `vm.*` keys). The notice and the Privacy page render it through `StorageList`; `tests/unit/storage.test.ts` scans `src` and fails on a `vm.` key or a `setItem` key that is not on it. Adding a key means adding it to the list and writing its purpose in both languages.
- The storage notice (`features/legal/StorageNotice`) sits in the page flow in the locale layout, is answered with one OK (`vm.notice`), and never stores anything before that except through the progress switch. Whether it shows is `STORAGE_NOTICE` (`all`, `none` or country codes; a mistyped value is `all`; an unknown country sees it) answered by `GET /api/notice`, which stores and logs nothing about the visitor. Pages stay static.
- Playwright starts every test with `vm.notice` set (`playwright.config.ts`), so the notice only appears in `tests/e2e/legal.spec.ts`. Next prefetches the footer's links; tests that assert "no request" ignore GETs with `_rsc=`.
- The About, Privacy and Terms texts are drafts from what the architecture records, not legal advice; the legal review (NFR-2.10) is an owner step in `docs/spikes.md`.

### Plans page and the waiting list (Story 6.6, FR-8.11)

- `/{locale}/plans` says Visual Math is free for now (first sentence) and offers an optional waiting list. `POST /api/waitlist` follows the contact route: limited first, strict body, a filled honeypot or a fill time under 3 seconds is a quiet 204, consent must be the boolean `true`, the address must be one plain address. Only the address is stored (`waitlist`, written by `waitlist_join`, removed by `waitlist_remove`); no language, IP or consent flag. A repeat address is ignored by the database and answered like a first one, so the form cannot be used to find out who is on the list. No email is sent to the visitor.
- The Privacy page names the waiting list (`privacy.server5`); a change to what the list keeps changes that sentence and the consent text together.
- Forms check a field when it is left, but a check caused by a mouse or finger press waits until the press ends (`features/forms/useDeferredBlur`): a message appearing or going away under a field moves the next control between press and release and the click is lost. Use the hook in every form with blur validation.

## Rules checked by later stories
- Math is rendered only through `renderMath`; `dangerouslySetInnerHTML` only in `MathHtml` (AD-14).

## Process

- Run `npm run check` before every commit: typecheck, lint, unit tests, build.
- Every story has acceptance tests (NFR-6.5). A lint rule has a test that proves it fails on bad code (`tests/unit/lint-rules.test.ts`).
- Secrets live only in Vercel and Supabase. Only the variables in `.env.example` marked `NEXT_PUBLIC_` may reach the browser.
- Node 24 (`.nvmrc`). TypeScript strict. Versions are pinned exactly (`.npmrc` `save-exact`); change one only with a note in the PR.
