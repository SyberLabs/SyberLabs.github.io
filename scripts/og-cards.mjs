// Renders a 1200x630 social-preview card for every page into og/<slug>.png: the SyberLabs lockup,
// the page's eyebrow, headline and one line of description, the status badge for projects, and a
// de Jong sigil (scripts/vendor/syber-sigil.js, from the retired kit/v2) seeded by the page in its accent colour. The project cards
// read projects/site-data.js, so a changed headline or status only needs `node scripts/og-cards.mjs`
// and a bump of the `?v=` on the og:image URLs. The PNGs are committed: they are the published assets.
//
// Rendering: headless Chromium through Playwright (SwiftShader, device scale factor 1). Embed the site's
// local Atlas fonts. Quantise oversized PNGs with ffmpeg (200 KB, or 500 KB for the portrait).

//   node scripts/og-cards.mjs            all cards
//   node scripts/og-cards.mjs home mateo  only those slugs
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
const ICE = '#0297de', RESEARCH = '#4cc0f5';
const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// One entry per page. `seed` names the sigil (projects use their slug, so the card carries the same
// mark as the page); `line` is the single sentence under the headline.
const pages = [
  { slug: 'home', path: '/', eyebrow: 'SyberLabs · SyberCore and Syber', headline: 'AI agents write the change. A person decides if it merges.',
    line: 'SyberCore computes which changes need a person. Syber builds each job in a sandbox and runs your tests on that exact code.', seed: 'syberlabs', accent: ICE },
  // The two products (projects/site-data.js `products`); their pages are written by src/products/.
  { slug: 'sybercore', path: '/sybercore/', eyebrow: 'SyberCore · Verification kernel', headline: 'Which AI-written changes need a person',
    line: 'Four contracts with no dependencies, held to 5,826 shared test vectors.', seed: 'sybercore', accent: ICE,
    badge: { kind: 'wip', label: 'Source not yet public' }, name: 'SyberCore' },
  { slug: 'syber', path: '/syber/', eyebrow: 'Syber · Sandboxed builder', headline: 'Hand Syber a coding job. A person merges.',
    line: 'A sandbox and a per-job token for the builder, your tests on the exact code, a review from another lab.', seed: 'syber', accent: ICE,
    badge: { kind: 'wip', label: 'Private source · pilots' }, name: 'Syber' },
  // The founder's card carries his photograph in the plate in place of a sigil (`photo`, with its caption in `name`).
  { slug: 'mateo', path: '/mateo/', eyebrow: 'SyberLabs · Founder', headline: 'Mateo Robles',
    line: 'Projects, credits and résumés for full-time roles in the San Francisco Bay Area.', seed: 'mateo', accent: ICE,
    photo: 'mateo/mateo-robles-640.webp', name: 'Founder of SyberLabs' },
  { slug: 'factory', path: '/factory/', eyebrow: 'Syber · The first job', headline: 'The first Syber job, request to merge',
    line: 'Recorded: Syber builds the change in a sandbox, CI passes and a person merges.', seed: 'syber-first-job', accent: ICE },
  ...projects.map(p => ({
    slug: p.slug, path: `/projects/${p.slug}/`, eyebrow: `Project ${p.number} · ${p.category}`, headline: p.headline,
    // the whole intro when it fits four lines, otherwise its first sentence
    line: p.intro.length > 200 ? p.intro.replace(/\.\s[\s\S]*$/, '.') : p.intro, seed: p.slug, accent: p.accent, badge: p.status, name: p.name,
  })),
  { slug: 'research', path: '/research/', eyebrow: 'SyberLabs · Research', headline: 'Programs',
    line: 'Software manufacturing, verification, creative media, artificial life, symbiosis.', seed: 'programs', accent: ICE },
  { slug: 'studio', path: '/studio/', eyebrow: 'SyberLabs · Studio', headline: 'Studio',
    line: 'Games, generative tanks and tactile pieces. They run in your browser.', seed: 'studio', accent: ICE },
  { slug: 'driftbench', path: '/research/driftbench/', eyebrow: 'Research · Revision 2', headline: 'Driftbench',
    line: '25 documentation repair tasks. Every reference fix passed and every scripted cheat failed.', seed: 'driftbench', accent: RESEARCH },
  { slug: 'services', path: '/services/', eyebrow: 'SyberLabs · Consulting and partnerships', headline: 'Work with SyberLabs',
    line: 'Consulting, custom builds and design partnerships.', seed: 'services', accent: ICE },
  { slug: 'privacy', path: '/privacy/', eyebrow: 'SyberLabs · Privacy', headline: 'Privacy',
    line: 'Page views, consultation messages, staff accounts and app backups.', seed: 'privacy', accent: ICE },
];

const logo = `data:image/png;base64,${(await readFile(resolve(root, 'syber-logo-96.png'))).toString('base64')}`;
// The sigil module, with its exports hoisted onto window so an inline module script can draw with it.
const sigil = (await readFile(resolve(root, 'scripts/vendor/syber-sigil.js'), 'utf8')).replace(/^export /gm, '') + '\nwindow.__sigil = { params, draw };';

const DOT = { live: '#fc734d', early: ICE, research: '#7fcff5', wip: '#fc734d' };

// Keep weights, styles and Unicode ranges in sync with the site.
const fonts = [
  'instrument-sans-latin-wght-normal.woff2',
  'instrument-serif-latin-400-normal.woff2',
  'instrument-serif-latin-400-italic.woff2',
  'jetbrains-mono-latin-wght-normal.woff2',
];
let fontCss = await readFile(resolve(root, 'fonts/site.css'), 'utf8');
for (const file of fonts) {
  const data = await readFile(resolve(root, 'fonts/v1', file));
  fontCss = fontCss.replace(`/fonts/v1/${file}`, `data:font/woff2;base64,${data.toString('base64')}`);
}

function card(p) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>
${fontCss}
:root { --ink: #02070a; --vellum: #f1f6f9; --body: #c3cfd6; --mist: #93a4ae; --dim: #708490; --rule: rgba(140,200,235,.14); --rule-2: rgba(140,200,235,.28);
  --serif: "Instrument Serif", Georgia, "Liberation Serif", "Times New Roman", serif;
  --sans: "Instrument Sans", system-ui, "DejaVu Sans", "Liberation Sans", sans-serif;
  --mono: "JetBrains Mono", ui-monospace, "DejaVu Sans Mono", "Liberation Mono", monospace; }
* { box-sizing: border-box; margin: 0; }
html, body { width: 1200px; height: 630px; overflow: hidden; }
body { position: relative; color: var(--vellum); font: 400 17px/1.6 var(--sans); -webkit-font-smoothing: antialiased;
  background: var(--ink); }
.frame { position: absolute; inset: 0; display: grid; grid-template-columns: 1fr 440px; gap: 48px; padding: 56px 64px 52px; }
.copy { display: flex; flex-direction: column; min-width: 0; }
.lockup { display: inline-flex; align-items: center; gap: 12px; font: 600 15px/1 var(--sans); letter-spacing: .22em; text-transform: uppercase; color: var(--vellum); }
.lockup img { width: 26px; height: auto; }
/* eyebrows longer than 48 characters step down a size so they stay on one line */
.eyebrow { margin-top: 44px; font: 500 ${p.eyebrow.length > 48 ? 13 : 15}px/1.4 var(--mono); letter-spacing: .14em; text-transform: uppercase; color: var(--mist); }
.headline { margin-top: 18px; font: 400 ${p.headline.length > 54 ? 50 : p.headline.length > 42 ? 58 : p.headline.length > 28 ? 64 : 76}px/1.02 var(--serif); letter-spacing: -.015em; color: var(--vellum); text-wrap: balance; }
.line { margin-top: 22px; font: 400 22px/1.4 var(--sans); color: var(--body); display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }
.foot { margin-top: auto; display: flex; align-items: center; gap: 18px; padding-top: 24px; }
.badge { display: inline-flex; align-items: center; gap: 10px; height: 36px; padding: 0 14px; border-radius: 3px; border: 1px solid var(--rule-2); background: rgba(2,7,10,.6);
  font: 500 14px/1 var(--mono); letter-spacing: .08em; text-transform: uppercase; color: var(--vellum); white-space: nowrap; }
.badge::before { content: ""; width: 9px; height: 9px; border-radius: 50%; background: var(--d); }
.url { font: 500 15px/1 var(--mono); letter-spacing: .06em; color: var(--dim); white-space: nowrap; }
.plate { position: relative; align-self: center; width: 440px; height: 440px; border-radius: 4px; border: 1px solid var(--rule-2); overflow: hidden; }
.ring { position: absolute; inset: 22px; border-radius: 50%; border: 1px solid var(--rule); }
.ring::after { content: ""; position: absolute; inset: 20px; border-radius: 50%; border: 1px dashed var(--rule); }
canvas { position: absolute; inset: 0; width: 440px; height: 440px; display: block; }
.plate-cap { position: absolute; left: 0; right: 0; bottom: 14px; text-align: center; font: 500 12px/1 var(--mono); letter-spacing: .12em; text-transform: uppercase; color: var(--dim); }
/* a photograph in the plate: it fills the frame without its colour, as on the founder's page, and its caption stands on a shade so it reads over the picture */
.plate--photo img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; filter: grayscale(1) contrast(1.06); }
.plate--photo::before { content: ""; position: absolute; inset: 0; z-index: 1; background: linear-gradient(to top, rgba(2,7,10,.86), #0000 30%); }
.plate--photo .plate-cap { z-index: 2; color: var(--vellum); }
</style></head><body>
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
  if ((await stat(tmp)).size > limit) {
    await rm(tmp);
    throw new Error(`${file} exceeds ${limit} bytes after quantisation`);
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
    await page.evaluate(async count => {
      const faces = [...document.fonts];
      // Force even unused faces (such as italic) to decode before capture.
      await Promise.all(faces.map(face => face.load()));
      await document.fonts.ready;
      if (faces.length !== count || faces.some(face => face.status !== 'loaded')) {
        throw new Error('Incomplete Atlas font set');
      }
    }, fonts.length);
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
