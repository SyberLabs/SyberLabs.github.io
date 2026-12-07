// @ts-check
// The five programs: SyberLabs' areas of research and product work (CLAUDE.md, "Programs"). /research/ shows each with
// its picture, its line and what a visitor can open; the homepage's Programs part lists the names and lines.
// An item with an href is public and links; an item without one is internal work, named as text.
import { esc } from './project-template.js';

/** @typedef {{ label: string, href?: string, note?: string }} ProgramItem */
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
      { label: 'Syber', note: 'Answers questions about our repositories and turns coding requests into tested pull requests for review.' },
      { label: 'Bus', note: 'A draft protocol for agents to hand off tasks through GitHub issues and comments.' },
      { label: 'Botforce', note: 'A local app where you assign work to specialist bots, chat with them together and inspect their tool calls.' },
      { label: 'MasterMind' },
    ],
  },
  {
    slug: 'verification', name: 'Computational verification', image: '/research/img/verification.webp',
    line: 'Evidence, provenance, reproducibility and execution constraints for software that AI agents write and document.',
    alt: "SyberWork's recorded run and Attest's findings: what was claimed beside what the check found.",
    items: [
      { label: 'Attest', href: '/projects/attest/', note: 'Runs every step in your docs and marks the ones that fail.' },
      { label: 'Driftbench', href: '/research/driftbench/', note: 'Documentation repair tasks for AI coding agents, graded by fixed rules.' },
      { label: 'Process Compiler' }, { label: 'Proving' }, { label: 'Strata' },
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
      { label: 'Astroverse' }, { label: 'Eidolon' }, { label: 'Wilds' },
    ],
  },
  {
    slug: 'artificial-life', name: 'Artificial life and adaptive computation', image: '/research/img/artificial-life.webp',
    line: 'Computational organisms, adaptive structures and hereditary representations.',
    alt: 'Elan: loose dots docked into a branching figure, each strand forking into two.',
    items: [
      { label: 'OSAHR', href: 'https://github.com/SyberLabs/OSAHR_Cell', note: 'Stochastic adaptive graph rewriting over a typed directed hypergraph, in Python.' },
      { label: 'Dynamic Circulator', href: 'https://github.com/SyberLabs/dynamic-circulator', note: 'Agents route over a weighted graph, and each move writes back into the agent’s state.' },
      { label: 'Dynamic Kernel' }, { label: 'LXIV' }, { label: 'SyberZoo' },
    ],
  },
  {
    slug: 'symbiosis', name: 'Human-computer symbiosis', image: '/research/img/symbiosis.webp',
    line: 'Interfaces between human intention, cognition and computational intelligence.',
    alt: 'RISE: a line of a poem shown over moving violet light.',
    items: [
      { label: 'RISE', href: 'https://rise.syberlabs.io/', note: 'Shows text at a pace you set, with sound and moving visuals.' },
      { label: 'Human Harness' }, { label: 'TOK' },
    ],
  },
];

const EXTERNAL = /^https?:/;

/** @param {ProgramItem} item */
const openItem = item => `<li><a href="${item.href}"${EXTERNAL.test(item.href ?? '') ? ' rel="noopener"' : ''}>${esc(item.label)}</a>${item.note ? `<span>${esc(item.note)}</span>` : ''}</li>`;

/** @param {ProgramItem} item */
const internalItem = item => `<li><span class="pg-name">${esc(item.label)}</span>${item.note ? `<span>${esc(item.note)}</span>` : ''}</li>`;

/** @param {ProgramItem[]} items @param {boolean} open */
const itemList = (items, open) => {
  const picked = items.filter(item => Boolean(item.href) === open);
  if (!picked.length) return '';
  const title = open ? 'Open' : 'Internal';
  return `<div class="pg-items pg-items--${title.toLowerCase()}"><h3 class="sy-label">${title}</h3><ul>${picked.map(open ? openItem : internalItem).join('')}</ul></div>`;
};

/** @param {Program} p */
const programRow = p => `
    <article id="${p.slug}" class="pg-program" aria-labelledby="${p.slug}-title">
      <img src="${p.image}" alt="${esc(p.alt)}" width="960" height="600" loading="lazy" decoding="async">
      <div class="pg-program__body">
        <h2 id="${p.slug}-title">${esc(p.name)}</h2>
        <p class="pg-program__line">${esc(p.line)}</p>
        ${itemList(p.items, true)}${itemList(p.items, false)}
      </div>
    </article>`;

// The body of /research/, between the shared header and footer.
export const renderPrograms = () => `<main id="main">
    <section class="pg-intro sy-wrap" aria-labelledby="page-title">
      <h1 id="page-title">Programs</h1>
      <p class="pg-lede">The five areas SyberLabs works in. Under each: what you can open today, and the internal work it covers.</p>
    </section>
    <section class="pg-programs sy-wrap" aria-label="Programs">${programs.map(programRow).join('')}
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
