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
export const PRIVATE_REPOS = ['RISE', 'attest', 'grokcell-execution'];
export const PRIVATE_NOTE = 'Private repository; authorized access required.';

// The header row: products, research, services, the founder and one direct contact action. Products is the
// homepage's product list (CLAUDE.md, "Homepage"); the factory page is in the Menu.

export const nav = [
  { id: 'products', label: 'Products', href: '/#products' },
  { id: 'research', label: 'Research', href: '/research/' },
  { id: 'services', label: 'Services', href: '/services/' },
  { id: 'founder', label: 'Founder', href: FOUNDER.href },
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

export const projects = [
  {
    slug: 'syberwork', number: '01', name: 'SyberWork', category: 'Software factory', accent: '#0297de',
    reflects: 'SyberLabs/SyberWork@208eaf6 · verified 2026-10-05',
    pageTitle: 'SyberWork: Tests Every AI-Written Code Change',
    headline: 'Tests every AI-written code change before a person approves it.',
    intro: 'SyberWork is an open-source Python runtime for AI agents that write, test and repair code. It runs the checks on every change itself. Rules define the allowed steps, a named person approves the work, and a hash-chained log records what was proposed, checked, approved and done.',
    summary: 'Build Thread is the part that handles code changes in a Git repository. It runs the checks before accepting a change, whatever the model says about its own tests. Each action carries a unique key so it cannot run twice, and its result is checked afterwards.',
    status: { kind: 'wip', label: 'Work in progress' },
    primary: { label: 'View source', href: 'https://github.com/SyberLabs/SyberWork', external: true },
    secondary: { label: 'Discuss a pilot', href: CONSULT_PILOT },
    ghost: { label: 'Build Thread in ten minutes', href: 'https://github.com/SyberLabs/SyberWork/blob/main/docs/BUILD_THREAD.md' },
    why: { title: 'Why check each proposed step?',
      paragraphs: [
        'When an AI proposes an action, people need to know who approved it, what evidence supported it and whether it succeeded. SyberWork checks each proposal against rules controlled by the system running it.',
        'The rules define what may happen and who can approve it. If a proposal breaks a rule, SyberWork refuses it and records the reason and the rule used. The same checks can apply to a purchase order or a code change.',
      ] },
    use: { title: 'Build Thread: review one code change', note: 'Python 3.11+ and git. No account, no model and no network required.',
      steps: [
        ['01 / init', 'Name your checks', 'syberlabs init writes a contract into .syberlabs/ and guesses the test command. When it cannot, it writes a check that fails until you name one, so an unchecked change never looks accepted.'],
        ['02 / start', 'Open a thread', 'A thread tracks one change to one repository and names the files it may affect. It records and checks the starting Git commit.'],
        ['03 / propose', 'Keep proposed edits separate', 'Your edit, a coding tool’s edit, or an automated search result is saved as a separate Git commit for review. It does not change your working files.'],
        ['04 / check', 'SyberWork runs the checks', 'Checks run against the exact proposed files. The record keeps their exit codes, how long they took and hashes of their output.'],
        ['05 / accept and publish', 'Accept the change, then choose what to publish', 'Accept updates one branch only if it still points to the expected commit. Pushing code, opening a pull request and publishing each require a separate allowed action, with duplicate prevention and recovery checks.'],
      ] },
    run: { title: 'The change claimed its tests passed. SyberWork ran them and they failed.',
      note: 'The repository’s own Build Thread example, run on 2026-10-05 from SyberWork@208eaf6 with Python 3.11 and git. No model, no network.',
      command: 'PYTHONPATH=. python examples/build_thread.py',
      output: '{\n  "context": ["tests/test_report.py:1-7", "src/report.py:1-2"],\n  "model": {\n    "candidate": "c1",\n    "claimed": { "tests": "passed", "confidence": 0.97 },\n    "verdict": "candidate_check_failed:tests",\n    "accept": "denied:candidate_check_failed:tests"\n  },\n  "patch": {\n    "candidate": "c2",\n    "verdict": "all_checks_passed",\n    "accept": "succeeded",\n    "branch": "refs/heads/syberlabs/e643ed26",\n    "commit": "7c606ae8f44f3f999c010799e1d2fdcee1166011"\n  },\n  "working_tree_and_main_untouched": true,\n  "resumed": { "status": "complete", "accepted": "c2", "events": 18, "chain_valid": true },\n  "replay_under_v2": ["candidate_check_missing:lint", "candidate_check_missing:lint"]\n}\nbuild-thread complete',
      caption: 'The provider claimed c1 passed its tests with 0.97 confidence, but checks run on its exact files failed, so SyberWork rejected it. Candidate c2 passed all checks. It was accepted by updating one branch only after confirming the branch had not changed (compare-and-swap). The working files and main branch were untouched. The thread resumed from a valid 18-event history. Replaying that history with a new lint-check requirement shows both candidates would be rejected for the missing check.' },
    design: { title: 'How it is built',
      items: [
        ['Separate the core from the app', 'The reusable syberlabs package defines the rules, proposal interface and in-memory Session. It uses a fixed JSON format and a hash-linked event history. The syberwork app adds storage, a web API, command-line tools, a console and connectors. The core never imports the app.'],
        ['A verifiable event chain', 'Every case event is hashed into a chain with a canonical-JSON digest and rule id beside it, an HMAC witness, an Ed25519 signature of the chain head, and an append-only transparency log kept in a separate file by a witness process that holds the key.'],
        ['A fixed format for exchanging work records', 'Fifteen JSON schemas define work rules, observations, proposals, approval decisions, actions, outcome checks and rule changes. The protocol is sdk.syberlabs.space/v0alpha1, with a format checker and reference event sequences.'],
        ['Plan checks and review rule changes', 'The compiler turns the work rules into ordered steps, approval checks, completion checks and form fields. Replay shows how changed rules would apply to recorded history without calling a model, changing a destination or fetching live data.'],
        ['Separate proposals from execution', 'A planner receives the objective, allowed actions, work rules, history and completion criteria, then proposes one action. It cannot execute the action. It can run through an HTTPS service or a local loopback address.'],
        ['Prevent duplicate writes', 'Executors send writes with unique request keys and conditions that prevent duplicates or outdated changes, then record the receipt. If the outcome is uncertain, it stays marked uncertain rather than being retried blindly.'],
      ] },
    evidence: [
      ['tested', 'Twenty-three golden conformance traces, a clean-install release gate and CI green on CPython 3.11 to 3.13.'],
      ['measured', 'On one development machine with the default SQLite sync: explain.allowed median 3.8 µs, complete_case median 37.4 ms, chain verification of 501 events median 10.2 ms.'],
      ['implemented', 'The included procurement case runs end to end against a separate reference system, with a real order POST under an idempotency key and manager sign-off.'],
      ['not yet', 'The service binds to loopback and has no deployment beyond one machine. No outside project consumes the SDK. The model-versus-patch benchmark has had one pilot against a real model, on three fixtures that proved too easy; it has no general result yet.'],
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
    intro: 'Give Attest a README, a quickstart, an AI assistant’s how-to answer or a product spec. It runs every step against the running app: commands in a scratch directory, browser steps in Chrome. It returns the document with each step marked proven, stale, broken, unverifiable or skipped, and the evidence for each mark.',
    summary: 'A failed step goes to an agent. A policy file decides what the agent may change, then the browser check runs again. A case closes only when the fix passes. Each case writes a receipt file that SyberWork can read.',
    status: { kind: 'wip', label: 'Private source · early' },
    primary: { label: 'Discuss a pilot', href: CONSULT_PILOT },
    secondary: { label: 'What the pilot covers', href: '/services/#attest-pilot' },
    why: { title: 'Why test a document?',
      paragraphs: [
        'Docs, quickstarts and specs tell the reader to run a command, click a button or expect a label. The product changes, the document does not, and a customer is usually the first to find out.',
        'Attest checks each step against the running product. A step is marked proven only when its command passed or the browser saw the expected label. The verdict comes from a fixed rule. No model judges it.',
      ] },
    use: { title: 'Four ways to use it', note: 'Python 3.11 or newer. Browser steps use Kane CLI, TestMu’s browser agent.',
      steps: [
        ['01 / Prove', 'Test a doc', 'Run attest prove on a Markdown document. Shell steps run in a scratch directory and browser steps run in Chrome. The result is one page with a badge on every claim.'],
        ['02 / Repair', 'Fix an outdated doc', 'When a description is out of date, an agent writes a patch that changes only the doc, in a temporary checkout. The browser check runs again before the patch is applied.'],
        ['03 / Protect', 'Protect required behaviour', 'A policy file marks statements the product must satisfy. Attest will not edit those to make a check pass. It writes an implementation handoff instead.'],
        ['04 / Spec', 'Build to a spec', 'In spec mode a failing claim becomes a ticket. An agent implements it in a copy of the app, never the original, and the browser checks the copy. Applying the change needs a person’s approval.'],
      ] },
    design: { title: 'How it is built',
      items: [
        ['Each claim is tied to exact lines', 'One structured-output model call splits the document into typed claims, each tied to an exact line range. Fenced command blocks become shell claims word for word.'],
        ['Verdicts come from fixed rules', 'Shell claims are judged on exit code and expected output. Browser claims compare the expected label with the observed one, with extra checks for negation and changed numbers.'],
        ['A policy check before any edit', 'Each stale or broken claim is checked against the policy file before an agent edits anything. Descriptive text may be repaired. Protected statements may not.'],
        ['A receipt file for every case', 'Each loop case writes an attest.receipt/v0 file: document hashes before and after, the claim, the authority decision, the patch hash and the evidence. SyberWork reads them as observations.'],
        ['Works with other agents', 'OpenAI is the default. Any command that reads a brief and prints a diff can replace it, so a team can use the agent it already has.'],
      ] },
    evidence: [
      ['measured', 'At Kane CLI Hack Day in San Francisco on 24 October 2026, Attest proved 9 documents across 23 turns, with 31 browser claims proven by Kane, each with a screenshot.'],
      ['measured', 'Outdated text it found that day: Vite’s starter page now reads “Get started”, not “Vite + React”, and GitHub’s “Security & analysis” is now “Advanced Security”.'],
      ['tested', 'Unit tests and red-team cases cover forged approvals, attempts to weaken a protected promise and path-escape attacks on the apply step.'],
      ['not yet', 'There is no hosted service. Attest runs locally as a command-line tool, and its repository is private, so running it yourself needs access to the repository. Shell steps run directly on your machine, with no sandbox. No outside team runs it in production yet.'],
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
  { title: 'Research', items: [
    { label: 'Research index', note: 'Three reports, with sources and limits', href: '/research/' },
    { label: 'Driftbench', note: 'Documentation drift as tasks for coding agents: 25 tasks, one grader', href: '/research/driftbench/' },
  ] },
  { title: 'Company', items: [
    { label: 'Consulting and partnerships', note: 'Services, engagement steps and pilots', href: '/services/' },
    { label: FOUNDER.name, note: `${FOUNDER.role}. Credits for his projects`, href: FOUNDER.href },
    { label: 'Email', note: EMAIL, href: CONTACT },
    { label: 'Privacy', note: 'Data and contact policy', href: '/privacy/' },
  ] },
];

