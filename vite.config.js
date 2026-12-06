import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, normalizePath, transformWithEsbuild } from 'vite';

// What this build makes:
//   /index.html     the homepage. Its markup is src/home/page.js, written into index.html here, at build time and in
//                   `pnpm dev`, so the page is complete without JavaScript. Its own styles are src/home/home.css.
//   /syberlabs.css  the stylesheet every page links: fonts/site.css, then src/styles/ in the order below.
//   /syberlabs.js   the script every page loads (src/site/boot.js): the Menu's keyboard and focus behaviour.
// The two are emitted unhashed, because hand-written pages link them by name; scripts/stamp.mjs then adds each
// file's content hash to those links in dist/, so a changed file is never served from a browser's cache.
const file = path => fileURLToPath(new URL(path, import.meta.url));
const SHARED_CSS = ['./fonts/site.css', './src/styles/tokens.css', './src/styles/base.css', './src/styles/type.css', './src/styles/chrome.css', './src/styles/components.css'];
const sharedCss = () => SHARED_CSS.map(path => readFileSync(file(path), 'utf8')).join('\n');

function shared() {
  return {
    name: 'syberlabs-shared',
    configureServer(server) {
      server.middlewares.use('/syberlabs.css', (_req, res) => {
        res.setHeader('Content-Type', 'text/css; charset=utf-8');
        res.end(sharedCss());
      });
      // In dev, /syberlabs.js is the source module itself (Vite transforms it on the fly).
      server.middlewares.use('/syberlabs.js', (_req, res) => {
        res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
        res.end(`import '/src/site/boot.js';`);
      });
    },
    async generateBundle() {
      const { code } = await transformWithEsbuild(sharedCss(), 'syberlabs.css', { loader: 'css', minify: true, legalComments: 'none' });
      this.emitFile({ type: 'asset', fileName: 'syberlabs.css', source: code });
    },
  };
}

// The page whose markup is written at build time: the file, the marker it carries, and the module and export that
// render what replaces the marker.
const RENDERED = [
  { html: file('./index.html'), marker: '<!-- home:body -->', module: '/src/home/page.js', render: 'renderHome' },
];

function homepage() {
  let server;
  return {
    name: 'syberlabs-home',
    configureServer(s) { server = s; },
    transformIndexHtml: {
      // post: Vite has already found the page's stylesheet, and leaves the markup added here alone.
      order: 'post',
      async handler(html, ctx) {
        // `pnpm dev` also serves the hand-written pages through here; only the homepage has a marker.
        const page = RENDERED.find(p => normalizePath(p.html) === normalizePath(ctx.filename));
        if (!page) return html;
        if (!html.includes(page.marker)) throw new Error(`${ctx.path} has no ${page.marker} marker`);
        const rendered = server ? await server.ssrLoadModule(page.module) : await import(new URL(`.${page.module}`, import.meta.url).href);
        return html.replace(page.marker, rendered[page.render]());
      },
    },
  };
}

export default defineConfig({
  base: '/',
  publicDir: false,
  plugins: [shared(), homepage()],
  build: {
    rollupOptions: {
      input: { main: file('./index.html'), syberlabs: file('./src/site/boot.js') },
      output: {
        entryFileNames: chunk => chunk.name === 'syberlabs' ? 'syberlabs.js' : 'assets/[name]-[hash].js',
      },
    },
  },
});
