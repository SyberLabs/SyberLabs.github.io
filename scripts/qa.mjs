#!/usr/bin/env node
// @ts-check
// Quality sweep over the built site in dist/ (after `pnpm build:site`; CI runs it). Errors (exit 1): broken internal
// links (a path matched by _redirects or by a Function route in _routes.json counts as a target), the banned word
// "host" in public copy, an incomplete homepage, a private repository linked or called public without saying so,
// and sitemap URLs with no page. Warnings: missing alt, duplicate ids, heading jumps, malformed external links,
// missing title/description/canonical/lang, target=_blank without noopener, pages missing from the sitemap and
// fragments that point nowhere.
import { readFile, readdir } from 'node:fs/promises';
import { existsSync, statSync } from 'node:fs';
import { resolve, join, posix } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(process.argv[2] || 'dist');
const ORIGIN = 'https://syberlabs.io';
// mateo/interview/cancel/ is noindex: it is reached only from a booking's cancellation link.
const SITEMAP_EXEMPT = new Set(['404.html', 'mateo/interview/cancel/index.html']);

/** @typedef {{ name: string, raw: string, attrs: Record<string, string>, index: number }} Tag */
/** @typedef {{ rel: string, html: string, list: Tag[] }} Page */

/** @param {string} s */
const decode = s => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
/** @param {string} tag */
function attrs(tag) {
  /** @type {Record<string, string>} */
  const out = {};
  const body = tag.replace(/^<\s*[a-zA-Z][\w:-]*/, '').replace(/\/?>$/, '');
  for (const m of body.matchAll(/([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>`]+)))?/g)) out[String(m[1]).toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
  return out;
}
// Script, style and comment bodies are skipped so attribute-like text inside them is not read as markup.
/** @param {string} html @returns {Tag[]} */
function tags(html) {
  const stripped = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, m => m.replace(/>[\s\S]*</, '><'));
  return [...stripped.matchAll(/<([a-zA-Z][\w:-]*)\b([^>]*)>/g)].map(m => ({ name: String(m[1]).toLowerCase(), raw: m[0], attrs: attrs(m[0]), index: m.index }));
}

/** @param {string} name */
const readText = async name => (existsSync(join(root, name)) ? readFile(join(root, name), 'utf8') : '');
const redirects = (await readText('_redirects')).split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#')).map(l => l.split(/\s+/)[0] ?? '');
/** @param {string} path */
const redirected = path => redirects.some(rule => (rule.endsWith('/*') ? path.startsWith(rule.slice(0, -1)) || path === rule.slice(0, -2) : rule === path));
/** @type {{ include: string[], exclude: string[] }} */
const functionRoutes = JSON.parse((await readText('_routes.json')) || '{"include":[],"exclude":[]}');
/** @param {string} rule @param {string} path */
const routeMatches = (rule, path) => (rule.endsWith('*') ? path.startsWith(rule.slice(0, -1)) : path === rule);
/** @param {string} path */
const dynamicRoute = path => functionRoutes.include.some(rule => routeMatches(rule, path)) && !functionRoutes.exclude.some(rule => routeMatches(rule, path));

/** @param {string} url */
const pathOf = url => url.split(/[?#]/)[0] ?? '';
/** @param {string} target a path without query or hash @param {string} rel the linking page */
function resolves(target, rel) {
  const fsPath = target.startsWith('/') ? join(root, target) : resolve(root, posix.dirname(rel), target);
  if (!fsPath.startsWith(root) || !existsSync(fsPath)) return false;
  const st = statSync(fsPath);
  return st.isFile() || (st.isDirectory() && target.endsWith('/') && existsSync(join(fsPath, 'index.html')));
}
/** @param {string} path */
const reachable = (path, rel = '') => resolves(path, rel) || redirected(path) || dynamicRoute(path);

/** @type {{ page: string, issue: string, fatal: boolean }[]} */
const findings = [];
/** @param {string} page @param {string} issue */
const report = (page, issue, fatal = false) => findings.push({ page, issue, fatal });

const files = (await readdir(root, { recursive: true })).map(f => f.split('\\').join('/')).filter(f => f.endsWith('.html')).sort();
/** @type {Map<string, Page>} */
const parsed = new Map();
for (const rel of files) {
  const html = await readFile(join(root, rel), 'utf8');
  parsed.set(rel, { rel, html, list: tags(html) });
}
const ids = new Map([...parsed].map(([rel, { list }]) => [rel, new Set(list.map(t => t.attrs.id).filter(id => id !== undefined))]));

/** @param {Tag[]} list @param {string} name */
const metaContent = (list, name) => list.find(t => t.name === 'meta' && (t.attrs.name || '').toLowerCase() === name)?.attrs.content;

// The 404 page and noindex pages are not meant to be indexed, so they carry no description or canonical.
/** @param {Page} page */
const indexed = ({ rel, list }) => rel !== '404.html' && !/\bnoindex\b/i.test(metaContent(list, 'robots') ?? '');

/** @param {Page} page */
function checkMetadata(page) {
  const { rel, html, list } = page;
  if (!list.find(t => t.name === 'html')?.attrs.lang) report(rel, 'html has no lang attribute');
  if (!/<title>[^<]+<\/title>/i.test(html)) report(rel, 'no <title>');
  if (!indexed(page)) return;
  if (!metaContent(list, 'description')) report(rel, 'no meta description');
  if (!list.some(t => t.name === 'link' && /\bcanonical\b/i.test(t.attrs.rel || ''))) report(rel, 'no canonical link');
}

/** @param {Page} page */
function checkIds({ rel, list }) {
  const counts = new Map();
  for (const id of list.map(t => t.attrs.id).filter(id => id !== undefined)) counts.set(id, (counts.get(id) || 0) + 1);
  for (const [id, n] of counts) if (n > 1) report(rel, `duplicate id "${id}" (${n} times)`);
}

/** @param {Page} page */
function checkTags({ rel, list }) {
  for (const t of list.filter(t => t.name === 'img' && t.attrs.alt === undefined)) report(rel, `img without alt: ${t.attrs.src || t.raw.slice(0, 80)}`);
  for (const t of list.filter(t => t.name === 'a' && (t.attrs.target || '').toLowerCase() === '_blank' && !/\bnoopener\b/i.test(t.attrs.rel || ''))) report(rel, `target=_blank without rel=noopener: ${t.attrs.href}`);
}

// Public copy never says "host" (CLAUDE.md): checked in the page text (JSON-LD kept) and the title, description, alt
// and label attributes. "hosted" and "hosting" are other words. The design kit demo is not site copy.
/** @param {Page} page */
function checkBannedWord({ rel, html, list }) {
  if (rel.startsWith('kit/')) return;
  const text = html.replace(/<script(?![^>]*application\/ld\+json)[\s\S]*?<\/script\s*>/gi, ' ').replace(/<style[\s\S]*?<\/style\s*>/gi, ' ').replace(/<[^>]+>/g, ' ');
  const shown = [text, ...list.flatMap(t => ['content', 'alt', 'aria-label', 'title'].map(k => t.attrs[k] || ''))].join(' ');
  const hit = /.{0,40}\bhosts?\b.{0,40}/i.exec(shown);
  if (hit) report(rel, `public copy uses the word "host": ${hit[0].replace(/\s+/g, ' ').trim()}`, true);
}

/** @param {Page} page */
function checkHeadings({ rel, html, list }) {
  let last = 0;
  for (const t of list.filter(t => /^h[1-6]$/.test(t.name))) {
    const level = Number(t.name[1]);
    const after = html.slice(t.index + t.raw.length, t.index + t.raw.length + 160).replace(/<[^>]+>/g, ' ');
    if (last && level > last + 1) report(rel, `heading jump h${last} -> h${level}: ${decode(after).replace(/\s+/g, ' ').trim().slice(0, 70)}`);
    last = level;
  }
}

/** @param {string} value */
function malformed(value) {
  try {
    const u = new URL(value.startsWith('//') ? 'https:' + value : value);
    return !/^https?:$/.test(u.protocol) || !u.hostname.includes('.') || /\s/.test(value);
  } catch { return true; }
}

// External links are checked as syntax only (nothing is fetched); absolute links to this site are internal ones.
/** @param {string} rel @param {string} key @param {string} value */
function checkExternal(rel, key, value) {
  if (malformed(value)) report(rel, `malformed external link (${key}): ${value}`);
  const path = value.startsWith(ORIGIN + '/') ? pathOf(value.slice(ORIGIN.length)) : null;
  if (path !== null && !reachable(path)) report(rel, `broken internal link (${key}): ${value}`, true);
}

/** @param {string} rel @param {string} path */
const pageOf = (rel, path) => (path.startsWith('/') ? path.slice(1) : posix.join(posix.dirname(rel), path)).replace(/(^|\/)$/, '$1index.html');

/** @param {string} rel @param {string} path @param {string} hash */
function checkFragment(rel, path, hash) {
  const target = path ? pageOf(rel, path) : rel;
  const known = ids.get(target);
  if (known && !known.has(hash)) report(rel, `fragment #${hash} not found on ${path ? target : 'page'}`);
}

/** @param {string} rel @param {string} key @param {string} value */
function checkInternal(rel, key, value) {
  const path = pathOf(value);
  const hash = value.split('#')[1];
  const found = path === '' || resolves(path, rel);
  if (!found && !redirected(path) && !dynamicRoute(path)) report(rel, `broken internal link (${key}): ${value}`, true);
  if (found && hash) checkFragment(rel, path, hash);
}

/** @param {Page} page */
function checkLinks({ rel, list }) {
  const refs = list.flatMap(t => [
    ...['href', 'src', 'poster'].map(key => ({ key, raw: t.attrs[key] })),
    ...(t.attrs.srcset ?? '').split(',').map(part => ({ key: 'srcset', raw: part.trim().split(/\s+/)[0] })),
  ]);
  for (const { key, raw } of refs) {
    const value = decode(raw ?? '').trim();
    if (!value || /^(mailto:|tel:|javascript:|data:|#$)/i.test(value)) continue;
    if (/^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith('//')) checkExternal(rel, key, value);
    else checkInternal(rel, key, value);
  }
}

parsed.forEach(checkIds);
for (const page of parsed.values()) for (const check of [checkMetadata, checkBannedWord, checkTags, checkHeadings, checkLinks]) check(page);

// The homepage states the mission, links each product, offers the one conversion action and names the founder
// (CLAUDE.md, "Homepage"), outside the Menu so the Menu's links do not satisfy it.
/** @type {[string, RegExp][]} */
const HOME_NEEDS = [
  ['a review example', /id="evidence"/],
  ['the SyberCore product', /href="\/sybercore\/"/],
  ['the Syber product', /href="\/syber\/"/],
  ['the workflow', /href="#how"/],
  ['the pilot scope', /href="#pilot"/],
  ['the founder’s name', /Founded by (?:<a [^>]*>)?Mateo Robles/],
  ['a link to the founder’s page', /href="\/mateo\/"/],
];
const home = parsed.get('index.html')?.html.replace(/<details class="sy-menu[\s\S]*?<\/details>/, '');
for (const [what, re] of HOME_NEEDS) if (home !== undefined && !re.test(home)) report('index.html', `the homepage is missing ${what}`, true);

// RFC 0009 copy rules (CLAUDE.md, "SyberCore and Syber pages"). The product pages, the SyberWork notice, the homepage
// and the walkthrough and security pages carry no em dash.
const NO_EM_DASH = ['index.html', 'sybercore/index.html', 'syber/index.html', 'projects/syberwork/index.html', 'syber/how/index.html', 'syber/security/index.html'];
for (const rel of NO_EM_DASH) if (parsed.get(rel)?.html.includes('\u2014')) report(rel, 'contains an em dash (U+2014)', true);
// size-v1 is advisory review priority. After the E13 placebo check, no company page or llms file says SyberCore (or
// anything else here) predicts defects or catches bugs. Studio pages are fiction and exempt.
const DEFECT_CLAIM = /\b(?:predict|catch|find|detect)(?:e?s|ing)? (?:the )?(?:defects|bugs)\b|\b(?:defect|bug)[ -]predict(?:or|ion)s?\b/i;
const STUDIO = /^(?:games|psycho-syber|tycoon|syberverse|fishtanks|satisfactions|live|art)\//;
for (const { rel, html } of parsed.values()) if (!STUDIO.test(rel) && DEFECT_CLAIM.test(html)) report(rel, `claims defect prediction: "${DEFECT_CLAIM.exec(html)?.[0]}"`, true);
for (const rel of ['llms.txt', 'llms-full.txt']) {
  const text = await readText(rel);
  if (/syberwork/i.test(text)) report(rel, 'legacy project in product index', true);
  if (DEFECT_CLAIM.test(text)) report(rel, `claims defect prediction: "${DEFECT_CLAIM.exec(text)?.[0]}"`, true);
}
// SyberWork is deprecated (CLAUDE.md, "SyberWork's deprecation notice"): its page is a noindex notice.
const notice = parsed.get('projects/syberwork/index.html');
if (notice && (indexed(notice) || !notice.html.includes('SyberWork is deprecated') || !notice.html.includes('href="/sybercore/#from-syberwork"'))) report('projects/syberwork/index.html', 'SyberWork’s page is not the noindex deprecation notice', true);

const main = home?.match(/<main\b[^>]*>([\s\S]+?)<\/main>/)?.[1] ?? '';
for (const target of ['/sybercore/', '/syber/', '#how', '#pilot']) {
  if (!main.includes(`href="${target}"`)) report('index.html', `missing main link to ${target}`, true);
}
for (const page of ['index.html', 'syber/index.html', 'sybercore/index.html', 'services/index.html', 'syber/how/index.html', 'syber/security/index.html']) {
  if (/href="\/(?:mateo\/interview|consult|book|call)\//.test(parsed.get(page)?.html ?? '')) report(page, 'company action opens a hiring calendar', true);
}
if (/SyberWork|RISE in Claude|prompt-text|<canvas|<video/i.test(home ?? '')) report('index.html', 'legacy homepage content', true);

// An old HTML file must not compete with an exact redirect. Require the destination and fragment.
const routeLines = new Set((await readText('_redirects')).split('\n'));
const moves = /** @type {const} */ ([['/factory/', '/syber/how/', ''], ['/projects/attest/', '/syber/', '#docs-check']]);
for (const [from, to, fragment] of moves) {
  if (parsed.has(`${from.slice(1)}index.html`)) report(from, 'HTML shadows permanent redirect', true);
  for (const path of [from, from.slice(0, -1)]) {
    if (!routeLines.has(`${path} ${to}${fragment} 301`)) report(from, 'missing permanent redirect', true);
  }
  const target = ids.get(`${to.slice(1)}index.html`);
  if (!target || (fragment && !target.has(fragment.slice(1)))) report(from, 'missing redirect destination', true);
}
const guide = parsed.get('syber/how/index.html')?.html ?? '';
if (guide.includes('<!-- job:steps -->') || (guide.match(/<li><span class="sy-eyebrow">0[1-6] \//g) ?? []).length !== 6) {
  report('syber/how/', 'expected six rendered review steps', true);
}

// Sources a reader can open (CLAUDE.md): a page linking a private repository says PRIVATE_NOTE, and a product whose
// repository is private is not called public or open source and offers no View source.
/** @type {import('../projects/site-data.js')} */
const { PRIVATE_REPOS, PRIVATE_NOTE, projects } = await import(pathToFileURL(resolve('projects/site-data.js')).href);
/** @param {string | undefined} name */
const isPrivate = name => Boolean(name) && PRIVATE_REPOS.some(r => r.toLowerCase() === String(name).toLowerCase());
/** @param {string} href */
const repoOf = href => /^https:\/\/github\.com\/SyberLabs\/([^/#?]+)/i.exec(href)?.[1];
for (const { rel, html, list } of parsed.values()) {
  const repos = new Set(list.filter(t => t.name === 'a').map(t => repoOf(decode(t.attrs.href || ''))).filter(isPrivate));
  if (repos.size && !html.includes(PRIVATE_NOTE)) report(rel, `links into ${[...repos].map(r => `SyberLabs/${r}`).join(', ')}, which is private, and the page does not say "${PRIVATE_NOTE}"`, true);
}
for (const p of projects) {
  const repo = /^SyberLabs\/([^@\s]+)@/.exec(p.reflects)?.[1];
  if (!isPrivate(repo)) continue;
  const said = [p.status.label, p.primary.label, p.secondary.label, ...p.facts.map(([, v]) => (typeof v === 'string' ? v : v.label))];
  const wrong = said.find(text => /\b(public|open)[- ]source\b|\bview source\b/i.test(text));
  if (wrong) report(`projects/${p.slug}/index.html`, `SyberLabs/${repo} is private, and the page says "${wrong}"`, true);
}

/** @param {string} rel */
const pageUrl = rel => `${ORIGIN}/${rel.slice(0, -'index.html'.length)}`;
const pageUrls = new Set(files.filter(rel => rel.endsWith('index.html')).map(pageUrl));
const locs = [...(await readText('sitemap.xml')).matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => String(m[1]).trim());
// Keep the recorded demo self-contained and prevent it from accepting new reports.
const demo = 'mateo/porchlight/';
for (const file of ['index.html', 'porchlight.css', 'porchlight.js', 'replay.js', 'rules.js', 'vendor/recorded.js', 'LICENSE.txt']) {
  if (!(await readText(demo + file))) report(demo, 'missing ' + file, true);
}
const demoHTML = await readText(demo + 'index.html');
if (!demoHTML.includes('The demo sends nothing you do here to a server')) report(demo, 'missing privacy note', true);
if (/<(input|textarea)|contenteditable/i.test(demoHTML) || /['"](input|textarea)['"]|contentEditable/i.test(await readText(demo + 'porchlight.js'))) {
  report(demo, 'the demo must not accept new reports', true);
}
for (const page of ['index.html', 'mateo/index.html']) {
  if (!parsed.get(page)?.html.includes('href="/mateo/porchlight/"')) report(page, 'missing demo link', true);
}
if (!locs.includes(ORIGIN + '/' + demo)) report(demo, 'missing from sitemap', true);
if (!existsSync(join(root, 'sitemap.xml'))) report('sitemap.xml', 'sitemap.xml missing from dist', true);
for (const loc of locs.filter(loc => !pageUrls.has(loc))) report('sitemap.xml', `sitemap URL has no page: ${loc}`, true);
// A noindex page stays out of the sitemap, and the sitemap never lists one.
const noindex = new Set([...parsed.values()].filter(page => page.rel !== '404.html' && !indexed(page)).map(page => page.rel));
for (const rel of noindex) if (locs.includes(pageUrl(rel))) report('sitemap.xml', `sitemap lists a noindex page: ${pageUrl(rel)}`, true);
const unlisted = existsSync(join(root, 'sitemap.xml')) ? files.filter(rel => rel.endsWith('index.html') && !SITEMAP_EXEMPT.has(rel) && !noindex.has(rel) && !locs.includes(pageUrl(rel))) : [];
for (const rel of unlisted) report('sitemap.xml', `page missing from sitemap: ${pageUrl(rel)}`);

const fatal = findings.filter(f => f.fatal).length;
for (const f of findings) console.log(`${f.fatal ? 'ERROR' : 'warn '}  ${f.page}: ${f.issue}`);
console.log(`qa: ${files.length} pages, ${fatal} errors, ${findings.length - fatal} warnings`);
process.exit(fatal ? 1 : 0);
