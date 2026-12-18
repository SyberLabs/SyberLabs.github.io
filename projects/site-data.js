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

// The company inbox, kept for legal/privacy notices.
export const EMAIL = 'syberlabs.support@gmail.com';
export const CONTACT = `mailto:${EMAIL}`;
// The proposed pilot has a separate scope from the single-task evaluation.
export const PILOT = '/#pilot';
// The one person the site names (CLAUDE.md, "The founder"). `open` and `action` are said on /mateo/ only.
export const FOUNDER = {
  name: 'Mateo Robles',
  role: 'Co-founder',
  href: '/mateo/',
  open: 'Open to roles anywhere, remote or on-site',
  action: 'Interview Mateo',
};
// Private repositories that public pages name. A page linking one carries PRIVATE_NOTE, and its product is not
// called public source (scripts/qa.mjs; CLAUDE.md, "Sources a reader can open").
export const PRIVATE_REPOS = ['attest', 'syber', 'bus', 'botforce'];
export const PRIVATE_NOTE = 'Private repository; authorized access required.';

export const nav = [
  { id: 'core', label: 'SyberCore', href: '/sybercore/' },
  { id: 'syber', label: 'Syber', href: '/syber/' },
  { id: 'evidence', label: 'Evidence', href: '/#evidence' },
  { id: 'services', label: 'Services', href: '/services/' },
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

export const workWithUs = { label: 'Book a call', href: '/book/' };

/** @type {Link[]} */
export const footerLinks = [
  { label: 'Studio', href: '/studio/' },
  { label: 'Pilot scope', href: PILOT },
  { label: 'GitHub', href: 'https://github.com/SyberLabs', external: true },
  { label: 'Privacy', href: '/privacy/' },
  { label: 'Services', href: '/services/' },
];

/** @type {Project[]} */
export const projects = [
  {
    // Deprecated (RFC 0009; CLAUDE.md, "SyberWork's deprecation notice"): the page is a noindex notice that keeps the
    // recorded run as an earlier result.
    slug: 'syberwork', number: '01', name: 'SyberWork', category: 'Deprecated', accent: '#0297de',
    reflects: 'SyberLabs/SyberWork@208eaf6 · verified 2026-10-05',
    pageTitle: 'SyberWork is deprecated',
    headline: 'SyberWork is deprecated',
    intro: 'SyberWork is a Python tool that tests an agent’s commit in a temporary Git worktree on your own machine. It gets no new features. The code is public under Apache 2.0. The worktree shares your machine’s permissions, so run untrusted code in a separate sandbox.',
    status: { kind: 'wip', label: 'Deprecated' },
    primary: { label: 'What moves to SyberCore', href: '/sybercore/#from-syberwork' },
    secondary: { label: 'Syber', href: '/syber/' },
    ghost: { label: 'View source', href: 'https://github.com/SyberLabs/SyberWork' },
    deprecated: {
      title: 'What replaces each part',
      note: 'You cannot download a replacement yet. SyberCore has no release or published package, and the Syber pilot is proposed. If you use SyberWork today, stay on the commit you have tested.',
      map: [
        ['Record encoding and event history', 'SyberCore, in core.canonical.v1 and core.event.v1. Not released yet.'],
        ['Review rules for file paths', 'SyberCore, in core.floor.v1. Not released yet.'],
        ['Build Thread (start, propose, check, accept)', 'Syber runs coding jobs in a sandbox. Its builder still uses SyberWork’s Build Thread, pinned to one commit, while we build a replacement.'],
        ['Contract studio, console, connectors and signed records', 'Not moved to SyberCore or Syber.'],
      ],
    },
    run: { title: 'A patch failed despite a reported pass.',
      note: 'SyberWork tested two sample patches offline on October 5, 2026. The example used Python and Git without a live model.',
      command: 'PYTHONPATH=. python examples/build_thread.py',
      output: '{\n  "context": ["tests/test_report.py:1-7", "src/report.py:1-2"],\n  "model": {\n    "candidate": "c1",\n    "claimed": { "tests": "passed", "confidence": 0.97 },\n    "verdict": "candidate_check_failed:tests",\n    "accept": "denied:candidate_check_failed:tests"\n  },\n  "patch": {\n    "candidate": "c2",\n    "verdict": "all_checks_passed",\n    "accept": "succeeded",\n    "branch": "refs/heads/syberlabs/e643ed26",\n    "commit": "7c606ae8f44f3f999c010799e1d2fdcee1166011"\n  },\n  "working_tree_and_main_untouched": true,\n  "resumed": { "status": "complete", "accepted": "c2", "events": 18, "chain_valid": true },\n  "replay_under_v2": ["candidate_check_missing:lint", "candidate_check_missing:lint"]\n}\nbuild-thread complete',
      caption: 'SyberWork rejected c1 and accepted c2. Adding a required lint check on replay disqualified both.' },
    evidence: [
      ['tested', 'The project checks 23 reference runs and a clean install. Tests passed on CPython 3.11 through 3.13.'],
      ['not yet', 'Runs on one machine. At this revision, only SyberLabs had used the Python package. Three examples were too few to compare models.'],
    ],
    facts: [
      ['Stage', 'Open-source Python package, version 0.1.0'],
      ['Technology', 'Python 3.11+, SQLite and pytest'],
      ['License', 'Apache 2.0'],
      ['Earlier recording', { label: 'Local test run (MP4, 10.6 MB)', href: '/factory/media/first-run.mp4' }],
      ['Test selection', 'Review the suggested test command against your CI. A passing check only covers the tests that ran.'],
      ['Source', { label: 'github.com/SyberLabs/SyberWork', href: 'https://github.com/SyberLabs/SyberWork' }],
    ],
  },
];

// The Menu. A group title is one word: project-template.js builds an element id from it.
/** @type {{ title: string, items: MenuItem[] }[]} */
export const siteMap = [
  { title: 'Products', items: [
    { label: 'SyberCore', note: 'Check file paths against review rules', href: '/sybercore/' },
    { label: 'Syber', note: 'Follow an agent’s change through testing', href: '/syber/' },
    { label: 'Evidence', note: 'Inspect three review examples', href: '/#evidence' },
    { label: 'Pilot scope', note: 'Compare agents on past pull requests', href: PILOT },
  ] },
  { title: 'Research', items: [
    { label: 'Programs', note: 'The five areas SyberLabs works in', href: '/research/' },
    { label: 'Driftbench', note: '25 documentation repair tasks', href: '/research/driftbench/' },
  ] },
  { title: 'Company', items: [
    { label: 'About SyberLabs', note: 'Why we build review tools', href: '/#company' },
    { label: 'Services', note: 'Paid evaluations and Claude projects', href: '/services/' },
    { label: 'Book a call', note: 'Discuss a project with Mateo', href: '/book/' },
    { label: 'RISE demo', note: 'Watch an interactive reading in Claude', href: '/services/#rise' },
    { label: 'Privacy', note: 'Data collection and retention', href: '/privacy/' },
  ] },
];

