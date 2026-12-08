# Simplification pass (2026-12-06)

Goal: cut branches and code by 2-4x. **Result: about 4% fewer lines and 4% fewer decision points. That is
far short of 2x.** The site was already small and plain. Most of the remaining code is features that are
in use or that I could not prove dead (see "Owner decisions" below). Page copy is unchanged: every page
was compared pixel by pixel before and after.

## Before and after

Code LOC = `git ls-files '*.js' '*.mjs' '*.css' '*.py' '*.sh' | xargs cat | wc -l` (includes tests and
`kit/v2`). Decision points = sum of (CCN - 1) over every function lizard finds in
`git ls-files '*.js' '*.mjs'`, counted once each.

| | Before (`eddaae1`) | After |
|---|---|---|
| Code LOC | 13,885 | 13,388 (-497, -3.6%) |
| Code LOC excluding tests and `kit/` | 8,443 | 7,988 (-5.4%) |
| Files counted | 99 | 98 |
| Functions | 1,416 | 1,408 |
| Decision points | 2,375 | 2,285 (-3.8%) |
| Functions over CC 10 | 54 | 54 (the worst ones are split, see below) |
| Tests | 243 pass | 242 pass (1 removed: it tested the deleted `changes-import.mjs`) |

Added and not counted above: `eslint.config.js`, `tsconfig.json`, the vendored skill, and new dev
dependencies in `pnpm-lock.yaml`.

## Abstractions questioned

- **Client script for product pages (`projects/experience-v7.js`)**: deleted. It re-rendered pages that are
  already prerendered and showed a dependency panel that stayed hidden, because the live
  `/githits/syberwork.json` is a fixture.
- **`RENDERED` table in `vite.config.js`**: collapsed. Dev builds now call the same `productHtml()` that
  `scripts/prerender.mjs` uses.
- **Template options (`intro`, `cls`, `icon`, `sticky`, `script`, the `why`/`design`/`summary`/`others`
  sections, the `crumbs` export)**: deleted. No page set them.
- **Field-renderer table in `scripts/llms.mjs`**: replaced by one typed function per output. The output is
  byte-identical, except that a stray `undefined` line is gone from `llms-full.txt`.
- **`scripts/qa.mjs` as one top-level script**: split into named check functions, none over CC 7. On a copy of `dist` with planted defects it reports the same findings as before.
- **Staff app request handling**:
  - `accountApi`, `route`, `saveRole` and `addPerson` were split into small steps.
  - `readAccount` now returns a `{kind:'found'} | {kind:'refused'}` union.
- **Project data**:
  - `Project`, `Link` and `EvidenceState` are now typed with JSDoc, and the status is a discriminated union.
  - `CONSULT_PILOT` and `GITHUB` are no longer exported.
- **Kept**:
  - `server/` (Cloudflare Function): it is live and fully tested.
  - `workers/consult`: it is the live consultation form.
  - `kit/v2`: out of scope, and published at `/kit/v2/`.
  - The probe: CI and staff pages use it.
  - `scripts/stamp.mjs`, `site-chrome.mjs` and `og-cards.mjs`: each has one job.
- **One-off scripts**: `scripts/changes-import.mjs` and its test, deleted. `scripts/brand-recolor.py` is kept: it is
  the repository's only Python file, and the code scanning default setup's Python analysis fails when there is none.
  Deleting it needs Python taken off that setup's languages first (an owner setting, 44 lines).
- **CSS no page or view uses**: deleted from 8 stylesheets. `research/driftbench/report.css` now holds only
  the rules its page uses.

## Complexity hotspots (lizard CCN)

| Function | Before | After |
|---|---|---|
| `accountApi` (server/account-api.js) | 60 | 12 (split into `preflight`, `validBody` 14, `save` 11, `list`, `download`, `route`) |
| `renderDependencies` (projects/experience-v7.js) | 38 | deleted |
| `route` (server/app.js) | 27 | 15 (with `refuseEarly`, `refuseAccess`, `respond` 11) |
| `saveRole` (server/views/roles.js) | 27 | 10 (with `nameError`, `fieldErrors`, `roleWrites`) |
| `addPerson` (server/views/people.js) | 22 | 15 (with `readAccount`) |
| `handle` (server/app.js) | 16 | 8 |
| `scripts/qa.mjs` | one top-level block, nesting depth 11 | named checks, none over CC 7 |
| `drawChip` / `drawNetwork` (src/visuals/line.js) | 45 / 34 | unchanged |
| `main` (scripts/probe.mjs) | 33 | unchanged |

## Lint and types

- **`pnpm lint`** runs `eslint . && tsc -p tsconfig.json`. CI runs it in the step "Lint and typecheck".
- **ESLint rules**:
  - complexity 8, max-depth 3, max-lines-per-function 50, max-lines 300, max-params 3
  - no-nested-ternary, no-else-return, no-param-reassign, prefer-const, no-var, no-unused-vars, eqeqeq
- **tsc** runs in `strict` mode with `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`. It checks
  every file marked `// @ts-check`, which is 16 files, including the site data, the template, the homepage,
  QA, llms, prerender and the Worker.
- **`.claude/skills/cyclomatic-complexity/`** holds the vendored skill and its license.

## What was verified

All of these passed:

- `pnpm lint`
- Every CI step in `.github/workflows/cloudflare-pages.yml` run locally: install, lint, probe tests, staff
  tests, header and footer check, Worker tests, Line rules, build, staff Function build, and the QA sweep.
  - **Not run:** the GitHits snapshot steps, which need private MasterMind tooling.
- `node --test scripts/probe.test.mjs 'server/test/**/*.test.js' workers/consult/consult.test.mjs src/visuals/line-sim.test.mjs`: 242 pass, 0 fail.
- `dist` compared file by file with a baseline build, ignoring content hashes:
  - HTML, txt, xml and json are unchanged, except the llms fix above.
  - The CSS changes are only deleted rules.
  - `projects/*.js` is no longer copied into `dist`; nothing linked to it after the client script was
    deleted.
- Playwright screenshots of all 11 pages: desktop and phone, screen and print, canvases masked. Every page is
  pixel-identical.
- `pnpm dev` renders the homepage and both product pages.

**Not verified:**
- the live Cloudflare deploy
- staff pages in a browser (they are covered by the 207 server tests)

## Remaining work

**On the lint ratchet** (`RATCHET` in `eslint.config.js`): these files fail at least one rule, so the rule is
turned off for that file only. Remove a file from the list once it passes.
- the visuals: `src/visuals/*`, `src/home/line.js`
- the probe: `scripts/probe.mjs`, `server/probes.js`
- the staff views and the OAuth and provider modules
- `scripts/githits-snapshot.mjs`, `og-cards.mjs` and `stamp.mjs`
- `src/site/nav.js`
- the consult Worker

**Next hotspots:** `drawChip` 45, `drawNetwork` 34, probe `main` 33, `line-sim advance` 27, `elan frame` 27,
`verifyIdToken` 22, `openState` 22.

**Owner decisions.** All six were approved ("Everything listed") and made in round 2 below.

# Round 2 (2026-12-07): the owner-approved cuts

Branch `claude/simplify-round2` from `main` at `1c19885` (round 1 merged as #302, after Studio came back in #301).

| | `main` before (`1c19885`) | After |
|---|---|---|
| Code LOC, same command as round 1 | 28,134 | 24,000 (-4,134, -14.7%) |
| Code LOC without Studio (games, psycho-syber, tycoon, syberverse, fishtanks, satisfactions, studio, workers/duel) | 13,468 | 9,334 (-30.7%) |
| Files counted | 142 | 124 |
| Functions / decision points / functions over CC 10 (lizard, `.js`/`.mjs` without Studio and vendor) | 1,423 / 2,626 / 68 | 908 / 1,328 / 33 |
| Tests (server, consult Worker, PSYCHO SYBER, duel relay) | 255 pass | 185 server + the rest pass; 70 went with the cut code (see below) |

Against round 1's baseline (13,885 at `eddaae1`, before Studio returned) the non-Studio code is 9,334: 1.49x smaller.

| Cut | Lines | Restore point | What it removed |
|---|---|---|---|
| GitHits snapshot pipeline | 228 + data + 5 CI steps | `archive/githits-snapshot-2026-12-07` | `scripts/githits-snapshot.mjs`, `data/githits/`; `/githits/*` redirects to `/` |
| Mission Control `/admin/board` | 771 + 76 CSS | `archive/admin-board-2026-12-07` | `server/views/board.js` and its test; key `site:board.read` |
| What changed `/admin/changes` | 259 + 22 CSS + its view tests | `archive/what-changed-2026-12-07` | `server/views/changes.js` and its tests; keys `site:changes.read/write` |
| Production probe | 747 | `archive/production-probe-2026-12-07` | `scripts/probe.mjs`, its test, `probe.yml`, `server/probes.js` |
| Animated visuals | 1,346 + CSS | `archive/animated-visuals-2026-12-07` | Elan and the phase field (nothing in their place), the Line (now the static five-step list it showed without JavaScript), the Menu's attractor field; `src/visuals/`, `src/home/line.js`, `src/home/main.js` |
| `kit/v2` | 2,440 | `archive/kit-v2-2026-12-07` | the kit; `/kit` and `/kit/*` redirect to `/`. The sigil the link-preview cards draw moved to `scripts/vendor/syber-sigil.js` |

The archive tags are made locally at `1c19885`; the session's git proxy refused to push tags (HTTP 403), so the
restore point is that commit on `main`, which history keeps either way. The owner can push them with
`git push origin 'refs/tags/archive/*'` from a clone that has them, or re-create them at `1c19885`.

- **Data kept.** `migrations/0005_retire_board_and_changes.sql` removes the three keys and their grants (the `viewer`
  role now holds none). The `change_entries` table and its rows stay, and the audit page still words old `changes.*`
  rows. Until 0005 is applied, the roles page lists any leftover key by its raw name and nothing breaks.
- **Removed URLs.** `/githits/*`, `/kit`, `/kit/*` (301 to `/` in `_redirects`). `/admin/board` and `/admin/changes` are
  served by the staff Function, so they answer like any unknown staff path (404 signed in, sign-in signed out).
- **Tests.** Deleted with their code: `board.test.js`, `changes-api.test.js`, the What changed tests in `views.test.js`,
  `scripts/probe.test.mjs`, `src/visuals/line-sim.test.mjs`. Tests that used `/admin/changes` only as a generic gated
  route now use `/admin/audit` or `/admin/roles`, and role tests use a seeded role in place of `viewer`. Added: a test
  that 0005 removes only the three keys and keeps every other row.
- **Also cut:** the staff pages' empty `.sy-field-host` div and `data-field` attribute; the homepage's script (its
  stylesheet is linked directly); one ratchet entry (`src/site/nav.js` max-lines-per-function).
- **Kept:** `scripts/brand-recolor.py` (CodeQL needs one Python file); `githits-policy.yml` (dependency policy on PRs,
  not the snapshot pipeline); the "What changed leaked" absence guards in CI.

Verified locally: `pnpm lint`; every step of `cloudflare-pages.yml`'s validate job (server tests 185/185, header and
footer check, PSYCHO SYBER runs, ARENA and duel relay, consult Worker, `pnpm build:site` with every dist check,
staff Function build, `node scripts/qa.mjs`: 23 pages, 0 errors); `scripts/shoot.mjs` on all public pages at desktop
and phone (no page errors).

Outside callers: MasterMind `docs/contracts/board-v1.md` names `server/views/board.js` as the board.v1 consumer;
SyberLabs/presence links `https://syberlabs.io/kit/v2/`; SyberLabs/commons vendors the kit and cites that URL.

# Round 3 (2026-12-08): structure, not features

Branch `claude/simplify-round3` from `main` at `865575b` (#306). Same count as round 2: code LOC without Studio.

| | `main` before (`865575b`) | After |
|---|---|---|
| Code LOC without Studio | 9,545 (round 2 left 9,334; #304-#306 added 211) | 9,537 |
| Code LOC, everything | 24,211 | 24,203 |

Against round 1's baseline (13,885) the non-Studio code is 9,537: **1.46x. The site cannot reach 2x
without removing features.** I looked for each kind of structural cut, and found almost nothing left:
- **Duplicate systems: none.** The public pages have one chrome source (`projects/project-template.js`, applied by
  `site-chrome.mjs` and `src/home/page.js`). The staff app has one router, one session layer and one view layout.
  `providers.js` and `views/forbidden.js` re-export to avoid an import cycle or because `server/CONTRACT.md` names them.
- **One-implementation layers: none worth inlining.** The OAuth clients are two real providers behind one table.
- **Copy-paste: none to table-ify.** The 185 server tests are already one case per behaviour, with no repeated bodies.
- **Lint ratchet: still accurate.** Each entry was re-linted without its override, and every listed rule still fires.
- **Dead weight:** CSS no page, view or script uses. Removed `.sy-nowrap`, `.sy-project-row__intro`,
  `.sy-project-row__stack`, `.staff-form__row` and the `.staff-change*` rules; the last two are from the cut
  What changed page. The staff stylesheet tokens moved to `?v=20261208`. `.is-deployed` and `.is-implemented`
  stay: they style values that `EvidenceState` allows.

What would reach 2x (about 6,940 lines), all features, for the owner:

| Candidate | Lines (code + tests) |
|---|---|
| The staff app: `server/` (sign-in, people, roles, audit, saves, account API), `functions/`, `staff.css`, migrations tests | 2,366 + 3,662 tests + 342 CSS + 6 |
| The consultation form (`consult/`, `workers/consult/`) | 430 |

Verified locally: every step of `cloudflare-pages.yml`'s validate job, except the private GitHits steps. That covers lint and tsc, 185 server
tests, the header and footer check, PSYCHO SYBER and ARENA, 14 consult Worker tests, `pnpm build:site` with every dist
check, the staff Function build and `qa.mjs` (24 pages, 0 errors). Every HTML file in `dist/` matches the
baseline build apart from content-hash tokens. The only CSS changes are the deleted rules.
