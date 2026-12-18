// @ts-check
// Writes llms.txt and llms-full.txt (https://llmstxt.org/) from projects/site-data.js and each page's own
// <meta name="description">, so they cannot say more than the site does. `--check` changes nothing and fails on
// drift (scripts/assemble-dist.sh runs it).
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { steps } from '../projects/receipts.js';
import { siteMap } from '../projects/site-data.js';
import { programs } from '../projects/programs.js';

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

const readme = await read('README.md');
const head = [
  '# SyberLabs',
  `> ${await describe('/')}`,
  (readme.match(/^(?:> .*\n)+/)?.[0] ?? '').trim(),
  `See the [review checklist](${ORIGIN}/llms-full.txt) for the six questions to ask before merging.`,
].filter(Boolean).join('\n\n');

const groups = [];
for (const group of siteMap) {
  const items = group.items.filter(it => !it.href.startsWith('mailto:'));
  const lines = await Promise.all(items.map(async it => `- [${it.label}](${abs(it.href)}): ${(it.href.startsWith('/') && !it.href.includes('.') ? await describe(it.href) : null) ?? it.note}`));
  if (lines.length) groups.push(`## ${group.title}\n\n${lines.join('\n')}`);
}
const tail = [
  ...groups,
  `## Reviewing a change\n\n- [Walkthrough](${ORIGIN}/syber/how/): ${await describe('/syber/how/')}\n- [Security](${ORIGIN}/syber/security/): ${await describe('/syber/security/')}\n- [Documentation check](${ORIGIN}/syber/#docs-check): Read the limits of the earlier Attest tool.`,
  `## Programs\n\n${programs.map(p => `- [${p.name}](${ORIGIN}/research/#${p.slug}): ${p.line}`).join('\n')}`,
].join('\n\n');

/** @type {Record<string, string>} */
const outputs = {
  'llms.txt': [head, tail].join('\n\n') + '\n',
  'llms-full.txt': [head, tail, '## Review checklist', ...steps.map(step => `### ${step.name}\n\n${step.inspect} ${step.detail}`)].join('\n\n') + '\n',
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
