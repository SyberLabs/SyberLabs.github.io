// @ts-check
// /sybercore/, written into sybercore/index.html at build time (vite.config.js). Every line comes from
// core/README.md in SyberLabs/Syber at the commit in REFLECTS (CLAUDE.md, "December 2026 direction").
import { esc, header, footer } from '../../projects/project-template.js';
import { PILOT, PRIVATE_NOTE, REFLECTS } from '../../projects/site-data.js';
import { floorTable, limitsList } from './parts.js';

const CONTRACTS = [
  ['core.canonical.v1', 'One value has one byte string, so one digest (RFC 8785).', 'JavaScript, Python', '512'],
  ['core.floor.v1', 'One floor decides the class of a change everywhere.', 'JavaScript; Python repositories call it through Node', '5,100'],
  ['core.event.v1', 'Any reader can check any writer’s record.', 'JavaScript, Python', '47'],
  ['core.models.v1', 'One answer to which model this is, who may call it, what it cost and who may review it.', 'JavaScript, Python', '167'],
];

const CLASSES = [
  ['auto', 'No protected surface touched.'],
  ['tiebreak', 'Agents or records disagree and the rules do not settle it. A person answers.'],
  ['direction', 'A repository’s own rules, its CI and its supply chain: what only a person intends.'],
  ['keys', 'Credentials, money, legal identity, licensing, a production deploy: what only a person holds.'],
];

const hero = () => `<section class="sy-product__hero sy-wrap" aria-labelledby="page-title">
    <nav class="sy-crumbs" aria-label="Breadcrumb"><ol><li><a href="/">SyberLabs</a></li><li><a href="/#products">Products</a></li><li><span aria-current="page">SyberCore</span></li></ol></nav>
    <p class="sy-product__tag"><span class="sy-badge sy-badge--wip">Source not yet public</span><span>Verification kernel</span></p>
    <h1 id="page-title">SyberCore computes which AI-written changes a person must approve.</h1>
    <p class="sy-product__lede">Four contracts with no dependencies: one canonical encoding, one path floor, one event record and one model registry. Each language’s kernel is held to the same shared test vectors, so every reader gets the same answer.</p>
    <p class="home-actions"><a class="sy-btn sy-btn--solid" href="${PILOT}">Book a pilot</a><a class="home-more" href="/syber/">How Syber uses it</a></p>
  </section>`;

const contracts = () => `
  <section id="contracts" class="home-part sy-wrap" aria-labelledby="contracts-title">
    <h2 id="contracts-title">Four contracts</h2>
    <div class="sy-table"><table>
      <thead><tr><th scope="col">Contract</th><th scope="col">What it fixes</th><th scope="col">Kernels</th><th scope="col">Test vectors</th></tr></thead>
      <tbody>${CONTRACTS.map(([name, what, kernels, n]) => `
        <tr><td><code>${name}</code></td><td>${esc(what)}</td><td>${esc(kernels)}</td><td class="sy-num">${n}</td></tr>`).join('')}
      </tbody>
    </table></div>
    <p>A consumer vendors SyberCore by pinned commit and a lock file. It imports nothing outside its own directory.</p>
  </section>`;

const floor = () => `
  <section id="floor" class="home-part sy-wrap" aria-labelledby="floor-title">
    <h2 id="floor-title">The floor</h2>
    <p><code>floor(policy, paths)</code> returns the class of a change, why, and who must approve it. The class is the highest that any rule matches.</p>
    <dl class="sy-classes">${CLASSES.map(([cls, what]) => `
      <div><dt><span class="sy-class is-${cls}">${cls}</span></dt><dd>${esc(what)}</dd></div>`).join('')}
    </dl>${floorTable()}
    <ul class="sy-limits">
      <li>A path matches as written and again with case and Unicode form folded, so <code>KEY.PEM</code> floors as high as <code>key.pem</code>.</li>
      <li>A missing policy floors every path at keys. A gate that cannot find its policy does not pass a change.</li>
      <li>A repository can raise any floor in its own policy. The defaults hold underneath it.</li>
    </ul>
  </section>`;

const record = () => `
  <section id="record" class="home-part sy-wrap" aria-labelledby="record-title">
    <h2 id="record-title">The record</h2>
    <p>Each <code>core.event.v1</code> event carries the hash of the event before it in its stream, and its own hash is the digest of its canonical bytes. Each event names who wrote it: a person, a model or the system. A model never writes a receipt.</p>
    <p><code>verify(events)</code> reports a broken hash, a gap in the sequence, a wrong link, a duplicate id or a receipt written by a model, by index. It never throws on a malformed record.</p>
  </section>`;

const tail = () => `
  <section id="from-syberwork" class="home-part sy-wrap" aria-labelledby="from-title">
    <h2 id="from-title">From SyberWork</h2>
    <p>SyberWork, SyberLabs’ first runtime, is deprecated. Its canonical JSON and hash chain continue in <code>core.canonical.v1</code> and <code>core.event.v1</code>, and its path classes in <code>core.floor.v1</code>. <a href="/projects/syberwork/">The deprecation notice</a> maps each part.</p>
  </section>

  <section id="limits" class="home-part sy-wrap" aria-labelledby="limits-title">
    <h2 id="limits-title">Not yet</h2>${limitsList(['SyberCore', 'Syber still', 'A registered'])}
    <dl class="sy-facts">
      <div><dt>Source</dt><dd>github.com/SyberLabs/Syber, <code>core/</code>. ${PRIVATE_NOTE}</dd></div>
      <div><dt>Checks</dt><dd><code>node --test core/test/*.test.mjs</code> and <code>python3 core/py/conformance.py</code></dd></div>
      <div><dt>Reflects</dt><dd>${esc(REFLECTS)}</dd></div>
    </dl>
  </section>`;

export const renderSyberCore = () => `${header('sybercore', '/sybercore/')}
<main id="main" class="sy-product">
${hero()}
${contracts()}
${floor()}
${record()}
${tail()}
</main>
${footer('/sybercore/')}`;
