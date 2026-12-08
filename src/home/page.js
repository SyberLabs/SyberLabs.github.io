// @ts-check
// The homepage, as HTML. vite.config.js writes it into index.html, so the page is complete without JavaScript;
// src/home/main.js starts the three visuals. CLAUDE.md ("Homepage") has the rules for each part.
import { esc, header, footer, projectRow, studioCard } from '../../projects/project-template.js';
import { CONSULT, CONTACT, EMAIL, projects, studio } from '../../projects/site-data.js';
import { homePrograms } from '../../projects/programs.js';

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

// How SyberWork handles a change: the five steps, in the factory page's words.
const STEPS = [
  ['Propose', 'A model proposes a change and reports its own test result.'],
  ['Check', 'SyberWork runs the checks on the files in the change.'],
  ['Review', 'A separate reviewer examines the change.'],
  ['Approve', 'A person approves it.'],
  ['Publish', 'The change is published after that approval.'],
];

// The hero: the gyre with the wordmark, the line, the three ways in and the one action (CLAUDE.md, "Homepage").
const hero = () => `<section class="home-hero" aria-labelledby="home-title">
    <picture class="home-hero__art">
      <source media="(max-width: 600px)" srcset="/hero/gyre-portrait.jpg">
      <img src="/hero/gyre.jpg" width="1280" height="720" alt="" fetchpriority="high">
    </picture>
    <div class="home-hero__copy sy-wrap">
      <h1 id="home-title"><span class="home-hero__brand" data-text="SyberLabs">SyberLabs</span><span class="home-hero__line">Construct possibility.</span></h1>
      <ul class="home-triad" aria-label="SyberLabs">
        <li><a href="#products">Products</a></li><li><a href="/studio/">Studio</a></li><li><a href="/research/">Research</a></li>
      </ul>
      <p class="home-lede">SyberLabs is a studio for AI software and generative worlds.</p>
      <p class="home-actions"><a class="sy-btn sy-btn--light" href="${CONSULT}">Book a consultation</a></p>
    </div>
  </section>`;

export const renderHome = () => `${header('', '/')}
<main id="main" class="home">
${hero()}

  <section id="products" class="home-part sy-wrap" aria-labelledby="products-title">
    <h2 id="products-title">Products</h2>
    <ul class="sy-project-rows">${projects.map(projectRow).join('')}</ul>
  </section>

  <section id="how" class="home-part sy-wrap" aria-labelledby="how-title">
    <h2 id="how-title">How SyberWork handles a change</h2>
    <ol class="home-steps">${STEPS.map(([name, what]) => `
      <li><b>${name}</b> <span>${what}</span></li>`).join('')}
    </ol>
    <p><a href="/factory/">The six steps in detail</a></p>
  </section>

  <section id="proof" class="home-part sy-wrap" aria-labelledby="proof-title">
    <h2 id="proof-title">Test results</h2>
    <div class="home-proof">${recordedRun(syberwork)}${attestFigure()}
    </div>
    <p id="partners" class="home-note"><b>GitHits.</b> We built a Python client and a Claude Code integration for its code search. <a href="/services/#partnerships">Design partnerships</a></p>
  </section>

  <section id="programs" class="home-part sy-wrap" aria-labelledby="programs-title">
    <h2 id="programs-title">Programs</h2>
    <p>The five areas SyberLabs works in. <a href="/research/">What you can open in each</a></p>
    <ul class="home-list home-list--programs">${homePrograms()}
    </ul>
  </section>


  <section id="studio" class="home-part sy-wrap" aria-labelledby="studio-title">
    <h2 id="studio-title">Studio</h2>
    <p>Games, generative tanks and tactile pieces, made at SyberLabs. They run in your browser. <a href="/studio/">All of Studio</a></p>
    <ul class="sy-studio-cards">${studio.map(w => studioCard(w)).join('')}
    </ul>
  </section>

  <section id="contact" class="home-contact" aria-labelledby="contact-title">
    <div class="home-contact__copy sy-wrap">
      <h2 id="contact-title">Build what you imagine.</h2>
      <p class="home-contact__lede">We&rsquo;ll help you ship it.</p>
      <p class="home-actions"><a class="sy-btn sy-btn--line" href="${CONSULT}">Book a consultation</a><a class="home-more" href="${CONTACT}">${EMAIL}</a></p>
    </div>
  </section>
</main>
${footer('/')}`;
