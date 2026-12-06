// The homepage, as HTML. The build writes this into index.html (vite.config.js), so the page a browser receives is
// complete without JavaScript. src/home/main.js starts the three visuals: Elan beside the heading, the Line, and the
// phase field behind contact, each fetched when it nears the screen.
//
// Since December 5, 2026 the homepage is the front page of a company site, by Seth's direction: "ultra aggressive de
// sloppification of all public syberlabs.io pages and the look too" (CLAUDE.md, "December 5 cuts"). It took in the
// overview page (/overview/ now redirects here) and lost every decorative visual. In reading order: what SyberLabs
// makes and the one conversion action; the products; the proof (SyberWork's recorded run and the GitHits design
// partnership); the research; contact. Each product is described by its own data in projects/site-data.js.
// Until that day it was a threshold: Elan, the name, "Construct possibility." and the word Enter (git history).
// Since later that day, by Mateo's note that the page looked "way too plain" and Seth's choice of visuals that show
// the product: the Line (how SyberWork handles a change, interactive), SyberWork's recorded run drawn as two flows,
// and Attest's marks with the stale text it found (CLAUDE.md, "Homepage"). Then, by Mateo's wish to keep his
// "psychedelic ephemeral vibe", two of his computed pieces came back: Elan beside the heading and the phase field,
// where the letters of SyberLabs form, behind contact. With the Menu's attractor field they are the site's three
// pieces of art; each is computed in the browser and holds still with reduced motion.
import { header, footer, projectRow } from '../../projects/project-template.js';
import { CONSULT, CONTACT, EMAIL, projects } from '../../projects/site-data.js';

const esc = value => String(value).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// SyberWork's recorded run, read from the same output its product page prints (projects/site-data.js, `run`), so the
// two cannot disagree. Each proposed change is drawn as a flow: what was claimed, what SyberWork's own check found,
// and what happened to the change. If the output stops parsing or changes shape, the figure is left out.
const CHECK_WORDS = { 'candidate_check_failed:tests': 'Tests failed', all_checks_passed: 'All checks passed' };
function recordedRun(p) {
  const run = p && p.run;
  if (!run) return '';
  let data;
  try { data = JSON.parse(run.output.slice(0, run.output.lastIndexOf('}') + 1)); } catch { return ''; }
  const flows = [data.model, data.patch].filter(Boolean).map(c => {
    const checked = CHECK_WORDS[c.verdict];
    const accepted = c.accept === 'succeeded', denied = typeof c.accept === 'string' && c.accept.startsWith('denied');
    if (!c.candidate || !checked || (!accepted && !denied)) return null;
    const claimed = c.claimed ? `Tests ${esc(c.claimed.tests)}, confidence ${esc(c.claimed.confidence)}` : 'No claim in the record';
    const after = accepted ? 'One branch updated, after SyberWork confirmed it had not moved' : 'Nothing changed';
    return `
        <li class="run-flow ${accepted ? 'is-accepted' : 'is-rejected'}">
          <span class="run-flow__id">${esc(c.candidate)}</span>
          <span class="run-flow__step"><small>The model claimed</small>${claimed}</span>
          <span class="run-flow__step is-check"><small>SyberWork ran the checks</small>${checked}</span>
          <span class="run-flow__step is-outcome"><small>${accepted ? 'Accepted' : 'Rejected'}</small>${after}</span>
        </li>`;
  });
  if (flows.length !== 2 || flows.includes(null)) return '';
  const resumed = data.resumed && data.resumed.chain_valid ? `<li><b>${esc(data.resumed.events)}</b> events in the record, chain valid on resume</li>` : '';
  const untouched = data.working_tree_and_main_untouched ? '<li><b>0</b> changes to your working files or main</li>' : '';
  return `
      <figure class="home-run">
        <figcaption>
          <h3>${esc(run.title)}</h3>
          <p>${esc(run.note)} <a href="/projects/${p.slug}/#run-title">Full output</a></p>
        </figcaption>
        <ol class="run-flows" aria-label="The two proposed changes in the run">${flows.join('')}
        </ol>
        <ul class="run-facts">${resumed}${untouched}</ul>
      </figure>`;
}

// Attest's five marks, as its product page names them, and the outdated text it found at Kane CLI Hack Day
// (24 October 2026). Every line comes from Attest's intro and evidence rows in projects/site-data.js.
const MARKS = [['proven', 'Proven'], ['stale', 'Stale'], ['broken', 'Broken'], ['unverifiable', 'Unverifiable'], ['skipped', 'Skipped']];
const FOUND = [
  ['Vite’s starter page', 'Vite + React', 'Get started'],
  ['GitHub', 'Security & analysis', 'Advanced Security'],
];
const attestFigure = () => `
      <figure class="home-attest">
        <figcaption>
          <h3>Outdated text Attest found.</h3>
          <p>At Kane CLI Hack Day on 24 October 2026, Attest proved 9 documents across 23 turns, with 31 browser claims proven by Kane, each with a screenshot. <a href="/projects/attest/">Attest</a></p>
        </figcaption>
        <ul class="attest-found">${FOUND.map(([where, said, now]) => `
          <li><span class="attest-found__where">${esc(where)}</span><span class="attest-found__diff"><del><span>The docs said</span>${esc(said)}</del><ins><span>The product shows</span>${esc(now)}</ins></span></li>`).join('')}
        </ul>
        <p class="attest-marks"><span>Each step comes back marked</span>${MARKS.map(([k, name]) => `<span class="attest-mark is-${k}">${name}</span>`).join('')}</p>
      </figure>`;

// The Line (src/visuals/line.js, src/home/line.js), in a card. A model, drawn as a small network, proposes changes; each goes down the
// stations, and one that reaches Approve waits until the visitor presses Approve. The five steps are a list in the
// markup: with JavaScript each name is set beside its station on the canvas (src/overview/line.js), and without it
// the list reads as it is. The steps are in the factory page's words (/factory/).
const STEPS = [
  ['propose', 'Propose', 'A model proposes a change and reports its own test result.'],
  ['check', 'Check', 'SyberWork runs the checks on the files in the change.'],
  ['review', 'Review', 'A separate reviewer examines the change.'],
  ['approve', 'Approve', 'A person approves it.'],
  ['publish', 'Publish', 'The change is published after that approval.'],
];
// What each colour in the picture means. The same three colours mark the recorded run under it.
const KEY = [['machine', 'The model and its checks'], ['go', 'Passed, approved or published'], ['stop', 'Stopped or returned']];
const lineCard = () => `
        <figure class="home-line" data-line>
          <div class="home-line__zone" data-line-zone>
            <canvas class="home-line__canvas" data-visual="line" aria-hidden="true"></canvas>
            <p class="home-line__model"><b>Model</b> <span class="home-line__tally" data-line-model></span></p>
            <ol class="home-line__steps" aria-label="How SyberWork handles a change">${STEPS.map(([key, name, what]) => `
              <li data-step="${key}"><b>${name}</b> <span class="home-line__what">${what}</span> <span class="home-line__tally" data-tally="${key}"></span></li>`).join('')}
            </ol>
            <button class="home-line__approve" type="button" data-line-approve hidden>Approve</button>
          </div>
          <figcaption>
            <p class="home-line__state" data-line-state role="status"></p>
            <ul class="home-line__key" aria-label="What the colours mean">${KEY.map(([kind, what]) => `<li><i class="is-${kind}" aria-hidden="true"></i>${what}</li>`).join('')}</ul>
            <p class="home-line__note">The picture is an illustration with invented changes, drawn in your browser.</p>
          </figcaption>
        </figure>`;


// The three reports on this site, in the research index's order (research/index.html).
const RESEARCH = [
  ['/research/driftbench/', 'Driftbench', 'A disagreement between a project’s documentation and its program becomes a task for an AI coding agent, graded by fixed rules.'],
  ['/research/jev-execution/', 'GrokCell Execution', 'A Python and SQLite execution layer for AI agents: bounded operations, durable evidence, atomic acceptance and crash recovery.'],
  ['/research/sybershoke/', 'Sybershoke', 'A deterministic fault-injection harness: seeded faults, invariants checked from a plain-text history, and shrinking to a small failing plan.'],
];

export const renderHome = () => `${header('', { here: '/' })}
<main id="main" class="home">
  <section class="home-intro sy-wrap" aria-labelledby="home-title">
    <div class="home-intro__copy">
      <h1 id="home-title">SyberLabs makes software that checks AI&rsquo;s work.</h1>
      <p class="home-lede">SyberWork tests every code change an AI agent proposes, and a person approves it. Attest runs every step in your docs against the running app. We also build agent systems for clients.</p>
      <p class="home-actions"><a class="sy-btn sy-btn--solid" href="${CONSULT}">Book a consultation</a><a class="home-more" href="/factory/">How SyberWork handles a code change</a></p>
    </div>
    <canvas class="home-elan" data-visual="elan" role="img" aria-label="Elan: loose dots dock one by one into a branching figure in which each finished strand forks into two. Press it for the next form."></canvas>
  </section>

  <section id="how" class="home-part sy-wrap" aria-labelledby="how-title">
    <h2 id="how-title">How SyberWork handles a change</h2>
    <p>Press Approve to publish a change that passed its checks. <a href="/factory/">The six steps in detail</a></p>${lineCard()}
  </section>

  <section id="products" class="home-part sy-wrap" aria-labelledby="products-title">
    <h2 id="products-title">Products</h2>
    <ul class="sy-project-rows">${projects.map(p => projectRow(p, { intro: false })).join('')}</ul>
  </section>

  <section id="proof" class="home-part sy-wrap" aria-labelledby="proof-title">
    <h2 id="proof-title">What the products found</h2>
    <div class="home-proof">${recordedRun(projects.find(p => p.slug === 'syberwork'))}${attestFigure()}
    </div>
    <p id="partners" class="home-note"><b>Design partnership: GitHits.</b> A Python client and a Claude Code integration for GitHits code search, both built through SyberWork. They were tested against a local stand-in for the API, so we claim no live usage or savings. <a href="/services/#partnerships">Design partnerships</a></p>
  </section>

  <section id="research" class="home-part sy-wrap" aria-labelledby="research-title">
    <h2 id="research-title">Research</h2>
    <ul class="home-list">${RESEARCH.map(([href, name, line]) => `
      <li><a href="${href}">${name}</a><span>${line}</span></li>`).join('')}
    </ul>
  </section>

  <section id="contact" class="home-contact" aria-labelledby="contact-title">
    <div class="home-contact__field"><canvas data-visual="field" role="img" aria-label="A field of coupled oscillators falls into step. The letters of SyberLabs appear as the strokes that stay a quarter turn out of phase."></canvas></div>
    <div class="home-contact__copy sy-wrap">
      <h2 id="contact-title">Tell us what you are building.</h2>
      <p class="home-actions"><a class="sy-btn sy-btn--line" href="${CONSULT}">Book a consultation</a><a class="home-more" href="${CONTACT}">${EMAIL}</a></p>
    </div>
  </section>
</main>
${footer('/')}`;
