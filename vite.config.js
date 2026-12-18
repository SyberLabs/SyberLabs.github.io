// @ts-check
// The build makes /index.html (the homepage, whose markup src/home/page.js writes in at build time and in
// `pnpm dev`), /syberlabs.css (fonts/site.css then src/styles/, in the order below) and /syberlabs.js
// (src/site/boot.js). The last two are emitted unhashed because hand-written pages link them by name;
// scripts/stamp.mjs adds content hashes to those links in dist/.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, normalizePath, transformWithEsbuild } from 'vite';

/** @param {string} path */
const file = path => fileURLToPath(new URL(path, import.meta.url));
const SHARED_CSS = ['./fonts/site.css', './src/styles/tokens.css', './src/styles/base.css', './src/styles/type.css', './src/styles/chrome.css', './src/styles/components.css'];
const sharedCss = () => SHARED_CSS.map(path => readFileSync(file(path), 'utf8')).join('\n');
const HOME = normalizePath(file('./index.html'));
const MARKER = '<!-- home:body -->';

/** @param {import('vite').ViteDevServer} s */
function productRedirects(s) {
  // Match Pages at the retired landing pages. Preserve unrelated paths such as the original MP4.
  const redirects = new Map();
  for (const line of readFileSync(file('./_redirects'), 'utf8').split('\n')) {
    const [from, to, code] = line.trim().split(/\s+/);
    if (from && to && code === '301' && /^\/(factory|projects\/attest)(\/|$)/.test(from)) redirects.set(from, to);
  }
  s.middlewares.use((req, res, next) => {
    const url = new URL(req.url || '/', 'http://localhost');
    const target = redirects.get(url.pathname);
    if (!target) return next();
    const dest = new URL(target, url);
    res.writeHead(302, { Location: dest.pathname + url.search + dest.hash });
    res.end();
  });
}

/** @returns {import('vite').Plugin} */
function site() {
  /** @type {import('vite').ViteDevServer | undefined} */
  let server;
  /** @param {string} path */
  const load = path => (server ? server.ssrLoadModule(path) : import(new URL(`.${path}`, import.meta.url).href));
  /** @param {string} html @param {string} path */
  const devPage = async (html, path) => {
    if (path.endsWith('/syber/how/index.html')) return (await load('/projects/receipts.js')).walkthroughHtml(html);
    if (path.endsWith('/research/index.html')) return (await load('/projects/programs.js')).programsHtml(html);
    const slug = /\/projects\/([\w-]+)\/index\.html$/.exec(path)?.[1];
    if (!slug) return html;
    const [{ projects }, { productHtml }] = await Promise.all([load('/projects/site-data.js'), load('/scripts/prerender.mjs')]);
    const p = projects.find((/** @type {{ slug: string }} */ item) => item.slug === slug);
    return p ? productHtml(html, p) : html;
  };
  return {
    name: 'syberlabs-site',
    configureServer(s) {
      server = s;
      productRedirects(s);
      s.middlewares.use('/syberlabs.css', (_req, res) => {
        res.setHeader('Content-Type', 'text/css; charset=utf-8');
        res.end(sharedCss());
      });
    },
    async generateBundle() {
      const { code } = await transformWithEsbuild(sharedCss(), 'syberlabs.css', { loader: 'css', minify: true, legalComments: 'none' });
      this.emitFile({ type: 'asset', fileName: 'syberlabs.css', source: code });
    },
    transformIndexHtml: {
      // post: Vite has already found the page's stylesheet and leaves the markup added here alone.
      order: 'post',
      async handler(html, ctx) {
        const path = normalizePath(ctx.filename);
        if (path === HOME) {
          if (!html.includes(MARKER)) throw new Error(`index.html has no ${MARKER} marker`);
          return html.replace(MARKER, (await load('/src/home/page.js')).renderHome());
        }
        // In `pnpm dev` only: the build writes product pages and /research/ with scripts/prerender.mjs.
        return server ? devPage(html, path) : html;
      },
    },
  };
}

export default defineConfig({
  base: '/',
  publicDir: false,
  resolve: { alias: { '/syberlabs.js': file('./src/site/boot.js') } },
  plugins: [site()],
  build: {
    modulePreload: { polyfill: false },
    rollupOptions: {
      input: { main: file('./index.html'), syberlabs: file('./src/site/boot.js') },
      output: {
        entryFileNames: chunk => (chunk.name === 'syberlabs' ? 'syberlabs.js' : 'assets/[name]-[hash].js'),
      },
    },
  },
});
