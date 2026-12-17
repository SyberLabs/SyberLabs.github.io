// @ts-check
// The homepage, as HTML. vite.config.js writes it into index.html, so the page is complete without JavaScript;
// src/home/hero.js wires the tabs, spotlights, copy buttons and the path-floor playground (MasterMind RFC-0009).
// DOM contract with hero.js: [data-tabs] > [role=tab][data-tab] + [role=tabpanel][data-panel]; [data-copy="#id"];
// #floor[data-floor-playground] with [data-floor-preset|form|input|reset|files|verdict|gate|json].
import { esc, header, footer } from '../../projects/project-template.js';
import { EMAIL, CONTACT, projects } from '../../projects/site-data.js';
import { sizeSection, artSection } from './data.js';

const PILOT = '/consult/?topic=pilot';
const syberwork = projects.find(p => p.slug === 'syberwork');
if (!syberwork) throw new Error('homepage: no SyberWork in projects/site-data.js');

/** @typedef {[id: string, label: string, body: string]} Tab */
/** @param {string} group @param {string} label @param {Tab[]} items */
const tabList = (group, label, items) => `
      <div class="tab-list" role="tablist" aria-label="${esc(label)}">${items.map(([id, name], i) => `
        <button type="button" role="tab" id="${group}-tab-${id}" data-tab="${id}" aria-controls="${group}-panel-${id}" aria-selected="${i === 0}"${i ? ' tabindex="-1"' : ''}>${name}</button>`).join('')}
      </div>`;
/** @param {string} group @param {Tab[]} items */
const tabPanels = (group, items) => items.map(([id, , body], i) => `
      <div class="tab-panel" role="tabpanel" id="${group}-panel-${id}" data-panel="${id}" aria-labelledby="${group}-tab-${id}" tabindex="0"${i ? ' hidden' : ''}>${body}
      </div>`).join('');
/** @param {[string, string][]} rows */
const facts = rows => `
        <dl class="facts">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
/** @param {string} id @param {unknown} data @param {string} label */
const jsonBlock = (id, data, label) => `
        <pre id="${id}" class="json-out"><code>${esc(JSON.stringify(data, null, 2))}</code></pre>
        <button type="button" class="copy-btn" data-copy="#${id}">${label}</button>`;

// One real job (RFC-0009 §6): the receipt the hero card shows, and the JSON it prints.
const RECEIPT = {
  work_order: 'WO-20261215-d91c6b4bab',
  repo: 'SyberLabs/factory-demo', pull_request: 1, commit: 'a81e410',
  builder: 'Claude Code headless (no shell, key proxy)',
  build_thread: 'd3c747a6', candidate: { id: 'c1', hash: 'bb68167d35' },
  floor: { computed: 'auto', gates_affected: [] },
  files: [{ path: 'calc.py', added: 7, removed: 0, class: 'auto' }, { path: 'tests/test_calc.py', added: 11, removed: 1, class: 'auto' }],
  checks: { tests: 'all_checks_passed', scope: '2 files matched', secret_scan: 'clean', self_merge: 'switched off' },
  reviewed_by: 'Mateo Robles', merged_by: 'Mateo Robles', merged_by_human: true,
};
/** @type {Tab[]} */
const RECEIPT_TABS = [
  ['receipt', 'Receipt', facts([
    ['Repo', '<code>SyberLabs/factory-demo</code> #1, commit <code>a81e410</code>'],
    ['Builder', 'Claude Code headless (no shell, key proxy)'],
    ['Computed floor', '<span class="floor-badge" data-class="auto">auto</span>'],
    ['Reviewed &amp; merged by', 'Mateo Robles'],
    ['Build thread', '<code>d3c747a6</code>'],
    ['Candidate', '<code>c1 (bb68167d35)</code>'],
  ])],
  ['diff', 'Diff &amp; Floor', `
        <ul class="floor-files">
          <li data-class="auto"><code>calc.py</code><span class="floor-delta">+7 / -0</span><span class="floor-badge" data-class="auto">auto</span></li>
          <li data-class="auto"><code>tests/test_calc.py</code><span class="floor-delta">+11 / -1</span><span class="floor-badge" data-class="auto">auto</span></li>
        </ul>
        <p class="receipt-card__note">Gates affected: none</p>`],
  ['checks', 'Checks', facts([
    ['Tests', '<code>all_checks_passed</code> on the exact tree'],
    ['Scope check', '2 files matched'],
    ['Secret scan', 'clean'],
    ['Self-merge', 'switched off (human merged)'],
  ])],
  ['json', 'JSON', jsonBlock('receipt-json', RECEIPT, 'Copy JSON')],
];

const hero = () => `<section id="top" class="home-hero" aria-labelledby="home-title">
    <picture class="home-hero__art"><source media="(max-width: 600px)" srcset="/hero/gyre-mobile.jpg"><img src="/hero/gyre.jpg" width="1280" height="720" alt="" fetchpriority="high"></picture>
    <div class="sy-wrap hero-grid">
      <div class="hero-copy">
        <p class="sy-eyebrow">AI code admission and verification</p>
        <h1 id="home-title">AI agents write the change. Your tests and a person <em class="sy-spectrum">decide if it merges.</em></h1>
        <p class="hero-lede">SyberCore computes which changes need a person, from the files they touch. Syber benchmarks agents on your pull requests, builds each job in a sandbox, runs your tests on that exact code, and records who reviewed and who merged.</p>
        <p class="hero-actions"><a class="sy-btn sy-btn--solid" href="${PILOT}">Book a pilot</a><a class="sy-btn sy-btn--line" href="#floor">Try the path floor</a><a class="home-more" href="/sybercore/">Explore SyberCore</a></p>
      </div>
      <article class="receipt-card" data-spotlight data-tabs aria-labelledby="receipt-title">
        <header class="receipt-card__head">
          <h2 id="receipt-title" class="receipt-card__title">Verified job receipt</h2>
          <span class="status-pill" data-class="auto">Merged by human</span>
          <code class="receipt-card__id">WO-20261215-d91c6b4bab</code>
        </header>${tabList('receipt', 'Job receipt views', RECEIPT_TABS)}${tabPanels('receipt', RECEIPT_TABS)}
        <p class="receipt-card__foot">One job, December 14, 2026, on a SyberLabs test repository.</p>
      </article>
    </div>
  </section>`;

/** @type {Tab[]} */
const CORE_TABS = [
  ['floor', 'core.floor.v1', '<p>Computes the admission class from the paths a change touches. The agent never declares its own class, and the highest-risk path sets the floor for the whole change.</p>'],
  ['canonical', 'core.canonical.v1', '<p>One canonical byte form for every record, so the same receipt hashes the same on any machine and a changed field cannot hide.</p>'],
  ['event', 'core.event.v1', '<p>The event record for each step of a job: who acted, on which tree, with what result. Events chain, so a missing or reordered step shows.</p>'],
  ['measure', 'size-v1 &amp; measure', '<p>Measures a change the same way every time: files touched, lines added and removed. Benchmarks compare agents on that one yardstick.</p>'],
];
/** @type {Tab[]} */
const SYBER_TABS = [
  ['proof', 'Proof', '<p>A scoped two-week pilot. Syber benchmarks agents on your own pull requests, inside your environment, with your tests and your keys.</p>'],
  ['watch', 'Watch', '<p>Every agent job against your repositories is recorded: what was asked, who built it, which tests ran on which tree, who reviewed and who merged.</p>'],
  ['line', 'Line', '<p>Agent jobs run as a line under the computed floor. Each builds in a sandbox, is tested on the exact code, and waits for a person to merge.</p>'],
  ['sovereign', 'Sovereign', '<p>The whole control plane runs in your cloud. Your code, keys and records stay in your account.</p>'],
];
/** @param {string} id @param {string} name @param {{ tags: string[], specs?: string[], tabs: Tab[], more: [href: string, label: string] }} p */
const productCard = (id, name, p) => `
      <article class="product-card" data-spotlight data-tabs aria-labelledby="${id}-title">
        <h3 id="${id}-title">${name}</h3>
        <p class="product-card__tags">${p.tags.map(t => `<span>${t}</span>`).join('')}</p>${p.specs ? `
        <p class="product-card__specs">${p.specs.map(s => `<code>${s}</code>`).join('')}</p>` : ''}${tabList(id, `${name} parts`, p.tabs)}${tabPanels(id, p.tabs)}
        <a class="home-more" href="${p.more[0]}">${p.more[1]}</a>
      </article>`;
const products = () => `  <section id="products" class="home-part sy-wrap" aria-labelledby="products-title">
    <h2 id="products-title">One company, two products</h2>
    <p class="home-lede">SyberCore decides and records offline with zero credentials. Syber operates, measures, and isolates agents in your cloud.</p>
    <div class="products-grid">${productCard('sybercore', 'SyberCore', { tags: ['Apache 2.0', 'Open verification kernel'], specs: ['canonical 512', 'floor 5,100', 'event 47'], tabs: CORE_TABS, more: ['/sybercore/', 'Read SyberCore architecture'] })}${productCard('syber', 'Syber', { tags: ['FSL-1.1', 'BYOC commercial control plane'], tabs: SYBER_TABS, more: ['/syber/', 'Explore Syber platform'] })}
    </div>
  </section>`;

// The playground's default example, pre-rendered so the floor reads without JavaScript. hero.js recomputes it live.
// Classes, lowest to highest: auto, direction, keys.
const GATES = {
  auto: 'Tests on exact SHA + independent review (human merge on by default)',
  direction: 'Human direction required before build and before merge',
  keys: 'Blocked: key or secret material cannot enter an agent branch',
};
/** @type {[path: string, cls: 'auto' | 'direction' | 'keys', why: string][]} */
const MIXED = [
  ['calc.py', 'auto', 'standard-source'],
  ['.github/workflows/ci.yml', 'direction', 'protected-boundary'],
  ['KEY.PEM', 'keys', 'secret-or-key-path'],
];
const FLOOR_JSON = {
  schema: 'core.floor.v1', class: 'keys', gate: GATES.keys,
  files: MIXED.map(([path, cls, rule]) => ({ path, class: cls, rule })),
};
const PRESETS = [['source', 'Source only'], ['ci', 'CI workflow'], ['key', 'Private key'], ['auth', 'Auth &amp; migrations'], ['mixed', 'Mixed PR']];
const floor = () => `  <section id="floor" class="home-part sy-wrap" aria-labelledby="floor-title" data-floor-playground>
    <h2 id="floor-title">What the floor decides</h2>
    <p class="home-lede">Admission class is computed from the files a pull request touches, never declared by the agent. Click a preset or add any file path to test core.floor.v1 live.</p>
    <div class="floor-shell" data-spotlight>
      <div class="floor-input">
        <div class="floor-presets" role="group" aria-label="Example pull requests">${PRESETS.map(([k, label]) => `
          <button type="button" class="floor-preset" data-floor-preset="${k}" aria-pressed="${k === 'mixed'}">${label}</button>`).join('')}
        </div>
        <form class="floor-form" data-floor-form>
          <label for="floor-input" class="sy-visually-hidden">File path</label>
          <input id="floor-input" type="text" name="path" autocomplete="off" spellcheck="false" placeholder="e.g. .github/workflows/deploy.yml or secrets.pem" data-floor-input>
          <button type="submit" class="sy-btn sy-btn--line">Add path</button>
          <button type="button" class="floor-reset" data-floor-reset>Reset</button>
        </form>
        <ul class="floor-files" data-floor-files aria-live="polite">${MIXED.map(([path, cls, why]) => `
          <li><code>${esc(path)}</code><span data-class="${cls}">${cls}</span><small>${why}</small></li>`).join('')}
        </ul>
      </div>
      <div class="floor-output">
        <dl class="floor-verdict" aria-live="polite">
          <div><dt>Computed floor</dt><dd><span data-floor-verdict data-class="keys">keys</span></dd></div>
          <div><dt>Required gate</dt><dd><span data-floor-gate>${GATES.keys}</span></dd></div>
        </dl>
        <div class="floor-json">${jsonBlock('floor-json', FLOOR_JSON, 'Copy JSON').replace('class="json-out"', 'class="json-out" data-floor-json')}
        </div>
      </div>
    </div>
  </section>`;

/** @type {[n: string, name: string, actor: string, boundary: string, artifact: string, fail: string][]} */
const STEPS = [
  ['01', 'Request', 'A person on your team', 'Your repository and tracker', 'A work order with its file scope', 'No work order, nothing runs.'],
  ['02', 'Plan check', 'SyberCore, offline', 'Zero credentials, no network', 'The computed floor for the planned paths', 'The plan is refused before any build.'],
  ['03', 'Build', 'The agent, headless', 'Linux sandbox, no shell, keys behind a proxy', 'A candidate commit and its build thread', 'The candidate is discarded. Your branches are untouched.'],
  ['04', 'Test', 'Your own tests', 'The exact tree of the candidate', 'Test results, scope check and secret scan', 'The candidate is rejected and the reason recorded.'],
  ['05', 'Review', 'A person', 'Your code review', 'The reviewer, named in the receipt', 'Changes are requested or the job is closed.'],
  ['06', 'Merge', 'A person (self-merge is switched off)', 'Your branch protection', 'The merge event in the receipt (core.event.v1)', 'Nothing merges.'],
];
/** @type {Tab[]} */
const STEP_TABS = STEPS.map(([n, name, actor, boundary, artifact, fail], i) => [`step-${i + 1}`, `<span class="step-n">${n}</span> ${name}`, `
        <h3>${n} ${name}</h3>${facts([['Actor', actor], ['Trust boundary', boundary], ['Artifact', artifact], ['On failure', fail]])}`]);
const how = () => `  <section id="how" class="home-part sy-wrap" aria-labelledby="how-title">
    <h2 id="how-title">How a Syber job runs</h2>
    <p class="home-lede">Every Syber change is merged by a person. Self-merge for the auto class is built and switched off.</p>
    <div class="pipeline" data-tabs data-pipeline>${tabList('step', 'Job steps', STEP_TABS).replace('class="tab-list"', 'class="tab-list pipeline-steps"')}
      <div class="pipeline-detail" data-spotlight>${tabPanels('step', STEP_TABS)}
      </div>
    </div>
    <p><a href="/factory/">Watch a recorded run on /factory/</a></p>
  </section>`;

// SyberWork's recorded run, parsed from the output its product page prints, so the two cannot disagree.
/** @typedef {{ candidate: string, verdict: string, accept: string, claimed?: { tests: string, confidence: number } }} Candidate */
/** @type {Record<string, string>} */
const CHECK_WORDS = { 'candidate_check_failed:tests': 'Tests failed', all_checks_passed: 'All checks passed' };
/** @param {Candidate} c */
function runFlow(c) {
  const checked = CHECK_WORDS[c.verdict];
  if (!checked) throw new Error(`homepage: unknown verdict ${c.verdict} in the recorded run`);
  const accepted = c.accept === 'succeeded';
  const claimed = c.claimed ? `Tests ${esc(c.claimed.tests)}, confidence ${esc(c.claimed.confidence)}` : 'No claim in the record';
  return `
        <li class="run-flow ${accepted ? 'is-accepted' : 'is-rejected'}">
          <span class="run-flow__id">${esc(c.candidate)}</span>
          <span class="run-flow__step"><small>Reported tests</small>${claimed}</span>
          <span class="run-flow__step is-check"><small>Independent check</small>${checked}</span>
          <span class="run-flow__step is-outcome"><small>${accepted ? 'Accepted' : 'Rejected'}</small>${accepted ? 'One branch updated' : 'Nothing changed'}</span>
        </li>`;
}
/** @param {import('../../projects/site-data.js').Project} p */
function recordedRun(p) {
  if (!p.run) throw new Error(`homepage: ${p.slug} has no recorded run`);
  const { model, patch } = JSON.parse(p.run.output.slice(0, p.run.output.lastIndexOf('}') + 1));
  return `
      <figure class="home-run">
        <figcaption>
          <h3>${esc(p.run.title)}</h3>
          <p>${esc(p.run.note)} <a href="/projects/${p.slug}/#run-title">Full output</a></p>
        </figcaption>
        <ol class="run-flows" aria-label="The two proposed changes in the run">${runFlow(model)}${runFlow(patch)}
        </ol>
      </figure>`;
}

// Attest's five marks and the outdated text it found at Kane CLI Hack Day (24 October 2026), from projects/site-data.js.
const MARKS = [['proven', 'Proven'], ['stale', 'Stale'], ['broken', 'Broken'], ['unverifiable', 'Unverifiable'], ['skipped', 'Skipped']];
const FOUND = [
  ['Vite’s starter page', 'Vite + React', 'Get started'],
  ['GitHub', 'Security & analysis', 'Advanced Security'],
];
const attestFigure = () => `
      <figure class="home-attest">
        <figcaption>
          <h3>Labels Attest flagged</h3>
          <p>Two labels changed after the docs were written. <a href="/projects/attest/">Attest</a></p>
        </figcaption>
        <ul class="attest-found">${FOUND.map(([where, said, now]) => `
          <li><span class="attest-found__where">${esc(where)}</span><span class="attest-found__diff"><del><span>The docs said</span>${esc(said)}</del><ins><span>The product shows</span>${esc(now)}</ins></span></li>`).join('')}
        </ul>
        <p class="attest-marks"><span>Verdicts</span>${MARKS.map(([k, name]) => `<span class="attest-mark is-${k}">${name}</span>`).join('')}</p>
      </figure>`;

const EVIDENCE_LINKS = [
  ['/research/driftbench/', 'DriftBench', 'How agents drift from the task they were given'],
  ['/research/', 'Research', 'Every study, with its data'],
  ['/projects/syberwork/', 'SyberWork', 'The recorded run in full'],
  ['/projects/attest/', 'Attest', 'Documentation checked against the product'],
];
const evidence = () => `  <section id="evidence" class="home-part sy-wrap" aria-labelledby="evidence-title">
    <h2 id="evidence-title">Evidence you can inspect</h2>
    <div class="home-proof">${recordedRun(/** @type {NonNullable<typeof syberwork>} */ (syberwork))}${attestFigure()}
    </div>
    <ul class="evidence-links">${EVIDENCE_LINKS.map(([href, name, note]) => `
      <li><a href="${href}"><b>${name}</b><span>${note}</span></a></li>`).join('')}
    </ul>
  </section>`;

// RFC-0009 §7.1: what is not true yet. Each line stays until the underlying fact changes.
const LIMITS = [
  ['SyberLabs repositories only', 'Syber has run jobs on SyberLabs repositories only. Your repositories come with the first pilot.'],
  ['Anthropic-only metering', 'Usage metering covers Anthropic models today. Other providers are not metered yet.'],
  ['Linux sandbox only', 'Builds run in a Linux sandbox. macOS and Windows builds are not supported yet.'],
  ['Python floor via Node', 'The Python package computes the floor by calling the Node implementation. A native Python floor is not built yet.'],
  ['Inference economics unmeasured', 'Inference cost per job is modeled, not measured. It stays unmeasured until a pilot runs.'],
];
const limits = () => `  <section id="limits" class="home-part sy-wrap" aria-labelledby="limits-title">
    <h2 id="limits-title">Not yet</h2>
    <p class="home-lede">Every line below stays on this page until the underlying fact changes.</p>
    <ul class="limits-grid">${LIMITS.map(([title, body]) => `
      <li><b>${title}</b><span>${body}</span></li>`).join('')}
    </ul>
  </section>`;

const pilot = () => `  <section id="pilot" class="home-contact" aria-labelledby="contact-title">
    <div class="home-contact__copy sy-wrap">
      <h2 id="contact-title" class="sy-h2--close">Benchmark agents on your own pull requests.</h2>
      <p class="home-contact__lede">Run a scoped two-week Syber Proof pilot inside your environment with your own tests and keys.</p>
      <p class="home-actions"><a class="sy-btn sy-btn--solid" href="${PILOT}">Book a pilot</a><a class="home-more" href="${CONTACT}">${EMAIL}</a></p>
    </div>
  </section>`;

export const renderHome = () => `${header('', '/')}
<main id="main" class="home">
${hero()}
${products()}
${floor()}
${sizeSection()}
${how()}
${artSection()}
${evidence()}
${limits()}
${pilot()}
</main>
${footer('/')}`;
