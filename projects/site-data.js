// Single source of site navigation and project data.
// Read at build time by the homepage (src/home/page.js), the product pages (scripts/prerender.mjs through
// projects/project-template.js) and the shared header and footer (scripts/site-chrome.mjs). No page loads it in
// the browser, except a product page opened in `pnpm dev` (projects/experience-v7.js).
// Every project claim is taken from its repository at the commit named in `reflects` or its public
// page. Evidence states: implemented
// (the behaviour exists in code), tested (a named test exercises it), measured (numbers exist
// under stated conditions), deployed (it runs somewhere people can reach). Nothing is promoted
// from one state to the next by wording.

// One company inbox is the single contact everywhere (site, structured data, product pages). Change it here only.
export const EMAIL = 'syberlabs.support@gmail.com';
export const CONTACT = `mailto:${EMAIL}`;
// Book a consultation opens the consultation form (consult/, workers/consult/). Since December 2, 2026; until then
// it opened an email with the subject "AI consultation".
export const CONSULT = '/consult/';
export const CONSULT_PILOT = '/consult/?topic=pilot';
export const GITHUB = 'https://github.com/SyberLabs';            // the company's organisation
// The one person the site names: its founder (CLAUDE.md, "The founder"). Since December 2, 2026 the site says who
// founded SyberLabs and how to interview him, because his LinkedIn profile sends readers here for his work and the
// site named nobody. His page is mateo/index.html, at /mateo/. His own address, profiles and site appear on that
// page only; every other page carries his name and a link to it. CI fails if they appear anywhere else.
export const FOUNDER = {
  name: 'Mateo Robles',
  role: 'Founder',
  href: '/mateo/',
  // `open` and `action` are said on his own page (/mateo/) and nowhere else: the company's pages sell SyberLabs, and a
  // line saying its founder wants a job, beside Book a consultation, undercuts both (CLAUDE.md, "The founder").
  open: 'Open to full-time roles in the San Francisco Bay Area',
  action: 'Interview Mateo',
};
// SyberLabs repositories that public pages name and that are private: a signed-out visitor gets GitHub's 404 page
// for any address under them. A page that links to one says so with PRIVATE_NOTE, and a product whose repository is
// here does not call itself public source or offer View source (scripts/qa.mjs fails the build on both; CLAUDE.md,
// "Sources a reader can open"). Take a name off this list on the day its repository is made public.
export const PRIVATE_REPOS = ['attest', 'syber', 'bus', 'botforce'];
export const PRIVATE_NOTE = 'Private repository; authorized access required.';

// The header row: products, Studio, research, the founder and one direct contact action. Products is the homepage's
// product list (CLAUDE.md, "Homepage"); Studio is the index of the games, Fishtanks and Satisfactions (CLAUDE.md,
// "Studio"); services and the factory page are in the Menu and the footer.

export const nav = [
  { id: 'products', label: 'Products', href: '/#products' },
  { id: 'studio', label: 'Studio', href: '/studio/' },
  { id: 'research', label: 'Research', href: '/research/driftbench/' },
  { id: 'founder', label: 'Founder', href: FOUNDER.href },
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

export const workWithUs = { label: 'Book a consultation', href: CONSULT };

// The footer carries a few essentials, the contact route and the legal page. It does not repeat the site map: the
// menu (siteMap below) is the header's Menu (the Atlas), a <details> that opens and closes without JavaScript.
export const footerLinks = [
  { label: 'Contact', href: CONTACT },
  { label: 'Services', href: '/services/' },
  { label: 'GitHub', href: GITHUB, external: true },
  { label: 'Privacy', href: '/privacy/' },
  { label: 'Staff sign in', href: '/admin/' },
];

export const agentProjects = [
  ['Syber', 'Answers questions about our repositories and turns coding requests into tested pull requests for review.'],
  ['Bus', 'A draft protocol for agents to hand off tasks through GitHub issues and comments.'],
  ['Botforce', 'A local app where you assign work to specialist bots, chat with them together and inspect their tool calls.'],
];

export const projects = [
  {
    slug: 'syberwork', number: '01', name: 'SyberWork', category: 'Software factory', accent: '#0297de',
    reflects: 'SyberLabs/SyberWork@208eaf6 · verified 2026-10-05',
    pageTitle: 'SyberWork: Tests Every AI-Written Code Change',
    headline: 'Tests every AI-written code change before a person approves it.',
    intro: 'An open-source Python runtime. Agents propose Git commits. SyberWork tests each commit, records the result and waits for a named reviewer to accept it.',
    status: { kind: 'wip', label: 'Work in progress' },
    primary: { label: 'View source', href: 'https://github.com/SyberLabs/SyberWork', external: true },
    secondary: { label: 'Discuss a pilot', href: CONSULT_PILOT },
    ghost: { label: 'Build Thread in ten minutes', href: 'https://github.com/SyberLabs/SyberWork/blob/main/docs/BUILD_THREAD.md' },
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
      ['Works with', { label: 'SyberWork', href: '/projects/syberwork/' }],
      ['License', 'MIT, declared in pyproject.toml'],
      ['Source', `github.com/SyberLabs/attest. ${PRIVATE_NOTE}`],
    ],
  },
];

// The Menu (the Atlas): every product, the research, the company's ways of working with customers, and the account
// and legal routes. A group title is one word: project-template.js builds an element id from it.
export const siteMap = [
  { title: 'Products', items: [
    { label: 'SyberWork', note: 'Tests AI-written code before a person approves it', href: '/projects/syberwork/' },
    { label: 'Attest', note: 'Runs every step in your docs', href: '/projects/attest/' },
    { label: 'The factory', note: 'How SyberWork handles one code change', href: '/factory/' },
  ] },
  { title: 'Studio', items: [
    { label: 'Games', note: 'Escaped Specimens: browser games', href: '/games/' },
    { label: 'Fishtanks', note: 'Interactive tanks and a short film', href: '/fishtanks/' },
    { label: 'Satisfactions', note: 'Fifteen tactile scenes with sound', href: '/satisfactions/' },
  ] },
  { title: 'Research', items: [
    { label: 'Driftbench', note: '25 documentation repair tasks', href: '/research/driftbench/' },
  ] },
  { title: 'Company', items: [
    { label: 'Consulting and partnerships', note: 'Builds, pilots and terms', href: '/services/' },
    { label: FOUNDER.name, note: `${FOUNDER.role}. Credits for his projects`, href: FOUNDER.href },
    { label: 'Email', note: EMAIL, href: CONTACT },
    { label: 'Privacy', note: 'Data collection and retention', href: '/privacy/' },
  ] },
];

