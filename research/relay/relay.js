// @ts-check
// The Relay demo on /research/relay/: Relay's own rules (vendor/relay-core.js) over a store in this page's memory.
import { addJob, createStore, importRows, isExactAcceptance, jobById, previewRows, recordOutcome, saveReview } from './store.js';
// @ts-ignore: the bundle is generated JavaScript without types.
import * as relay from './vendor/relay-core.js';

const store = createStore();
const ui = { selected: '', csv: /** @type {{ headers: string[], records: string[][] } | null} */ (null) };
const FIELDS = /** @type {const} */ (['company', 'role', 'url', 'status', 'notes']);

/** @param {string} id */
const el = id => /** @type {HTMLElement} */ (document.getElementById(id));
/** @param {string} id */
const input = id => /** @type {HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement} */ (document.getElementById(id));
/** @param {unknown} text */
const esc = text => String(text).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);
/** @param {unknown} error */
const message = error => (error instanceof Error ? error.message : 'That did not work.');

/** @param {string} id @param {string} text @param {'ok' | 'error' | ''} [tone] */
function say(id, text, tone = '') {
  const node = el(id);
  node.textContent = text;
  node.dataset.tone = tone;
}

/** Run an action and report a refusal in the note beside it. @param {string} note @param {() => string} action */
function attempt(note, action) {
  try {
    say(note, action(), 'ok');
  } catch (error) {
    say(note, message(error), 'error');
  }
  render();
}

const selectedJob = () => (ui.selected ? jobById(store, ui.selected) : null);

function jobsHtml() {
  if (!store.jobs.length) return '<li class="rl-empty">No jobs yet. Add one, or import the sample tracker.</li>';
  return store.jobs.map(job => `<li><button type="button" class="rl-job" data-job="${esc(job.id)}" aria-pressed="${job.id === ui.selected}">
    <span>${esc(job.name)}</span><span class="rl-status" data-status="${esc(job.status)}">${esc(job.status)}</span></button></li>`).join('');
}

/** @param {import('./store.js').Job} job */
function researchHtml(job) {
  return store.observations.filter(o => o.job_key === job.job_key).map(o =>
    `<li><b>${esc(o.name)}</b><span>${esc(o.notes.trim() || 'No notes.')}</span></li>`).join('');
}

/** @param {import('./store.js').Job} job */
function historyHtml(job) {
  const events = store.events.filter(e => e.job_id === job.id);
  if (!events.length) return '<li class="rl-empty">Nothing saved yet.</li>';
  return events.map(e => `<li><b>${esc(e.kind)}</b><span>${esc(e.detail)}</span></li>`).join('');
}

/** @param {import('./store.js').Job} job */
function acceptanceText(job) {
  const draft = input('rl-draft').value;
  if (isExactAcceptance(job, draft)) return 'Accepted: this exact wording.';
  if (job.accepted_draft === draft) return 'This is the wording you accepted.';
  if (job.accepted_draft !== null) return 'The wording differs from what you accepted. Saving it needs review again.';
  return 'No wording is accepted for this job.';
}

/** @param {import('./store.js').Job} job */
function fillPanel(job) {
  el('rl-name').textContent = job.name;
  el('rl-status').textContent = job.status;
  el('rl-status').dataset.status = job.status;
  const safe = job.url && /^https?:/i.test(job.url);
  el('rl-url').innerHTML = safe ? `<a href="${esc(job.url)}" rel="noopener noreferrer">${esc(job.url)}</a>` : esc(job.url ?? '');
  el('rl-key').textContent = job.job_key;
  el('rl-research').innerHTML = researchHtml(job);
  el('rl-history').innerHTML = historyHtml(job);
  el('rl-acceptance').textContent = acceptanceText(job);
}

/** Put the job's saved draft and blocker into the editor. @param {import('./store.js').Job} job */
function loadEditor(job) {
  input('rl-draft').value = job.draft;
  input('rl-blocker').value = job.blocker;
}

function render() {
  el('rl-jobs').innerHTML = jobsHtml();
  const job = selectedJob();
  el('rl-panel').hidden = !job;
  el('rl-pick').hidden = Boolean(job) || !store.jobs.length;
  if (job) fillPanel(job);
}

/** @param {string} id */
function select(id) {
  ui.selected = id;
  loadEditor(jobById(store, id));
  for (const note of ['rl-review-note', 'rl-outcome-note']) say(note, '');
  render();
}

function onUrlInput() {
  const existing = relay.existingJobForUrl(store.jobs, input('rl-url-in').value);
  say('rl-add-note', existing ? relay.joinExistingJobNotice(existing) : '');
}

/** @param {Event} event */
function onAdd(event) {
  event.preventDefault();
  attempt('rl-add-note', () => {
    const { job, joined } = addJob(store, { title: input('rl-title').value, url: input('rl-url-in').value, notes: input('rl-notes').value });
    /** @type {HTMLFormElement} */ (el('rl-add')).reset();
    ui.selected = job.id;
    loadEditor(job);
    return joined ? `Added as research on ${job.name}. Its ${job.status} status and draft are unchanged.` : `Added ${job.name}.`;
  });
}

// A job that is submitted, in a live loop or ended keeps its status when notes and drafts are saved (validateEdit).
/** @param {import('./store.js').Job} job */
const keepsStatus = job => ['Submitted', 'Live loop'].includes(job.status) || relay.isTerminal(job.status);

/** @param {'save' | 'accept'} action */
function onSave(action) {
  const job = selectedJob();
  if (!job) return;
  const held = keepsStatus(job) ? job.status : 'Held';
  const status = action === 'accept' ? 'Ready' : held;
  attempt('rl-review-note', () => {
    saveReview(store, { id: job.id, version: job.version, draft: input('rl-draft').value, blocker: input('rl-blocker').value, status });
    return status === 'Ready' ? 'Accepted this exact wording.' : 'Review saved.';
  });
}

function onOutcome() {
  const job = selectedJob();
  if (!job) return;
  attempt('rl-outcome-note', () => {
    const after = recordOutcome(store, { id: job.id, kind: input('rl-kind').value, receipt: input('rl-receipt').value });
    input('rl-receipt').value = '';
    return `Recorded. Status is now ${after.status}.`;
  });
}

function mappingFromForm() {
  return Object.fromEntries(FIELDS.map(field => [field, input(`rl-map-${field}`).value]));
}

function readColumns() {
  attempt('rl-csv-note', () => {
    ui.csv = relay.readTrackerCsv(input('rl-csv-text').value);
    const { headers, records } = /** @type {{ headers: string[], records: string[][] }} */ (ui.csv);
    const suggested = relay.suggestTrackerMapping(headers);
    for (const field of FIELDS) {
      input(`rl-map-${field}`).innerHTML = `<option value="">Not in this file</option>${headers.map(h =>
        `<option value="${esc(h)}"${suggested[field] === h ? ' selected' : ''}>${esc(h)}</option>`).join('')}`;
    }
    el('rl-mapping').hidden = false;
    return `Read ${records.length} rows and ${headers.length} columns. Check the columns, then preview.`;
  });
}

const trackerRows = () => {
  if (!ui.csv) throw Error('Read the columns first.');
  return relay.trackerRows(ui.csv, mappingFromForm(), input('rl-csv-source').value);
};

function onPreview() {
  attempt('rl-csv-note', () => {
    const report = previewRows(store, trackerRows());
    return `Preview: ${report.new} new, ${report.known} already here, ${report.submitted} already submitted. Nothing is imported yet.`;
  });
}

function onImport() {
  attempt('rl-csv-note', () => {
    const { report, jobs } = importRows(store, trackerRows());
    if (!ui.selected && jobs[0]) { ui.selected = jobs[0].id; loadEditor(jobs[0]); }
    return `Imported as research: ${report.new} new, ${report.known + report.submitted} joined to jobs already here. Every status stays as it was.`;
  });
}

async function onFile() {
  const file = /** @type {HTMLInputElement} */ (input('rl-csv-file')).files?.[0];
  if (!file) return;
  input('rl-csv-text').value = await file.text();
  readColumns();
}

function start() {
  input('rl-kind').innerHTML = relay.outcomeKinds.map((/** @type {string} */ kind) => `<option value="${kind}">${kind}</option>`).join('');
  el('rl-add').addEventListener('submit', onAdd);
  el('rl-url-in').addEventListener('input', onUrlInput);
  el('rl-jobs').addEventListener('click', event => {
    const button = /** @type {HTMLElement} */ (event.target).closest('[data-job]');
    if (button instanceof HTMLElement && button.dataset.job) select(button.dataset.job);
  });
  el('rl-draft').addEventListener('input', () => { const job = selectedJob(); if (job) el('rl-acceptance').textContent = acceptanceText(job); });
  el('rl-save').addEventListener('click', () => onSave('save'));
  el('rl-accept').addEventListener('click', () => onSave('accept'));
  el('rl-record').addEventListener('click', onOutcome);
  el('rl-read').addEventListener('click', readColumns);
  el('rl-preview').addEventListener('click', onPreview);
  el('rl-import').addEventListener('click', onImport);
  el('rl-csv-file').addEventListener('change', onFile);
  el('rl-demo').hidden = false;
  render();
}

start();
