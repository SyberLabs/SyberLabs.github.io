// @ts-check
// Writes each product page's title, description, link preview and body from projects/site-data.js, so its text is
// there without JavaScript. The build runs it on dist/ (scripts/assemble-dist.sh); `pnpm dev` calls productHtml
// through vite.config.js.
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { esc, projects, renderProject } from '../projects/project-template.js';
import { walkthroughHtml } from '../projects/receipts.js';
import { programsHtml } from '../projects/programs.js';

const META = /** @type {const} */ ([
  ['name="description"', 'description'], ['property="og:title"', 'title'], ['property="og:description"', 'description'],
  ['property="og:image"', 'image'], ['name="twitter:title"', 'title'], ['name="twitter:description"', 'description'],
  ['name="twitter:image"', 'image'],
]);

/** @param {string} html @param {import('../projects/site-data.js').Project} p */
export function productHtml(html, p) {
  if (!html.includes('<div id="app"></div>')) throw new Error(`prerender: no <div id="app"></div> in ${p.slug}`);
  const page = { ...renderProject(p), image: `https://syberlabs.io/og/${p.slug}.png?v=20261218b` };
  return META.reduce((out, [attr, key]) => out.replace(new RegExp(`<meta ${attr} content="[^"]*">`), () => `<meta ${attr} content="${esc(page[key])}">`), html)
    .replace(/<title>[^<]*<\/title>/, () => `<title>${esc(page.title)}</title>`)
    .replace('<html lang="en">', `<html lang="en" style="--accent:${p.accent};--sy-accent:${p.accent}">`)
    .replace('<div id="app"></div>', () => `<div id="app">${page.body}</div>`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const how = 'dist/syber/how/index.html';
  await writeFile(how, walkthroughHtml(await readFile(how, 'utf8')));
  for (const p of projects) {
    const file = `dist/projects/${p.slug}/index.html`;
    await writeFile(file, productHtml(await readFile(file, 'utf8'), p));
  }
  await writeFile('dist/research/index.html', programsHtml(await readFile('dist/research/index.html', 'utf8')));
  console.log(`prerender: ${projects.length} product pages and /research/`);
}
