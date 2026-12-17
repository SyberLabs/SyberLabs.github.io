// @ts-check
// Writes llms.txt and llms-full.txt (https://llmstxt.org/) from projects/site-data.js and each page's own
// <meta name="description">, so they cannot say more than the site does. `--check` changes nothing and fails on
// drift (scripts/assemble-dist.sh runs it).
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { FIRST_JOB, FLOOR_EXAMPLES, JOB_STEPS, LIMITS, REFLECTS, products, projects, siteMap } from '../projects/site-data.js';
import { programs } from '../projects/programs.js';

/** @typedef {import('../projects/site-data.js').Project} Project */
/** @typedef {import('../projects/site-data.js').Link} Link */

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ORIGIN = 'https://syberlabs.io';
/** @param {string} href */
const abs = href => (href.startsWith('/') ? ORIGIN + href : href);
/** @type {Record<string, string>} */
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'" };
/** @param {string} s */
const decode = s => s.replace(/&(amp|lt|gt|quot|#39|apos);/g, (m, e) => ENTITIES[e] ?? m);
/** @param {string} path */
const read = path => readFile(resolve(root, path), 'utf8');

// A page's one-line description, from its own meta tag; null when the page is not in the repository.
/** @param {string} href */
async function describe(href) {
  const file = resolve(root, href.replace(/^\//, ''), 'index.html');
  if (!existsSync(file)) return null;
  const meta = (await readFile(file, 'utf8')).match(/<meta name="description" content="([^"]*)"/);
  return meta?.[1] === undefined ? null : decode(meta[1]);
}

// Listed elsewhere: the homepage, the products and product pages (their own section) and the factory ("The first job").
const LISTED = new Set(['/', '/factory/', ...products.map(p => p.href), ...projects.map(p => `/projects/${p.slug}/`)]);
/** @typedef {import('../projects/site-data.js').Product} Product */
/** @param {Product} p */
const productSummary = p => [
  `- [${p.name}](${ORIGIN}${p.href}): ${p.line}`,
  `  - Status: ${p.tag}`,
  `  - ${p.data.join('; ')}`,
  ...(p.note ? [`  - ${p.note}`] : []),
].join('\n');
// The facts the homepage and product pages share, for the full text.
const shared = [
  `## The first job\n\n${FIRST_JOB.caption} Work order ${FIRST_JOB.workOrder}, request "${FIRST_JOB.title}", merge commit ${FIRST_JOB.commit}, files ${FIRST_JOB.files.map(f => f.join(' ')).join(', ')}. Merged by a person on GitHub; self-merge is off.`,
  `## What the floor decides\n\n${FLOOR_EXAMPLES.map(([path, cls, why]) => `- ${path}: ${cls}. ${why}`).join('\n')}`,
  `## How a Syber job runs\n\n${JOB_STEPS.map(([, name, who, what]) => `- ${name} (${who}): ${what}`).join('\n')}`,
  `## Not yet\n\n${LIMITS.map(l => `- ${l}`).join('\n')}`,
  `Reflects ${REFLECTS}.`,
].join('\n\n');
/** @param {Project} p */
const source = p => p.facts.flatMap(([k, v]) => (k === 'Source' && typeof v !== 'string' ? [v.href] : []))[0];
/** @param {string | Link} v */
const fact = v => (typeof v === 'string' ? v : `[${v.label}](${abs(v.href)})`);
/** @param {Link} v */
const link = v => `[${v.label}](${abs(v.href)})`;

/** @param {Project} p */
const projectSummary = p => [
  `- [${p.name}](${ORIGIN}/projects/${p.slug}/): ${p.category}. ${p.intro}`,
  `  - Status: ${p.status.label}`,
  `  - Reflects: ${p.reflects}`,
  ...(source(p) ? [`  - Source: ${source(p)}`] : []),
  ...p.evidence.map(([state, text]) => `  - Evidence, ${state}: ${text}`),
].join('\n');

// Every field of a project in site-data.js order; slug, number, accent, name, category, reflects, status and
// intro are in the heading lines.
/** @param {Project} p */
const projectFull = p => [
  `## ${p.name}: ${p.category}`,
  `Page: ${ORIGIN}/projects/${p.slug}/\nStatus: ${p.status.label}\nReflects: ${p.reflects}${source(p) ? `\nSource: ${source(p)}` : ''}`,
  p.intro,
  `Page title: ${p.pageTitle}`,
  `Headline: ${p.headline}`,
  `Primary link: ${link(p.primary)}`,
  `Secondary link: ${link(p.secondary)}`,
  ...(p.ghost ? [`Also: ${link(p.ghost)}`] : []),
  ...(p.run ? [`### ${p.run.title}\n\n${p.run.note}\n\n\`\`\`\n$ ${p.run.command}\n${p.run.output}\n\`\`\`\n\n${p.run.caption}`] : []),
  ...(p.use ? [`### ${p.use.title}\n\n${p.use.steps.map(([n, t, d]) => `- ${n}, ${t}: ${d}`).join('\n')}`] : []),
  `### Evidence\n\n${p.evidence.map(([s, t]) => `- ${s}: ${t}`).join('\n')}`,
  `### Facts\n\n${p.facts.map(([k, x]) => `- ${k}: ${fact(x)}`).join('\n')}`,
].join('\n\n');

const readme = await read('README.md');
const head = [
  '# SyberLabs',
  `> ${await describe('/')}`,
  (readme.match(/^(?:> .*\n)+/)?.[0] ?? '').trim(),
  `Product details reflect the repository revisions listed below. See the [full text](${ORIGIN}/llms-full.txt) for test results and limits.`,
].filter(Boolean).join('\n\n');

const groups = [];
for (const group of siteMap) {
  const items = group.items.filter(it => !LISTED.has(it.href) && !it.href.startsWith('mailto:'));
  const lines = await Promise.all(items.map(async it => `- [${it.label}](${abs(it.href)}): ${(it.href.startsWith('/') && !it.href.includes('.') ? await describe(it.href) : null) ?? it.note}`));
  if (lines.length) groups.push(`## ${group.title}\n\n${lines.join('\n')}`);
}
const factory = await describe('/factory/');
const tail = [
  `## Programs\n\n${programs.map(p => `- [${p.name}](${ORIGIN}/research/#${p.slug}): ${p.line}`).join('\n')}`,
  ...groups,
  `## The first job\n\n${factory ? `- [The first Syber job](${ORIGIN}/factory/): ${factory}` : ''}`,
  `## Full text\n\n- [Full text for agents](${ORIGIN}/llms-full.txt): Every project field in one file.`,
].join('\n\n');

/** @type {Record<string, string>} */
const outputs = {
  'llms.txt': [head, `## Products\n\n${[...products.map(productSummary), ...projects.map(projectSummary)].join('\n')}`, tail].join('\n\n') + '\n',
  'llms-full.txt': [head, '# Products', products.map(productSummary).join('\n'), shared, ...projects.map(projectFull), tail].join('\n\n') + '\n',
};
const check = process.argv.includes('--check');
const stale = [];
for (const [name, text] of Object.entries(outputs)) {
  const file = resolve(root, name);
  if ((existsSync(file) ? await readFile(file, 'utf8') : null) === text) continue;
  stale.push(name);
  if (!check) await writeFile(file, text);
}
if (check && stale.length) {
  console.error(`llms: out of date, run \`node scripts/llms.mjs\`: ${stale.join(', ')}`);
  process.exit(1);
}
console.log(check ? 'llms: llms.txt and llms-full.txt up to date' : `llms: wrote ${stale.length ? stale.join(', ') : 'nothing (up to date)'}`);
