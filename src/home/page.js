// @ts-check
import { esc, footer, header, icon } from '../../projects/project-template.js';

// Projected from core.floor.v1 at 461c80e, one policy, one file per case.
// The source directory is abbreviated for display. No customer data or live evaluation.
const cases = [
  {
    'caseId': 19,
    'path': '…/passes.py',
    'review': 'auto'
  },
  {
    'caseId': 7,
    'path': '.github/workflows/ci.yml',
    'review': 'direction'
  },
  {
    'caseId': 30,
    'path': 'KEY.PEM',
    'review': 'keys'
  }
];

const explanations = new Map([
  ['auto', 'The Python file matches no protected path. Normal review still applies.'],
  ['direction', 'This workflow changes what runs in CI. A person must review the change.'],
  ['keys', 'The policy protects private key files, even when the extension is uppercase. The owner must decide.'],
]);

function examples() {
  const rows = cases.map(({ path, review, caseId }) => `
    <details class="rule" name="example"${caseId === 7 ? ' open' : ''}>
      <summary><code>${esc(path)}</code><span>${esc(review)}</span>${icon('arrow', 16)}</summary>
      <p>${esc(explanations.get(review))}</p>
    </details>`).join('');
  return `<section class="sample" id="evidence" aria-labelledby="example-title">
    <div class="sample-head"><span class="sy-eyebrow">SyberCore</span><code>core.floor.v1</code></div>
    <h2 id="example-title">Who reviews this file?</h2>
    <p class="sy-body">Choose a file to see why its review rule applies.</p>
    <div class="rules">${rows}</div>
    <p class="sy-small">Three test cases from one example policy. Your rules can differ. The strictest match wins. No rule grants permission to merge.</p>
  </section>`;
}

const steps = [
  ['Request', 'Describe the task and the tests a change must pass.'],
  ['Plan check', 'Check the proposed files against the repository’s rules.'],
  ['Build', 'An agent prepares a candidate change in a separate workspace.'],
  ['Test', 'Run the agreed checks against that exact revision.'],
  ['Review', 'Inspect the diff, test results and required approvals.'],
  ['Merge', 'Confirm the approved revision still matches before merging.'],
];

export const renderHome = () => `${header('', '/')}
<main id="main" class="home sy-wrap">
  <div class="intro">
    <div>
      <p class="sy-eyebrow">Coding agent evaluation</p>
      <h1>Which agent would you trust with your next pull request?</h1>
      <p class="sy-body-lg">Compare agents on changes your team has already shipped. See which patches pass your tests, where they fail and what a verified change costs.</p>
      <div class="sy-actions">
        <a class="sy-btn sy-btn--solid" href="#how">See how checks work ${icon('arrow', 18)}</a>
        <a href="#pilot">See the pilot scope</a>
      </div>
    </div>
    ${examples()}
  </div>
  <div id="products" class="pair">
    <section>
      <p class="sy-eyebrow">Review rules</p>
      <h2><a href="/sybercore/">SyberCore ${icon('arrow', 26)}</a></h2>
      <p class="sy-body-lg">Find out which files need a person’s approval before running any code. The library checks paths offline using your repository’s rules.</p>
    </section>
    <section>
      <p class="sy-eyebrow">Agent runs</p>
      <h2><a href="/syber/">Syber ${icon('arrow', 26)}</a></h2>
      <p class="sy-body-lg">Follow a coding task from request to review. Check the proposed change against the tests and inspect the results before you merge.</p>
    </section>
  </div>
  <section id="how" class="walk">
    <h2>How a Syber job runs</h2>
    <ol>${steps.map(([name, text]) => `<li><strong>${name}</strong>${text}</li>`).join('')}</ol>
    <a href="/syber/">Explore the workflow ${icon('arrow', 18)}</a>
  </section>
  <div class="pair">
    <section id="limits">
      <h2>What’s available today</h2>
      <p class="sy-body-lg">We test on SyberLabs repositories with a Linux sandbox. Our meter covers Anthropic usage. SyberCore has no public release yet. We have no verified savings figure to report.</p>
    </section>
    <section id="pilot">
      <p class="sy-eyebrow">Syber Proof · Proposed pilot</p>
      <h2>Compare agents in two weeks</h2>
      <p class="sy-body-lg">Pick 30 to 60 past pull requests and three or four agents. We’ll agree on hidden tests and a budget before running in your environment. The report would include failures, costs and a recommendation.</p>
      <a href="/services/#inquiry">Review the evaluation method ${icon('arrow', 18)}</a>
    </section>
  </div>
  <section id="company">
    <h2>About SyberLabs</h2>
    <p class="sy-body">We build tools to check code written by AI agents. Our work starts with a simple question. Can another engineer verify the change?</p>
  </section>
</main>
${footer('/')}`;
