// @ts-check
// The browser kernel on /research/dynamic-circulator/ against the Python kernel. fixtures.json was written by running
// kernel.py and adapters.py from SyberLabs/dynamic-circulator (its `source` field names the commit) with feedback
// noise set to 0. Run: node --test test/circulator/kernel.test.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { adapters } from '../../research/dynamic-circulator/adapters.js';
import { buildTopology, feedback, sample, transitionRow } from '../../research/dynamic-circulator/kernel.js';

const fixtures = JSON.parse(await readFile(new URL('./fixtures.json', import.meta.url), 'utf8'));
const TOLERANCE = 1e-9;

/** @param {number[]} got @param {number[]} want @param {string} what */
function close(got, want, what) {
  assert.equal(got.length, want.length, what);
  got.forEach((value, i) => assert.ok(Math.abs(value - /** @type {number} */ (want[i])) < TOLERANCE, `${what}[${i}]: ${value} vs ${want[i]}`));
}

for (const [key, fixture] of Object.entries(fixtures.adapters)) {
  const adapter = /** @type {import('../../research/dynamic-circulator/kernel.js').Adapter} */ (adapters[key]);

  test(`${key}: the page's topology is the Python adapter's`, () => {
    for (const field of ['name', 'undirected', 'nodes', 'edges', 'featureLabels', 'intentPresets', 'defaultBeta']) {
      assert.deepEqual(/** @type {any} */ (adapter)[field], fixture[field], field);
    }
  });

  test(`${key}: transition probabilities match kernel.py for every preset, temperature and beta`, () => {
    const topo = buildTopology(adapter);
    for (const c of fixture.cases) {
      topo.labels.forEach((_, from) => close(transitionRow(topo, { telemetry: c.telemetry, from }, { beta: c.beta, tau: c.tau }), c.P[from], `${c.preset} tau ${c.tau} row ${from}`));
    }
  });

  test(`${key}: feedback without noise matches kernel.py`, () => {
    const topo = buildTopology(adapter);
    for (const c of fixture.cases) {
      topo.features.forEach((features, j) => close(feedback(c.telemetry, features), c.feedback[j], `${c.preset} node ${j}`));
    }
  });
}

test('every row is a distribution over reachable nodes, or all zeros at a dead end', () => {
  for (const adapter of Object.values(adapters)) {
    const topo = buildTopology(adapter);
    const telemetry = /** @type {number[]} */ (Object.values(adapter.intentPresets)[0]);
    topo.labels.forEach((_, from) => {
      const row = transitionRow(topo, { telemetry, from }, { beta: adapter.defaultBeta, tau: 1 });
      const sum = row.reduce((a, b) => a + b, 0);
      assert.ok(Math.abs(sum - 1) < TOLERANCE || sum === 0, `${adapter.key} row ${from} sums to ${sum}`);
      assert.equal(row[from], 0, 'no self move');
    });
  }
});

test('sample picks by cumulative probability and never a zero entry', () => {
  assert.equal(sample([0, 0.25, 0.75], 0), 1);
  assert.equal(sample([0, 0.25, 0.75], 0.25), 1);
  assert.equal(sample([0, 0.25, 0.75], 0.26), 2);
  assert.equal(sample([0.5, 0.5, 0], 0.9999999), 1);
  assert.equal(sample([0, 0, 0], 0.5), -1);
});
