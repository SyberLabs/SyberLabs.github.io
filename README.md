# SyberLabs homepage

Company site for [syberlabs.io](https://syberlabs.io/). It sells two products, SyberCore and Syber, and SyberLabs'
consulting and design partnerships. SyberWork is deprecated; its page is a notice. `CLAUDE.md` has the rules for its copy and look.

## How it is built

Static pages on Cloudflare Pages, built with Vite. `pnpm install` and `pnpm build:site` write the whole site to `dist/`;
`pnpm dev` serves it for work on the homepage and the shared styles.

- **Homepage and product pages.** `src/home/page.js` renders the homepage to HTML at build time (Vite writes it into
  `index.html`): the headline, the first Syber job's receipt, the two products, what the floor decides, how a Syber job
  runs, what is not true yet and the pilot, inside the shared header and footer. `src/products/sybercore.js` and
  `src/products/syber.js` write `/sybercore/` and `/syber/` the same way, and `src/products/parts.js` holds the parts
  they share. `src/home/home.css` and `src/products/products.css` style them. No framework and no script of their own.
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
  `projects/project-template.js` by `scripts/prerender.mjs`: the hero, a recorded run where there is one, then Use
  where there is one, Evidence and Facts. Every evidence row carries the state it has reached (implemented, tested, measured,
  deployed, not yet) and the page names the commit it reflects.
- **Fonts.** Every typeface is a file in `fonts/` (`fonts/README.md`). No page loads anything from another origin.
- **Cache.** `scripts/stamp.mjs` adds each local stylesheet's and script's content hash to its links in `dist/`, and
  `_headers` lets browsers keep `/assets/` and `/fonts/v1/` for a year.
- **Checks.** `node scripts/qa.mjs` sweeps the built site (links, headings, metadata, the banned word).
  `node scripts/shoot.mjs <dir>` screenshots every page at desktop and phone widths (headless Chromium). Every page
  carries Open Graph and Twitter card tags pointing at a committed 1200×630 card in `og/`; `node scripts/og-cards.mjs`
  regenerates the cards after a headline, intro or status changes.

## What was cut, and where it went

Git history keeps every cut page; `_redirects` sends each old address to the nearest page that stays.

- **2026-12-07, round 2 of the simplification pass** (SIMPLIFY.md): the homepage's animated canvases (Elan, the Line,
  the phase field) and the Menu's attractor field, the design kit at `/kit/v2/`, the GitHits dependency snapshots at
  `/githits/`, and the staff pages Mission Control and What changed with the production probe.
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

Driftbench's research note at `research/driftbench/` is the site's one research page (CLAUDE.md, "Driftbench").
`/research/` and the cut reports (Sybershoke, GrokCell Execution) redirect to it.
