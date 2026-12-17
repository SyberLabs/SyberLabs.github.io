// @ts-check
// The demo on /research/dynamic-circulator/: one agent on one of three demo graphs, moved by kernel.js.
import { adapters } from './adapters.js';
import { FEEDBACK_NOISE, buildTopology, feedback, sample, transitionRow } from './kernel.js';

const SEED = 20261216;
const W = 520;
const H = 400;

/** @param {string} id */
const el = id => /** @type {HTMLElement} */ (document.getElementById(id));
/** @param {string} text */
const esc = text => text.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);
/** @param {number} p */
const pct = p => `${(p * 100).toFixed(1)}%`;

// mulberry32: a small seeded generator, so Reset replays the same walk.
/** @param {number} seed */
function generator(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A standard normal draw (Box-Muller). @param {() => number} random */
const normal = random => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());

const state = {
  adapter: /** @type {import('./kernel.js').Adapter} */ (adapters.mall),
  topo: buildTopology(/** @type {import('./kernel.js').Adapter} */ (adapters.mall)),
  preset: '', telemetry: /** @type {number[]} */ ([]), position: 0, steps: 0,
  visits: /** @type {number[]} */ ([]), beta: 5, tau: 1, random: generator(SEED),
};

/** @param {string} [preset] */
function reset(preset) {
  const names = Object.keys(state.adapter.intentPresets);
  state.preset = preset ?? state.preset;
  if (!names.includes(state.preset)) state.preset = /** @type {string} */ (names[0]);
  state.telemetry = [.../** @type {number[]} */ (state.adapter.intentPresets[state.preset])];
  state.position = 0;
  state.steps = 0;
  state.visits = state.topo.labels.map((_, i) => (i === 0 ? 1 : 0));
  state.random = generator(SEED);
}

/** @param {string} key */
function choose(key) {
  state.adapter = /** @type {import('./kernel.js').Adapter} */ (adapters[key]);
  state.topo = buildTopology(state.adapter);
  state.beta = state.adapter.defaultBeta;
  reset(Object.keys(state.adapter.intentPresets)[0]);
}

const row = () => transitionRow(state.topo, { telemetry: state.telemetry, from: state.position }, { beta: state.beta, tau: state.tau });

function step() {
  const next = sample(row(), state.random());
  if (next < 0) return false;
  const noise = state.telemetry.map(() => normal(state.random));
  state.telemetry = feedback(state.telemetry, /** @type {number[]} */ (state.topo.features[next]), FEEDBACK_NOISE > 0 ? noise : undefined);
  state.position = next;
  state.steps += 1;
  state.visits[next] = (state.visits[next] ?? 0) + 1;
  return true;
}

/** @param {number} i @param {number} n */
function point(i, n) {
  const angle = -Math.PI / 2 + (2 * Math.PI * i) / n;
  return { x: W / 2 + 150 * Math.cos(angle), y: H / 2 + 140 * Math.sin(angle) };
}

/** @param {number[]} probabilities */
function edgesSvg(probabilities) {
  const n = state.topo.labels.length;
  const lines = [];
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      const d = /** @type {number} */ (/** @type {number[]} */ (state.topo.distance[i])[j]);
      if (i === j || !Number.isFinite(d) || i === state.position) continue;
      const a = point(i, n);
      const b = point(j, n);
      lines.push(`<line class="dc-edge" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`);
    }
  }
  const from = point(state.position, n);
  probabilities.forEach((p, j) => {
    if (p <= 0) return;
    const to = point(j, n);
    lines.push(`<line class="dc-edge dc-edge--live" x1="${from.x}" y1="${from.y}" x2="${to.x}" y2="${to.y}" stroke-width="${(1.5 + 9 * p).toFixed(2)}"/>`);
  });
  return lines.join('');
}

/** @param {number[]} probabilities */
function nodesSvg(probabilities) {
  const n = state.topo.labels.length;
  return state.topo.labels.map((label, i) => {
    const { x, y } = point(i, n);
    const here = i === state.position;
    const p = /** @type {number} */ (probabilities[i]);
    const below = y > H / 2;
    const note = p > 0 ? `<text class="dc-p" x="${x}" y="${y + (below ? 44 : -38)}">${pct(p)}</text>` : '';
    return `<circle class="dc-node${here ? ' dc-node--here' : ''}" cx="${x}" cy="${y}" r="${here ? 13 : 9}"/>
      <text class="dc-label" x="${x}" y="${y + (below ? 30 : -22)}">${esc(label)}</text>${note}`;
  }).join('');
}

/** @param {number[]} probabilities */
function tableHtml(probabilities) {
  return state.topo.labels.map((label, i) => {
    const p = /** @type {number} */ (probabilities[i]);
    const here = i === state.position ? ' <span class="dc-here">agent is here</span>' : '';
    return `<tr><th scope="row">${esc(label)}${here}</th><td><span class="dc-bar" style="width:${(p * 100).toFixed(1)}%"></span></td>
      <td class="dc-num">${p > 0 ? pct(p) : '0'}</td><td class="dc-num">${state.visits[i] ?? 0}</td></tr>`;
  }).join('');
}

function telemetryHtml() {
  return state.adapter.featureLabels.map((label, i) => {
    const value = /** @type {number} */ (state.telemetry[i]);
    return `<li><span>${esc(label)}</span><span class="dc-track"><span class="dc-bar" style="width:${Math.max(0, Math.min(1, value)) * 100}%"></span></span><span class="dc-num">${value.toFixed(3)}</span></li>`;
  }).join('');
}

function render() {
  const probabilities = row();
  const here = /** @type {string} */ (state.topo.labels[state.position]);
  el('dc-graph').innerHTML = `<title>${esc(state.adapter.name)}: the agent is at ${esc(here)}</title>${edgesSvg(probabilities)}${nodesSvg(probabilities)}`;
  el('dc-rows').innerHTML = tableHtml(probabilities);
  el('dc-telemetry').innerHTML = telemetryHtml();
  el('dc-status').textContent = probabilities.some(p => p > 0)
    ? `Step ${state.steps}. The agent is at ${here}.`
    : `Step ${state.steps}. The agent is at ${here}, which has no way out. Reset to walk again.`;
  el('dc-description').textContent = state.adapter.description;
  el('dc-presets').innerHTML = Object.keys(state.adapter.intentPresets).map(name =>
    `<button type="button" class="dc-chip" data-preset="${esc(name)}" aria-pressed="${name === state.preset}">${esc(name)}</button>`).join('');
  /** @type {HTMLInputElement} */ (el('dc-beta')).value = String(state.beta);
  el('dc-beta-out').textContent = state.beta.toFixed(1);
  el('dc-tau-out').textContent = state.tau.toFixed(1);
}

/** @param {number} count */
function walk(count) {
  for (let i = 0; i < count && step(); i += 1);
  render();
}

function start() {
  const select = /** @type {HTMLSelectElement} */ (el('dc-topology'));
  select.innerHTML = Object.values(adapters).map(a => `<option value="${a.key}">${esc(a.name)}</option>`).join('');
  select.addEventListener('change', () => { choose(select.value); render(); });
  el('dc-presets').addEventListener('click', event => {
    const preset = /** @type {HTMLElement} */ (event.target).dataset.preset;
    if (preset) { reset(preset); render(); }
  });
  el('dc-beta').addEventListener('input', event => { state.beta = Number(/** @type {HTMLInputElement} */ (event.target).value); render(); });
  el('dc-tau').addEventListener('input', event => { state.tau = Number(/** @type {HTMLInputElement} */ (event.target).value); render(); });
  el('dc-step').addEventListener('click', () => walk(1));
  el('dc-run').addEventListener('click', () => walk(25));
  el('dc-reset').addEventListener('click', () => { reset(); render(); });
  choose('mall');
  el('dc-demo').hidden = false;
  render();
}

start();
