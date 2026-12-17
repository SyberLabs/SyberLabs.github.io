// @ts-check
// Parts the homepage and the two product pages share (CLAUDE.md, "December 2026 direction: SyberCore and Syber"):
// the first job's receipt, what the floor decides, how a Syber job runs, the limits and Attest's findings. Every
// line is read from projects/site-data.js, so the pages cannot disagree.
import { esc } from '../../projects/project-template.js';
import { FIRST_JOB, FLOOR_EXAMPLES, JOB_STEPS, LIMITS, projects } from '../../projects/site-data.js';

// The first recorded Syber job, from its merge commit. The caption is the claim's ceiling: one job, one test repository.
export const receipt = () => {
  const j = FIRST_JOB;
  const rows = [
    ['Work order', j.workOrder],
    ['Request', j.title],
    ['Files', j.files.map(([f, d]) => `${f} ${d}`).join(' · ')],
    ['Built by', 'Syber, in its sandbox'],
    ['Merge commit', j.commit],
    ['Merged by', 'A person, on GitHub. Self-merge is off.'],
  ];
  return `
      <figure class="sy-receipt" aria-labelledby="receipt-title">
        <p id="receipt-title" class="sy-receipt__head"><span>Job receipt</span><span class="sy-receipt__state">Merged</span></p>
        <dl>${rows.map(([k, v]) => `
          <div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}
        </dl>
        <figcaption>${esc(j.caption)} <a href="/factory/#first-run">Watch it from request to merge</a></figcaption>
      </figure>`;
};

// Three paths and the class core.floor.v1 computes for each.
export const floorTable = () => `
      <figure class="sy-floor">
        <table>
          <thead><tr><th scope="col">Path in the change</th><th scope="col">Class</th><th scope="col">Why</th></tr></thead>
          <tbody>${FLOOR_EXAMPLES.map(([path, cls, why]) => `
            <tr><td><code>${esc(path)}</code></td><td><span class="sy-class is-${cls}">${cls}</span></td><td>${esc(why)}</td></tr>`).join('')}
          </tbody>
        </table>
        <figcaption>Computed by <code>core.floor.v1</code> with Syber’s default policy. <code>pyproject.toml</code> and <code>KEY.PEM</code> are cases in its 5,100 test vectors.</figcaption>
      </figure>`;

// The six steps of a Syber job, who acts at each, in the site's three colours.
export const jobSteps = () => `
    <ol class="sy-job">${JOB_STEPS.map(([k, name, who, what], i) => `
      <li class="${k}"><b><span>${String(i + 1).padStart(2, '0')}</span> ${name}</b><small>${who}</small><span>${esc(what)}</span></li>`).join('')}
    </ol>
    <p class="sy-job__note">Since December 10, 2026, a person merges every Syber change. Self-merge for the auto class is built and switched off.</p>`;

/** @param {string[]} [only] the limits to show, by their first word; all when left out */
export const limitsList = only => `
    <ul class="sy-limits">${LIMITS.filter(l => !only || only.some(w => l.startsWith(w))).map(l => `
      <li>${esc(l)}</li>`).join('')}
    </ul>`;

// Attest's findings at Kane CLI Hack Day (24 October 2026), as its page states them: Syber's docs check.
const MARKS = [['proven', 'Proven'], ['stale', 'Stale'], ['broken', 'Broken'], ['unverifiable', 'Unverifiable'], ['skipped', 'Skipped']];
const FOUND = [
  ['Vite’s starter page', 'Vite + React', 'Get started'],
  ['GitHub', 'Security & analysis', 'Advanced Security'],
];
const kane = projects.find(p => p.slug === 'attest')?.evidence[0]?.[1];
if (!kane) throw new Error('parts: no Attest evidence in projects/site-data.js');
export const attestFigure = () => `
      <figure class="sy-attest">
        <figcaption>${esc(kane)}</figcaption>
        <ul class="sy-attest__found">${FOUND.map(([where, said, now]) => `
          <li><span class="sy-attest__where">${esc(where)}</span><span class="sy-attest__diff"><del><span>The docs said</span>${esc(said)}</del><ins><span>The product shows</span>${esc(now)}</ins></span></li>`).join('')}
        </ul>
        <p class="sy-attest__marks"><span>Verdicts</span>${MARKS.map(([k, name]) => `<span class="sy-mark is-${k}">${name}</span>`).join('')}</p>
      </figure>`;
