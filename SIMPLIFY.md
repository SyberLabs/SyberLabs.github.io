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

**Owner decisions.** These are the only way to get to 2x. Each is a feature, not dead code, so I left it in.
Approve any of them in one line:

| Cut | Size | What breaks |
|---|---|---|
| GitHits snapshot pipeline: `scripts/githits-snapshot.mjs`, `data/githits`, its CI steps | about 260 lines, plus CI | Nothing on the site reads it now that the hidden dependency panel is gone |
| Staff "Mission Control" board: `server/views/board.js` and its test | 336 + 435 lines | `/admin/board` |
| Staff "What changed" view and API: `server/views/changes.js` and its test | 192 + 67 lines | `/admin/changes` |
| Production probe: `scripts/probe.mjs`, `server/probes.js`, `probe.yml` and its test | about 750 lines | Uptime checks and the board's live status |
| The homepage and founder-page visuals (`src/visuals/`) | about 1,200 lines | The animated canvases |
| `kit/v2` | 2,440 lines | `/kit/v2/` for anyone who uses it (out of scope for this pass) |

`githits-policy.yml` may flag the new dev dependencies (`eslint`, `typescript`, `globals` and `@types/node`).
