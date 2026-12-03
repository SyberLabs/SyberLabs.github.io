#!/usr/bin/env node
// Quality sweep over the built site in dist/ (run after `pnpm build:site`; CI runs it in the validate job).
// Walks every dist/**/*.html and reports:
//   - internal links (href, src, poster, srcset) that resolve to no file in dist (a /x/ path means /x/index.html;
//     a path matched by a _redirects rule is a valid target)
//   - <img> without an alt attribute
//   - duplicate id attributes within one page
//   - heading-order jumps (h1 -> h3)
//   - external links that do not parse as http(s) URLs (syntax only; nothing is fetched)
//   - pages without <title>, meta description, canonical or an html lang (404.html and noindex pages skip the last two)
//   - <a target="_blank"> without rel="noopener"
//   - sitemap.xml URLs with no page, and pages (except 404.html, the kit demo and Lacuna's share pages) missing from the sitemap
//   - files the CI workflow tests for (`test -s dist/...`) that are missing
//   - the word "host" in public copy (banned: CLAUDE.md)
//   - a homepage without its name, its line, Book a consultation, its link to the overview page, the founder's name or
//     the link to his page (/mateo/)
//   - a link into a private SyberLabs repository on a page that does not say the repository is private, and a
//     product page that calls a private repository public source or offers View source
// Exits non-zero on broken internal links, missing files, the banned word, an incomplete homepage or a source that a
// reader cannot open and is not told so; everything else is a warning.
import { readFile, readdir, stat } from 'node:fs/promises';
import { existsSync, statSync } from 'node:fs';
import { resolve, join, relative, posix } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(process.argv[2] || 'dist');
const ORIGIN = 'https://syberlabs.io';
// consult/sent/ is the form's confirmation, marked noindex: a visitor reaches it only by sending the form.
const SITEMAP_EXEMPT = new Set(['404.html', 'kit/v2/demo.html', 'consult/sent/index.html']);
// lacuna/sites/<slug>/ pages carry a link preview and forward to that site on the Lacuna Atlas; the Atlas is the sitemap page.
const sitemapExempt = rel => SITEMAP_EXEMPT.has(rel) || rel.startsWith('lacuna/sites/');

async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await walk(full));
    else if (entry.name.endsWith('.html')) out.push(full);
  }
  return out;
}

const decode = s => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
function attrs(tag) {
  const out = {};
  const re = /([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>`]+)))?/g;
  let m;
  const body = tag.replace(/^<\s*[a-zA-Z][\w:-]*/, '').replace(/\/?>$/, '');
  while ((m = re.exec(body))) out[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
  return out;
}
function tags(html) {
  // Skip script, style and comment bodies so attribute-like text inside them is not read as markup.
  const stripped = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, m => m.replace(/>[\s\S]*</, '><'));
  const out = [];
  const re = /<([a-zA-Z][\w:-]*)\b([^>]*)>/g;
  let m;
  while ((m = re.exec(stripped))) out.push({ name: m[1].toLowerCase(), raw: m[0], attrs: attrs(m[0]), index: m.index });
  return out;
}

const redirects = existsSync(join(root, '_redirects'))
  ? (await readFile(join(root, '_redirects'), 'utf8')).split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#')).map(l => l.split(/\s+/)[0])
  : [];
const redirected = path => redirects.some(rule => rule.endsWith('/*') ? path.startsWith(rule.slice(0, -1)) || path === rule.slice(0, -2) : rule === path);

// Functions are valid navigation targets even though no static HTML is emitted.
const functionRoutes = existsSync(join(root, '_routes.json')) ? JSON.parse(await readFile(join(root, '_routes.json'), 'utf8')) : { include: [], exclude: [] };
const routeMatches = (rule, path) => rule.endsWith('*') ? path.startsWith(rule.slice(0, -1)) : path === rule;
const dynamicRoute = path => functionRoutes.include.some(rule => routeMatches(rule, path)) && !functionRoutes.exclude.some(rule => routeMatches(rule, path));

function resolves(target, fromFile) {
  // target is a path already stripped of query and hash
  let fsPath;
  if (target.startsWith('/')) fsPath = join(root, target);
  else fsPath = resolve(fromFile, '..', target);
  if (!fsPath.startsWith(root)) return false;
  if (existsSync(fsPath)) {
    const st = statSync(fsPath);
    if (st.isFile()) return true;
    if (st.isDirectory()) return target.endsWith('/') ? existsSync(join(fsPath, 'index.html')) : false;
  }
  return false;
}

const findings = [];   // { page, issue, fatal }
const report = (page, issue, fatal = false) => findings.push({ page, issue, fatal });

const pages = (await walk(root)).sort();
const pageUrls = new Set();
const ids = new Map();   // page -> Set of ids (for fragment checks)
const parsed = new Map();

for (const file of pages) {
  const rel = relative(root, file).split('\\').join('/');
  const html = await readFile(file, 'utf8');
  const list = tags(html);
  parsed.set(rel, { html, list });
  const idSet = new Set();
  const seen = new Map();
  for (const t of list) if (t.attrs.id !== undefined) {
    const id = t.attrs.id;
    seen.set(id, (seen.get(id) || 0) + 1);
    idSet.add(id);
  }
  ids.set(rel, idSet);
  for (const [id, n] of seen) if (n > 1) report(rel, `duplicate id "${id}" (${n} times)`);
  if (rel.endsWith('index.html')) pageUrls.add(`${ORIGIN}/${rel.slice(0, -'index.html'.length)}`);
}

for (const [rel, { html, list }] of parsed) {
  const file = join(root, rel);
  // Document metadata
  const htmlTag = list.find(t => t.name === 'html');
  if (!htmlTag || !htmlTag.attrs.lang) report(rel, 'html has no lang attribute');
  if (!/<title>[^<]+<\/title>/i.test(html)) report(rel, 'no <title>');
  // The 404 page and noindex pages (the kit demo) are not meant to be indexed, so they carry no description or canonical.
  const noindex = rel === '404.html' || list.some(t => t.name === 'meta' && (t.attrs.name || '').toLowerCase() === 'robots' && /\bnoindex\b/i.test(t.attrs.content || ''));
  if (!noindex && !list.some(t => t.name === 'meta' && (t.attrs.name || '').toLowerCase() === 'description' && t.attrs.content)) report(rel, 'no meta description');
  if (!noindex && !list.some(t => t.name === 'link' && /\bcanonical\b/i.test(t.attrs.rel || ''))) report(rel, 'no canonical link');

  // Banned word: public copy never says "host" (CLAUDE.md). Checked in what a reader or a link preview sees: the page
  // text with code and styles removed (JSON-LD kept), and the title, description, alt and label attributes.
  // "hosted" and "hosting" are other words and pass. The design kit demo is not site copy.
  if (!rel.startsWith('kit/')) {
    const text = html.replace(/<script(?![^>]*application\/ld\+json)[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ');
    const shown = [text, ...list.flatMap(t => ['content', 'alt', 'aria-label', 'title'].map(k => t.attrs[k] || ''))].join(' ');
    const hit = /.{0,40}\bhosts?\b.{0,40}/i.exec(shown);
    if (hit) report(rel, `public copy uses the word "host": ${hit[0].replace(/\s+/g, ' ').trim()}`, true);
  }

  // Images without alt
  for (const t of list) if (t.name === 'img' && t.attrs.alt === undefined) report(rel, `img without alt: ${t.attrs.src || t.raw.slice(0, 80)}`);

  // target=_blank without noopener
  for (const t of list) if (t.name === 'a' && (t.attrs.target || '').toLowerCase() === '_blank' && !/\bnoopener\b/i.test(t.attrs.rel || '')) report(rel, `target=_blank without rel=noopener: ${t.attrs.href}`);

  // Heading order
  let last = 0;
  for (const t of list) {
    const m = /^h([1-6])$/.exec(t.name);
    if (!m) continue;
    const level = +m[1];
    if (last && level > last + 1) report(rel, `heading jump h${last} -> h${level}: ${decode(html.slice(t.index + t.raw.length, t.index + t.raw.length + 160).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim().slice(0, 70)}`);
    last = level;
  }

  // Internal links
  const refs = [];
  for (const t of list) {
    for (const key of ['href', 'src', 'poster']) if (t.attrs[key] !== undefined) refs.push([key, t.attrs[key]]);
    if (t.attrs.srcset) for (const part of t.attrs.srcset.split(',')) refs.push(['srcset', part.trim().split(/\s+/)[0]]);
  }
  for (const [key, rawValue] of refs) {
    const value = decode(rawValue).trim();
    if (!value || /^(mailto:|tel:|javascript:|data:|#$)/i.test(value)) continue;
    if (/^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith('//')) {
      // External links are checked syntactically only (no network): they must parse as http(s) URLs.
      try {
        const u = new URL(value.startsWith('//') ? 'https:' + value : value);
        if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.') || /\s/.test(value)) report(rel, `malformed external link (${key}): ${value}`);
      } catch { report(rel, `malformed external link (${key}): ${value}`); }
      if (value.startsWith(ORIGIN + '/')) {
        // Absolute self-links behave like internal ones
        const path = value.slice(ORIGIN.length).split('#')[0].split('?')[0];
        if (!resolves(path, file) && !redirected(path) && !dynamicRoute(path)) report(rel, `broken internal link (${key}): ${value}`, true);
      }
      continue;
    }
    const [pathAndQuery, hash] = value.split('#');
    const path = pathAndQuery.split('?')[0];
    if (path === '') {
      if (hash && !ids.get(rel).has(hash)) report(rel, `fragment #${hash} not found on page`);
      continue;
    }
    if (!resolves(path, file)) {
      if (redirected(path) || dynamicRoute(path)) continue;
      report(rel, `broken internal link (${key}): ${value}`, true);
      continue;
    }
    if (hash) {
      // Check the fragment on the target page when it is a page we parsed
      let target = path.startsWith('/') ? path.slice(1) : posix.join(posix.dirname(rel), path);
      if (target.endsWith('/') || target === '') target += 'index.html';
      const targetIds = ids.get(target);
      // The Lacuna Atlas opens a site from "#<site id>" in script, so an id in its embedded site list is a valid fragment.
      const atlasSite = target === 'lacuna/index.html' && parsed.get(target).html.includes(`id: "${hash}"`);
      if (targetIds && !targetIds.has(hash) && !atlasSite) report(rel, `fragment #${hash} not found on ${target}`);
    }
  }
}

// The homepage says whose page it is, what SyberLabs makes, what to do next and who founded it (CLAUDE.md, "Homepage"
// and "The founder"). Checked in the markup above Menu, so the Menu's own list of links does not satisfy it.
{
  const home = parsed.get('index.html');
  if (home) {
    const above = (/<main[\s\S]*?<\/main>/.exec(home.html)?.[0] || '').split('<details')[0];
    const needs = [
      ['its name as a heading', /<h1[^>]*>\s*SyberLabs\s*<\/h1>/],
      ['the line "Construct possibility."', /Construct possibility\./],
      ['Book a consultation', />Book a consultation<\/a>/],
      ['a link to the overview page', /href="\/overview\/"/],
      // His name may be the link to his page: "Founded by <a href="/mateo/">Mateo Robles</a>."
      ['the founder’s name', /Founded by (?:<a [^>]*>)?Mateo Robles/],
      ['a link to the founder’s page', /href="\/mateo\/"/],
    ];
    for (const [what, re] of needs) if (!re.test(above)) report('index.html', `the homepage is missing ${what}`, true);
  }
}

// Sources a reader can open (CLAUDE.md, "Sources a reader can open"). An address under a private SyberLabs repository
// gives a signed-out visitor GitHub's 404 page. PRIVATE_REPOS in projects/site-data.js lists those repositories: a
// page that links into one must carry PRIVATE_NOTE, and a product whose repository is on the list must not be called
// public or open source, or offer View source.
{
  const { PRIVATE_REPOS, PRIVATE_NOTE, projects } = await import(pathToFileURL(resolve('projects/site-data.js')).href);
  const isPrivate = name => PRIVATE_REPOS.some(r => r.toLowerCase() === String(name).toLowerCase());
  const repoOf = href => (/^https:\/\/github\.com\/SyberLabs\/([^/#?]+)/i.exec(href) || [])[1];
  for (const [rel, { html, list }] of parsed) {
    const repos = new Set(list.filter(t => t.name === 'a').map(t => repoOf(decode(t.attrs.href || ''))).filter(r => r && isPrivate(r)));
    if (repos.size && !html.includes(PRIVATE_NOTE)) report(rel, `links into ${[...repos].map(r => `SyberLabs/${r}`).join(', ')}, which is private, and the page does not say "${PRIVATE_NOTE}"`, true);
  }
  for (const p of projects) {
    const repo = (/^SyberLabs\/([^@\s]+)@/.exec(p.reflects || '') || [])[1];
    if (!repo || !isPrivate(repo)) continue;
    const said = [p.status.label, p.primary?.label, p.secondary?.label, ...p.facts.map(([, v]) => (typeof v === 'string' ? v : v.label))].filter(Boolean);
    const wrong = said.find(text => /\b(public|open)[- ]source\b|\bview source\b/i.test(text));
    if (wrong) report(`projects/${p.slug}/index.html`, `SyberLabs/${repo} is private, and the page says "${wrong}"`, true);
  }
}

// Sitemap
const sitemapFile = join(root, 'sitemap.xml');
if (existsSync(sitemapFile)) {
  const sitemap = await readFile(sitemapFile, 'utf8');
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].trim());
  for (const loc of locs) if (!pageUrls.has(loc)) report('sitemap.xml', `sitemap URL has no page: ${loc}`, true);
  for (const [rel] of parsed) {
    if (sitemapExempt(rel) || !rel.endsWith('index.html')) continue;
    const url = `${ORIGIN}/${rel.slice(0, -'index.html'.length)}`;
    if (!locs.includes(url)) report('sitemap.xml', `page missing from sitemap: ${url}`);
  }
} else report('sitemap.xml', 'sitemap.xml missing from dist', true);

// Files the CI workflow tests for
const workflow = resolve('.github/workflows/cloudflare-pages.yml');
if (existsSync(workflow)) {
  const yml = await readFile(workflow, 'utf8');
  for (const m of yml.matchAll(/test -s (dist\/[^\s"]+)/g)) {
    if (!existsSync(resolve(m[1]))) report('ci', `file required by the workflow is missing: ${m[1]}`, true);
  }
  const loop = /for project in ([^;]+); do test -s "dist\/projects\/\$project\/index.html"/.exec(yml);
  if (loop) for (const p of loop[1].trim().split(/\s+/)) if (!existsSync(resolve(`dist/projects/${p}/index.html`))) report('ci', `file required by the workflow is missing: dist/projects/${p}/index.html`, true);
}

// Output
const fatal = findings.filter(f => f.fatal);
const warn = findings.filter(f => !f.fatal);
for (const f of findings) console.log(`${f.fatal ? 'ERROR' : 'warn '}  ${f.page}: ${f.issue}`);
console.log(`qa: ${pages.length} pages, ${fatal.length} errors, ${warn.length} warnings`);
process.exit(fatal.length ? 1 : 0);
