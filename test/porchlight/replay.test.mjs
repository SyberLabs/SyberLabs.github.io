// @ts-check
// The seven reports on /mateo/porchlight/ against PorchLight's own pipeline. fixtures.json holds what app/pipeline.py
// made of the same reports with no API key (make-fixtures.py). Run: node --test test/porchlight/replay.test.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { REPORTS, TAMPERS, replay } from '../../mateo/porchlight/replay.js';
import { PROMPT_VERSION, ROUTES, TRIAGE } from '../../mateo/porchlight/vendor/recorded.js';

const fixtures = JSON.parse(await readFile(new URL('./fixtures.json', import.meta.url), 'utf8'));
const CARD_FIELDS = ['category', 'severity', 'summary', 'agency', 'channel', 'channel_url', 'already_reported', 'sources', 'draft_subject', 'draft_body'];

/** @param {string} id */
const report = id => /** @type {import('../../mateo/porchlight/replay.js').Report} */ (REPORTS.find(r => r.id === id));
/** @param {string} pinId */
const ran = pinId => fixtures.pipeline.find((/** @type {{ pin_id: string }} */ c) => c.pin_id === pinId);

for (const [id, pinId] of /** @type {[string, string][]} */ ([['streetlight', 'f1x001'], ['phone', 'f1x002'], ['generator', 'f1x004']])) {
  test(`${id}: the page's outcome is the app's own`, () => {
    const { pin, trace } = ran(pinId);
    const out = replay(report(id), pinId);
    assert.equal(out.note, pin.note);
    assert.equal(out.place, pin.address_hint);
    assert.equal(out.emergency, pin.emergency);
    assert.equal(out.status, pin.status);
    assert.equal(out.reason, pin.needs_human_reason);
    for (const field of CARD_FIELDS) assert.deepEqual(/** @type {any} */ (out.card)[field], pin[field], field);
    const routed = trace.find((/** @type {{ step: string }} */ t) => t.step === 'route').detail;
    assert.equal(out.origin, routed.startsWith('cache') ? 'recorded' : 'fallback');
  });
}

test('gas: an emergency is not routed, and the app says to call 911', () => {
  const { pin, trace } = ran('f1x003');
  const out = replay(report('gas'), 'f1x003');
  assert.deepEqual([out.emergency, out.status, out.reason, out.summary], [pin.emergency, pin.status, pin.needs_human_reason, pin.summary]);
  assert.equal(out.card, null);
  assert.equal(out.words, 'gas leak');
  assert.equal(trace.length, 1, 'the app stopped after its first step');
  assert.ok((out.model?.emergency_p ?? 0) >= 0.5, 'the recorded model check also says emergency');
});

test('the phone report was stored with the number already removed', () => {
  assert.match(report('phone').note, /\[phone removed\]$/);
  assert.equal(ran('f1x002').pin.note, report('phone').note);
  assert.notEqual(ran('f1x002').typed, report('phone').note);
});

test('every recorded card passes the source check, and each tampering fails it as the Python does', () => {
  const routedReports = REPORTS.filter(r => r.route);
  assert.equal(routedReports.length, 5);
  for (const r of routedReports) {
    assert.equal(replay(r, 'abc123').status, 'routed', r.id);
    for (const [key, name] of /** @type {[string, string][]} */ ([['link', 'invented link on another site'], ['sources', 'invented sources']])) {
      const want = fixtures.verify.find((/** @type {{ name: string }} */ v) => v.name === `${r.route}: ${name}`);
      const out = replay(r, 'abc123', TAMPERS[key]?.apply);
      assert.deepEqual([out.status, out.reason], ['needs_human', want.reason], `${r.id}: ${name}`);
      assert.equal(want.verified, false);
      assert.equal(out.card?.channel_url, want.checked.channel_url);
      assert.deepEqual(out.card?.sources, want.checked.sources);
    }
  }
});

test('three of the routed cards were recorded under an earlier prompt, which a keyless copy of the app no longer serves', () => {
  const earlier = REPORTS.filter(r => ROUTES.find(route => route.file === r.route)?.prompt === null).map(r => r.id);
  assert.deepEqual(earlier, ['pothole', 'graffiti', 'branch']);
  const current = REPORTS.filter(r => ROUTES.find(route => route.file === r.route)?.prompt === PROMPT_VERSION).map(r => r.id);
  assert.deepEqual(current, ['streetlight', 'phone']);
  const pothole = ran('f1x005');
  assert.equal(pothole.pin.note, report('pothole').note);
  assert.equal(pothole.pin.status, 'needs_human', 'the app at this commit, with no key, falls back for the pothole report');
  assert.equal(replay(report('pothole'), 'f1x005').status, 'routed', 'the page replays the recorded card');
});

test('the gas and streetlight notes have a recorded model check', () => {
  const notes = TRIAGE.map(t => t.note);
  for (const id of ['gas', 'streetlight', 'phone']) assert.ok(notes.includes(report(id).note), id);
});

test('the page names the mistake in each of the three earlier drafts, and only there', () => {
  for (const r of REPORTS.filter(x => x.route)) {
    const body = replay(r, r.pin).card?.draft_body ?? '';
    assert.equal(body.includes('[date of report]'), r.flaw === 'placeholder', `${r.id}: placeholder`);
    assert.equal(/\b(January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, \d{4}\b/.test(body), r.flaw === 'date', `${r.id}: a date`);
    assert.ok(!/\d{4}/.test(r.note.replace(/\d+(th|st|nd|rd)/g, '')), `${r.id}: the note gives no date`);
  }
});

test('a recorded draft is shown under the pin id it was recorded with', () => {
  assert.deepEqual(REPORTS.map(r => r.pin), ['fe121d', '', 'seed08', 'c6b192', 'bx', 'bx', 'bx']);
  for (const r of REPORTS.filter(x => x.route)) {
    const route = ROUTES.find(x => x.file === r.route);
    assert.equal(replay(r, r.pin).card?.draft_subject, route?.card.draft_subject, r.id);
  }
});

test('the first three reports show the three outcomes: routed, a possible emergency, left for a person', () => {
  const outcomes = REPORTS.slice(0, 3).map(r => { const out = replay(r, r.pin); return out.emergency ? 'emergency' : out.status; });
  assert.deepEqual(outcomes, ['routed', 'emergency', 'needs_human']);
});
