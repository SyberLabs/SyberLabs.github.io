// @ts-check
// The Relay demo's store (research/relay/store.js) over Relay's bundled rules (research/relay/vendor/relay-core.js).
// Each expectation is a rule stated in SyberLabs/relay: README ("Available in this early release"), lib/domain.ts,
// lib/job-review.ts, lib/import-upsert.ts and lib/outcomes.ts. Run: node --test test/relay/store.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addJob, createStore, importRows, isExactAcceptance, previewRows, recordOutcome, saveReview } from '../../research/relay/store.js';
// @ts-ignore: generated bundle without types.
import * as relay from '../../research/relay/vendor/relay-core.js';

const store = () => createStore({ clock: () => '2026-12-17T00:00:00.000Z' });
const POSTING = 'https://boards.greenhouse.io/examplerobotics/jobs/4012345';

test('matching posting URLs join one record, and earlier research stays', () => {
  const s = store();
  const first = addJob(s, { title: 'Operations Engineer', url: POSTING, notes: 'First look.' });
  const second = addJob(s, { title: 'Ops Engineer (repost)', url: `${POSTING}?utm_source=newsletter&gh_src=abc#app`, notes: 'Seen again.' });
  assert.equal(first.joined, false);
  assert.equal(second.joined, true);
  assert.equal(s.jobs.length, 1);
  assert.equal(second.job.id, first.job.id);
  assert.equal(second.job.name, 'Operations Engineer');
  assert.deepEqual(s.observations.map(o => o.notes), ['First look.', 'Seen again.']);
});

test('a job needs a role title and an HTTP(S) posting URL', () => {
  assert.throws(() => addJob(store(), { title: '', url: POSTING, notes: '' }), /Enter a role title/);
  assert.throws(() => addJob(store(), { title: 'Engineer', url: 'ftp://example.com/job', notes: '' }), /HTTP or HTTPS posting URL/);
});

test('accepting records the exact wording; changing it needs review again', () => {
  const s = store();
  const { job } = addJob(s, { title: 'Operations Engineer', url: POSTING, notes: '' });
  assert.throws(() => saveReview(s, { id: job.id, version: job.version, draft: '', blocker: '', status: 'Ready' }), /Add a draft and resolve its blocker/);
  assert.throws(() => saveReview(s, { id: job.id, version: job.version, draft: 'Hello.', blocker: 'Salary unknown', status: 'Ready' }), /resolve its blocker/);
  saveReview(s, { id: job.id, version: job.version, draft: 'Hello.', blocker: '', status: 'Ready' });
  assert.equal(job.accepted_draft, 'Hello.');
  assert.equal(isExactAcceptance(job, 'Hello.'), true);
  assert.equal(isExactAcceptance(job, 'Hello!'), false);
  saveReview(s, { id: job.id, version: job.version, draft: 'Hello!', blocker: '', status: 'Held' });
  assert.equal(job.accepted_draft, null);
  assert.equal(isExactAcceptance(job, 'Hello!'), false);
  assert.deepEqual(s.events.map(e => e.kind), ['Draft accepted', 'Review saved']);
});

test('a save against an old version is refused', () => {
  const s = store();
  const { job } = addJob(s, { title: 'Operations Engineer', url: POSTING, notes: '' });
  saveReview(s, { id: job.id, version: 1, draft: 'A', blocker: '', status: 'Held' });
  assert.throws(() => saveReview(s, { id: job.id, version: 1, draft: 'B', blocker: '', status: 'Held' }), /This record changed/);
});

test('the editor cannot mark a job submitted; a submission needs an accepted draft and a receipt', () => {
  const s = store();
  const { job } = addJob(s, { title: 'Operations Engineer', url: POSTING, notes: '' });
  assert.throws(() => saveReview(s, { id: job.id, version: job.version, draft: 'Hi', blocker: '', status: 'Submitted' }), /does not submit them/);
  assert.throws(() => recordOutcome(s, { id: job.id, kind: 'submitted', receipt: 'CONF-1234' }), /Accept the exact draft/);
  saveReview(s, { id: job.id, version: job.version, draft: 'Hi', blocker: '', status: 'Ready' });
  assert.throws(() => recordOutcome(s, { id: job.id, kind: 'submitted', receipt: '' }), /needs a receipt/);
  assert.throws(() => recordOutcome(s, { id: job.id, kind: 'screen', receipt: '' }), /Record the submission before/);
  recordOutcome(s, { id: job.id, kind: 'submitted', receipt: 'CONF-1234' });
  assert.equal(job.status, 'Submitted');
  assert.equal(job.receipt, 'CONF-1234');
  recordOutcome(s, { id: job.id, kind: 'screen', receipt: '' });
  assert.equal(job.status, 'Live loop');
});

test('a tracker CSV imports as research: statuses stay Held, and a re-import cannot reset a submitted job', () => {
  const s = store();
  const csv = relay.readTrackerCsv(`Company,Role,URL,Status,Notes\nExample Robotics,Operations Engineer,${POSTING},Applied,Referred by a friend\nSample Labs,Data Analyst,https://jobs.lever.co/samplelabs/abc-123,Interested,\n`);
  const mapping = relay.suggestTrackerMapping(csv.headers);
  assert.deepEqual(mapping, { company: 'Company', role: 'Role', url: 'URL', status: 'Status', notes: 'Notes' });
  const rows = relay.trackerRows(csv, mapping, 'My tracker');
  assert.deepEqual({ new: previewRows(s, rows).new, known: previewRows(s, rows).known }, { new: 2, known: 0 });
  importRows(s, rows);
  assert.deepEqual(s.jobs.map(j => j.status), ['Held', 'Held']);
  const job = /** @type {import('../../research/relay/store.js').Job} */ (s.jobs[0]);
  saveReview(s, { id: job.id, version: job.version, draft: 'Hi', blocker: '', status: 'Ready' });
  recordOutcome(s, { id: job.id, kind: 'submitted', receipt: 'CONF-1234' });
  const again = previewRows(s, rows);
  assert.deepEqual({ new: again.new, known: again.known, submitted: again.submitted }, { new: 0, known: 1, submitted: 1 });
  importRows(s, rows);
  assert.equal(job.status, 'Submitted');
  assert.equal(s.jobs.length, 2);
});

test('a CSV without the three required columns, or with a bad URL, imports nothing', () => {
  const csv = relay.readTrackerCsv('Company,Role,URL\nExample Robotics,Operations Engineer,not-a-url\n');
  assert.throws(() => relay.trackerRows(csv, { company: 'Company', role: 'Role', url: '', status: '', notes: '' }, 'T'), /Choose the company, role and posting URL columns/);
  assert.throws(() => relay.trackerRows(csv, relay.suggestTrackerMapping(csv.headers), 'T'), /Opportunity row 1: .*No rows were imported/);
});

test('a job that has ended stays ended when it is found again', () => {
  const s = store();
  const { job } = addJob(s, { title: 'Operations Engineer', url: POSTING, notes: '' });
  saveReview(s, { id: job.id, version: job.version, draft: 'Hi', blocker: '', status: 'Ready' });
  recordOutcome(s, { id: job.id, kind: 'submitted', receipt: 'CONF-1234' });
  recordOutcome(s, { id: job.id, kind: 'rejected', receipt: '' });
  assert.equal(job.status, 'Closed');
  addJob(s, { title: 'Operations Engineer', url: POSTING, notes: 'Reposted.' });
  assert.equal(job.status, 'Closed');
  assert.throws(() => recordOutcome(s, { id: job.id, kind: 'screen', receipt: '' }), /already ended/);
});
