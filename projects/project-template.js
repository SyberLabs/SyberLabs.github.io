// @ts-check
// The product page template and the header and footer every page shares. Pure module: used at build time by
// scripts/prerender.mjs, src/home/page.js and scripts/site-chrome.mjs, and by the staff pages (server/views/).
import { projects, nav, footerLinks, siteMap, workWithUs, BOOK, FOUNDER } from './site-data.js';
export { projects };

/** @typedef {import('./site-data.js').Project} Project */
/** @typedef {import('./site-data.js').Link} Link */

const ICONS = {
  arrow: '<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>',
  external: '<path d="M7 17L17 7"/><path d="M8 7h9v9"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h10"/>',
};
/** @param {keyof ICONS} name @param {number} size @param {string} [cls] */
export const icon = (name, size, cls = '') =>
  `<svg class="sy-icon ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
/** @type {Record<string, string>} */
const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
/** @param {unknown} value */
export const esc = value => String(value).replace(/[&<>"]/g, c => ENTITIES[c] ?? c);
// A word joiner after an inner hyphen keeps "AI-written" on one line without a no-wrap span (which stops Chrome
// balancing the title).
/** @param {string} html */
const keepHyphens = html => html.replace(/(?<=[^\s<>])-(?=[^\s<>])/g, '-&#8288;');
/** @param {Project['status']} status */
const badge = status => `<span class="sy-badge sy-badge--${status.kind}">${esc(status.label)}</span>`;
/** @param {Link} item */
const externalMark = item => (item.external ? ' ' + icon('external', 14) : '');
/** @param {Link} item @param {string} here */
const current = (item, here) => (item.href === here ? ' aria-current="page"' : '');

// The Menu: a <details> holding the site map. It opens without JS; src/site/nav.js adds keyboard and focus handling.
/** @param {string} here */
const menu = here => `<details class="sy-menu"><summary aria-label="Menu" aria-controls="sy-atlas">${icon('menu', 18)}<span>Menu</span></summary><div class="sy-atlas" id="sy-atlas" role="dialog" aria-label="Site map">
  <span class="sy-atlas__backdrop" aria-hidden="true"></span>
  <div class="sy-atlas__panel">
    <div class="sy-atlas__head"><p class="sy-eyebrow">SyberLabs / Site map</p><button class="sy-atlas__close" type="button" aria-label="Close menu">${icon('close', 20)}</button></div>
    <nav class="sy-atlas__groups" aria-label="Explore">${siteMap.map(group => `<section class="sy-atlas__group" aria-labelledby="atlas-${group.title.toLowerCase()}"><h2 id="atlas-${group.title.toLowerCase()}" class="sy-atlas__title">${esc(group.title)}</h2><ul>${group.items.map(item => `<li><a href="${item.href}"${current(item, here)}${item.external ? ' rel="noopener"' : ''}><span class="sy-atlas__dot" aria-hidden="true"></span><span class="sy-atlas__label">${esc(item.label)}${externalMark(item)}</span><span class="sy-atlas__note">${esc(item.note)}</span></a></li>`).join('')}</ul></section>`).join('')}</nav>
  </div>
</div></details>`;

// `section` is the nav id marked in the header row; `here` is the page's own path, marked in the Menu.
/** @param {string} section @param {string} here */
export const header = (section, here) => `<a class="sy-skip" href="#main">Skip to content</a>
<header class="sy-header sy-header--sticky"><div class="sy-header__in">
  <a class="sy-lockup" href="/" aria-label="SyberLabs home"><img src="/syber-logo-96.png" alt="" width="22" height="24">SYBERLABS</a>
  <nav class="sy-nav" aria-label="Primary"><ul>${nav.map(item => `<li><a href="${item.href}"${item.id === section ? ' aria-current="page"' : ''}>${item.label}</a></li>`).join('')}<li class="sy-nav__cta-item"><a class="sy-nav__cta" href="${workWithUs.href}">${workWithUs.label}</a></li></ul></nav>
  ${menu(here)}
</div></header>
<script type="module" src="/syberlabs.js"></script>`;

// The founder's own page leaves out the line that names him (CLAUDE.md, "The founder").
/** @param {string} [here] */
export const footer = (here = '') => `<footer class="sy-footer">
<div class="sy-footer__in">${here === FOUNDER.href ? '' : `
  <p class="sy-footer__founder">Founded by <a href="${FOUNDER.href}">${FOUNDER.name}</a>.${here === BOOK ? '' : ` <a href="${BOOK}">Book time on his calendar</a>.`}</p>`}
  <div class="sy-footer__bar">
    <a class="sy-lockup" href="/"><img src="/syber-logo-96.png" alt="" width="18" height="20">SyberLabs</a>
    <nav aria-label="Footer">${footerLinks.map(link => `<a href="${link.href}"${current(link, here)}>${link.label}${externalMark(link)}</a>`).join('')}</nav>
    <span class="sy-footer__copy">© 2026 SyberLabs</span>
  </div>
</div></footer>`;

/** @param {Project} p */
function actions(p) {
  const primary = `<a class="sy-btn sy-btn--solid" href="${p.primary.href}">${esc(p.primary.label)}${icon(p.primary.external ? 'external' : 'arrow', 18, 'sy-icon--trail')}</a>`;
  const secondary = `<a class="sy-btn sy-btn--line" href="${p.secondary.href}">${esc(p.secondary.label)}</a>`;
  const ghost = p.ghost ? `<a class="sy-btn sy-btn--ghost" href="${p.ghost.href}">${icon('arrow', 18)}${esc(p.ghost.label)}</a>` : '';
  return `<div class="sy-actions pj-actions">${primary}${secondary}${ghost}</div>`;
}

/** @param {Project} p */
const useSection = p => (p.use ? `
<section class="pj-section sy-container" aria-labelledby="use-title">
  <div class="pj-split">
    <h2 id="use-title" class="sy-eyebrow">Use</h2>
    <div class="pj-split__main"><p class="sy-title">${esc(p.use.title)}</p></div>
  </div>
  <ol class="pj-how pj-how--steps pj-how--${p.use.steps.length}">
    ${p.use.steps.map(([label, title, text]) => `<li class="pj-how__item"><span class="sy-label">${esc(label)}</span><h3 class="sy-subheading">${esc(title)}</h3><p>${esc(text)}</p></li>`).join('')}
  </ol>
</section>` : '');

const STATES = { deployed: 'Deployed', measured: 'Measured', tested: 'Tested', implemented: 'Implemented', 'not yet': 'Not yet' };
/** @param {Project} p */
const evidenceSection = p => `
<section class="pj-section sy-container" aria-labelledby="evidence-title">
  <div class="pj-split pj-split--facts">
    <h2 id="evidence-title" class="sy-eyebrow pj-facts__label">Evidence</h2>
    <div class="pj-split__main">
      <ul class="pj-evidence">${p.evidence.map(([state, text]) => `<li class="pj-evidence__row is-${state.replace(/\s+/g, '-')}"><span class="pj-evidence__state sy-label"><i aria-hidden="true"></i>${esc(STATES[state])}</span><p>${esc(text)}</p></li>`).join('')}</ul>
      <p class="sy-small pj-evidence__ref">Reflects ${esc(p.reflects)}.</p>
    </div>
  </div>
</section>`;

/** @param {Project} p */
const runSection = p => (p.run ? `
<section class="pj-section pj-run sy-container" aria-labelledby="run-title">
  <div class="pj-split">
    <h2 id="run-title" class="sy-eyebrow">${p.deprecated ? 'Earlier result' : 'Recorded run'}</h2>
    <div class="pj-split__main"><p class="sy-title">${esc(p.run.title)}</p><p class="sy-small pj-split__note">${esc(p.run.note)}</p></div>
  </div>
  <figure class="pj-run__figure">
    <div class="pj-run__box"><p class="pj-run__cmd sy-label">${esc(p.run.command)}</p><pre class="pj-run__out"><code>${esc(p.run.output)}</code></pre></div>
    <figcaption class="sy-small pj-run__caption">${esc(p.run.caption)}</figcaption>
  </figure>
</section>` : '');

// A deprecated product's notice (CLAUDE.md, "SyberWork's deprecation notice"): what replaces each part, as fact rows.
/** @param {Project} p */
const deprecatedSection = p => (p.deprecated ? `
<section id="replaced" class="pj-section sy-container" aria-labelledby="replaced-title">
  <div class="pj-split pj-split--facts">
    <h2 id="replaced-title" class="sy-eyebrow pj-facts__label">${esc(p.deprecated.title)}</h2>
    <div class="pj-split__main">
      <dl class="pj-facts">${p.deprecated.map.map(([was, now]) => `<div><dt>${esc(was)}</dt><dd>${esc(now)}</dd></div>`).join('')}</dl>
      <p class="sy-small pj-evidence__ref">${esc(p.deprecated.note)}</p>
    </div>
  </div>
</section>` : '');

/** @param {string | Link} v */
const factValue = v => (typeof v === 'string' ? esc(v)
  : `<a class="sy-link pj-facts__link" href="${v.href}">${esc(v.label)}${/^https?:/.test(v.href) ? icon('external', 16) : ''}</a>`);
/** @param {Project} p */
const facts = p => `
<section class="pj-section sy-container" aria-labelledby="facts-title">
  <div class="pj-split pj-split--facts">
    <h2 id="facts-title" class="sy-eyebrow pj-facts__label">Facts</h2>
    <dl class="pj-facts pj-split__main">${p.facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${k === 'Technology' ? `<span class="pj-facts__tech">${factValue(v)}</span>` : factValue(v)}</dd></div>`).join('')}</dl>
  </div>
</section>`;

/** @param {Project} item */
export const projectRow = item => `<li><a class="sy-project-row" href="/projects/${item.slug}/" style="--sy-accent:${item.accent}">
    <span class="sy-project-row__name"><span class="sy-project-row__title">${esc(item.name)}</span><span class="sy-project-row__cat">${esc(item.category)}</span></span>
    <span class="sy-project-row__body"><span class="sy-project-row__headline">${esc(item.headline)}</span></span>
    <svg class="sy-project-row__arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS.arrow}</svg>
  </a></li>`;

/** @param {(typeof import('./site-data.js').studio)[number]} w */
export const studioCard = w => `<li class="sy-studio-card"><a href="${w.href}">
      <img src="${w.image}" alt="" loading="lazy" decoding="async" width="960" height="600">
      <h3 class="sy-studio-card__name">${esc(w.name)}</h3>
      <span class="sy-studio-card__note">${esc(w.note)}</span>
    </a></li>`;

/** @param {Project} p */
export const renderProject = p => ({
  title: `${p.pageTitle} | SyberLabs`,
  description: p.intro,
  body: `${header('products', `/projects/${p.slug}/`)}
<main id="main" class="pj-page">
  <section class="pj-hero sy-container" aria-labelledby="project-title">
    <div class="pj-hero__copy">
      <nav class="sy-crumbs" aria-label="Breadcrumb"><ol><li><a href="/">SyberLabs</a></li><li><a href="/#products">Products</a></li><li><span aria-current="page">${esc(p.name)}</span></li></ol></nav>
      <p class="pj-eyebrow sy-eyebrow">${esc(p.category)}</p>
      <div class="pj-identity"><span class="pj-name">${esc(p.name)}</span>${badge(p.status)}</div>
      <h1 id="project-title" class="sy-display pj-title">${keepHyphens(esc(p.headline))}</h1>
      <p class="sy-body-lg pj-intro">${esc(p.intro)}</p>
      <div>${actions(p)}</div>
    </div>
  </section>
  ${deprecatedSection(p)}${runSection(p)}${useSection(p)}${evidenceSection(p)}${facts(p)}
</main>
${footer()}`,
});
