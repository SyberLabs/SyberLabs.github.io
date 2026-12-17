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
 *   deprecated?: { title: string, note: string, map: [string, string][] },
 * }} Project
 */

// The company inbox, kept for legal/privacy notices. Primary conversion across the site is Mateo's calendar.
export const EMAIL = 'syberlabs.support@gmail.com';
export const CONTACT = `mailto:${EMAIL}`;
// Book time with Mateo opens the live calendar booking page (mateo/interview/, workers/interview/).
export const BOOK = '/mateo/interview/';
export const CONSULT = BOOK;
// RISE in Claude (CLAUDE.md, "Homepage"): its listing in Claude's connector directory, published by SyberLabs on
// December 11, 2026, and the app itself.
export const RISE_IN_CLAUDE = {
  directory: 'https://claude.ai/directory/2dbae130-b638-4b54-9876-ce2899814324',
  app: 'https://rise.syberlabs.io/',
};
// The one person the site names (CLAUDE.md, "The founder"). `open` and `action` are said on /mateo/ only.
export const FOUNDER = {
  name: 'Mateo Robles',
  role: 'Founder',
  href: '/mateo/',
  open: 'Open to roles anywhere, remote or on-site',
  action: 'Interview Mateo',
};
// Private repositories that public pages name. A page linking one carries PRIVATE_NOTE, and its product is not
// called public source (scripts/qa.mjs; CLAUDE.md, "Sources a reader can open").
export const PRIVATE_REPOS = ['attest', 'syber', 'bus', 'botforce'];
export const PRIVATE_NOTE = 'Private repository; authorized access required.';

// The header row (MasterMind RFC-0009 IA): SyberCore, Syber, Projects (the homepage's live projects), Evidence, Research, and one direct CTA: book time with Mateo.
// Studio and Founder remain accessible in the footer and the Menu.

export const nav = [
  { id: 'sybercore', label: 'SyberCore', href: '/sybercore/' },
  { id: 'syber', label: 'Syber', href: '/syber/' },
  { id: 'work', label: 'Projects', href: '/#work' },
  { id: 'evidence', label: 'Evidence', href: '/#evidence' },
  { id: 'research', label: 'Research', href: '/research/' },
];

// Studio: the work SyberLabs makes to be played and looked at (CLAUDE.md, "Studio"). Each wing keeps its own page and
// its own look; the homepage's Studio strip and /studio/ both read this list. Every line comes from the wing's own page.
export const studio = [
  { slug: 'games', name: 'Games', href: '/games/', image: '/studio/games.webp',
    note: 'Escaped Specimens: the browser games that got out of SyberLabs. Desktop or phone.' },
  { slug: 'fishtanks', name: 'Fishtanks', href: '/fishtanks/', image: '/studio/fishtanks.webp',
    note: 'Interactive tanks, each about one deep concept, and the film The Generative Principle.' },
  { slug: 'satisfactions', name: 'Satisfactions', href: '/satisfactions/', image: '/studio/satisfactions.webp',
    note: 'Fifteen small things that can be finished, in three rounds of five. Sound on.' },
];

export const workWithUs = { label: 'Book with Mateo', href: BOOK };

/** @type {Link[]} */
export const footerLinks = [
  { label: 'Studio', href: '/studio/' },
  { label: 'Founder', href: FOUNDER.href },
  { label: 'Book a call', href: BOOK },
  { label: 'Services', href: '/services/' },
  { label: 'GitHub', href: 'https://github.com/SyberLabs', external: true },
  { label: 'Privacy', href: '/privacy/' },
  { label: 'Staff sign in', href: '/admin/' },
];

/** @type {Project[]} */
export const projects = [
  {
    // Deprecated (RFC 0009; CLAUDE.md, "SyberWork's deprecation notice"): the page is a noindex notice that keeps the
    // recorded run as earlier history. The homepage still reads `run` for its Evidence section.
    slug: 'syberwork', number: '01', name: 'SyberWork', category: 'Deprecated', accent: '#0297de',
    reflects: 'SyberLabs/SyberWork@208eaf6 · verified 2026-10-05',
    pageTitle: 'SyberWork is deprecated',
    headline: 'SyberWork is deprecated. Its rules continue in SyberCore and its jobs in Syber.',
    intro: 'SyberWork was the first open-source runtime SyberLabs built for checking AI-written changes. The repository stays public under Apache 2.0 and receives no new features.',
    status: { kind: 'wip', label: 'Deprecated' },
    primary: { label: 'From SyberWork to SyberCore', href: '/sybercore/#from-syberwork' },
    secondary: { label: 'Syber', href: '/syber/' },
    ghost: { label: 'SyberWork’s source', href: 'https://github.com/SyberLabs/SyberWork' },
    deprecated: {
      title: 'What replaces each part',
      note: 'Syber’s production builder still runs SyberWork’s Build Thread, pinned to one commit, inside its sandbox. A builder of Syber’s own is in progress.',
      map: [
        ['Canonical JSON and the event hash chain', 'SyberCore core.canonical.v1 and core.event.v1'],
        ['Admission rules and path classes', 'SyberCore core.floor.v1'],
        ['Build Thread (syberlabs start, propose, check, accept)', 'A Syber job'],
        ['Contract studio, console, connectors, HMAC witness and Ed25519 head signature', 'No successor yet. Pin the SyberWork commit you have tested.'],
      ],
    },
    run: { title: 'SyberWork rejected a patch that claimed to pass.',
      note: 'Build Thread example, 5 October 2026. Python 3.11 and Git, offline, without a model.',
      command: 'PYTHONPATH=. python examples/build_thread.py',
      output: '{\n  "context": ["tests/test_report.py:1-7", "src/report.py:1-2"],\n  "model": {\n    "candidate": "c1",\n    "claimed": { "tests": "passed", "confidence": 0.97 },\n    "verdict": "candidate_check_failed:tests",\n    "accept": "denied:candidate_check_failed:tests"\n  },\n  "patch": {\n    "candidate": "c2",\n    "verdict": "all_checks_passed",\n    "accept": "succeeded",\n    "branch": "refs/heads/syberlabs/e643ed26",\n    "commit": "7c606ae8f44f3f999c010799e1d2fdcee1166011"\n  },\n  "working_tree_and_main_untouched": true,\n  "resumed": { "status": "complete", "accepted": "c2", "events": 18, "chain_valid": true },\n  "replay_under_v2": ["candidate_check_missing:lint", "candidate_check_missing:lint"]\n}\nbuild-thread complete',
      caption: 'SyberWork rejected c1 and accepted c2. Adding a required lint check on replay disqualified both.' },
    evidence: [
      ['tested', 'Twenty-three golden conformance traces, a clean-install release gate and CI green on CPython 3.11 to 3.13.'],
      ['not yet', 'Runs on one machine. No outside project used the SDK at the recorded revision. The three-fixture pilot was too small to compare models and patches.'],
    ],
    facts: [
      ['Stage', 'Open-source runtime and SDK, version 0.1.0, wheel verified'],
      ['Technology', 'Python 3.11+ with no runtime dependencies, SQLite, pytest; Docker files for the console'],
      ['License', 'Apache 2.0'],
      ['Source', { label: 'github.com/SyberLabs/SyberWork', href: 'https://github.com/SyberLabs/SyberWork' }],
    ],
  },
  {
    slug: 'attest', number: '02', name: 'Attest', category: 'Documentation testing', accent: '#0297de',
    reflects: 'SyberLabs/attest@274b8e7 · verified 2026-11-05',
    pageTitle: 'Attest: Runs Every Step in Your Docs',
    headline: 'Runs every step in your docs and marks the ones that fail.',
    intro: 'Attest runs shell commands and browser steps from a README or spec. It marks each step proven, stale, broken, unverifiable or skipped and shows the evidence.',
    status: { kind: 'wip', label: 'Private source · early' },
    primary: { label: 'Book time with Mateo', href: BOOK },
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
      ['Works with', { label: 'Syber', href: '/syber/' }],
      ['License', 'MIT, declared in pyproject.toml'],
      ['Source', `github.com/SyberLabs/attest. ${PRIVATE_NOTE}`],
    ],
  },
];

// The Menu. A group title is one word: project-template.js builds an element id from it.
/** @type {{ title: string, items: MenuItem[] }[]} */
export const siteMap = [
  { title: 'Products', items: [
    { label: 'SyberCore', note: 'Apache 2.0 open verification kernel, offline and deterministic', href: '/sybercore/' },
    { label: 'Syber', note: 'BYOC AI code control plane with sandboxed builds and proof', href: '/syber/' },
    { label: 'Prism', note: 'Routes work to agents by measured outcomes. In development', href: '/research/prism/' },
    { label: 'SyberWork', note: 'Deprecated. What replaces each part', href: '/projects/syberwork/' },
    { label: 'Attest', note: 'Runs every step in your docs', href: '/projects/attest/' },
    { label: 'The factory', note: 'How SyberWork handles one code change', href: '/factory/' },
  ] },
  { title: 'Studio', items: [
    { label: 'Studio', note: 'Games, Fishtanks and Satisfactions', href: '/studio/' },
    { label: 'Games', note: 'Escaped Specimens: browser games', href: '/games/' },
    { label: 'Fishtanks', note: 'Interactive tanks and a short film', href: '/fishtanks/' },
    { label: 'Satisfactions', note: 'Fifteen tactile scenes with sound', href: '/satisfactions/' },
  ] },
  { title: 'Research', items: [
    { label: 'Programs', note: 'The five areas SyberLabs works in', href: '/research/' },
    { label: 'Driftbench', note: '25 documentation repair tasks', href: '/research/driftbench/' },
  ] },
  { title: 'Company', items: [
    { label: 'Book time with Mateo', note: 'Pick a 30-minute slot directly on Mateo’s calendar', href: BOOK },
    { label: 'Consulting and partnerships', note: 'Builds, pilots and terms', href: '/services/' },
    { label: FOUNDER.name, note: `${FOUNDER.role}. Credits for his projects`, href: FOUNDER.href },
    { label: 'Privacy', note: 'Data collection and retention', href: '/privacy/' },
  ] },
];

