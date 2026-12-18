// @ts-check
// Public field guide, shared by the homepage, the walkthrough and llms-full.txt.
// These are review questions, never a serialized job, customer data or a claim of success.
import { esc } from './project-template.js';

export const steps = [
  { name: 'Request', summary: 'Describe the task and the tests a change must pass.', inspect: 'What did we ask for?', detail: 'Identify the starting commit, allowed files and acceptance checks. Compare the proposed diff with this scope.' },
  { name: 'Plan check', summary: 'Check the proposed files against the repository’s rules.', inspect: 'Who needs to review it?', detail: 'Look at the strictest rule across all changed paths. A change to a workflow can require a different reviewer from a source edit.' },
  { name: 'Build', summary: 'An agent prepares a candidate change in a separate workspace.', inspect: 'What changed?', detail: 'Compare the base and candidate revisions. Check for extra files and unexpected changes to tests or dependencies.' },
  { name: 'Test', summary: 'Run the agreed checks against that exact revision.', inspect: 'Which tests ran?', detail: 'Match the tested commit to the candidate. Look for the command, outcome and any missing checks. Treat an absent result as unknown.' },
  { name: 'Review', summary: 'Inspect the diff, test results and required approvals.', inspect: 'Who approved this version?', detail: 'Compare the reviewed commit with the latest proposal. If the agent pushes another change, check the new version again.' },
  { name: 'Merge', summary: 'Confirm the approved revision still matches before merging.', inspect: 'Did the reviewed change land?', detail: 'Compare the approved head with the pull request at merge time. Distinguish the proposed commit from a later merge or squash commit.' },
];

const marker = '<!-- job:steps -->';
/** @param {string} html */
export function walkthroughHtml(html) {
  if (!html.includes(marker)) throw new Error('Missing job walkthrough marker');
  const rows = steps.map(({ name, inspect, detail }, i) => `
    <li><span class="sy-eyebrow">0${i + 1} / ${esc(name)}</span>
      <div><h3>${esc(inspect)}</h3><p>${esc(detail)}</p></div></li>`);
  return html.replace(marker, () => rows.join(''));
}
