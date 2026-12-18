// @ts-check
// Vite writes the complete homepage at build time. Only copying the prompt needs JavaScript.
import { esc, footer, header, icon } from '../../projects/project-template.js';
import { BOOK, FOUNDER, projects, RISE_IN_CLAUDE } from '../../projects/site-data.js';

const rise = () => `  <section id="rise" class="home-product" aria-labelledby="home-title">
    <div>
      <h1 id="home-title">RISE <em>in Claude</em></h1>
      <p class="sy-body-lg">Turn a Claude answer into a short reading. Press Play in the chat to hear it aloud as the words appear over moving images.</p>
      <div class="sy-actions">
        <a class="sy-btn sy-btn--solid" href="${RISE_IN_CLAUDE.directory}" rel="noopener" aria-label="Add RISE in Claude from the connector directory">Add RISE in Claude${icon('external', 18)}</a>
        <a class="home-link" href="${RISE_IN_CLAUDE.app}" rel="noopener">Open RISE${icon('external', 18)}</a>
      </div>
      <div class="prompt">
        <div class="prompt__head">
          <p class="sy-eyebrow">Try this in Claude</p>
          <button type="button" data-copy hidden>Copy prompt</button>
        </div>
        <p id="prompt-text">Use RISE to explain how a black hole bends light from a distant star.</p>
        <p class="sy-small" role="status" data-feedback></p>
      </div>
    </div>
    <figure class="reading">
      <img src="/mateo/work/rise-composer.webp" width="960" height="540" fetchpriority="high" alt="Two lines of a poem framed by ribbons of violet light in the RISE player.">
      <figcaption class="sy-small">A poem playing in the RISE web app.</figcaption>
    </figure>
  </section>`;

// Use the product page’s offline example so the results stay tied to the published output.
const testResults = new Map([['all_checks_passed', 'Passed'], ['candidate_check_failed:tests', 'Failed']]);
const decisions = new Map([['succeeded', 'Accepted'], ['denied:candidate_check_failed:tests', 'Rejected']]);
/** @param {{ candidate: string, verdict: string, accept: string, claimed?: { tests: string } }} change */
function resultRow(change) {
  const result = testResults.get(change.verdict);
  const decision = decisions.get(change.accept);
  if (!result || !decision) throw new Error('homepage: unexpected SyberWork result');
  return `
          <tr>
            <th scope="row"><code>${esc(change.candidate)}</code></th>
            <td class="claim">${change.claimed ? esc(change.claimed.tests) : 'No claim'}</td>
            <td>${result}</td>
            <td class="${decision.toLowerCase()}">${decision}</td>
          </tr>`;
}

function syberwork() {
  const project = projects.find(p => p.slug === 'syberwork');
  if (!project?.run) throw new Error('homepage: missing SyberWork run');
  const { output } = project.run;
  const { model, patch } = JSON.parse(output.slice(0, output.lastIndexOf('}') + 1));
  const href = `/projects/${project.slug}/`;
  return `  <section id="syberwork" class="home-product" aria-labelledby="syberwork-title">
    <div>
      <h2 id="syberwork-title">SyberWork</h2>
      <p class="sy-body-lg">Test a coding agent’s commit before you approve it. SyberWork runs your checks locally in a temporary Git worktree.</p>
      <p class="sy-body">The worktree shares your machine’s permissions. Use a separate sandbox for untrusted code.</p>
      <div class="sy-actions">
        <a class="sy-btn sy-btn--line" href="${href}">Run local checks${icon('arrow', 18)}</a>
        <a class="home-link" href="/services/">Explore a paid evaluation${icon('arrow', 18)}</a>
      </div>
    </div>
    <div class="run">
      <table>
        <caption>Recorded offline test</caption>
        <thead>
          <tr><th scope="col">Patch</th><th scope="col">Claim</th><th scope="col">Tests</th><th scope="col">Decision</th></tr>
        </thead>
        <tbody>${resultRow(model)}${resultRow(patch)}
        </tbody>
      </table>
      <p class="sy-small">Sample patches, no live model. <a href="${href}#run-title">See full output</a></p>
    </div>
  </section>`;
}

const founder = () => `  <section id="mateo" class="home-founder" aria-labelledby="founder-title">
    <img src="/mateo/mateo-robles-320.webp" width="84" height="84" loading="lazy" alt="">
    <div>
      <h2 id="founder-title">${esc(FOUNDER.name)}</h2>
      <p class="sy-body">SyberLabs co-founder. Mateo led product decisions for RISE Composer and makes <a id="art" href="${FOUNDER.href}#engines">generative art</a>.</p>
    </div>
    <div class="sy-actions">
      <a class="home-link" href="${FOUNDER.href}">Work &amp; résumés${icon('arrow', 18)}</a>
      <a class="home-link" href="${BOOK}">Interview Mateo${icon('arrow', 18)}</a>
    </div>
  </section>`;

export const renderHome = () => `${header('', '/')}
<main id="main" class="home sy-wrap">
  <div id="products">
${rise()}
${syberwork()}
  </div>
${founder()}
</main>
${footer('/')}`;
