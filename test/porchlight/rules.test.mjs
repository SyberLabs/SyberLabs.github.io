// @ts-check
// The rules on /mateo/porchlight/ against PorchLight's own Python. fixtures.json was written by make-fixtures.py, which
// runs the project's modules with no API key (its `source` field names the commit). Never edit a fixture by hand.
// Run: node --test test/porchlight/rules.test.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import {
  EMERGENCY_MESSAGE, emergencyWords, enforceSources, fallbackCard, isEmergency, retag, ruleCategory, ruleSeverity,
  scrub, siteOf, urlIsPlausible, verifyCard,
} from '../../mateo/porchlight/rules.js';

const fixtures = JSON.parse(await readFile(new URL('./fixtures.json', import.meta.url), 'utf8'));

test('the fixtures name the commit they were written from', () => {
  assert.match(fixtures.source, /^sykosyber\/porchlight at [0-9a-f]{7}:/);
});

test('the page states how many cases these tests compare: 280', async () => {
  const lists = ['emergency', 'scrub', 'category', 'site', 'plausible', 'verify', 'fallback', 'retag'];
  const cases = lists.reduce((sum, name) => sum + fixtures[name].length, 0);
  const page = await readFile(new URL('../../mateo/porchlight/index.html', import.meta.url), 'utf8');
  assert.equal(cases, 280);
  assert.ok(page.includes(`on ${cases} cases`), 'mateo/porchlight/index.html states the count');
});

test('the emergency keywords flag the notes the Python flags, and no others', () => {
  assert.ok(fixtures.emergency.length >= 50);
  for (const [note, expected] of fixtures.emergency) assert.equal(isEmergency(note), expected, JSON.stringify(note));
  assert.equal(emergencyWords('Strong gas leak smell near the corner store'), 'gas leak');
  assert.equal(EMERGENCY_MESSAGE, fixtures.emergency_message);
});

test('personal details are removed exactly as the Python removes them', () => {
  assert.ok(fixtures.scrub.length >= 35);
  for (const [text, expected] of fixtures.scrub) assert.equal(scrub(text), expected, JSON.stringify(text.slice(0, 80)));
  assert.equal(scrub(null), '');
});

test('the rule-based category and severity match the Python for every rule', () => {
  assert.ok(fixtures.category.length >= 75);
  for (const [note, category, severity] of fixtures.category) {
    assert.equal(ruleCategory(note), category, `category of ${JSON.stringify(note)}`);
    assert.equal(ruleSeverity(note), severity, `severity of ${JSON.stringify(note)}`);
  }
});

test('a link is read to the same site, and judged official or not, as the Python does', () => {
  for (const [url, site] of fixtures.site) assert.equal(siteOf(url), site, JSON.stringify(url));
  for (const [url, expected] of fixtures.plausible) assert.equal(urlIsPlausible(url), expected, JSON.stringify(url));
});

test('the source check gives the Python verdict on every recorded card, as recorded and tampered with', () => {
  assert.ok(fixtures.verify.length >= 40);
  for (const { name, card, allowed, checked, verified, reason } of fixtures.verify) {
    const out = enforceSources(card, new Set(allowed));
    assert.deepEqual(out, checked, `${name}: the card after the source filter`);
    assert.deepEqual(verifyCard(out), { verified, reason }, `${name}: the verdict`);
  }
  assert.ok(fixtures.verify.some((/** @type {{ verified: boolean }} */ v) => v.verified));
  assert.ok(fixtures.verify.some((/** @type {{ verified: boolean }} */ v) => !v.verified));
});

test('the fallback card is the Python fallback card', () => {
  for (const { pin_id: pinId, note, hint, snippets, card } of fixtures.fallback) {
    assert.deepEqual(fallbackCard({ pinId, note, place: hint }, snippets), card, JSON.stringify(note));
  }
});

test('a draft subject gets its pin tag as in the Python', () => {
  for (const { subject, pin_id: pinId, category, hint, out } of fixtures.retag) {
    assert.equal(retag(subject, pinId, { category, place: hint }), out, JSON.stringify(subject.slice(0, 40)));
  }
});
