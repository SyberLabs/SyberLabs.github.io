// @ts-check
// /syber/, written into syber/index.html at build time (vite.config.js). Every line comes from README.md and
// lib/factory/ in SyberLabs/Syber at the commit in REFLECTS (CLAUDE.md, "December 2026 direction"). The repository is
// private, so the page names files as text and links nothing under it.
import { esc, header, footer } from '../../projects/project-template.js';
import { PILOT, PRIVATE_NOTE, REFLECTS } from '../../projects/site-data.js';
import { attestFigure, jobSteps, limitsList, receipt } from './parts.js';

// The security model: each control and the file in SyberLabs/Syber that implements it.
const SECURITY = [
  ['Per-job token', 'The builder gets a token that works only against Syber’s local key proxy, only while its job runs and only up to a request cap. Syber’s model keys and GitHub token never reach it.', 'lib/factory/key-proxy.mjs'],
  ['Sandbox', 'The builder runs in a bubblewrap sandbox: the system read-only, its worktree and home writable, and none of Syber’s environment, data or other code in view.', 'lib/factory/sandbox.mjs'],
  ['Egress allowlist', 'The sandbox has no network of its own. A per-job gateway connects it to the key proxy and to the servers on an allowlist, never to a private address, and records every refusal.', 'lib/factory/egress.mjs'],
  ['Git out of reach', 'The job’s git directory sits outside the sandbox. Git runs with no hooks, credential helper or configured remote, and the push goes to the address Syber computed.', 'lib/factory/git.mjs'],
  ['Commit checks', 'Syber refuses a commit that contains its model key (secret_in_diff) or adds a submodule pointer (nested_repo).', 'lib/factory/git.mjs'],
  ['Guard', 'A hook blocks pushes, remotes, credential reads, deploys and writes outside the worktree. It is defense in depth; the sandbox is the boundary.', 'lib/factory/guard.mjs'],
  ['Computed class', 'Syber computes the class from the paths touched, counting a rename at both paths. CI workflows, dependency manifests and repository rules never merge themselves.', 'lib/factory/floor.mjs'],
  ['Cross-platform review', 'A model from OpenAI reviews each change that a Claude model built. Without the reviewer’s key, nothing merges itself.', 'lib/factory/reviewer.mjs'],
  ['A person merges', 'With self-merge switched off, the runner stops at the pull request and waits for a person.', 'lib/factory/runner.mjs'],
  ['Fails closed', 'If the sandbox, the network probe or the builder’s settings fail at startup, the factory stays off. Syber never falls back to an unsandboxed builder.', 'lib/factory/runtime.mjs'],
];

const hero = () => `<section class="sy-product__hero sy-wrap" aria-labelledby="page-title">
    <nav class="sy-crumbs" aria-label="Breadcrumb"><ol><li><a href="/">SyberLabs</a></li><li><a href="/#products">Products</a></li><li><span aria-current="page">Syber</span></li></ol></nav>
    <p class="sy-product__tag"><span class="sy-badge sy-badge--wip">Private source · pilots</span><span>Sandboxed builder</span></p>
    <h1 id="page-title">Hand Syber a coding job. A person decides if it merges.</h1>
    <p class="sy-product__lede">Syber builds each job in a sandbox with its own short-lived token, runs the repository’s tests on that exact code, gets a review from a model of a different lab and waits for a person to merge. The record keeps who reviewed and who merged.</p>
    <p class="home-actions"><a class="sy-btn sy-btn--solid" href="${PILOT}">Book a pilot</a><a class="home-more" href="/factory/#first-run">Watch the first job</a></p>
  </section>`;

const job = () => `
  <section id="first-job" class="home-part sy-wrap" aria-labelledby="job-title">
    <h2 id="job-title">The first job</h2>
    <p>Syber added a divide function and its tests to a SyberLabs test repository. A person reviewed and merged the pull request.</p>${receipt()}
  </section>

  <section id="how" class="home-part sy-wrap" aria-labelledby="how-title">
    <h2 id="how-title">How a job runs</h2>${jobSteps()}
  </section>`;

const security = () => `
  <section id="security" class="home-part sy-wrap" aria-labelledby="security-title">
    <h2 id="security-title">Security model</h2>
    <p>The builder holds nothing worth stealing, and only Syber’s runner can push, open a pull request or merge.</p>
    <dl class="sy-security">${SECURITY.map(([name, what, file]) => `
      <div><dt>${esc(name)}</dt><dd>${esc(what)} <code>${esc(file)}</code></dd></div>`).join('')}
    </dl>
    <p class="sy-small">Files in SyberLabs/Syber. ${PRIVATE_NOTE}</p>
  </section>`;

const stations = () => `
  <section id="stations" class="home-part sy-wrap" aria-labelledby="stations-title">
    <h2 id="stations-title">Stations</h2>
    <p>A station is a check Syber runs on a job. Two are built: the repository’s own tests on the exact commit, and the cross-platform review. On the first job a person reviewed the change.</p>
    <h3 id="docs-check">Docs check</h3>
    <p><a href="/projects/attest/">Attest</a> runs each step in a document and marks what fails. It is a separate command-line tool today; running it as a Syber station is planned.</p>${attestFigure()}
    <h3 id="bench">Bench</h3>
    <p>Syber’s bench turns a repository’s merged pull requests into tasks whose hidden checks are that pull request’s own tests, each run from the commit it merged onto. A 25-task set mined from SyberLabs repositories exists. No measured run is published yet.</p>
  </section>`;

const tail = () => `
  <section id="limits" class="home-part sy-wrap" aria-labelledby="limits-title">
    <h2 id="limits-title">Not yet</h2>${limitsList(['Syber ', 'Syber’s', 'Cost'])}
    <ul class="sy-limits">
      <li>Syber’s production builder runs SyberWork’s Build Thread, pinned to one commit, inside the sandbox. A builder of Syber’s own is in progress.</li>
      <li>Prism, which would route each job to a model by measured outcomes, is not built into Syber. <a href="/research/prism/">Prism</a></li>
    </ul>
    <dl class="sy-facts">
      <div><dt>Source</dt><dd>github.com/SyberLabs/Syber. ${PRIVATE_NOTE}</dd></div>
      <div><dt>Technology</dt><dd>Node.js, bubblewrap on Linux, Claude Code to build, OpenAI to review, a GitHub App to open pull requests</dd></div>
      <div><dt>Reflects</dt><dd>${esc(REFLECTS)}</dd></div>
    </dl>
  </section>`;

export const renderSyber = () => `${header('syber', '/syber/')}
<main id="main" class="sy-product">
${hero()}
${job()}
${security()}
${stations()}
${tail()}
</main>
${footer('/syber/')}`;
