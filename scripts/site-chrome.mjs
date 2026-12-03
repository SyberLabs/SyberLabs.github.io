// One header and footer for every static page, generated from projects/project-template.js (the same source
// as the project pages; the overview page gets the same markup at build time, from src/overview/page.js).
// `node scripts/site-chrome.mjs` rewrites the chrome in place after a navigation change.
// `node scripts/site-chrome.mjs --check` changes nothing and fails if any page is out of date (run in CI).
// The route determines each page's current nav item (aria-current); the skip-link target is preserved. The Menu (the
// Atlas, the site's one directory) and the footer mark the link to the page itself, in the markup, so it holds without JS.
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { header, footer } from '../projects/project-template.js';
import { nav } from '../projects/site-data.js';

const pages = ['404.html', 'mateo/index.html', 'approach/index.html', 'factory/index.html', 'stack/index.html', 'jev/index.html', 'kev/index.html', 'privacy/index.html',
  'rise-demo/index.html', 'services/index.html', 'plus/index.html', 'research/index.html', 'research/jev-execution/index.html', 'research/sybershoke/index.html',
  'research/decision-arena/index.html', 'research/driftbench/index.html',
  'projects/rise/index.html', 'psycho-syber/index.html', 'psycho-syber/arena/index.html', 'tycoon/orientation/index.html',
  'consult/index.html', 'consult/sent/index.html'];

const HEADER = /<a class="sy-skip" href="#(\w+)">Skip to content<\/a>\s*(?:<div class="sy-field-host"[\s\S]*?<\/div>\s*)?<header class="sy-header[\s\S]*?<\/header>(?:\s*<script type="module" src="\/syberlabs\.js(?:\?[^\"]*)?"><\/script>)?/;
const FOOTER = /<footer class="sy-footer[\s\S]*?<\/footer>/;

export function applyChrome(html, file) {
  const head = HEADER.exec(html);
  if (!head || !FOOTER.test(html)) throw new Error(`site-chrome: ${file} needs a skip link, header and footer`);
  const self = file.endsWith('/index.html') ? `/${file.slice(0, -'index.html'.length)}` : `/${file}`;
  // Generated markup is output, never the source of routing state. Local nav URLs
  // own their route trees; Products is anchored on the overview page and needs its own tree.
  const current = nav.find(item => item.href.startsWith('/') && !item.href.includes('#')
    && (self === item.href || self.startsWith(item.href)))?.id
    || (self.startsWith('/projects/') ? 'products' : '');
  return html
    .replace(HEADER, () => header(current, { here: self }).replace('href="#main"', `href="#${head[1]}"`))
    .replace(FOOTER, () => footer(self));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const check = process.argv.includes('--check');
  const stale = [];
  for (const file of pages) {
    const html = await readFile(file, 'utf8');
    const next = applyChrome(html, file);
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
