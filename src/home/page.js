// @ts-check
// The homepage, as HTML. vite.config.js writes it into index.html, so the page is complete without JavaScript;
// src/home/hero.js adds the pointer-reactive art, card spotlights, the path-floor playground and the size chart.
// DOM contract with hero.js: [data-parallax] (sets --px/--py); [data-spotlight] (sets --mx/--my);
// #floor[data-floor-playground] with [data-floor-preset|form|input|reset|files|verdict|gate].
import { esc, header, footer } from '../../projects/project-template.js';
import { BOOK, projects } from '../../projects/site-data.js';
import { sizeSection, artSection, plate } from './data.js';
import { tryProjects } from '../../projects/programs.js';

const syberwork = projects.find(p => p.slug === 'syberwork');
if (!syberwork) throw new Error('homepage: no SyberWork in projects/site-data.js');

/** A section heading: big title on the left, the lede beside it on wide screens. */
const head = (/** @type {[id: string, kicker: string, title: string, lede: string]} */ [id, kicker, title, lede]) => `
    <header class="part-head">
      <p class="part-kicker">${kicker}</p>
      <h2 id="${id}-title">${title}</h2>
      <p class="part-lede">${lede}</p>
    </header>`;

// One real job (RFC-0009 §6), shown as the strip under the hero.
const RECEIPT = [
  ['Recorded job', '<code>WO-20261215-d91c6b4bab</code>'],
  ['Repository', '<code>SyberLabs/factory-demo</code> #1'],
  ['Computed floor', '<span class="cls" data-class="auto">auto</span>'],
  ['Your tests', 'All checks passed on the exact tree'],
  ['Merged by', 'A person. Self-merge is switched off.'],
];

const hero = () => `<section id="top" class="hero" aria-labelledby="home-title">
    <div class="hero__art" data-parallax aria-hidden="true">
      <img src="${plate('interferentia')}" width="1280" height="800" alt="" fetchpriority="high">
    </div>
    <div class="hero__body sy-wrap">
      <p class="hero__kicker"><span class="live-dot" aria-hidden="true"></span>SyberLabs · verification for AI-written code</p>
      <h1 id="home-title">AI agents write the change. <span class="spectrum">You decide what ships.</span></h1>
      <p class="hero__lede">SyberCore computes which changes need a person from the files they touch. Syber runs coding agents in your own cloud, tests every change on the exact code, and records who reviewed it and who merged it.</p>
      <p class="hero__actions"><a class="sy-btn sy-btn--solid" href="${BOOK}">Book time with Mateo</a><a class="sy-btn sy-btn--line" href="#floor">Try the floor</a></p>
    </div>
    <dl class="receipt sy-wrap" aria-label="One recorded job, December 14, 2026, on a SyberLabs test repository">${RECEIPT.map(([k, v]) => `
      <div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}
    </dl>
  </section>`;

/** @typedef {{ id: string, name: string, art: string, tag: string, line: string, parts: [string, string][], href: string, more: string }} Product */
/** @type {Product[]} */
const PRODUCTS = [
  {
    id: 'sybercore', name: 'SyberCore', art: 'sophia', tag: 'Apache 2.0 · open verification kernel',
    line: 'Decides and records offline, with zero credentials.',
    parts: [
      ['core.floor.v1', 'The admission class, computed from the paths a change touches. The agent never declares its own.'],
      ['core.canonical.v1', 'One byte form for every record, so a receipt hashes the same on any machine.'],
      ['core.event.v1', 'Chained events for each step of a job, so a missing or reordered step shows.'],
      ['size-v1', 'Measures every change the same way: files touched, lines added and removed.'],
    ],
    href: '/sybercore/', more: 'Read the SyberCore architecture',
  },
  {
    id: 'syber', name: 'Syber', art: 'civitas', tag: 'FSL-1.1 · runs in your cloud',
    line: 'Operates, measures and isolates coding agents in your account.',
    parts: [
      ['Proof', 'A scoped two-week pilot that benchmarks agents on your own pull requests.'],
      ['Watch', 'Every agent job recorded: what was asked, which tests ran on which tree, who merged.'],
      ['Line', 'Jobs build in a sandbox under the computed floor and wait for a person to merge.'],
      ['Sovereign', 'The whole control plane runs in your cloud. Code, keys and records stay yours.'],
    ],
    href: '/syber/', more: 'Explore the Syber platform',
  },
  {
    id: 'prism', name: 'Prism', art: 'ostensoria', tag: 'In development · agent router',
    line: 'Chooses among the agents an organization may use by measured outcomes and observed costs, rather than only the skills they advertise.',
    parts: [
      ['Ledger', 'A Bayesian estimate of what each agent can do, updated from opinions and outcomes.'],
      ['Router', 'Checks which agents are permitted for the task, chooses by outcomes, and checks again at dispatch.'],
      ['Engines', 'Adapters let the router ask one of four decision engines for the choice.'],
      ['Audit', 'Every event can be replayed; audit records are hash-chained and backed up.'],
    ],
    href: '/research/prism/', more: 'Read about Prism',
  },
  {
    id: 'syberwork', name: 'SyberWork', art: 'vestigia', tag: 'The factory · Apache 2.0',
    line: 'Tests every AI-written change before a person approves it.',
    parts: [
      ['Build Thread', 'Tracks one proposed change from its starting commit to publication, in a signed hash chain.'],
      ['Propose', 'The model submits a commit on a separate ref. Your branches do not move.'],
      ['Check', 'SyberWork tests the commit, and a reviewer can block it.'],
      ['Approve', 'A person accepts the change. Pushing and publishing each need separate permission.'],
    ],
    href: '/factory/', more: 'See the factory run',
  },
];
const productCard = (/** @type {Product} */ p) => `
      <article class="product" data-spotlight aria-labelledby="${p.id}-name">
        <div class="product__art" aria-hidden="true"><img src="${plate(p.art)}" alt="" loading="lazy"></div>
        <div class="product__body">
          <p class="product__tag">${p.tag}</p>
          <h3 id="${p.id}-name">${p.name}</h3>
          <p class="product__line">${p.line}</p>
          <dl class="product__parts">${p.parts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
          <a class="arrow-link" href="${p.href}">${p.more}</a>
        </div>
      </article>`;
const products = () => `  <section id="products" class="part sy-wrap" aria-labelledby="products-title">${head(['products', 'Products', 'Four products. One standard of proof.', 'An open kernel that decides which changes need a person, a control plane that runs agents in your cloud, a router that picks agents by measured results, and the factory where every AI-written change is tested before a person approves it.'])}
    <div class="products">${PRODUCTS.map(productCard).join('')}
    </div>
  </section>`;

// Live projects a visitor can open now (CLAUDE.md, "Homepage"), from tryProjects in projects/programs.js so the
// wording matches /research/. Each links its demo or preview and, where public, its repository.
// PorchLight is first and takes the full row: its demo is the one a visitor can finish in under a minute.
const WORK = ['PorchLight', 'Relay', 'OmniOS (FLYSPACE)', 'Dynamic Circulator', 'SkyPredict V2'];
const workCard = (/** @type {typeof tryProjects[number]} */ p, /** @type {number} */ i) => `
      <li class="work-card${i === 0 ? ' work-card--wide' : ''}" data-spotlight>
        <a class="work-card__shot" href="${p.href}"><img src="/hero/projects/${p.image}.webp" width="640" height="360" alt="${esc(p.alt)}" loading="lazy"></a>
        <div class="work-card__body">
          <h3>${esc(p.label)}</h3>
          <p>${esc(p.note)}</p>
          <p class="work-card__links"><a class="arrow-link" href="${p.href}">${esc(p.action)}</a>${p.source ? `<a class="work-card__src" href="${p.source}" rel="noopener">Source on GitHub</a>` : ''}</p>
        </div>
      </li>`;
const work = () => {
  const picks = WORK.map(name => {
    const p = tryProjects.find(t => t.label === name);
    if (!p) throw new Error(`homepage: no ${name} in tryProjects`);
    return p;
  });
  return `  <section id="work" class="part sy-wrap" aria-labelledby="work-title">${head(['work', 'Live projects', 'Open it. Run it.', 'Projects from the lab that run today: demos in your browser, a public preview and recorded results, each with its public source.'])}
    <ul class="work">${picks.map(workCard).join('')}
    </ul>
    <p class="part-foot"><a class="arrow-link" href="/research/">Every program and project</a></p>
  </section>`;
};

// The playground's default, pre-rendered so the floor reads without JavaScript. hero.js recomputes it live.
const GATES = {
  auto: 'Tests on the exact commit and an independent review. A person merges by default.',
  direction: 'A person gives direction before the build and before the merge.',
  keys: 'Blocked. Key or secret material cannot enter an agent branch.',
};
/** @type {[path: string, cls: 'auto' | 'direction' | 'keys', why: string][]} */
const MIXED = [
  ['calc.py', 'auto', 'standard-source'],
  ['.github/workflows/ci.yml', 'direction', 'protected-boundary'],
  ['KEY.PEM', 'keys', 'secret-or-key-path'],
];
const PRESETS = [['source', 'Source only'], ['ci', 'CI workflow'], ['key', 'Private key'], ['auth', 'Auth and migrations'], ['mixed', 'Mixed PR']];
const LEVELS = [['auto', 'Tests and review'], ['direction', 'A person directs'], ['keys', 'Blocked']];
const floor = () => `  <section id="floor" class="part sy-wrap" aria-labelledby="floor-title" data-floor-playground data-floor="keys">${head(['floor', 'core.floor.v1, live', 'Try the floor.', 'Pick a pull request or type any file path. The riskiest file sets the class for the whole change, and the agent never gets to declare it.'])}
    <div class="floor" data-spotlight>
      <div class="floor__in">
        <div class="floor__presets" role="group" aria-label="Example pull requests">${PRESETS.map(([k, label]) => `
          <button type="button" class="chip" data-floor-preset="${k}" aria-pressed="${k === 'mixed'}">${label}</button>`).join('')}
        </div>
        <form class="floor__form" data-floor-form>
          <label for="floor-input" class="sy-visually-hidden">File path</label>
          <input id="floor-input" type="text" name="path" autocomplete="off" spellcheck="false" placeholder="Add a path, e.g. migrations/004.sql" data-floor-input>
          <button type="submit" class="chip chip--solid">Add</button>
          <button type="button" class="chip" data-floor-reset>Reset</button>
        </form>
        <ul class="floor__files" data-floor-files aria-live="polite">${MIXED.map(([path, cls, why], i) => `
          <li data-class="${cls}"><code>${esc(path)}</code><span class="floor-badge" data-class="${cls}">${cls}</span><small>${why}</small><button type="button" data-floor-remove="${i}" aria-label="Remove ${esc(path)}">×</button></li>`).join('')}
        </ul>
      </div>
      <div class="floor__out" aria-live="polite">
        <p class="floor__label">Computed floor</p>
        <p class="floor__verdict" data-floor-verdict data-class="keys">keys</p>
        <p class="floor__gate" data-floor-gate>${GATES.keys}</p>
        <ol class="floor__scale" aria-label="Floor classes, lowest to highest">${LEVELS.map(([k, label]) => `
          <li data-level="${k}"><b>${k}</b><span>${label}</span></li>`).join('')}
        </ol>
      </div>
    </div>
  </section>`;

/** @type {[name: string, actor: string, fail: string][]} */
const STEPS = [
  ['Request', 'A person on your team opens a work order with its file scope.', 'No work order, nothing runs.'],
  ['Plan check', 'SyberCore computes the floor offline, with zero credentials.', 'The plan is refused before any build.'],
  ['Build', 'The agent builds headless in a Linux sandbox, keys behind a proxy.', 'The candidate is discarded.'],
  ['Test', 'Your own tests run on the exact tree, with a scope check and a secret scan.', 'Rejected, and the reason recorded.'],
  ['Review', 'A person reviews, and is named in the receipt.', 'Changes requested, or the job closes.'],
  ['Merge', 'A person merges. Self-merge is built and switched off.', 'Nothing merges.'],
];
const how = () => `  <section id="how" class="part sy-wrap" aria-labelledby="how-title">${head(['how', 'How a job runs', 'Six steps. A person merges.', 'Every boundary is yours: your repository, your tests, your review, your branch protection.'])}
    <ol class="steps">${STEPS.map(([name, actor, fail], i) => `
      <li><span class="steps__n">0${i + 1}</span><b>${name}</b><span>${actor}</span><small>If it fails: ${fail}</small></li>`).join('')}
    </ol>
    <p class="part-foot"><a class="arrow-link" href="/factory/">Watch the first end-to-end run</a></p>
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
            <span class="run-flow__step"><small>The agent reported</small>${claimed}</span>
            <span class="run-flow__step is-check"><small>Independent check</small>${checked}</span>
            <span class="run-flow__step is-outcome"><small>${accepted ? 'Accepted' : 'Rejected'}</small>${accepted ? 'One branch updated' : 'Nothing changed'}</span>
          </li>`;
}
/** @param {import('../../projects/site-data.js').Project} p */
function recordedRun(p) {
  if (!p.run) throw new Error(`homepage: ${p.slug} has no recorded run`);
  const { model, patch } = JSON.parse(p.run.output.slice(0, p.run.output.lastIndexOf('}') + 1));
  return `
      <figure class="proof">
        <figcaption>
          <p class="proof__tag">SyberWork</p>
          <h3>${esc(p.run.title)}</h3>
          <p>${esc(p.run.note)} <a href="/projects/${p.slug}/#run-title">Full output</a></p>
        </figcaption>
        <ol class="run-flows" aria-label="The two proposed changes in the run">${runFlow(model)}${runFlow(patch)}
        </ol>
      </figure>`;
}

// Attest's outdated labels found at Kane CLI Hack Day (24 October 2026), from projects/site-data.js.
const FOUND = [
  ['Vite’s starter page', 'Vite + React', 'Get started'],
  ['GitHub', 'Security & analysis', 'Advanced Security'],
];
const attestFigure = () => `
      <figure class="proof">
        <figcaption>
          <p class="proof__tag">Attest</p>
          <h3>Two labels changed after the docs were written.</h3>
          <p>Attest checks documentation against the live product. <a href="/projects/attest/">See Attest</a></p>
        </figcaption>
        <ul class="attest-found">${FOUND.map(([where, said, now]) => `
          <li><span class="attest-found__where">${esc(where)}</span><del><small>The docs said</small>${esc(said)}</del><ins><small>The product shows</small>${esc(now)}</ins></li>`).join('')}
        </ul>
      </figure>`;

const EVIDENCE_LINKS = [
  ['/research/driftbench/', 'DriftBench', 'How agents drift from the task they were given'],
  ['/research/', 'Research', 'Every study, with its data'],
  ['/projects/syberwork/', 'SyberWork', 'The recorded run in full'],
];
const evidence = () => `  <section id="evidence" class="part sy-wrap" aria-labelledby="evidence-title">${head(['evidence', 'Evidence', 'Proof, not claims.', 'Recorded runs from the products we shipped first. Every number links to the output that produced it.'])}
    <div class="proofs">${recordedRun(/** @type {NonNullable<typeof syberwork>} */ (syberwork))}${attestFigure()}
    </div>
    <ul class="more-links">${EVIDENCE_LINKS.map(([href, name, note]) => `
      <li><a href="${href}"><b>${name}</b><span>${note}</span></a></li>`).join('')}
    </ul>
  </section>`;

// RFC-0009 §7.1: what is not true yet. Each line stays until the underlying fact changes.
const LIMITS = [
  ['SyberLabs repositories only', 'Syber has run jobs on SyberLabs repositories only. Yours come with the first pilot.'],
  ['Anthropic-only metering', 'Usage metering covers Anthropic models today. Other providers are not metered yet.'],
  ['Linux sandbox only', 'macOS and Windows builds are not supported yet.'],
  ['Python floor via Node', 'The Python package calls the Node implementation. A native Python floor is not built yet.'],
  ['Inference economics unmeasured', 'Cost per job is modeled, not measured, until a pilot runs.'],
];
const limits = () => `  <section id="limits" class="part part--split sy-wrap" aria-labelledby="limits-title">
    <header class="part-head">
      <p class="part-kicker">Honest limits</p>
      <h2 id="limits-title">Not yet.</h2>
      <p class="part-lede">Every line stays here until the underlying fact changes.</p>
    </header>
    <ol class="limits">${LIMITS.map(([title, body]) => `
      <li><b>${title}</b><span>${body}</span></li>`).join('')}
    </ol>
  </section>`;

const pilot = () => `  <section id="pilot" class="pilot" aria-labelledby="contact-title">
    <div class="pilot__art" data-parallax aria-hidden="true"><img src="${plate('gyre')}" alt="" loading="lazy"></div>
    <div class="pilot__body sy-wrap">
      <p class="part-kicker">Syber Proof</p>
      <h2 id="contact-title">Benchmark agents on <span class="spectrum">your own pull requests.</span></h2>
      <p class="pilot__lede">A scoped two-week pilot inside your environment, with your tests and your keys.</p>
      <p class="hero__actions"><a class="sy-btn sy-btn--solid" href="${BOOK}">Book time with Mateo</a><a class="sy-btn sy-btn--line" href="/mateo/">About Mateo Robles</a></p>
    </div>
  </section>`;

export const renderHome = () => `${header('', '/')}
<main id="main" class="home">
${hero()}
${products()}
${work()}
${floor()}
${sizeSection()}
${how()}
${artSection()}
${evidence()}
${limits()}
${pilot()}
</main>
${footer('/')}`;
