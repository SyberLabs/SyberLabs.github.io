// @ts-check
// The five programs: SyberLabs' areas of research and product work (CLAUDE.md, "Programs"). /research/ shows each with
// its picture, its line and what a visitor can open; the homepage's Programs part lists the names and lines.
// Every item is something a signed-out visitor can open. Internal work is not named on the site.
import { esc } from './project-template.js';

/** @typedef {{ label: string, href: string, note: string, source?: string }} ProgramItem */
/** @typedef {{ slug: string, name: string, line: string, image: string, alt: string, items: ProgramItem[] }} Program */

/** @type {Program[]} */
export const programs = [
  {
    slug: 'manufacturing', name: 'Autonomous software manufacturing', image: '/research/img/manufacturing.webp',
    line: 'Machinery that coordinates AI agents to produce and inspect software changes, and holds each change until a person approves it.',
    alt: 'The Line: a small network proposes changes that pass Propose, Check and Review and wait at Approve.',
    items: [
      { label: 'SyberWork', href: '/projects/syberwork/', note: 'Tests every AI-written code change before a person approves it.' },
      { label: 'The factory', href: '/factory/', note: 'The six steps from a proposed change to an approved one.' },
      { label: 'Prism', href: '/research/prism/', note: 'Routes each task to an agent the organization may use, chosen by measured outcomes. In development.' },
      { label: 'factory-core', href: 'https://github.com/SyberLabs/factory-core', note: 'Open research on which AI-written changes need a person’s review. On 20,443 open-source changes, at a 20% review budget, its learned kernel flagged 61% of the changes later fixed, against 15% for a fixed rule.' },
    ],
  },
  {
    slug: 'verification', name: 'Computational verification', image: '/research/img/verification.webp',
    line: 'Evidence, provenance, reproducibility and execution constraints for software that AI agents write and document.',
    alt: "SyberWork's recorded run and Attest's findings: what was claimed beside what the check found.",
    items: [
      { label: 'Attest', href: '/projects/attest/', note: 'Runs every step in your docs and marks the ones that fail.' },
      { label: 'Driftbench', href: '/research/driftbench/', note: 'Documentation repair tasks for AI coding agents, graded by fixed rules.' },
    ],
  },
  {
    slug: 'creative-media', name: 'Creative computational media', image: '/research/img/creative-media.webp',
    line: 'Software as an artistic medium, a living environment and a way to build fictional worlds.',
    alt: 'Turritopsis, a Fishtanks piece: a jellyfish over the floor of a dark tank.',
    items: [
      { label: 'Fishtanks', href: '/fishtanks/', note: 'Interactive tanks, each about one deep concept, and the film The Generative Principle.' },
      { label: 'Games', href: '/games/', note: 'Escaped Specimens: the browser games that got out of SyberLabs.' },
      { label: 'Satisfactions', href: '/satisfactions/', note: 'Fifteen small things that can be finished, in three rounds of five.' },
    ],
  },
  {
    slug: 'artificial-life', name: 'Artificial life and adaptive computation', image: '/research/img/artificial-life.webp',
    line: 'Computational organisms, adaptive structures and hereditary representations.',
    alt: 'Elan: loose dots docked into a branching figure, each strand forking into two.',
    items: [
      { label: 'OSAHR', href: 'https://github.com/SyberLabs/OSAHR_Cell', note: 'Stochastic adaptive graph rewriting over a typed directed hypergraph, in Python.' },
      { label: 'Dynamic Circulator', href: '/research/dynamic-circulator/', note: 'Agents route over a weighted graph, and each move writes back into the agent’s state. Runs in your browser.', source: 'https://github.com/SyberLabs/dynamic-circulator' },
    ],
  },
  {
    slug: 'symbiosis', name: 'Human-computer symbiosis', image: '/research/img/symbiosis.webp',
    line: 'Interfaces between human intention, cognition and computational intelligence.',
    alt: 'RISE: a line of a poem shown over moving violet light.',
    items: [
      { label: 'RISE', href: 'https://rise.syberlabs.io/', note: 'Shows text at a pace you set, with sound and moving visuals.' },
      { label: 'Relay', href: '/research/relay/', note: 'Keeps job application facts, reviewed drafts and history in one place and carries them between AI tools. The demo runs in your browser.', source: 'https://github.com/SyberLabs/relay' },
      { label: 'FLYSPACE (formerly OmniOS)', href: 'https://omni.syberlabs.io/', note: 'A canvas over live data: blocks pull real numbers and are wired together. Public preview; AI answers are off.', source: 'https://github.com/SyberLabs/Flyspace' },
      { label: 'OmniOS Agent', href: 'https://github.com/SyberLabs/omni-agent', note: 'A local HTTP surface where an agent finds named actions and controls disposable Chrome tabs, with no API key.' },
    ],
  },
];

// Public repositories outside the five programs (CLAUDE.md, "Programs"). Same rule: a signed-out visitor can open each.
/** @type {ProgramItem[]} */
export const otherWork = [
  { label: 'SkyPredict V2', href: '/research/skypredict/', note: 'Predicts U.S. domestic flight delays before departure from 6.96M BTS 2024 flight records, with checks that no feature uses data from after departure. Recorded results.', source: 'https://github.com/SyberLabs/skypredict-v2' },
];

// The homepage's "Try the projects" part (CLAUDE.md, "Homepage"): the five projects a visitor can open from the first
// page, each with the action that opens it and, where the code is public, its repository.
/** @typedef {ProgramItem & { action: string, image: string, alt: string }} TryProject */
/** @type {TryProject[]} */
export const tryProjects = [
  { label: 'SyberWork', href: '/factory/', action: 'See the factory', image: 'syberwork', alt: 'SyberWork: a network proposes changes that pass Propose, Check and Review on the way to Approve.', note: 'The SyberLabs software factory: AI agents write each change, and tests and a person decide what ships.', source: 'https://github.com/SyberLabs/SyberWork' },
  { label: 'factory-core', href: 'https://github.com/SyberLabs/factory-core', action: 'Open the repository', image: 'factory-core', alt: 'Chart from factory-core experiment E4: at the same 20% review budget, the learned kernel flagged 61% of later-fixed changes, random choice 20% and the fixed rule 15%.', note: 'SyberLabs’ open research lab for the factory: deciding which AI-written changes a person should review.' },
  { label: 'Prism', href: '/research/prism/', action: 'Read about Prism', image: 'prism', alt: 'Diagram of Prism: a task enters the router, which reads the ledger, picks one of three agents and writes an audit record.', note: 'Routes each task to an agent the organization may use, chosen by measured outcomes. In development.' },
  { label: 'PorchLight', href: '/mateo/#porchlight', action: 'Read about it', image: 'porchlight', alt: 'PorchLight’s mark: a small robot under a porch light.', note: 'Drop a pin on a neighborhood problem and it finds which San Francisco agency fixes it. Third place at a hackathon.' },
  { label: 'GitHits partnership', href: '/services/#partnerships', action: 'Read about it', image: 'githits', alt: 'Diagram: Claude Code asks the SyberLabs client, which calls GitHits code search and returns an example.', note: 'A Python client and a Claude Code integration for GitHits code search. Live measurement is pending.' },
  { label: 'RISE', href: 'https://rise.syberlabs.io/', action: 'Open RISE', image: 'rise', alt: 'RISE: a line of a poem shown over moving violet light.', note: 'Shows text at a pace you set, with sound and moving visuals.' },
  { label: 'OmniOS (FLYSPACE)', href: 'https://omni.syberlabs.io/', action: 'Open the preview', image: 'flyspace', alt: 'FLYSPACE: a list of live data blocks beside an empty canvas.', note: 'A canvas over live data. Public preview; AI answers are off.', source: 'https://github.com/SyberLabs/Flyspace' },
  { label: 'Dynamic Circulator', href: '/research/dynamic-circulator/', action: 'Run the demo', image: 'circulator', alt: 'Dynamic Circulator: five nodes of a graph, with the chance of each next move from the Lobby.', note: 'An agent routes over a weighted graph, and each move changes its state.', source: 'https://github.com/SyberLabs/dynamic-circulator' },
  { label: 'SkyPredict V2', href: '/research/skypredict/', action: 'See the results', image: 'skypredict', alt: 'SkyPredict V2: a table of three model stages with their scores.', note: 'Flight delay prediction on 6.96M U.S. flights from 2024. Recorded results.', source: 'https://github.com/SyberLabs/skypredict-v2' },
  { label: 'Relay', href: '/research/relay/', action: 'Open the demo', image: 'relay', alt: 'Relay: a list of three jobs beside one job with its research and an accepted draft.', note: 'Job application work that carries between AI tools. The demo runs in your browser.', source: 'https://github.com/SyberLabs/relay' },
  { label: 'Games', href: '/games/', action: 'Play', image: 'games', alt: 'Escaped Specimens: the SyberLabs browser games.', note: 'Escaped Specimens: the browser games that got out of SyberLabs.' },
];

const EXTERNAL = /^https?:/;

/** @param {ProgramItem} item */
const sourceLink = item => (item.source ? ` <a class="pg-source" href="${item.source}" rel="noopener">Source</a>` : '');

/** @param {ProgramItem} item */
const openItem = item => `<li><a href="${item.href}"${EXTERNAL.test(item.href) ? ' rel="noopener"' : ''}>${esc(item.label)}</a><span>${esc(item.note)}${sourceLink(item)}</span></li>`;

/** @param {Program} p */
const programRow = p => `
    <article id="${p.slug}" class="pg-program" aria-labelledby="${p.slug}-title">
      <img src="${p.image}" alt="${esc(p.alt)}" width="960" height="600" loading="lazy" decoding="async">
      <div class="pg-program__body">
        <h2 id="${p.slug}-title">${esc(p.name)}</h2>
        <p class="pg-program__line">${esc(p.line)}</p>
        <ul class="pg-items">${p.items.map(openItem).join('')}</ul>
      </div>
    </article>`;

// The body of /research/, between the shared header and footer.
export const renderPrograms = () => `<main id="main">
    <section class="pg-intro sy-wrap" aria-labelledby="page-title">
      <h1 id="page-title">Programs</h1>
      <p class="pg-lede">The five areas SyberLabs works in, and what you can open in each today.</p>
    </section>
    <section class="pg-programs sy-wrap" aria-label="Programs">${programs.map(programRow).join('')}
    </section>
    <section id="other" class="pg-other sy-wrap" aria-labelledby="other-title">
      <h2 id="other-title">Other public work</h2>
      <ul class="pg-items">${otherWork.map(openItem).join('')}</ul>
    </section>
  </main>`;

// The homepage's Programs part: each program's name, linking to its row on /research/, and its line.
export const homePrograms = () => programs.map(p => `
      <li><a href="/research/#${p.slug}"><strong>${esc(p.name)}</strong></a><span>${esc(p.line)}</span></li>`).join('');

const MARKER = '<!-- programs:body -->';
/** @param {string} html */
export const programsHtml = html => {
  if (!html.includes(MARKER)) throw new Error(`research/index.html has no ${MARKER} marker`);
  return html.replace(MARKER, renderPrograms);
};

// One tile in the homepage hero: a picture of the project, its name, one line and the action that opens it.
/** @param {TryProject} item */
const tryTile = item => `
        <li><a class="home-tile" href="${item.href}"${EXTERNAL.test(item.href) ? ' rel="noopener"' : ''}>
          <img src="/hero/projects/${item.image}.webp" width="640" height="360" alt="${esc(item.alt)}" decoding="async">
          <span class="home-tile__name">${esc(item.label)}</span><span class="home-tile__note">${esc(item.note)}</span><span class="home-tile__go">${esc(item.action)}</span></a></li>`;

// The five project tiles at the foot of the homepage's hero (CLAUDE.md, "Homepage").
export const homeTry = () => tryProjects.map(tryTile).join('');

// Art on the homepage (CLAUDE.md, "Art"): the founder's seven Engines. Each plate is a still of the piece, and each
// links the piece itself, which runs on this site under /art/.
/** @type {{ slug: string, name: string, alt: string, line: string }[]} */
export const art = [
  { slug: 'interferentia', name: 'Interferentia', alt: 'Interferentia: bands of colour bending where waves cross', line: 'Waves crossing, drawn on the graphics card.' },
  { slug: 'ostensoria', name: 'Ostensoria', alt: 'Ostensoria: an eight-pointed figure in many colours, like a rose window', line: 'A figure folded into symmetry.' },
  { slug: 'gyre', name: 'Gyre', alt: 'Gyre: pink and gold trails of light wound into a sphere', line: 'Trails of light around two centres.' },
  { slug: 'civitas', name: 'Civitas', alt: 'Civitas: glowing figures crossing a square at night under lit towers', line: 'A crowd crossing a city at night.' },
  { slug: 'vestigia', name: 'Vestigia', alt: 'Vestigia: white veins branching out from a centre', line: 'Veins branching from a centre.' },
  { slug: 'sophia', name: 'Sophia', alt: 'Sophia: a fine mesh wrapped around a bright eye, with lights orbiting it', line: 'A mesh around one bright eye.' },
  { slug: 'interpres', name: 'Interpres', alt: 'Interpres: copper threads tangled into a hanging shape', line: 'Claude’s self-portrait.' },
];

export const homeArt = () => art.map((piece, i) => `
      <li class="home-art__piece${i === 0 ? ' home-art__piece--lead' : ''}"><a href="/art/${piece.slug}/"><img src="/art/plates/${piece.slug}.webp" width="1280" height="800" loading="lazy" decoding="async" alt="${esc(piece.alt)}"><span class="home-art__name">${esc(piece.name)}</span><span class="home-art__line">${esc(piece.line)}</span><span class="home-art__go">Run it live</span></a></li>`).join('');
