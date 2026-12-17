// @ts-check
// The build makes /index.html, /sybercore/ and /syber/ (the homepage and the two product pages, whose markup
// src/home/page.js and src/products/ write in at build time and in `pnpm dev`), /syberlabs.css (fonts/site.css then src/styles/, in the order below) and /syberlabs.js
// (src/site/boot.js). The last two are emitted unhashed because hand-written pages link them by name;
// scripts/stamp.mjs adds content hashes to those links in dist/.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, normalizePath, transformWithEsbuild } from 'vite';

/** @param {string} path */
const file = path => fileURLToPath(new URL(path, import.meta.url));
const SHARED_CSS = ['./fonts/site.css', './src/styles/tokens.css', './src/styles/base.css', './src/styles/type.css', './src/styles/chrome.css', './src/styles/components.css'];
const sharedCss = () => SHARED_CSS.map(path => readFileSync(file(path), 'utf8')).join('\n');
// Each generated page: its shell, the marker its body replaces, and the module and export that write the body.
const PAGES = [
  { shell: './index.html', marker: '<!-- home:body -->', module: '/src/home/page.js', render: 'renderHome' },
  { shell: './sybercore/index.html', marker: '<!-- page:body -->', module: '/src/products/sybercore.js', render: 'renderSyberCore' },
  { shell: './syber/index.html', marker: '<!-- page:body -->', module: '/src/products/syber.js', render: 'renderSyber' },
].map(page => ({ ...page, path: normalizePath(file(page.shell)) }));

/** @returns {import('vite').Plugin} */
function site() {
  /** @type {import('vite').ViteDevServer | undefined} */
  let server;
  /** @param {string} path */
  const load = path => (server ? server.ssrLoadModule(path) : import(new URL(`.${path}`, import.meta.url).href));
  /** @param {string} html @param {string} path */
  const devPage = async (html, path) => {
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
      s.middlewares.use('/syberlabs.css', (_req, res) => {
        res.setHeader('Content-Type', 'text/css; charset=utf-8');
        res.end(sharedCss());
      });
      s.middlewares.use('/syberlabs.js', (_req, res) => {
        res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
        res.end(`import '/src/site/boot.js';`);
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
        const page = PAGES.find(p => p.path === path);
        if (page) {
          if (!html.includes(page.marker)) throw new Error(`${page.shell} has no ${page.marker} marker`);
          const body = (await load(page.module))[page.render]();
          return html.replace(page.marker, () => body);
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
  plugins: [site()],
  build: {
    rollupOptions: {
      input: { main: file('./index.html'), sybercore: file('./sybercore/index.html'), syber: file('./syber/index.html'), syberlabs: file('./src/site/boot.js') },
      output: {
        entryFileNames: chunk => (chunk.name === 'syberlabs' ? 'syberlabs.js' : 'assets/[name]-[hash].js'),
      },
    },
  },
});
