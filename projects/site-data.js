// @ts-check
// Site navigation and product data, read at build time by the homepage, the product pages, the shared header and
// footer, llms.txt and the staff pages. Every product claim comes from its repository at the commit in `reflects`.
// Evidence states: implemented (in code), tested (a named test runs it), measured (numbers under stated
// conditions), deployed (people can reach it). Wording never promotes a claim from one state to the next.

/** @typedef {{ label: string, href: string, external?: boolean }} Link */
/** @typedef {{ label: string, note: string, href: string, external?: boolean }} MenuItem */
/** @typedef {'deployed' | 'measured' | 'tested' | 'implemented' | 'not yet'} EvidenceState */
/**
 * @typedef {{
 *   slug: string, number: string, name: string, category: string, accent: string, reflects: string,
 *   pageTitle: string, headline: string, intro: string, status: { kind: 'wip', label: string },
 *   primary: Link, secondary: Link, ghost?: Link,
 *   run?: { title: string, note: string, command: string, output: string, caption: string },
 *   use?: { title: string, steps: [string, string, string][] },
 *   evidence: [EvidenceState, string][],
 *   facts: [string, string | Link][],
 * }} Project
 */

// The company inbox, the one contact everywhere.
export const EMAIL = 'syberlabs.support@gmail.com';
export const CONTACT = `mailto:${EMAIL}`;
// Book a consultation opens the consultation form (consult/, workers/consult/).
export const CONSULT = '/consult/';
// Book a pilot opens the same form with the pilot topic chosen.
export const PILOT = '/consult/?topic=pilot';
const CONSULT_PILOT = PILOT;
// The one person the site names (CLAUDE.md, "The founder"). `open` and `action` are said on /mateo/ only.
export const FOUNDER = {
  name: 'Mateo Robles',
  role: 'Founder',
  href: '/mateo/',
  open: 'Open to full-time roles in the San Francisco Bay Area',
  action: 'Interview Mateo',
};
// Private repositories that public pages name. A page linking one carries PRIVATE_NOTE, and its product is not
// called public source (scripts/qa.mjs; CLAUDE.md, "Sources a reader can open").
export const PRIVATE_REPOS = ['attest', 'syber', 'bus', 'botforce'];
export const PRIVATE_NOTE = 'Private repository; authorized access required.';

// The header row: the two products, research and the founder, then the one action, `Book a pilot` (CLAUDE.md,
// "December 2026 direction: SyberCore and Syber"). Studio is one link in the footer and one Menu item.
export const nav = [
  { id: 'sybercore', label: 'SyberCore', href: '/sybercore/' },
  { id: 'syber', label: 'Syber', href: '/syber/' },
  { id: 'research', label: 'Research', href: '/research/' },
  { id: 'founder', label: 'Founder', href: FOUNDER.href },
];

export const workWithUs = { label: 'Book a pilot', href: PILOT };

/** @type {Link[]} */
export const footerLinks = [
  { label: 'Contact', href: CONTACT },
  { label: 'Services', href: '/services/' },
  { label: 'Studio', href: '/studio/' },
  { label: 'GitHub', href: 'https://github.com/SyberLabs', external: true },
  { label: 'Privacy', href: '/privacy/' },
  { label: 'Staff sign in', href: '/admin/' },
];

// The two products (CLAUDE.md, "December 2026 direction"). The homepage's cards, the Menu and llms.txt read this.
// Every line comes from SyberLabs/Syber at `reflects` (README.md, core/README.md, lib/factory/).
/** @typedef {{ slug: string, name: string, href: string, tag: string, line: string, data: string[], note?: string }} Product */
const SYBER_AT = 'SyberLabs/Syber@461c80e';
/** @type {Product[]} */
export const products = [
  {
    slug: 'sybercore', name: 'SyberCore', href: '/sybercore/', tag: 'Verification kernel · source not yet public',
    line: 'Computes who must approve an AI-written change from the files it touches, and writes a record any reader can check. No dependencies.',
    data: ['core.canonical.v1 · 512 vectors', 'core.floor.v1 · 5,100 vectors', 'core.event.v1 · 47 vectors', 'core.models.v1 · 167 vectors'],
  },
  {
    slug: 'syber', name: 'Syber', href: '/syber/', tag: 'Sandboxed builder · private source · pilots',
    line: 'Hand Syber a coding job. It builds the change in a sandbox with a per-job token, runs your tests on that exact code, asks a model from a different lab to review it and waits for a person to merge.',
    data: ['sandbox', 'per-job token', 'egress allowlist', 'cross-platform review', 'private-repo bench', 'merged by a person'],
    note: `Source: github.com/SyberLabs/Syber. ${PRIVATE_NOTE}`,
  },
];
export const REFLECTS = `${SYBER_AT} · read 2026-12-17`;

// The first recorded Syber job (CLAUDE.md, "December 2026 direction"). Every field is read from the merge commit in
// the test repository (`git show --stat a81e410`); the repository is private, so nothing links into it.
export const FIRST_JOB = {
  workOrder: 'WO-20261215-d91c6b4bab',
  commit: 'a81e4101',
  title: 'Add divide to calc',
  files: [['calc.py', '+7'], ['tests/test_calc.py', '+11 -1']],
  caption: 'One job, December 14, 2026, on a SyberLabs test repository.',
};

// Three paths and the class core.floor.v1 gives each under Syber's default policy (core/vectors/policies/syber-default.json
// at SYBER_AT). pyproject.toml and KEY.PEM are cases in the floor's 5,100 test vectors; calc.py is the file the first job
// changed, computed with core/js/floor.mjs.
export const FLOOR_EXAMPLES = [
  ['calc.py', 'auto', 'No protected surface touched.'],
  ['pyproject.toml', 'direction', 'CI and the supply chain: what runs with the repository’s secrets, or arrives from outside it.'],
  ['KEY.PEM', 'keys', 'Credentials, money, legal identity, licensing, a production deploy. Matches **/*.pem when case is ignored.'],
];

// How a Syber job runs: who acts at each step (CLAUDE.md, "December 2026 direction"), from Syber's README.
export const JOB_STEPS = [
  ['is-person', 'Request', 'A person', 'A person writes the job in Syber’s control room or from Claude Code.'],
  ['is-machine', 'Plan check', 'Rules', 'Fixed rules check the job’s plan before any code is written.'],
  ['is-agent', 'Build', 'A model', 'A model writes the change in a fresh worktree inside a sandbox. Its token works only for this job, up to a cap.'],
  ['is-machine', 'Test', 'Syber', 'Syber runs the repository’s own tests on the exact commit. The model’s own report that tests pass is not counted.'],
  ['is-agent', 'Review', 'A model from another lab', 'A model from a different lab reviews the change. Syber computes its class from the paths it touches.'],
  ['is-person', 'Merge', 'A person', 'A person merges on GitHub. The record keeps the pull request, the merge commit, who reviewed and who merged.'],
];

// What is not true yet. Each line leaves only when its fact changes (CLAUDE.md, "Wording").
export const LIMITS = [
  'Syber has run on SyberLabs repositories only. No team outside SyberLabs uses it yet.',
  'Syber meters model spend for Anthropic calls only. Other providers are designed and not built.',
  'Syber’s sandbox needs Linux (bubblewrap).',
  'SyberCore’s floor ships in JavaScript. Python repositories call it through Node.',
  'Syber still computes a change’s class with its earlier floor. Moving it onto SyberCore’s floor is in progress.',
  'Cost per merged change is modeled and has not been measured. The first pilot measures it.',
  'A registered placebo check (E13) on SyberLabs’ change-risk data has not run, so no risk result is published here.',
  'SyberCore’s source is in the private Syber repository until it is extracted to a public one.',
];

// The pages under /projects/ that scripts/prerender.mjs writes from this data. Attest's page stays as the record of
// Syber's docs check (CLAUDE.md, "December 2026 direction"); SyberWork's page is the deprecation notice.
/** @type {Project[]} */
export const projects = [
  {
    slug: 'attest', number: '02', name: 'Attest', category: 'Docs check for Syber', accent: '#0297de',
    reflects: 'SyberLabs/attest@274b8e7 · verified 2026-11-05',
    pageTitle: 'Attest: Runs Every Step in Your Docs',
    headline: 'Runs every step in your docs and marks the ones that fail.',
    intro: 'Attest runs shell commands and browser steps from a README or spec. It marks each step proven, stale, broken, unverifiable or skipped and shows the evidence.',
    status: { kind: 'wip', label: 'Private source · early' },
    primary: { label: 'Discuss a pilot', href: CONSULT_PILOT },
    secondary: { label: 'What the pilot covers', href: '/services/#attest-pilot' },
    use: { title: 'Four ways to use it',
      steps: [
        ['01 / Prove', 'Test a doc', 'Run attest prove on Markdown. Commands run in a scratch directory and browser steps run in Chrome.'],
        ['02 / Repair', 'Fix an outdated doc', 'An agent patches the document in a temporary checkout. Attest reruns the browser check before applying the patch.'],
        ['03 / Protect', 'Protect required behaviour', 'Mark required behaviour in a policy file. If the app breaks a promise, Attest flags the code for repair.'],
        ['04 / Spec', 'Build to a spec', 'A failed check creates a ticket. An agent edits a copy of the app. A person approves the tested change.'],
      ] },
    evidence: [
      ['measured', 'At Kane CLI Hack Day on 24 October 2026, Kane verified 31 browser claims with screenshots across 9 documents and 23 turns.'],
      ['measured', 'Two stale labels were Vite’s “Vite + React” and GitHub’s “Security & analysis”.'],
      ['tested', 'Unit tests and red-team cases cover forged approvals, attempts to weaken a protected promise and path-escape attacks on the apply step.'],
      ['not yet', 'Private local CLI. Shell commands run on your machine without a sandbox. No outside production use at the recorded revision.'],
    ],
    facts: [
      ['Stage', 'Command-line tool, version 0.1.0'],
      ['Technology', 'Python 3.11+, OpenAI structured outputs, Kane CLI and Chrome'],
      ['Works with', { label: 'Syber, as its docs check', href: '/syber/#docs-check' }],
      ['License', 'MIT, declared in pyproject.toml'],
      ['Source', `github.com/SyberLabs/attest. ${PRIVATE_NOTE}`],
    ],
  },
];

// The Menu. A group title is one word: project-template.js builds an element id from it.
/** @type {{ title: string, items: MenuItem[] }[]} */
export const siteMap = [
  { title: 'Products', items: [
    { label: 'SyberCore', note: 'Computes which changes a person must approve', href: '/sybercore/' },
    { label: 'Syber', note: 'Builds each job in a sandbox; a person merges', href: '/syber/' },
    { label: 'The first job', note: 'One Syber job from request to merge, recorded', href: '/factory/' },
    { label: 'Attest', note: 'Syber’s docs check', href: '/projects/attest/' },
  ] },
  { title: 'Research', items: [
    { label: 'Programs', note: 'The five areas SyberLabs works in', href: '/research/' },
    { label: 'Driftbench', note: '25 documentation repair tasks', href: '/research/driftbench/' },
  ] },
  { title: 'Company', items: [
    { label: 'Consulting and partnerships', note: 'Builds, pilots and terms', href: '/services/' },
    { label: FOUNDER.name, note: `${FOUNDER.role}. Credits for his projects`, href: FOUNDER.href },
    { label: 'Studio', note: 'Games, Fishtanks and Satisfactions', href: '/studio/' },
    { label: 'Email', note: EMAIL, href: CONTACT },
    { label: 'Privacy', note: 'Data collection and retention', href: '/privacy/' },
  ] },
];
