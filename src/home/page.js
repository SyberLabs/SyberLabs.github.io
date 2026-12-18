// @ts-check
// Vite renders the complete homepage. hero.js activates the path demo and chart.
import { esc, header, footer } from '../../projects/project-template.js';
import { BOOK, projects } from '../../projects/site-data.js';
import { sizeSection, artSection, plate } from './data.js';
import { labels, presets, receipt } from './rules.js';
import { tryProjects } from '../../projects/programs.js';

const syberwork = projects.find(p => p.slug === 'syberwork');
if (!syberwork) throw new Error('homepage: no SyberWork in projects/site-data.js');

const hero = () => `  <section id="top" class="hero sy-wrap" aria-labelledby="home-title">
    <div class="hero__body">
      <h1 id="home-title">Test AI-written code <em>before you merge.</em></h1>
      <p>Run your tests on the exact commit a coding agent proposes. Check it locally with Git or run the agent in a sandbox in your cloud.</p>
      <div class="sy-actions">
        <a class="sy-btn sy-btn--light" href="#floor">Try the review demo <span aria-hidden="true">↓</span></a>
        <a class="arrow-link" href="/factory/#demo-title">Watch a run (67s)</a>
        <a class="arrow-link" href="/mateo/">Mateo’s work &amp; résumés</a>
      </div>
    </div>
    <a class="hero__art" href="/art/gyre/">
      <img src="${plate('gyre')}" width="1024" height="1024" alt="" fetchpriority="high">
      <span>Gyre by Mateo Robles ↗</span>
    </a>
  </section>`;

const PRODUCTS = [
  ['Run agents in your cloud', 'Syber', 'Compare agents on past pull requests, then run new jobs in Linux sandboxes. Syber uses SyberCore to check which files need approval.', '/syber/'],
  ['Test a commit locally', 'SyberWork', 'Run tests in a temporary Git worktree on your machine. This Python tool works without a cloud account and provides no sandbox.', '/projects/syberwork/'],
  ['Check review rules', 'SyberCore', 'This offline library checks file names to decide when a change needs extra approval or must be blocked. It never runs the code.', '/sybercore/'],
  ['Check documentation', 'Attest', 'Run the commands and browser steps in a guide to find instructions that no longer work.', '/projects/attest/'],
  ['Choose an agent', 'Prism', 'Rank the agents your team allows by past results and cost. Still in development.', '/research/prism/'],
];
const products = () => `  <section id="products" class="products sy-wrap" aria-labelledby="products-title">
    <h2 id="products-title">Compare tools</h2>
    <ul>${PRODUCTS.map(([task, name, line, href]) => `
      <li><a href="${href}"><span><b>${task}</b><small>${name}</small></span><span>${line}</span></a></li>`).join('')}
    </ul>
  </section>`;

// Live projects a visitor can open now (CLAUDE.md, "Homepage"), from tryProjects in projects/programs.js so the
// wording matches /research/. Each links its demo or preview and, where public, its repository.
const WORK = ['Relay', 'OmniOS (FLYSPACE)', 'Dynamic Circulator', 'SkyPredict V2'];
const workCard = (/** @type {typeof tryProjects[number]} */ p) => `
      <li class="work-card">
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
  return `  <section id="work" class="part sy-wrap" aria-labelledby="work-title">
    <header class="part-head"><h2 id="work-title">Selected projects</h2><a class="arrow-link" href="/research/">All research</a></header>
    <ul class="work">${picks.map(workCard).join('')}
    </ul>
  </section>`;
};

// The playground's default, pre-rendered so the floor reads without JavaScript. hero.js recomputes it live.
const mixed = receipt(presets.get('mixed') ?? []);
const PRESETS = [['source', 'Source code'], ['ci', 'CI workflow'], ['key', 'Private key'], ['auth', 'Auth and migrations'], ['mixed', 'Mixed PR']];
const floor = () => `  <section id="floor" class="part sy-wrap" aria-labelledby="floor-title" data-floor-playground data-floor="${mixed.class}">
    <header class="part-head">
      <h2 id="floor-title">Try the review rules</h2>
      <p><span class="floor__hint">Remove KEY.PEM to see how the decision changes.</span> This example uses simplified SyberCore rules. The strictest rule applies to the whole pull request.</p>
    </header>
    <div class="floor">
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
        <ul class="floor__files" data-floor-files aria-live="polite">${mixed.files.map(({ path, class: cls, rule }, i) => `
          <li data-class="${cls}"><code>${esc(path)}</code><span class="floor-badge" data-class="${cls}">${labels[cls]}</span><small>${rule}</small><button type="button" data-floor-remove="${i}" aria-label="Remove ${esc(path)}">×</button></li>`).join('')}
        </ul>
      </div>
      <div class="floor__out" aria-live="polite">
        <p class="floor__label">Review requirement</p>
        <p class="floor__verdict" data-floor-verdict data-class="${mixed.class}">${labels[mixed.class]}</p>
        <p class="floor__gate" data-floor-gate>${mixed.gate}</p>
        <a class="arrow-link" href="/sybercore/">How SyberCore works</a>
      </div>
    </div>
  </section>`;

const STEPS = [
  ['Request', 'Choose the files the agent may edit.'],
  ['Plan', 'SyberCore checks the paths against review rules.'],
  ['Build', 'The agent works in a Linux sandbox.'],
  ['Test', 'Syber runs your tests and checks for secrets and edits outside the agreed files.'],
  ['Review', 'A reviewer approves the change or asks for revisions.'],
  ['Merge', 'A team member merges the approved commit.'],
];
const how = () => `  <section id="how" class="part sy-wrap" aria-labelledby="how-title">
    <header class="part-head"><h2 id="how-title">How Syber runs a cloud job</h2></header>
    <ol class="steps">${STEPS.map(([name, actor]) => `
      <li><b>${name}</b> ${actor}</li>`).join('')}
    </ol>
    <p class="receipt"><strong>Recorded cloud job</strong> <code>WO-20261215-d91c6b4bab</code>
      <span>Pull request #1 in SyberLabs/factory-demo passed all checks. A person merged it after standard review.</span></p>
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
  const claimed = c.claimed ? `Tests ${esc(c.claimed.tests)}` : 'None';
  return `
          <li class="run-flow ${accepted ? 'is-accepted' : 'is-rejected'}">
            <span class="run-flow__id">${esc(c.candidate)}</span>
            <span class="run-flow__step"><small>Claim</small>${claimed}</span>
            <span class="run-flow__step is-check"><small>Test result</small>${checked}</span>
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
          <h3>Attest found two outdated labels.</h3>
          <p>Documentation check, October 2026. <a href="/projects/attest/">See Attest</a></p>
        </figcaption>
        <ul class="attest-found">${FOUND.map(([where, said, now]) => `
          <li><span class="attest-found__where">${esc(where)}</span><del><small>The docs said</small>${esc(said)}</del><ins><small>The product showed</small>${esc(now)}</ins></li>`).join('')}
        </ul>
      </figure>`;

const evidence = () => `  <section id="evidence" class="part sy-wrap" aria-labelledby="evidence-title">
    <header class="part-head"><h2 id="evidence-title">Test results</h2><a class="arrow-link" href="/research/driftbench/">Explore Driftbench</a></header>
    <div class="proofs">${recordedRun(/** @type {NonNullable<typeof syberwork>} */ (syberwork))}${attestFigure()}
    </div>
  </section>`;

// RFC-0009 §7.1. Keep these limitations visible beside the pilot offer.
const pilot = () => `  <section id="pilot" class="part pilot sy-wrap" aria-labelledby="contact-title">
    <div>
      <h2 id="contact-title">Try Syber on past pull requests</h2>
      <p>Compare coding agents on 30 to 60 merged pull requests in a two-week pilot.</p>
      <div class="sy-actions"><a class="sy-btn sy-btn--solid" href="${BOOK}">Book time with Mateo</a><a class="arrow-link" href="/mateo/">Mateo’s work &amp; résumés</a></div>
    </div>
    <section id="limits" aria-labelledby="limits-title">
      <h3 id="limits-title">Current limits</h3>
      <ul>
        <li>So far, Syber has run only on SyberLabs repositories.</li>
        <li>Builds require Linux. SyberCore needs Node even when called from Python.</li>
        <li>Usage tracking covers Anthropic models only. Cost per job is still an estimate.</li>
      </ul>
    </section>
  </section>`;

export const renderHome = () => `${header('', '/')}
<main id="main" class="home">
${hero()}
${products()}
${floor()}
${how()}
${evidence()}
${sizeSection()}
${pilot()}
${work()}
${artSection()}
</main>
${footer('/')}`;
