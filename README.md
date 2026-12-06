# SyberLabs homepage

Company site for [syberlabs.io](https://syberlabs.io/). It sells two products, SyberWork and Attest, and SyberLabs'
consulting and design partnerships. `CLAUDE.md` has the rules for its copy and look.

## How it is built

Static pages on Cloudflare Pages, built with Vite. `pnpm install` and `pnpm build:site` write the whole site to `dist/`;
`pnpm dev` serves it for work on the homepage and the shared styles.

- **Homepage.** `src/home/page.js` renders it to HTML at build time (Vite writes it into `index.html`): what SyberLabs
  makes, the Line (how SyberWork handles a change), the products, SyberWork's recorded run as two flows, Attest's
  findings, the GitHits partnership, the research and contact, inside the shared header and footer.
  `src/home/home.css` styles it; `src/home/main.js` starts the Line (`src/visuals/line.js`, rules in
  `src/visuals/line-sim.js`, tested by `node --test src/visuals/line-sim.test.mjs`) when it scrolls near. No framework.
- **Shared stylesheet.** `/syberlabs.css` is `fonts/site.css` followed by `src/styles/` (`tokens`, `base`, `type`,
  `chrome`, `components`). The Midnight theme is defined once, in `tokens.css`. Each static page links it and, where it
  needs one, its own small stylesheet.
- **Shared script.** `/syberlabs.js` (`src/site/`) adds the Menu's keyboard and focus behaviour and a back-to-top button.
  The Menu is the full-screen site map behind the header's Menu button (also `/` on the keyboard). It is a `<details>`,
  so it opens and closes without JavaScript and marks the current page in its markup.
- **Header and footer.** `projects/project-template.js` holds the markup. `node scripts/site-chrome.mjs` writes it into
  the static pages; CI runs it with `--check`, so a page whose chrome has drifted fails the build. Navigation and
  product data live in `projects/site-data.js`.
- **Product pages.** `/projects/syberwork/` and `/projects/attest/` are rendered from `projects/site-data.js` through
  `projects/project-template.js` by `scripts/prerender.mjs`: the hero, a recorded run where there is one, then Why, Use,
  Design, Evidence and Facts. Every evidence row carries the state it has reached (implemented, tested, measured,
  deployed, not yet) and the page names the commit it reflects.
- **Fonts.** Every typeface is a file in `fonts/` (`fonts/README.md`). No page loads anything from another origin.
- **Cache.** `scripts/stamp.mjs` adds each local stylesheet's and script's content hash to its links in `dist/`, and
  `_headers` lets browsers keep `/assets/` and `/fonts/v1/` for a year.
- **Checks.** `node scripts/qa.mjs` sweeps the built site (links, headings, metadata, the banned word).
  `node scripts/shoot.mjs <dir>` screenshots every page at desktop and phone widths (headless Chromium). Every page
  carries Open Graph and Twitter card tags pointing at a committed 1200×630 card in `og/`; `node scripts/og-cards.mjs`
  regenerates the cards after a headline, intro or status changes.

`kit/v2/` is SyberLabs Design System v2 "Atlas", the kit product apps vendor (see `kit/v2/README.md`). It is published
at [syberlabs.io/kit/v2/](https://syberlabs.io/kit/v2/), its canonical public home. The site does not load it.

## What was cut, and where it went

Git history keeps every cut page; `_redirects` sends each old address to the nearest page that stays.

- **2026-12-05, the focus cuts** (CLAUDE.md, "December 5 cuts"): RISE's product page and demo films (the app keeps
  running at rise.syberlabs.io, and `/projects/rise/` sends readers there), the games hub and its four games (PSYCHO
  SYBER, PSYCHO SYBER: ARENA with its duel relay, SYBER TYCOON, SYBERVERSE), `/elan/`, `/stack/`, the overview page
  (merged into the homepage), the two working-paper cards on the research index, the system maps and React, and every
  decorative visual: Elan, the overview's clip and canvases (the Line came back to the homepage that evening), the Menu's attractor field, the product sigils and the
  Midjourney art.
- **2026-12-05, FLYSPACE** (CLAUDE.md, "FLYSPACE sunset"): its page, film, card, system map and dependency snapshot.
- **2026-12-04** (CLAUDE.md, "December 4 cuts"): `/vertical/`, `/approach/`, `/kev/`, `/jev/`, `/plus/`,
  `/satisfactions/`, `/fishtanks/`, `/research/decision-arena/` and Lacuna Institute's pages.
- **Earlier:** Relay and OSAHR (2026-11-05) and Commons (2026-10-05).

## Research

The research index at `research/` (published at `/research/`) carries one card per report on this site, with its
claim, evidence state, limits, date and source; the `Reflects` line at its foot names the commits it was checked
against, so update it when they move.

The Sybershoke research note lives at `research/sybershoke/`. Revision 2 reports the Week 0 harness against its
reference simulator (that repository is still unpublished), the public
[SyberLabs/sybershoke](https://github.com/SyberLabs/sybershoke) workspace, and its first real system, the RISE Worker
source run against recorded Jev answers; every number on it comes from that project's committed reports (`REPORT.md`,
`docs/REDTEAM.md`, `docs/ADAPTER-RISE.md`), so update the note when they change. Jev's results must not be attributed
to Kev.

The GrokCell Execution report lives at `research/jev-execution/`. It summarizes the durable offline prototype and its
evidence limits; preserve the distinction between observed results and planned live integration.

Driftbench's research note lives at `research/driftbench/` (CLAUDE.md, "Driftbench").
