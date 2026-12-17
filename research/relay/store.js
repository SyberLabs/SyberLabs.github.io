// @ts-check
// The demo's store: jobs, research, events and outcomes in this page's memory. Every rule it applies is Relay's own
// (vendor/relay-core.js, bundled from SyberLabs/relay). What this file adds is the bookkeeping Relay's server does in
// SQL (lib/import-upsert.ts, lib/job-review.ts and app/api/outcomes/route.ts there), written out for one visitor.
// @ts-ignore: the bundle is generated JavaScript without types.
import * as relay from './vendor/relay-core.js';

/** @typedef {{ id: string, job_key: string, name: string, url: string | null, status: string, blocker: string, draft: string, accepted_draft: string | null, version: number, receipt: string | null }} Job */
/** @typedef {{ url: string, Name: string, Job: string | null, Status: string, Notes: string | null }} SourceRow */
/** @typedef {{ jobs: Job[], observations: { job_key: string, source: string, name: string, status: string, notes: string, at: string }[], events: { job_id: string, kind: string, detail: string, at: string }[], outcomes: { job_id: string, kind: string, receipt: string | null, occurred: string }[], clock: () => string, id: () => string }} Store */

const LOCKED = ['Ready', 'Submitted', 'Live loop'];
const ADVANCED = ['Submitted', 'Live loop'];

/** @param {{ clock?: () => string, id?: () => string }} [options] @returns {Store} */
export function createStore(options = {}) {
  let n = 0;
  return {
    jobs: [], observations: [], events: [], outcomes: [],
    clock: options.clock ?? (() => new Date().toISOString()),
    id: options.id ?? (() => `job-${(n += 1)}`),
  };
}

/** @param {Store} store @param {string} id */
export function jobById(store, id) {
  const job = store.jobs.find(j => j.id === id);
  if (!job) throw Error('Record not found.');
  return job;
}

// lib/import-upsert.ts: an existing job keeps its name, draft and version; status, blocker and accepted wording merge.
/** @param {Job} job @param {SourceRow} row */
function mergeInto(job, row) {
  if (job.blocker === '' && !LOCKED.includes(job.status)) job.blocker = relay.importedBlocker(row.Notes);
  if (ADVANCED.includes(relay.importedJobStatus(row.Status))) job.accepted_draft = null;
  job.status = relay.mergeJobStatus(job.status, row.Status);
}

/** @param {Store} store @param {SourceRow} row @param {string} key @returns {Job} */
function insertJob(store, row, key) {
  /** @type {Job} */
  const job = {
    id: store.id(), job_key: key, name: relay.displayName(row.Name), url: relay.sourcePostingUrl(row),
    status: relay.importedJobStatus(row.Status), blocker: relay.importedBlocker(row.Notes), draft: '',
    accepted_draft: null, version: 1, receipt: null,
  };
  store.jobs.push(job);
  return job;
}

/**
 * What an import would do, without doing it (Relay's preview).
 * @param {Store} store @param {SourceRow[]} rows
 * @returns {{ new: number, known: number, submitted: number, items: { name: string, kind: string, key: string }[] }}
 */
export const previewRows = (store, rows) => relay.classify(rows, store.jobs);

/** Import rows: a matching posting URL joins the existing job; every row is kept as research. @param {Store} store @param {SourceRow[]} rows */
export function importRows(store, rows) {
  const report = previewRows(store, rows);
  /** @type {Job[]} */
  const touched = [];
  for (const row of rows) {
    const key = relay.sourceJobKey(row);
    const existing = store.jobs.find(j => j.job_key === key);
    if (existing) mergeInto(existing, row);
    touched.push(existing ?? insertJob(store, row, key));
    store.observations.push({ job_key: key, source: row.url, name: row.Name, status: row.Status, notes: row.Notes ?? '', at: store.clock() });
  }
  return { report, jobs: touched };
}

/** Add one job from a title, posting URL and notes (Relay's first-job form). @param {Store} store @param {{ title: string, url: string, notes: string }} fields */
export function addJob(store, fields) {
  const joined = relay.existingJobForUrl(store.jobs, fields.url);
  const { jobs } = importRows(store, [relay.firstJobRow(fields)]);
  return { job: /** @type {Job} */ (jobs[0]), joined: Boolean(joined) };
}

/**
 * Save a review (lib/job-review.ts). Status Ready records the draft as the accepted wording; any other status clears it.
 * @param {Store} store @param {{ id: string, version: number, draft: string, blocker: string, status: string }} input
 */
export function saveReview(store, input) {
  const job = jobById(store, input.id);
  relay.validateEdit(job, input);
  job.draft = input.draft;
  job.blocker = input.blocker;
  job.status = input.status;
  job.accepted_draft = input.status === 'Ready' ? input.draft : null;
  job.version += 1;
  store.events.push({ job_id: job.id, kind: input.status === 'Ready' ? 'Draft accepted' : 'Review saved', detail: input.status, at: store.clock() });
  return job;
}

/** Record an outcome (app/api/outcomes/route.ts). @param {Store} store @param {{ id: string, kind: string, receipt: string }} input */
export function recordOutcome(store, input) {
  const job = jobById(store, input.id);
  const entry = relay.validateOutcome(job, { kind: input.kind, receipt: input.receipt, occurred: store.clock() });
  job.status = relay.statusAfter(entry.kind) ?? job.status;
  job.receipt = entry.receipt ?? job.receipt;
  job.version += 1;
  store.outcomes.push({ job_id: job.id, kind: entry.kind, receipt: entry.receipt, occurred: entry.occurred });
  store.events.push({ job_id: job.id, kind: `Outcome: ${entry.kind}`, detail: entry.receipt ?? '', at: store.clock() });
  return job;
}

/** The wording on screen is the accepted wording, exactly (lib/editor.ts, showsExactAcceptance). @param {Job} job @param {string} draft */
export const isExactAcceptance = (job, draft) => job.status === 'Ready' && job.accepted_draft === draft;
