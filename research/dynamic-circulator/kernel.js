// @ts-check
// The base routing law of Dynamic Circulator, ported from kernel.py in SyberLabs/dynamic-circulator:
//   alignment_j = telemetry . features_j + bias_j
//   W_ij        = alpha * D_ij - beta * alignment_j
//   P_i:        = softmax over reachable j of -floor(W_ij) / tau
// After a move the visited node's features feed back into the telemetry. Edge learning, the memory law and the
// population simulator are not ported. test/circulator/kernel.test.mjs checks this file against the Python kernel.

const ALPHA = 1;
const FLOOR = 0.1;
const SHARPNESS = 5;
export const FEEDBACK_RATE = 0.15;
export const FEEDBACK_NOISE = 0.02;

/** @typedef {{ key: string, name: string, description: string, undirected: boolean, nodes: Record<string, number[]>, edges: [string, string, number][], featureLabels: string[], intentPresets: Record<string, number[]>, defaultBeta: number }} Adapter */
/** @typedef {{ labels: string[], features: number[][], distance: number[][], bias: number[] }} Topology */

/** @param {Adapter} adapter @returns {Topology} */
export function buildTopology(adapter) {
  const labels = Object.keys(adapter.nodes);
  const index = new Map(labels.map((label, i) => [label, i]));
  const distance = labels.map((_, i) => labels.map((__, j) => (i === j ? 0 : Infinity)));
  for (const [from, to, d] of adapter.edges) {
    const a = /** @type {number} */ (index.get(from));
    const b = /** @type {number} */ (index.get(to));
    /** @type {number[]} */ (distance[a])[b] = d;
    if (adapter.undirected) /** @type {number[]} */ (distance[b])[a] = d;
  }
  // adapters.py puts a bias of 0.3 on the first node when an adapter names none; the three here name none.
  return { labels, features: labels.map(label => /** @type {number[]} */ (adapter.nodes[label])), distance, bias: labels.map((_, i) => (i === 0 ? 0.3 : 0)) };
}

/** @param {number[]} a @param {number[]} b */
const dot = (a, b) => a.reduce((sum, value, i) => sum + value * /** @type {number} */ (b[i]), 0);

// Softplus floor (kernel.py, _soft_floor): weights cannot fall far below FLOOR.
/** @param {number} w */
function softFloor(w) {
  const delta = SHARPNESS * (w - FLOOR);
  if (delta > 20 || !Number.isFinite(delta)) return w;
  return FLOOR + Math.log1p(Math.exp(delta)) / SHARPNESS;
}

/** @param {number} d */
const reachable = d => d > 0 && Number.isFinite(d);

/** @param {number[]} logits */
function softmax(logits) {
  const finite = logits.filter(Number.isFinite);
  if (!finite.length) return logits.map(() => 0);
  const top = Math.max(...finite);
  const exp = logits.map(l => (Number.isFinite(l) ? Math.exp(l - top) : 0));
  const sum = exp.reduce((a, b) => a + b, 0);
  return exp.map(e => e / sum);
}

/**
 * Next-move probabilities from one node. A node with no way out gets all zeros.
 * @param {Topology} topo @param {{ telemetry: number[], from: number }} agent @param {{ beta: number, tau: number }} law
 */
export function transitionRow(topo, agent, law) {
  const { telemetry, from } = agent;
  const tau = Math.max(law.tau, 1e-8);
  const row = /** @type {number[]} */ (topo.distance[from]);
  return softmax(row.map((d, j) => {
    if (!reachable(d)) return -Infinity;
    const alignment = dot(telemetry, /** @type {number[]} */ (topo.features[j])) + /** @type {number} */ (topo.bias[j]);
    return -softFloor(ALPHA * d - law.beta * alignment) / tau;
  }));
}

/**
 * Telemetry after visiting a node: a blend toward the node's features, optional noise, then unit length.
 * @param {number[]} telemetry @param {number[]} features @param {number[]} [noise] one standard normal draw per feature
 */
export function feedback(telemetry, features, noise) {
  const next = telemetry.map((t, i) => (1 - FEEDBACK_RATE) * t + FEEDBACK_RATE * /** @type {number} */ (features[i])
    + (noise ? /** @type {number} */ (noise[i]) * FEEDBACK_NOISE : 0));
  const norm = Math.hypot(...next);
  return norm > 0 ? next.map(v => v / norm) : next;
}

/** Inverse-CDF sample, as kernel.py's sample_rows. @param {number[]} row @param {number} u in [0, 1) */
export function sample(row, u) {
  let cumulative = 0;
  for (let j = 0; j < row.length; j += 1) {
    cumulative += /** @type {number} */ (row[j]);
    if (cumulative >= u && /** @type {number} */ (row[j]) > 0) return j;
  }
  return row.findLastIndex(p => p > 0);
}
