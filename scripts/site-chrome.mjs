// @ts-check
// One header and footer for every static page, generated from projects/project-template.js (the same source
// as the project pages; the homepage gets the same markup at build time, from src/home/page.js).
// `node scripts/site-chrome.mjs` rewrites the chrome in place after a navigation change.
// `node scripts/site-chrome.mjs --check` changes nothing and fails if any page is out of date (run in CI).
// The route determines each page's current nav item (aria-current); the skip-link target is preserved. The Menu (the
// Atlas, the site's one directory) and the footer mark the link to the page itself, in the markup, so it holds without JS.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { header, footer } from '../projects/project-template.js';
import { nav } from '../projects/site-data.js';

const pages = ['book/index.html', '404.html', 'sybercore/index.html', 'syber/index.html', 'mateo/index.html', 'mateo/porchlight/index.html', 'mateo/interview/index.html', 'mateo/interview/cancel/index.html', 'syber/how/index.html', 'syber/security/index.html', 'privacy/index.html',
  'services/index.html',
  'research/index.html', 'research/driftbench/index.html', 'research/dynamic-circulator/index.html', 'research/skypredict/index.html', 'research/relay/index.html', 'research/prism/index.html', 'studio/index.html', 'psycho-syber/index.html', 'psycho-syber/arena/index.html', 'tycoon/orientation/index.html'];

const HEADER = /<a class="sy-skip" href="#(\w+)">Skip to content<\/a>\s*<header class="sy-header[\s\S]*?<\/header>(?:\s*<script type="module" src="\/syberlabs\.js(?:\?[^\"]*)?"><\/script>)?/;
const FOOTER = /<footer class="sy-footer[\s\S]*?<\/footer>/;

/** @param {string} html @param {string} file */
function applyChrome(html, file) {
  const head = HEADER.exec(html);
  if (!head || !FOOTER.test(html)) throw new Error(`site-chrome: ${file} needs a skip link, header and footer`);
  const self = file.endsWith('/index.html') ? `/${file.slice(0, -'index.html'.length)}` : `/${file}`;
  // Mark the exact page. The booking routes are separate from Mateo’s résumé page.
  const current = nav.find(item => item.href === self)?.id || '';
  return html
    .replace(HEADER, () => header(current, self).replace('href="#main"', `href="#${head[1]}"`))
    .replace(FOOTER, () => footer(self));
}

// The two audiences use one calendar and Worker. Keep form fields and privacy notices identical.
/** @param {string} html */
function projectCalendar(html) {
  return html
    .replaceAll('https://syberlabs.io/mateo/interview/', 'https://syberlabs.io/book/')
    .replaceAll('Book time with Mateo Robles | SyberLabs', 'Book a project call | SyberLabs')
    .replaceAll('/og/mateo.png?v=20261217c', '/og/services.png?v=20261218b')
    .replace('<a href="/mateo/">Mateo Robles</a>', '<a href="/services/">Services</a>')
    .replace('<h1>Interview Mateo</h1>', '<h1>Discuss a project</h1>')
    .replace('<option value="Interview" selected>Hiring Mateo</option>', '');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const check = process.argv.includes('--check');
  const stale = [];
  if (!check) await mkdir('book', { recursive: true });
  for (const file of pages) {
    const html = await readFile(file, 'utf8').catch(error => {
      if (file === 'book/index.html' && error.code === 'ENOENT') return '';
      throw error;
    });
    const source = file === 'book/index.html' ? projectCalendar(await readFile('mateo/interview/index.html', 'utf8')) : html;
    const next = applyChrome(source, file);
    if (next === html) continue;
    stale.push(file);
    if (!check) await writeFile(file, next);
  }
  if (check && stale.length) {
    console.error(`site-chrome: out of date, run \`node scripts/site-chrome.mjs\`: ${stale.join(', ')}`);
    process.exit(1);
  }
  console.log(check ? `site-chrome: ${pages.length} pages up to date` : `site-chrome: updated ${stale.length} of ${pages.length} pages`);
}
