// @ts-check
// The homepage, as HTML. vite.config.js writes it into index.html, so the page is complete without JavaScript;
// src/home/main.js starts the three visuals. CLAUDE.md ("Homepage") has the rules for each part.
import { esc, header, footer, projectRow, studioCard } from '../../projects/project-template.js';
import { CONSULT, CONTACT, EMAIL, agentProjects, projects, studio } from '../../projects/site-data.js';

const syberwork = projects.find(p => p.slug === 'syberwork');
if (!syberwork) throw new Error('homepage: no SyberWork in projects/site-data.js');

// SyberWork's recorded run, parsed from the output its product page prints, so the two cannot disagree. Each
// proposed change is a flow: what was claimed, what SyberWork's check found, what happened. A change of shape
// fails the build.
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
          <h3>Labels Attest flagged</h3>
          <p>Two labels changed after the docs were written. <a href="/projects/attest/">Attest</a></p>
        </figcaption>
        <ul class="attest-found">${FOUND.map(([where, said, now]) => `
          <li><span class="attest-found__where">${esc(where)}</span><span class="attest-found__diff"><del><span>The docs said</span>${esc(said)}</del><ins><span>The product shows</span>${esc(now)}</ins></span></li>`).join('')}
        </ul>
        <p class="attest-marks"><span>Verdicts</span>${MARKS.map(([k, name]) => `<span class="attest-mark is-${k}">${name}</span>`).join('')}</p>
      </figure>`;

// The Line's five steps, in the factory page's words. Without JavaScript they read as a list; src/home/line.js sets
// each name beside its station on the canvas.
const STEPS = [
  ['propose', 'Propose', 'A model proposes a change and reports its own test result.'],
  ['check', 'Check', 'SyberWork runs the checks on the files in the change.'],
  ['review', 'Review', 'A separate reviewer examines the change.'],
  ['approve', 'Approve', 'A person approves it.'],
  ['publish', 'Publish', 'The change is published after that approval.'],
];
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
            <p class="home-line__note">Simulation with sample changes.</p>
          </figcaption>
        </figure>`;

export const renderHome = () => `${header('', '/')}
<main id="main" class="home">
  <section class="home-intro sy-wrap" aria-labelledby="home-title">
    <div class="home-intro__copy">
      <h1 id="home-title">Construct possibility.</h1>
      <p class="home-lede">SyberLabs is a studio for AI software and generative worlds.</p>
      <p class="home-actions"><a class="sy-btn sy-btn--light" href="${CONSULT}">Book a consultation</a></p>
    </div>
    <canvas class="home-elan" data-visual="elan" role="img" aria-label="Elan: loose dots dock one by one into a branching figure in which each finished strand forks into two. Press it for the next form."></canvas>
  </section>

  <section id="products" class="home-part sy-wrap" aria-labelledby="products-title">
    <h2 id="products-title">Products</h2>
    <ul class="sy-project-rows">${projects.map(projectRow).join('')}</ul>
  </section>

  <section id="how" class="home-part sy-wrap" aria-labelledby="how-title">
    <h2 id="how-title">How SyberWork handles a change</h2>
    <p>Select Approve to publish a tested change. <a href="/factory/">The six steps in detail</a></p>${lineCard()}
  </section>

  <section id="proof" class="home-part sy-wrap" aria-labelledby="proof-title">
    <h2 id="proof-title">Test results</h2>
    <div class="home-proof">${recordedRun(syberwork)}${attestFigure()}
    </div>
    <p id="partners" class="home-note"><b>GitHits.</b> We built a Python client and a Claude Code integration for its code search. <a href="/services/#partnerships">Design partnerships</a></p>
  </section>

  <section id="agent-projects" class="home-part sy-wrap" aria-labelledby="agent-projects-title">
    <h2 id="agent-projects-title">Agent projects</h2>
    <ul class="home-list">${agentProjects.map(([name, description]) => `
      <li><strong>${esc(name)}</strong><span>${esc(description)}</span></li>`).join('')}
    </ul>
  </section>


  <section id="studio" class="home-part sy-wrap" aria-labelledby="studio-title">
    <h2 id="studio-title">Studio</h2>
    <p>Games, generative tanks and tactile pieces, made at SyberLabs. They run in your browser. <a href="/studio/">All of Studio</a></p>
    <ul class="sy-studio-cards">${studio.map(w => studioCard(w)).join('')}
    </ul>
  </section>

  <section id="contact" class="home-contact" aria-labelledby="contact-title">
    <div class="home-contact__field"><canvas data-visual="field" role="img" aria-label="A field of coupled oscillators falls into step. The letters of SyberLabs appear as the strokes that stay a quarter turn out of phase."></canvas></div>
    <div class="home-contact__copy sy-wrap">
      <h2 id="contact-title">Build what you imagine.</h2>
      <p class="home-contact__lede">We&rsquo;ll help you ship it.</p>
      <p class="home-actions"><a class="sy-btn sy-btn--line" href="${CONSULT}">Book a consultation</a><a class="home-more" href="${CONTACT}">${EMAIL}</a></p>
    </div>
  </section>
</main>
${footer('/')}`;
