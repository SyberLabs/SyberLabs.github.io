// @ts-check
// The homepage, as HTML. vite.config.js writes it into index.html at build time, so the page is complete without
// JavaScript and loads none of its own. CLAUDE.md ("December 2026 direction: SyberCore and Syber") has the rules:
// the two products, what the floor decides, how a Syber job runs, what is not true yet and the pilot.
import { esc, header, footer } from '../../projects/project-template.js';
import { CONTACT, EMAIL, PILOT, products } from '../../projects/site-data.js';
import { floorTable, jobSteps, limitsList, receipt } from '../products/parts.js';

const hero = () => `<section class="home-hero sy-wrap" aria-labelledby="home-title">
    <div class="home-hero__copy">
      <h1 id="home-title">AI agents write the change. Your tests and a person decide if it merges.</h1>
      <p class="home-lede"><a href="/sybercore/">SyberCore</a> computes which changes need a person, from the files they touch, and keeps a record any reader can check. <a href="/syber/">Syber</a> builds each coding job in a sandbox, runs your tests on that exact code and records who reviewed and who merged.</p>
      <p class="home-status">December 2026. Tested on SyberLabs repositories. No team outside SyberLabs uses Syber yet.</p>
      <p class="home-actions"><a class="sy-btn sy-btn--line" href="/factory/#first-run">Watch the first job</a><a class="home-more" href="#pilot">Run a pilot</a></p>
    </div>${receipt()}
  </section>`;

/** @param {import('../../projects/site-data.js').Product} p */
const productCard = p => `
      <li class="home-product">
        <p class="home-product__tag">${esc(p.tag)}</p>
        <h3><a href="${p.href}">${esc(p.name)}</a></h3>
        <p>${esc(p.line)}</p>
        <ul class="home-product__data">${p.data.map(d => `<li>${esc(d)}</li>`).join('')}</ul>${p.note ? `
        <p class="home-product__note">${esc(p.note)}</p>` : ''}
        <a class="home-more" href="${p.href}">${esc(p.name)} in detail</a>
      </li>`;

const sections = () => `
  <section id="products" class="home-part sy-wrap" aria-labelledby="products-title">
    <h2 id="products-title">Two products</h2>
    <ul class="home-products">${products.map(productCard).join('')}
    </ul>
  </section>

  <section id="floor" class="home-part sy-wrap" aria-labelledby="floor-title">
    <h2 id="floor-title">What the floor decides</h2>
    <p>The class of a change comes from the paths it touches: <code>auto</code>, <code>tiebreak</code>, <code>direction</code> or <code>keys</code>. The highest class any path reaches is the class of the change, and the model that wrote it cannot lower it.</p>${floorTable()}
  </section>

  <section id="how" class="home-part sy-wrap" aria-labelledby="how-title">
    <h2 id="how-title">How a Syber job runs</h2>${jobSteps()}
    <p><a href="/factory/">Watch the first job from request to merge</a></p>
  </section>

  <section id="limits" class="home-part sy-wrap" aria-labelledby="limits-title">
    <h2 id="limits-title">Not yet</h2>${limitsList()}
  </section>

  <section id="pilot" class="home-pilot" aria-labelledby="pilot-title">
    <div class="home-pilot__copy sy-wrap">
      <h2 id="pilot-title" class="sy-h2--close">Run a pilot</h2>
      <p class="home-pilot__lede">One repository with tests and ten jobs you choose. Before the jobs, Syber’s bench can turn merged pull requests from your private repository into tasks checked by their own tests. Your engineers review and merge every change. At the end you get each job’s record and four numbers: the share merged with no code edit, model cost per merged change, time to merge and review minutes per change.</p>
      <p class="home-actions"><a class="sy-btn sy-btn--solid" href="${PILOT}">Book a pilot</a><a class="home-more" href="${CONTACT}">${EMAIL}</a></p>
    </div>
  </section>`;

export const renderHome = () => `${header('', '/')}
<main id="main" class="home">
${hero()}
${sections()}
</main>
${footer('/')}`;
