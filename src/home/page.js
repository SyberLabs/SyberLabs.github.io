// The homepage, as HTML. The build writes this into index.html (vite.config.js), so the page a browser receives is
// complete without JavaScript, and the page loads no script of its own beyond /syberlabs.js (the Menu).
//
// Since December 5, 2026 the homepage is the front page of a company site, by Seth's direction: "ultra aggressive de
// sloppification of all public syberlabs.io pages and the look too" (CLAUDE.md, "December 5 cuts"). It took in the
// overview page (/overview/ now redirects here) and lost every decorative visual. In reading order: what SyberLabs
// makes and the one conversion action; the products; the proof (SyberWork's recorded run and the GitHits design
// partnership); the research; contact. Each product is described by its own data in projects/site-data.js.
// Until that day it was a threshold: Elan, the name, "Construct possibility." and the word Enter (git history).
import { header, footer, projectRow } from '../../projects/project-template.js';
import { CONSULT, CONTACT, EMAIL, projects } from '../../projects/site-data.js';

const esc = value => String(value).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// SyberWork's recorded run, read from the same output its product page prints (projects/site-data.js, `run`), so the
// two cannot disagree: one row per proposed change, what was claimed, what SyberWork's own check found and what
// happened to the change. If the output stops parsing or changes shape, the figure is left out.
const CHECK_WORDS = { 'candidate_check_failed:tests': 'Tests failed', all_checks_passed: 'All checks passed' };
function recordedRun(p) {
  const run = p && p.run;
  if (!run) return '';
  let data;
  try { data = JSON.parse(run.output.slice(0, run.output.lastIndexOf('}') + 1)); } catch { return ''; }
  const rows = [data.model, data.patch].filter(Boolean).map(c => {
    const checked = CHECK_WORDS[c.verdict];
    const accepted = c.accept === 'succeeded', denied = typeof c.accept === 'string' && c.accept.startsWith('denied');
    if (!c.candidate || !checked || (!accepted && !denied)) return null;
    const claimed = c.claimed ? `Tests ${esc(c.claimed.tests)}, confidence ${esc(c.claimed.confidence)}` : 'No claim in the record';
    return `<tr><th scope="row">${esc(c.candidate)}</th><td data-label="Claimed">${claimed}</td><td data-label="SyberWork&rsquo;s check">${checked}</td><td data-label="Outcome"><span class="home-run__outcome ${accepted ? 'is-accepted' : 'is-rejected'}">${accepted ? 'Accepted' : 'Rejected'}</span></td></tr>`;
  });
  if (rows.length !== 2 || rows.includes(null)) return '';
  return `
      <figure class="home-run">
        <figcaption>
          <h3>${esc(run.title)}</h3>
          <p>${esc(run.note)} <a href="/projects/${p.slug}/#run-title">Full output</a></p>
        </figcaption>
        <table>
          <thead><tr><th scope="col">Proposed change</th><th scope="col">Claimed</th><th scope="col">SyberWork&rsquo;s check</th><th scope="col">Outcome</th></tr></thead>
          <tbody>${rows.join('')}</tbody>
        </table>
      </figure>`;
}

// The three reports on this site, in the research index's order (research/index.html).
const RESEARCH = [
  ['/research/driftbench/', 'Driftbench', 'A disagreement between a project’s documentation and its program becomes a task for an AI coding agent, graded by fixed rules.'],
  ['/research/jev-execution/', 'GrokCell Execution', 'A Python and SQLite execution layer for AI agents: bounded operations, durable evidence, atomic acceptance and crash recovery.'],
  ['/research/sybershoke/', 'Sybershoke', 'A deterministic fault-injection harness: seeded faults, invariants checked from a plain-text history, and shrinking to a small failing plan.'],
];

export const renderHome = () => `${header('', { here: '/' })}
<main id="main" class="home">
  <section class="home-intro sy-wrap" aria-labelledby="home-title">
    <h1 id="home-title">SyberLabs makes software that checks AI&rsquo;s work.</h1>
    <p class="home-lede">SyberWork runs the tests on every code change an AI agent proposes, and a person approves it before it is accepted. Attest runs every step in your documentation against the running app. We also build agent systems for clients on the same rules.</p>
    <p class="home-actions"><a class="sy-btn sy-btn--solid" href="${CONSULT}">Book a consultation</a><a class="home-more" href="/factory/">How SyberWork handles a code change</a></p>
  </section>

  <section id="products" class="home-part sy-wrap" aria-labelledby="products-title">
    <h2 id="products-title">Products</h2>
    <ul class="sy-project-rows">${projects.map(p => projectRow(p)).join('')}</ul>
  </section>

  <section id="proof" class="home-part sy-wrap" aria-labelledby="proof-title">
    <h2 id="proof-title">Recorded run</h2>${recordedRun(projects.find(p => p.slug === 'syberwork'))}
    <p id="partners" class="home-note"><b>Design partnership: GitHits.</b> A Python client and a Claude Code integration for GitHits code search, both built through SyberWork. They were tested against a local stand-in for the API, so we claim no live usage or savings. <a href="/services/#partnerships">Design partnerships</a></p>
  </section>

  <section id="research" class="home-part sy-wrap" aria-labelledby="research-title">
    <h2 id="research-title">Research</h2>
    <ul class="home-list">${RESEARCH.map(([href, name, line]) => `
      <li><a href="${href}">${name}</a><span>${line}</span></li>`).join('')}
    </ul>
  </section>

  <section id="contact" class="home-part sy-wrap" aria-labelledby="contact-title">
    <h2 id="contact-title">Tell us what you are building.</h2>
    <p>Send a short outline of the problem and where AI should help. The form goes to the SyberLabs inbox.</p>
    <p class="home-actions"><a class="sy-btn sy-btn--line" href="${CONSULT}">Book a consultation</a><a class="home-more" href="${CONTACT}">${EMAIL}</a></p>
  </section>
</main>
${footer('/')}`;
