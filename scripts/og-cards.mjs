// Renders a 1200x630 social-preview card for every page into og/<slug>.png: the SyberLabs lockup,
// the page's eyebrow, headline and one line of description, the status badge for projects, and a
// de Jong sigil (kit/v2/syber-sigil.js) seeded by the page in its accent colour. The project cards
// read projects/site-data.js, so a changed headline or status only needs `node scripts/og-cards.mjs`
// and a bump of the `?v=` on the og:image URLs. The PNGs are committed: they are the published assets.
//
// Rendering: headless Chromium through Playwright (SwiftShader, device scale factor 1). Google Fonts
// is not reachable from the render host, so the card declares the Atlas stacks and falls through to
// the system serif / sans / mono (Liberation Serif, DejaVu Sans, DejaVu Sans Mono on the build box);
// no webfont is embedded. Each PNG is then quantised to a 256-colour palette with ffmpeg when it
// would otherwise exceed 200 KB.
//
//   node scripts/og-cards.mjs            all cards
//   node scripts/og-cards.mjs flyspace kev  only those slugs
//
// Playwright is resolved from OG_PLAYWRIGHT (a directory holding node_modules/playwright) or the
// scratchpad install used when the cards were first made; Chromium from OG_CHROME. Where Playwright's
// browser download is blocked, `npm i playwright @sparticuz/chromium` in that directory and point OG_CHROME
// at the binary `(await import('@sparticuz/chromium')).default.executablePath()` extracts (/tmp/chromium).
import { readFile, writeFile, mkdir, stat, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const run = promisify(execFile);
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PW_DIR = process.env.OG_PLAYWRIGHT || '/tmp/claude-0/-home-user/84e350d3-bc45-5f90-a44c-428e08eb5b69/scratchpad/pw';
const CHROME = process.env.OG_CHROME || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const LIMIT = 200 * 1024;

const { projects } = await import(pathToFileURL(resolve(root, 'projects/site-data.js')).href);

// The site's Midnight theme (src/styles/): Electric Blue for every sigil, Cantaloupe for live signals.
const ICE = '#0297de', RESEARCH = '#4cc0f5', RISE = '#0297de';
const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// One entry per page. `seed` names the sigil (projects use their slug, so the card carries the same
// mark as the page); `line` is the single sentence under the headline.
const pages = [
  { slug: 'home', path: '/', eyebrow: 'SyberLabs', headline: 'Construct possibility.',
    line: 'SyberWork, Attest, RISE and FLYSPACE, plus AI consulting, custom builds and design\u00a0partnerships.', seed: 'syberlabs', accent: ICE },
  // The founder's card carries his photograph in the plate in place of a sigil (`photo`, with its caption in `name`).
  { slug: 'mateo', path: '/mateo/', eyebrow: 'SyberLabs · Founder', headline: 'Mateo Robles',
    line: 'He directs the AI coding agents behind SyberLabs’ software factory, documentation testing and MCP\u00a0tooling. Open to full-time roles in the San\u00a0Francisco Bay\u00a0Area.', seed: 'mateo', accent: ICE,
    photo: 'mateo/mateo-robles-640.webp', name: 'Founder of SyberLabs' },
  { slug: 'factory', path: '/factory/', eyebrow: 'SyberLabs · The factory', headline: 'How SyberWork handles a code change.',
    line: 'An AI agent proposes a commit. SyberWork runs every check on it, twenty-one rules and a person approve it, and each step is logged in a signed\u00a0record.', seed: 'syberwork', accent: ICE },
  ...projects.map(p => ({
    slug: p.slug, path: `/projects/${p.slug}/`, eyebrow: `Project ${p.number} · ${p.category}`, headline: p.headline,
    // the whole intro when it fits four lines, otherwise its first sentence
    line: p.intro.length > 200 ? p.intro.replace(/\.\s[\s\S]*$/, '.') : p.intro, seed: p.slug, accent: p.accent, badge: p.status, name: p.name,
  })),
  { slug: 'driftbench', path: '/research/driftbench/', eyebrow: 'Research · Research note · Revision 2', headline: 'Twenty-five tasks, one grader, no reward for a scripted cheat.',
    line: 'Driftbench: documentation drift as tasks for AI coding agents, graded by fixed rules. 24 tasks written by a task factory.', seed: 'driftbench', accent: RESEARCH },
  { slug: 'jev-execution', path: '/research/jev-execution/', eyebrow: 'Research · Technical report · September 2026', headline: 'What runs after an AI model chooses.',
    line: 'GrokCell Execution: a Python and SQLite prototype that enforces permissions and budgets after a model’s choice, with crash-recovery tests.', seed: 'jev-execution', accent: RESEARCH },
  { slug: 'sybershoke', path: '/research/sybershoke/', eyebrow: 'Research · Research note · Revision 2', headline: 'Fault-injection tests for multi-agent systems.',
    line: 'Sybershoke: deterministic shock tests for multi-agent systems, with predictions written first and limits stated.', seed: 'sybershoke', accent: RESEARCH },
  { slug: 'kev', path: '/kev/', eyebrow: 'RISE · Reader-owned AI', headline: 'RISE runs AI on the reader’s own connection.',
    line: 'The RISE server calls no model. Jev runs on the reader’s OpenRouter account, Kev-4B on the reader’s own machine.', seed: 'kev', accent: RISE },
  { slug: 'jev', path: '/jev/', eyebrow: 'RISE · AI integration · Case study', headline: 'Typed AI decisions, validated by code.',
    line: 'A historical case study of the Jev integration in RISE. That integration path was retired in September 2026.', seed: 'jev', accent: RISE },
  { slug: 'approach', path: '/approach/', eyebrow: 'SyberLabs · Approach', headline: 'Our approach: observe, design, verify.',
    line: 'Establish what a system knows, design what a person can do with it, and verify that they can review and change the result.', seed: 'approach', accent: ICE },
  { slug: 'stack', path: '/stack/', eyebrow: 'SyberLabs · How we build', headline: 'How our coding agents look up dependencies.',
    line: 'Our coding agents read open-source dependencies at the exact version a project uses, through GitHits.', seed: 'stack', accent: ICE },
  { slug: 'services', path: '/services/', eyebrow: 'SyberLabs · Consulting and partnerships', headline: 'Consulting, custom builds and design partnerships.',
    line: 'We work out what AI agents should automate, then build it with SyberWork: checks on every change, a signed record and human\u00a0approval.', seed: 'services', accent: ICE },
  { slug: 'rise-demo', path: '/rise-demo/', eyebrow: 'Product demo · Audiovisual reader', headline: 'RISE demo film and interactive sample.',
    line: 'A 62-second film edited from RISE screen recordings, and a sample you can run in the browser.', seed: 'rise', accent: RISE },
  { slug: 'plus', path: '/plus/', eyebrow: 'RISE Plus · Coming soon', headline: 'Your own reading, read aloud.',
    line: 'An ElevenLabs voice for text you bring. Planned: $8.99 a month for 60,000 characters of narration. Reading without it stays free.', seed: 'plus', accent: RISE },
  { slug: 'research', path: '/research/', eyebrow: 'SyberLabs · Research', headline: 'Reports, notes and working papers.',
    line: 'Each card states the claim, the evidence state it has reached, what it does not establish, and its\u00a0source.', seed: 'research', accent: RESEARCH },
  { slug: 'privacy', path: '/privacy/', eyebrow: 'SyberLabs · Privacy', headline: 'What this site does with your data.',
    line: 'A static site with no accounts, forms or cookies. Page views are counted by Cloudflare.', seed: 'privacy', accent: ICE },
];

const logo = `data:image/png;base64,${(await readFile(resolve(root, 'syber-logo-96.png'))).toString('base64')}`;
// The sigil module, with its exports hoisted onto window so an inline module script can draw with it.
const sigil = (await readFile(resolve(root, 'kit/v2/syber-sigil.js'), 'utf8')).replace(/^export /gm, '') + '\nwindow.__sigil = { params, draw };';

const DOT = { live: '#fc734d', early: ICE, research: '#7fcff5', wip: '#fc734d' };

function card(p) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>
/* Midnight theme tokens (src/styles/). The webfonts are not loaded: see the note at the top of og-cards.mjs. */
:root { --ink: #02070a; --vellum: #f1f6f9; --body: #c3cfd6; --mist: #93a4ae; --dim: #708490; --rule: rgba(140,200,235,.14); --rule-2: rgba(140,200,235,.28);
  --accent: ${p.accent};
  --serif: "Instrument Serif", Georgia, "Liberation Serif", "Times New Roman", serif;
  --sans: "Instrument Sans", system-ui, "DejaVu Sans", "Liberation Sans", sans-serif;
  --mono: "JetBrains Mono", ui-monospace, "DejaVu Sans Mono", "Liberation Mono", monospace; }
* { box-sizing: border-box; margin: 0; }
html, body { width: 1200px; height: 630px; overflow: hidden; }
body { position: relative; color: var(--vellum); font: 400 17px/1.6 var(--sans); -webkit-font-smoothing: antialiased;
  background: radial-gradient(60% 80% at 82% 50%, color-mix(in srgb, var(--accent) 16%, transparent), #0000 70%),
    radial-gradient(30% 34% at 82% 108%, rgba(252,115,77,.34), #0000 70%), radial-gradient(60% 40% at 82% 112%, rgba(252,115,77,.12), #0000 70%), var(--ink); }
.stars { display: none; }
.frame { position: absolute; inset: 0; display: grid; grid-template-columns: 1fr 440px; gap: 48px; padding: 56px 64px 52px; }
.copy { display: flex; flex-direction: column; min-width: 0; }
.lockup { display: inline-flex; align-items: center; gap: 12px; font: 600 15px/1 var(--sans); letter-spacing: .22em; text-transform: uppercase; color: var(--vellum); }
.lockup img { width: 26px; height: auto; }
/* eyebrows longer than 48 characters step down a size so they stay on one line */
.eyebrow { margin-top: 44px; font: 500 ${p.eyebrow.length > 48 ? 13 : 15}px/1.4 var(--mono); letter-spacing: .14em; text-transform: uppercase; color: var(--mist); }
.headline { margin-top: 18px; font: 400 ${p.headline.length > 54 ? 50 : p.headline.length > 42 ? 58 : p.headline.length > 28 ? 64 : 76}px/1.02 var(--serif); letter-spacing: -.015em; color: var(--vellum); text-wrap: balance; }
.line { margin-top: 22px; font: 400 22px/1.4 var(--sans); color: var(--body); display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }
.foot { margin-top: auto; display: flex; align-items: center; gap: 18px; padding-top: 24px; }
.badge { display: inline-flex; align-items: center; gap: 10px; height: 36px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--rule-2); background: rgba(2,7,10,.6);
  font: 500 14px/1 var(--mono); letter-spacing: .08em; text-transform: uppercase; color: var(--vellum); white-space: nowrap; }
.badge::before { content: ""; width: 9px; height: 9px; border-radius: 50%; background: var(--d); box-shadow: 0 0 10px var(--d); }
.url { font: 500 15px/1 var(--mono); letter-spacing: .06em; color: var(--dim); white-space: nowrap; }
.plate { position: relative; align-self: center; width: 440px; height: 440px; border-radius: 14px; border: 1px solid var(--rule); background: rgba(12,27,37,.55); overflow: hidden; }
.plate::before { content: ""; position: absolute; inset: 0; background: radial-gradient(60% 60% at 50% 50%, color-mix(in srgb, var(--accent) 12%, transparent), #0000 72%); }
.ring { position: absolute; inset: 22px; border-radius: 50%; border: 1px solid var(--rule); }
.ring::after { content: ""; position: absolute; inset: 20px; border-radius: 50%; border: 1px dashed var(--rule); }
canvas { position: absolute; inset: 0; width: 440px; height: 440px; display: block; }
.plate-cap { position: absolute; left: 0; right: 0; bottom: 14px; text-align: center; font: 500 12px/1 var(--mono); letter-spacing: .12em; text-transform: uppercase; color: var(--dim); }
/* a photograph in the plate: it fills the frame without its colour, as on the founder's page, and its caption stands on a shade so it reads over the picture */
.plate--photo img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; filter: grayscale(1) contrast(1.06); }
.plate--photo::before { z-index: 1; background: linear-gradient(to top, rgba(2,7,10,.86), #0000 30%); }
.plate--photo .plate-cap { z-index: 2; color: var(--vellum); }
</style></head><body>
<div class="stars"></div>
<div class="frame">
  <div class="copy">
    <div class="lockup"><img src="${logo}" alt="">SyberLabs</div>
    <p class="eyebrow">${esc(p.eyebrow)}</p>
    <h1 class="headline">${esc(p.headline)}</h1>
    <p class="line">${esc(p.line)}</p>
    <div class="foot">${p.badge ? `<span class="badge" style="--d:${DOT[p.badge.kind] || 'var(--mist)'}">${esc(p.badge.label)}</span>` : ''}<span class="url">syberlabs.io${esc(p.path === '/' ? '' : p.path)}</span></div>
  </div>
  ${p.photoData
    ? `<div class="plate plate--photo"><img src="${p.photoData}" alt=""><div class="plate-cap">${esc(p.name)}</div></div>`
    : `<div class="plate"><div class="ring"></div><canvas id="sigil"></canvas><div class="plate-cap">${esc(p.name ? `${p.name} · de Jong map` : `${p.seed} · de Jong map`)}</div></div>`}
</div>
${p.photoData ? '' : `<script type="module">${sigil}</script>`}
</body></html>`;
}

// A card with a photograph keeps its full colour up to 500 KB: a 256-colour palette speckles a face.
async function optimise(file, limit = LIMIT) {
  if ((await stat(file)).size <= limit) return;
  const tmp = `${file}.q.png`;
  for (const colors of [256, 192, 128, 96, 64]) {
    await run('ffmpeg', ['-y', '-loglevel', 'error', '-i', file, '-vf',
      `split[a][b];[a]palettegen=max_colors=${colors}:stats_mode=full[p];[b][p]paletteuse=dither=sierra2_4a`, tmp]);
    if ((await stat(tmp)).size <= limit) break;
  }
  await writeFile(file, await readFile(tmp));
  await rm(tmp);
}

const only = process.argv.slice(2);
const want = only.length ? pages.filter(p => only.includes(p.slug)) : pages;
if (!want.length) throw new Error(`og-cards: no page named ${only.join(', ')}`);
await mkdir(resolve(root, 'og'), { recursive: true });

const { chromium } = createRequire(resolve(PW_DIR, 'package.json'))('playwright');
const browser = await chromium.launch({ executablePath: CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  for (const p of want) {
    if (p.photo) p.photoData = `data:image/webp;base64,${(await readFile(resolve(root, p.photo))).toString('base64')}`;
    await page.setContent(card(p), { waitUntil: 'load' });
    if (p.photo) {
      // a card with a photograph has no sigil to draw: wait for the picture itself
      await page.waitForFunction(() => { const i = document.querySelector('.plate--photo img'); return i && i.complete && i.naturalWidth > 0; });
    } else {
    await page.waitForFunction(() => !!window.__sigil);
    await page.evaluate(({ seed, color }) => window.__sigil.draw(document.getElementById('sigil'), seed, { color, animate: false }), { seed: p.seed, color: p.accent });
    // draw() iterates the orbit in a Web Worker and paints on a later frame, so a screenshot taken as it returns can
    // catch an empty plate. Wait for the sigil's pixels (with animate: false the first paint is the whole orbit); a sigil
    // that never paints times out instead of writing a blank card.
    await page.waitForFunction(() => {
      const c = document.getElementById('sigil'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      for (let i = 3; i < d.length; i += 4) if (d[i]) return true;
      return false;
    });
    }
    const file = resolve(root, 'og', `${p.slug}.png`);
    await page.screenshot({ path: file, type: 'png', clip: { x: 0, y: 0, width: 1200, height: 630 } });
    await optimise(file, p.photo ? 500 * 1024 : LIMIT);
    console.log(`og/${p.slug}.png  ${Math.round((await stat(file)).size / 1024)} KB`);
  }
} finally {
  await browser.close();
}
