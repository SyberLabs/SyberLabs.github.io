/* Strata fauna C: three fish made of light.
     dunkleosteus  (Devonian)  the armoured apex fish, in the short, deep, tuna-bodied reconstruction
     helicoprion   (Permian)   the whorl-tooth "shark", its spiral standing inside the lower jaw
     teleost       (Cenozoic)  a shoal of herring (after Xyne grex), ONE body per shoal
   Each is one Tank.defineSpecies (API.md). They share a small private kit: a spine of stations that carries a
   travelling wave (amplitude growing toward the tail, driven by s.phase; s.turn bends it into turns), lofted glass
   skins and fine line sets that ride the stations, and fins drawn as fans of rays. Stiff hard parts (armour, jaws,
   the whorl, pectoral fins) are static shared geometry moved by their Object3D; only the soft body is rewritten.
   Notes for the integrator: NOTES-fauna-c.md. */
(function () {
'use strict';
const T = window.Tank; if (!T || !T.defineSpecies) return;
let THREE = null;
const PI = Math.PI, TAU = PI * 2, rnd = Math.random;
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const lerp = (a, b, k) => a + (b - a) * k;
const ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const sgp = (x, e) => x < 0 ? -Math.pow(-x, e) : Math.pow(x, e);
const h01 = (seed, k) => { let x = Math.imul((seed | 0) ^ Math.imul(k + 1, 0x9E3779B1), 0x85EBCA6B); x ^= x >>> 13; x = Math.imul(x, 0xC2B2AE35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };

/* =====================================================================================================
   The kit
   ===================================================================================================== */
/* a smooth monotone curve through control points [[x, y], ...]; flat beyond its ends */
function curve(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0]), n = p.length, x = p.map(q => q[0]), y = p.map(q => q[1]), d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((y[i + 1] - y[i]) / (x[i + 1] - x[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]);
  return function (t) {
    if (t <= x[0]) return y[0]; if (t >= x[n - 1]) return y[n - 1];
    let i = 0; while (t > x[i + 1]) i++;
    const h = x[i + 1] - x[i], s = (t - x[i]) / h, s2 = s * s, s3 = s2 * s;
    return y[i] * (2 * s3 - 3 * s2 + 1) + m[i] * h * (s3 - 2 * s2 + s) + y[i + 1] * (3 * s2 - 2 * s3) + m[i + 1] * h * (s3 - s2);
  };
}
/* a flat [x, y, ...] polyline made smooth (Catmull-Rom through its points) */
function smooth(p, per, closed) {
  const n = p.length / 2, out = [], at = i => (closed ? (i % n + n) % n : clamp(i, 0, n - 1)) * 2, m = closed ? n : n - 1;
  for (let i = 0; i < m; i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      for (let e = 0; e < 2; e++) out.push(0.5 * (2 * p[b + e] + (p[c + e] - p[a + e]) * t + (2 * p[a + e] - 5 * p[b + e] + 4 * p[c + e] - p[d + e]) * t2 + (3 * p[b + e] - p[a + e] - 3 * p[c + e] + p[d + e]) * t3));
    }
  }
  if (closed) out.push(out[0], out[1]); else out.push(p[n * 2 - 2], p[n * 2 - 1]);
  return out;
}
/* n points evenly spaced along a flat polyline */
function resample(p, n) {
  const m = p.length / 2, L = [0]; for (let i = 1; i < m; i++) L.push(L[i - 1] + Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]));
  const out = [], tot = L[m - 1]; let k = 0;
  for (let i = 0; i < n; i++) { const d = tot * i / (n - 1); while (k < m - 2 && L[k + 1] < d) k++; const f = L[k + 1] > L[k] ? clamp((d - L[k]) / (L[k + 1] - L[k])) : 0; out.push(lerp(p[k * 2], p[k * 2 + 2], f), lerp(p[k * 2 + 1], p[k * 2 + 3], f)); }
  return out;
}
function circ(cx, cy, r, n, a0, a1) { const p = []; a0 = a0 || 0; a1 = a1 === undefined ? TAU : a1; for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n); p.push(cx + r * Math.cos(a), cy + r * Math.sin(a)); } return p; }
/* a fin as fine rays. `lead` runs from the front root to the tip, `trail` from the tip back to the rear root, `base` along the
   body between the roots. Returns polylines { p: [x, y, t, ...], a0, a1 } (t 0 at the root, 1 at the margin; light a0 to a1) */
function fin(base, lead, trail, n, bow, seg) {
  const out = [], NL = 8, L = resample(smooth(lead, 4), NL), TR = resample(smooth(trail, 4), n), B = resample(base, n); seg = seg || 4;
  { const p = []; for (let i = 0; i < NL; i++) p.push(L[i * 2], L[i * 2 + 1], i / (NL - 1)); out.push({ p, a0: 0.95, a1: 0.55 }); }             // the leading edge: the stoutest ray
  let dx = L[4] - L[0], dy = L[5] - L[1]; const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
  for (let i = 1; i < n - 1; i++) {                                                                                                         // each ray leaves the body the way the leading edge does, then bends to the margin
    const x0 = B[i * 2], y0 = B[i * 2 + 1], x1 = TR[i * 2], y1 = TR[i * 2 + 1], len = Math.hypot(x1 - x0, y1 - y0);
    const cx = lerp((x0 + x1) / 2, x0 + dx * len * 0.5, bow), cy = lerp((y0 + y1) / 2, y0 + dy * len * 0.5, bow), p = [];
    for (let k = 0; k <= seg; k++) { const t = k / seg, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t; p.push(a * x0 + b * cx + c * x1, a * y0 + b * cy + c * y1, t); }
    out.push({ p, a0: 0.62, a1: 0.1 });
  }
  { const p = []; for (let i = 0; i < n; i++) p.push(TR[i * 2], TR[i * 2 + 1], 1 - 0.999 * Math.pow(i / (n - 1), 4)); out.push({ p, a0: 0.3, a1: 0.3 }); }   // the trailing margin, faint
  return out;
}

/* ---- static line sets: shared geometry, moved by its Object3D ---- */
function LB() { this.p = []; this.c = []; }
LB.prototype.seg = function (x1, y1, z1, x2, y2, z2, l1, l2) { this.p.push(x1, y1, z1, x2, y2, z2); if (l2 === undefined) l2 = l1; this.c.push(l1, l1, l1, l2, l2, l2); };
LB.prototype.geo = function () { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.userData.shared = true; return g; };
/* ---- line sets that ride the spine: each vertex belongs to a station; `w` lets a fin tip lag behind its root ---- */
function DB(xs) { this.xs = xs; this.j = []; this.o = []; this.w = []; this.c = []; }
DB.prototype.near = function (x) { const xs = this.xs; let b = 0, d = 9; for (let i = 0; i < xs.length; i++) { const e = Math.abs(xs[i] - x); if (e < d) { d = e; b = i; } } return b; };
DB.prototype.v = function (x, y, z, w, l) { const j = this.near(x); this.j.push(j); this.o.push(x - this.xs[j], y, z); this.w.push(w || 0); this.c.push(l, l, l); };
DB.prototype.seg = function (x1, y1, z1, w1, l1, x2, y2, z2, w2, l2) { this.v(x1, y1, z1, w1, l1); this.v(x2, y2, z2, w2, l2); };
DB.prototype.path = function (p, z, l0, l1, w) { const n = p.length / 2; for (let i = 0; i < n - 1; i++) { const a = i / (n - 1), b = (i + 1) / (n - 1); this.seg(p[i * 2], p[i * 2 + 1], z, w || 0, lerp(l0, l1, a), p[i * 2 + 2], p[i * 2 + 3], z, w || 0, lerp(l0, l1, b)); } };
DB.prototype.fin = function (rays, z, wk, lk) { for (const r of rays) { const p = r.p, n = p.length / 3; for (let i = 0; i < n - 1; i++) { const a = p[i * 3 + 2], b = p[i * 3 + 5]; this.seg(p[i * 3], p[i * 3 + 1], z, wk * a * a, lerp(r.a0, r.a1, a) * lk, p[i * 3 + 3], p[i * 3 + 4], z, wk * b * b, lerp(r.a0, r.a1, b) * lk); } } };
DB.prototype.done = function () { return { n: this.j.length, J: new Uint8Array(this.j), O: new Float32Array(this.o), W: new Float32Array(this.w), C: new Float32Array(this.c) }; };
/* ---- a lofted skin on stations j0..j1: ring(j, angle) gives [y, z]; normals come from the rest shape ---- */
function loft(xs, j0, j1, NA, ring) {
  const nr = j1 - j0 + 1, n = nr * NA, J = new Uint8Array(n), O = new Float32Array(n * 3), P = new Float32Array(n * 3), I = [];
  for (let r = 0; r < nr; r++) for (let a = 0; a < NA; a++) { const k = (r * NA + a) * 3, q = ring(j0 + r, a / NA * TAU); J[r * NA + a] = j0 + r; O[k + 1] = P[k + 1] = q[0]; O[k + 2] = P[k + 2] = q[1]; P[k] = xs[j0 + r]; }
  for (let r = 0; r < nr - 1; r++) for (let a = 0; a < NA; a++) { const p = r * NA + a, q = r * NA + (a + 1) % NA; I.push(p, p + NA, q, q, p + NA, q + NA); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  const N = new Float32Array(g.attributes.normal.array); g.dispose();
  return { n, J, O, N, I: new Uint16Array(I) };
}
/* ---- a static shell: fn(u, v) gives [x, y, z] on an NR by NC grid ---- */
function shell(NR, NC, closed, fn) {
  const P = [], I = [], cols = closed ? NC : NC - 1;
  for (let r = 0; r < NR; r++) for (let c = 0; c < NC; c++) { const q = fn(r / (NR - 1), c / cols); P.push(q[0], q[1], q[2]); }
  for (let r = 0; r < NR - 1; r++) for (let c = 0; c < cols; c++) { const a = r * NC + c, b = r * NC + (c + 1) % NC; I.push(a, a + NC, b, b, a + NC, b + NC); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); g.userData.shared = true;
  return g;
}
let ballGeo = null;
function ball() { if (!ballGeo) { ballGeo = new THREE.SphereGeometry(1, 18, 12); ballGeo.userData.shared = true; } return ballGeo; }
/* ---- per-body objects ---- */
const dynAttr = (n, k) => { const a = new THREE.BufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };
function mkLines(t, op) {   // a dynamic line set from a DB template
  const g = new THREE.BufferGeometry(); g.setAttribute('position', dynAttr(t.n, 3)); g.setAttribute('color', new THREE.BufferAttribute(t.C.slice(), 3));
  const m = T.line(0xffffff, op); m.vertexColors = true; const o = new THREE.LineSegments(g, m); o.frustumCulled = false; return o;
}
function mkSkin(t, mat) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', dynAttr(t.n, 3)); g.setAttribute('normal', dynAttr(t.n, 3)); g.setIndex(new THREE.BufferAttribute(t.I.slice(), 1));
  const o = new THREE.Mesh(g, mat); o.frustumCulled = false; return o;
}
function stLines(geo, op) { const m = T.line(0xffffff, op); m.vertexColors = true; const o = new THREE.LineSegments(geo, m); o.frustumCulled = false; return o; }
function stLinesM(geo, mat) { const o = new THREE.LineSegments(geo, mat); o.frustumCulled = false; return o; }
function stMesh(geo, mat) { const o = new THREE.Mesh(geo, mat); o.frustumCulled = false; return o; }
/* ---- the spine: stations with a place, a heading and a fin-tip lag ---- */
function frames(n) { const f = () => new Float32Array(n); return { n, X: f(), Y: f(), Z: f(), C: f(), S: f(), G: f(), A: f() }; }
/* lay the stations out from the first one, keeping their spacing; A holds each station's heading (positive: nose toward +z) */
function spine(F, xs, n) {
  const X = F.X, Z = F.Z, A = F.A, C = F.C, S = F.S;
  X[0] = xs[0]; Z[0] = 0; C[0] = Math.cos(A[0]); S[0] = Math.sin(A[0]);
  for (let j = 1; j < n; j++) { const ds = xs[j - 1] - xs[j], am = 0.5 * (A[j - 1] + A[j]); X[j] = X[j - 1] - ds * Math.cos(am); Z[j] = Z[j - 1] - ds * Math.sin(am); C[j] = Math.cos(A[j]); S[j] = Math.sin(A[j]); }
}
function wLines(o, t, F) {
  const p = o.geometry.attributes.position.array, J = t.J, O = t.O, W = t.W, X = F.X, Y = F.Y, Z = F.Z, C = F.C, S = F.S, G = F.G;
  for (let i = 0, k = 0, n = t.n; i < n; i++, k += 3) { const j = J[i], dx = O[k], dz = O[k + 2] + W[i] * G[j]; p[k] = X[j] + dx * C[j] - dz * S[j]; p[k + 1] = Y[j] + O[k + 1]; p[k + 2] = Z[j] + dx * S[j] + dz * C[j]; }
  o.geometry.attributes.position.needsUpdate = true;
}
function wSkin(o, t, F) {
  const p = o.geometry.attributes.position.array, q = o.geometry.attributes.normal.array, J = t.J, O = t.O, N = t.N, X = F.X, Y = F.Y, Z = F.Z, C = F.C, S = F.S;
  for (let i = 0, k = 0, n = t.n; i < n; i++, k += 3) {
    const j = J[i], c = C[j], s = S[j], dz = O[k + 2];
    p[k] = X[j] - dz * s; p[k + 1] = Y[j] + O[k + 1]; p[k + 2] = Z[j] + dz * c;
    q[k] = N[k] * c - N[k + 2] * s; q[k + 1] = N[k + 1]; q[k + 2] = N[k] * s + N[k + 2] * c;
  }
  o.geometry.attributes.position.needsUpdate = true; o.geometry.attributes.normal.needsUpdate = true;
}
/* 2D outline tables become 3D lines on both flanks: zf(x, y) is the half-width of the body there. The two flanks go to two
   line sets, so the animal can hold back the one that is turned away (seen side-on they would print a double image) */
function onFlanks(lb, ln, p, a, zf, ox, oy, step) {
  const n = p.length / 2; step = step || 0.012;
  for (let i = 0; i < n - 1; i++) {
    const x0 = p[i * 2], y0 = p[i * 2 + 1], x1 = p[i * 2 + 2], y1 = p[i * 2 + 3], m = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / step));
    for (let k = 0; k < m; k++) {
      const xa = lerp(x0, x1, k / m), ya = lerp(y0, y1, k / m), xb = lerp(x0, x1, (k + 1) / m), yb = lerp(y0, y1, (k + 1) / m), za = zf(xa, ya), zb = zf(xb, yb);
      if (za > 1e-4 || zb > 1e-4) { lb.seg(xa - ox, ya - oy, za, xb - ox, yb - oy, zb, a); ln.seg(xa - ox, ya - oy, -za, xb - ox, yb - oy, -zb, a); }
      else { lb.seg(xa - ox, ya - oy, 0, xb - ox, yb - oy, 0, a * 0.6); ln.seg(xa - ox, ya - oy, 0, xb - ox, yb - oy, 0, a * 0.6); }   // on the midline: shared by both flanks
    }
  }
}
/* how much of each flank the viewer sees: out[0] for the +z flank, out[1] for the -z flank (1 near, `far` when turned away) */
function flanks(q, far, out) { const wz = 1 - 2 * (q.x * q.x + q.y * q.y), k = ss(-0.3, 0.3, wz); out[0] = lerp(far, 1, k); out[1] = lerp(1, far, k); return out; }
const FL = [1, 1];
/* stroke one table entry into a fossil context (y flips: the canvas runs downward) */
function strokeXY(g, p) { g.beginPath(); g.moveTo(p[0], -p[1]); for (let k = 2; k < p.length; k += 2) g.lineTo(p[k], -p[k + 1]); g.stroke(); }

/* =====================================================================================================
   DUNKLEOSTEUS (after D. terrelli, in the 2023 reconstruction: about 3.4 m, short, deep and tuna-bodied).
   Unit frame: snout at x +0.5, tail tip at -0.5, origin at mid-depth of the armour (the imprint box).
   The armour is the animal: a boxy head shield and a separate trunk shield, hinged at the neck, drawn as heavier
   glass with their plates and sutures in line; an eye in a bony ring; no teeth, but bone blades with fang points.
   Behind the armour the body is soft: a pale skin over a notochord, a dorsal fin, a tail with a strong lower lobe.
   The stone keeps the armour only (BRIEF 7): one table of outlines feeds the 3D plates and the imprint.
   ===================================================================================================== */
const DUNK = (function () {
  const HX = 0.297, HY = 0.075, JX = 0.336, JY = -0.092, EX = 0.455, EY = 0.035, NSK = 3, NTR = 2.6, NSOFT = 2.2;
  const REST = { sr: 0.085, sx: 0.014, sy: -0.012, jr: -0.2, jx: 0.003, jy: -0.006 };     // how the head shield and the jaw lie when it is over: slightly apart
  /* the profile: dorsal and ventral contours of the whole fish, its half-width, and the lower edge of the head shield */
  const yT = curve([[0.4975, 0], [0.494, 0.045], [0.482, 0.078], [0.46, 0.1], [0.42, 0.118], [0.36, 0.132], [0.305, 0.14], [0.292, 0.143], [0.24, 0.152], [0.18, 0.153], [0.11, 0.142], [0.045, 0.122], [-0.05, 0.105], [-0.15, 0.078], [-0.25, 0.045], [-0.33, 0.022], [-0.37, 0.017]]);
  const yB = curve([[0.4975, -0.004], [0.492, -0.05], [0.484, -0.088], [0.477, -0.113], [0.452, -0.128], [0.405, -0.13], [0.365, -0.13], [0.33, -0.13], [0.29, -0.131], [0.24, -0.146], [0.17, -0.152], [0.10, -0.146], [0.05, -0.135], [-0.05, -0.105], [-0.15, -0.07], [-0.25, -0.035], [-0.33, -0.016], [-0.37, -0.013]]);
  const wB = curve([[0.4975, 0.03], [0.49, 0.06], [0.47, 0.082], [0.44, 0.096], [0.40, 0.105], [0.35, 0.11], [0.30, 0.112], [0.2, 0.112], [0.1, 0.098], [0, 0.075], [-0.1, 0.052], [-0.2, 0.034], [-0.3, 0.02], [-0.37, 0.012]]);
  const ySB = curve([[0.4975, -0.004], [0.493, -0.022], [0.47, -0.03], [0.44, -0.038], [0.40, -0.05], [0.36, -0.066], [0.33, -0.078]]);
  const ax = x => lerp(yB(x), yT(x), 0.56);
  const wj = x => 0.092 * Math.pow(Math.max(0, 1 - Math.pow(clamp((x - JX) / 0.147), 2.2)), 0.6);                    // half-width between the jaw rami
  function zSkull(x, y) {   // the head shield is a vault: flat-topped, with upright cheeks
    const b = ySB(x), t = yT(x), h = t - b > 1e-4 ? clamp((y - b) / (t - b)) : 1, w = wB(x);
    if (h < 0.38) return w; const c = Math.pow((h - 0.38) / 0.62, NSK / 2); return w * Math.pow(Math.max(0, 1 - c * c), 1 / NSK);
  }
  function zTrunk(x, y) { const t = yT(x), b = yB(x), h = clamp((y - (t + b) / 2) / ((t - b) / 2), -1, 1); return 1.04 * wB(x) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(h), NTR)), 1 / NTR); }
  const zJaw = x => wj(x);
  const SKULL_REAR = [0.305, 0.14, 0.297, 0.122, 0.30, 0.09, 0.31, 0.04, 0.325, -0.03, 0.33, -0.078];
  const TRUNK_REAR = [0.045, 0.122, 0.10, 0.108, 0.14, 0.10, 0.155, 0.065, 0.165, 0.035, 0.178, -0.01, 0.19, -0.04, 0.205, -0.075, 0.215, -0.105, 0.16, -0.112, 0.10, -0.122, 0.075, -0.139];
  let tab = null, sh = null;

  /* ---- the armour in outline: { g: 'skull' | 'jaw' | 'trunk', p: [x, y, ...], a: light, z: flank width } ---- */
  function tables() {
    if (tab) return tab;
    const F = [], add = (g, a, p, z) => F.push({ g, a, p, z: z || (g === 'trunk' ? zTrunk : g === 'jaw' ? zJaw : zSkull) });
    /* head shield: the blunt vaulted roof, its rear margin, the cheek's lower edge */
    add('skull', 1, smooth([0.4975, 0, 0.494, 0.045, 0.482, 0.078, 0.46, 0.1, 0.42, 0.118, 0.36, 0.132, 0.305, 0.14], 4));
    add('skull', 0.9, SKULL_REAR);
    add('skull', 0.9, smooth([0.33, -0.078, 0.36, -0.066, 0.40, -0.05, 0.44, -0.038, 0.47, -0.03, 0.493, -0.022, 0.4975, 0], 3));
    /* the orbit and, inside it, the eye in its ring of four bony plates */
    add('skull', 0.5, circ(EX, EY, 0.021, 20));
    add('skull', 0.85, circ(EX, EY, 0.0155, 16));
    add('skull', 0.6, circ(EX, EY, 0.0085, 10));
    for (let k = 0; k < 4; k++) { const a = 0.6 + k * PI / 2; add('skull', 0.5, [EX + 0.0085 * Math.cos(a), EY + 0.0085 * Math.sin(a), EX + 0.0155 * Math.cos(a), EY + 0.0155 * Math.sin(a)]); }
    /* sutures between the plates of the roof and of the cheek */
    add('skull', 0.42, smooth([0.434, 0.031, 0.39, 0.036, 0.35, 0.04, 0.31, 0.04], 3));            // roof above, cheek below
    add('skull', 0.4, [0.45, 0.0555, 0.44, 0.085, 0.432, 0.1125]);                                 // preorbital | postorbital
    add('skull', 0.4, [0.392, 0.036, 0.384, 0.08, 0.378, 0.127]);                                  // postorbital | marginal
    add('skull', 0.4, [0.35, 0.04, 0.343, 0.09, 0.338, 0.1355]);                                   // marginal | paranuchal
    add('skull', 0.4, [0.372, 0.038, 0.366, -0.015, 0.362, -0.065]);                               // suborbital | postsuborbital
    add('skull', 0.36, [0.482, 0.078, 0.476, 0.06, 0.4705, 0.0495]);                               // rostral
    /* the upper blades: a fang point in front, a shearing edge behind */
    add('skull', 0.95, [0.492, -0.022, 0.484, -0.082, 0.468, -0.03], zJaw);
    add('skull', 0.8, smooth([0.468, -0.03, 0.456, -0.06, 0.435, -0.067, 0.415, -0.066, 0.40, -0.05], 3), zJaw);
    /* the lower blade (inferognathal): a tall hooked front point, a sharpened edge, a long plain shaft back to the joint */
    add('jaw', 0.95, [0.336, -0.084, 0.375, -0.082, 0.405, -0.071, 0.435, -0.058, 0.456, -0.051, 0.4615, -0.047, 0.4705, -0.008, 0.4775, -0.05, 0.483, -0.085, 0.477, -0.112, 0.452, -0.127, 0.405, -0.128, 0.365, -0.118, 0.336, -0.102, 0.336, -0.084]);
    add('jaw', 0.4, [0.405, -0.071, 0.408, -0.128]);
    /* trunk shield: the median dorsal plate with its long tongue, the side wall, the ventral plates; the pectoral notch between */
    add('trunk', 1, smooth([0.292, 0.143, 0.24, 0.152, 0.18, 0.153, 0.11, 0.142, 0.045, 0.122], 4));
    add('trunk', 0.85, smooth([0.292, 0.143, 0.293, 0.11, 0.288, 0.035, 0.292, -0.05, 0.28, -0.118, 0.29, -0.131], 3));
    add('trunk', 0.9, smooth([0.29, -0.131, 0.24, -0.146, 0.17, -0.152, 0.10, -0.146, 0.075, -0.139], 4));
    add('trunk', 0.85, TRUNK_REAR);
    add('trunk', 0.45, smooth([0.293, 0.11, 0.215, 0.106, 0.14, 0.10], 3));                        // lower edge of the median dorsal
    add('trunk', 0.42, [0.215, 0.106, 0.21, 0.03]);                                                // anterior | posterior dorsolateral
    add('trunk', 0.42, [0.288, 0.035, 0.21, 0.03, 0.165, 0.035]);
    add('trunk', 0.42, [0.21, 0.03, 0.19, -0.04]);                                                 // anterior lateral | posterior lateral
    add('trunk', 0.42, [0.28, -0.118, 0.245, -0.11, 0.215, -0.105]);
    add('trunk', 0.42, [0.16, -0.112, 0.155, -0.1515]);                                            // anterior | posterior ventrolateral
    add('trunk', 0.7, circ(0.2915, HY, 0.0075, 10));                                               // the neck joint
    tab = { F };
    return tab;
  }
  /* where a point of a part lies when the parts are posed: k 0 articulated .. 1 as the stone keeps them */
  function posed(g, x, y, k, out) {
    if (g === 'jaw') { const c = Math.cos(REST.jr * k), s = Math.sin(REST.jr * k), dx = x - JX, dy = y - JY; x = JX + REST.jx * k + dx * c - dy * s; y = JY + REST.jy * k + dx * s + dy * c; }
    if (g !== 'trunk') { const c = Math.cos(REST.sr * k), s = Math.sin(REST.sr * k), dx = x - HX, dy = y - HY; x = HX + REST.sx * k + dx * c - dy * s; y = HY + REST.sy * k + dx * s + dy * c; }
    out[0] = x; out[1] = y;
  }

  /* stations of the soft body, from inside the trunk shield to the tail tip */
  const XS = [0.2, 0.16, 0.12, 0.08, 0.04, 0, -0.04, -0.08, -0.12, -0.16, -0.2, -0.24, -0.28, -0.31, -0.34, -0.37, -0.4, -0.43, -0.465, -0.5], NST = XS.length, NSKIN = 16;
  const FR = { n: 0 };
  function shared() {
    if (sh) return sh;
    const t = tables(), g = {};
    /* the plates in line, on both flanks */
    const lb = [new LB(), new LB(), new LB(), new LB(), new LB(), new LB()];
    for (const f of t.F) { if (f.g === 'skull') onFlanks(lb[0], lb[1], f.p, f.a, f.z, HX, HY); else if (f.g === 'jaw') onFlanks(lb[2], lb[3], f.p, f.a, f.z, JX, JY); else onFlanks(lb[4], lb[5], f.p, f.a, f.z, 0, 0); }
    g.lines = lb.map(l => l.geo());   // skull +z, -z; jaw +z, -z; trunk +z, -z
    /* the head shield in glass: an open vault from the snout back to its rear margin */
    {
      const rear = []; for (let i = 0; i < SKULL_REAR.length; i += 2) { const x = SKULL_REAR[i], y = SKULL_REAR[i + 1]; rear.push([clamp((y - ySB(x)) / (yT(x) - ySB(x))), x]); }
      const xr = curve(rear);
      const mk = inset => shell(13, 37, false, (u, v) => {
        const tt = -1 + 2 * v, at = Math.abs(tt), sg = tt < 0 ? -1 : 1; let h, zk;
        if (at <= 0.6) { const ph = at / 0.6 * PI / 2; h = 0.38 + 0.62 * Math.pow(Math.cos(ph), 2 / NSK); zk = Math.pow(Math.sin(ph), 2 / NSK); } else { h = 0.38 * (1 - (at - 0.6) / 0.4); zk = 1; }
        const x = lerp(0.4975, xr(h), 1 - Math.pow(1 - u, 1.6)), b = ySB(x), tp = yT(x);
        return [x - HX, b + h * (tp - b) - HY - inset * (0.6 + h), sg * zk * (wB(x) - inset * 2.2)];
      });
      g.skull = mk(0); g.skullIn = mk(0.009);
    }
    /* the trunk shield in glass: a ring whose rear margin follows the plates (tongue above, notch at the fin, tongue below) */
    {
      const rear = []; for (let i = 0; i < TRUNK_REAR.length; i += 2) { const x = TRUNK_REAR[i], y = TRUNK_REAR[i + 1], tp = yT(x), b = yB(x); rear.push([i === 0 ? 1 : i === TRUNK_REAR.length - 2 ? -1 : clamp((y - (tp + b) / 2) / ((tp - b) / 2), -0.99, 0.99), x]); }
      const xr = curve(rear);
      const mk = inset => shell(9, 64, true, (u, v) => {
        const a = v * TAU, yh = sgp(Math.sin(a), 2 / NTR), zh = sgp(Math.cos(a), 2 / NTR), x = lerp(0.2925, xr(yh), u), tp = yT(x), b = yB(x);
        return [x, (tp + b) / 2 + ((tp - b) / 2 - inset * 1.6) * yh, (1.04 * wB(x) - inset * 2.2) * zh];
      });
      g.trunk = mk(0); g.trunkIn = mk(0.009);
    }
    /* the soft floor of the mouth, slung between the jaw rami */
    g.throat = shell(9, 17, false, (u, v) => {
      const x = lerp(0.482, 0.345, u), tp = ySB(x) - 0.016, b = yB(x), ph = (-1 + 2 * v) * PI / 2;
      return [x - JX, tp - (tp - b) * Math.pow(Math.cos(ph), 0.9) - JY, wj(x) * 1.04 * sgp(Math.sin(ph), 0.9)];
    });
    /* the soft body: skin, notochord and arches, the dorsal fin, the tail, small pelvic fins */
    g.skin = loft(XS, 0, NSKIN - 1, 20, (j, a) => { const x = XS[j], tp = yT(x), b = yB(x), k = (1 - 0.2 * ss(0, 0.12, x)) * (j < 3 ? [0.2, 0.62, 0.88][j] : 1); return [(tp + b) / 2 + (tp - b) / 2 * k * sgp(Math.sin(a), 2 / NSOFT), wB(x) * k * sgp(Math.cos(a), 2 / NSOFT)]; });
    const db = new DB(XS);
    { const p = []; for (let x = 0.2; x > -0.371; x -= 0.02) p.push(x, ax(x)); p.push(-0.4, 0.03, -0.43, 0.056, -0.46, 0.086, -0.488, 0.117); db.path(p, 0, 0.6, 0.28); }       // the notochord runs up into the upper lobe
    for (let x = 0.18; x > -0.365; x -= 0.02) {                                                                                                                          // neural arches above it, haemal arches below, behind the gut
      const a = ax(x), k = 0.75 + 0.25 * ss(-0.37, 0, x);
      db.seg(x, a + 0.005, 0, 0, 0.42 * k, x - 0.014, a + 0.42 * (yT(x) - a), 0, 0, 0.08);
      if (x < 0.03) db.seg(x, a - 0.005, 0, 0, 0.38 * k, x - 0.014, a - 0.42 * (a - yB(x)), 0, 0, 0.08);
    }
    { const p = []; for (let x = 0.045; x > -0.371; x -= 0.02) p.push(x, yT(x)); db.path(p, 0, 0.5, 0.4); }
    { const p = []; for (let x = 0.075; x > -0.371; x -= 0.02) p.push(x, yB(x)); db.path(p, 0, 0.45, 0.4); }
    { const b = []; for (let x = -0.02; x > -0.151; x -= 0.013) b.push(x, yT(x));
      db.fin(fin(b, [-0.02, yT(-0.02), -0.055, 0.14, -0.1, 0.157, -0.142, 0.161], [-0.142, 0.161, -0.143, 0.125, -0.15, yT(-0.15)], 13, 0.55), 0, 1, 1); }
    db.fin(fin([-0.37, 0.017, -0.39, 0.002], [-0.37, 0.017, -0.42, 0.058, -0.465, 0.105, -0.5, 0.135], [-0.5, 0.135, -0.478, 0.09, -0.45, 0.045, -0.428, 0], 11, 0.4), 0, 0.35, 1);
    db.fin(fin([-0.37, -0.013, -0.39, 0.002], [-0.37, -0.013, -0.405, -0.045, -0.44, -0.095, -0.468, -0.14], [-0.468, -0.14, -0.458, -0.09, -0.44, -0.04, -0.428, 0], 11, 0.4), 0, 0.35, 1);
    for (let sd = -1; sd <= 1; sd += 2) { const b = []; for (let x = -0.05; x > -0.101; x -= 0.01) b.push(x, yB(x) + 0.004); db.fin(fin(b, [-0.05, yB(-0.05) + 0.004, -0.09, -0.118, -0.125, -0.128], [-0.125, -0.128, -0.11, -0.1, -0.1, yB(-0.1) + 0.004], 6, 0.5, 3), sd * 0.03, 0.6, 0.7); }
    g.soft = db.done();
    /* a pectoral fin: a broad paddle of rays, built lying flat (root chord along -x, span along +z); the mirror serves the other side */
    { const lb = new LB(), rays = fin([0, 0, -0.078, 0], [0, 0, -0.014, 0.07, -0.045, 0.135, -0.085, 0.172], [-0.085, 0.172, -0.108, 0.14, -0.108, 0.08, -0.09, 0.025, -0.078, 0], 12, 0.5);
      for (const r of rays) { const p = r.p, n = p.length / 3; for (let i = 0; i < n - 1; i++) lb.seg(p[i * 3], 0.012 * Math.sin(PI * p[i * 3 + 2]), p[i * 3 + 1], p[i * 3 + 3], 0.012 * Math.sin(PI * p[i * 3 + 5]), p[i * 3 + 4], lerp(r.a0, r.a1, p[i * 3 + 2]), lerp(r.a0, r.a1, p[i * 3 + 5])); }
      g.pec = lb.geo(); }
    FR.F = frames(NST);
    sh = g;
    return g;
  }

  return {
    id: 'dunkleosteus', ages: ['devonian'], habit: 'swimmer',
    len: 3.2, count: [1, 2], life: [60, 95], speed: 0.5, zone: [1.05, 3.2],
    restView: 'side', fossilAspect: 0.33, thick: 0.23, stride: 0.62, idle: 0.16, agility: 0.3, bank: 0.3,

    build(T) {
      THREE = T.THREE; const S = shared();
      const object = new THREE.Group(), rig = new THREE.Group(), skull = new THREE.Group(), jaw = new THREE.Group(), pecL = new THREE.Group(), pecR = new THREE.Group();
      const armour = T.glass(T.palette.bone, 0.55); armour.uniforms.uP.value = 3.4; armour.uniforms.uF.value = 0.035;
      const inner = T.glass(T.palette.bone, 0.22); inner.uniforms.uP.value = 3;
      const plates = [T.line(0xffffff, 0.75), T.line(0xffffff, 0.75)]; plates[0].vertexColors = plates[1].vertexColors = true;
      const mk = i => { const o = new THREE.LineSegments(S.lines[i], plates[i & 1]); o.frustumCulled = false; return o; };
      const lens = [T.glass(T.palette.bone, 0.9), T.glass(T.palette.bone, 0.9)]; lens[0].uniforms.uP.value = lens[1].uniforms.uP.value = 1.6;
      for (let sd = 0; sd < 2; sd++) { const e = stMesh(ball(), lens[sd]); e.position.set(EX - HX, EY - HY, (sd ? -1 : 1) * (zSkull(EX, EY) - 0.004)); e.scale.set(0.0082, 0.0082, 0.005); skull.add(e); }
      const throat = stMesh(S.throat, T.softGlass(T.palette.bone, 0.3));
      jaw.add(mk(2), mk(3), throat); skull.add(stMesh(S.skull, armour), stMesh(S.skullIn, inner), mk(0), mk(1), jaw);
      const skin = mkSkin(S.skin, T.softGlass(T.palette.bone, 0.42)), soft = mkLines(S.soft, 0.5);
      const fins = [T.line(0xffffff, 0.42), T.line(0xffffff, 0.42)]; fins[0].vertexColors = fins[1].vertexColors = true;
      pecR.add(stLinesM(S.pec, fins[0])); pecL.add(stLinesM(S.pec, fins[1])); pecL.scale.z = -1;
      rig.add(stMesh(S.trunk, armour), stMesh(S.trunkIn, inner), mk(4), mk(5), skull, skin, soft, pecL, pecR); object.add(rig);
      return { object, rig, skull, jaw, pecL, pecR, armour, inner, plates, lens, throat, skin, soft, fins, tf: 0, ts: 0, amp: 0.5, breath: rnd() * TAU, yawn: 0, yawnIn: 8 + rnd() * 16, fan: rnd() * TAU, side: 1 };
    },
    reset(b, seed) { b.tf = b.ts = 0; b.yawn = 0; b.yawnIn = 6 + h01(seed, 3) * 18; b.side = h01(seed, 5) < 0.5 ? -1 : 1; b.amp = 0.5; },

    /* stiff in front, driven from the tail: slow, deep beats. Now and then a yawn: the head shield tilts UP at the neck as the jaw drops */
    animate(b, s, dt, T) {
      b.tf += (s.turn - b.tf) * clamp(dt * 1.6); b.ts += (s.turn - b.ts) * clamp(dt * 0.6);
      b.amp += ((0.4 + 0.6 * Math.min(1, s.u)) * s.vital - b.amp) * clamp(dt * 1.5);
      b.breath += dt * 1.7 * (0.25 + 0.75 * s.vital); b.fan += dt * 0.55;
      if (s.vital > 0.99 && s.rest < 0.01) { if (b.yawn <= 0 && (b.yawnIn -= dt) < 0) { b.yawn = 1e-4; b.yawnIn = 18 + rnd() * 24; } }
      if (b.yawn > 0) { b.yawn += dt / 5.6; if (b.yawn >= 1) b.yawn = 0; }
      if (!T.drawing) return;
      const S = sh, F = FR.F, live = 1 - s.rest, limp = 1 - s.vital, A = F.A, G = F.G, Y = F.Y;
      /* the spine: nothing moves under the armour; behind it the wave grows to the tail tip, and a turn bends the soft body into it */
      for (let j = 0; j < NST; j++) {
        const u = 0.5 - XS[j], e = u > 0.38 ? Math.pow((u - 0.38) / 0.62, 1.45) : 0, th = s.phase - 5.3 * u;
        A[j] = (0.4 * b.amp * e * Math.sin(th) - clamp(lerp(b.tf, b.ts, e) * 1.5, -0.5, 0.5) * e) * live;
        G[j] = 0.16 * b.amp * e * Math.sin(th - 0.9) * live - lerp(b.tf, b.ts, e) * 0.05 * live;
        Y[j] = -0.03 * e * e * s.rest - 0.02 * e * limp * live;                                    // the soft body sags when it is over
      }
      spine(F, XS, NST);
      wSkin(b.skin, S.skin, F); wLines(b.soft, S.soft, F);
      /* the head: gill pumping, the yawn, and how it lies at the end */
      const yw = b.yawn > 0 ? ss(0, 0.36, b.yawn) * (1 - ss(0.52, 1, b.yawn)) : 0, pump = 0.5 + 0.5 * Math.sin(b.breath), k = s.rest;
      const sr = (0.012 * pump * s.vital + 0.2 * yw) * live + REST.sr * k, jr = -(0.012 + 0.025 * pump * s.vital + 0.64 * yw + 0.16 * limp) * live + REST.jr * k;
      b.skull.position.set(HX + REST.sx * k, HY + REST.sy * k, 0); b.skull.rotation.z = sr;
      b.jaw.position.set(JX - HX + REST.jx * k, JY - HY + REST.jy * k, 0); b.jaw.rotation.z = jr;
      /* pectoral fins: held out and down like planes, trimmed in a turn, folded back when it is over */
      const droop = 0.62 + 0.05 * Math.sin(b.fan) - 0.25 * s.rest, sweep = 0.5 + 0.5 * s.rest + 0.2 * limp * live, trim = clamp(b.tf * 0.5, -0.2, 0.2) * live;
      b.pecR.position.set(0.168, -0.083, 0.106); b.pecR.rotation.set(droop + trim, -sweep, -0.12, 'YXZ');
      b.pecL.position.set(0.168, -0.083, -0.106); b.pecL.rotation.set(-(droop - trim), sweep, -0.12, 'YXZ');
      /* the fall: head-heavy, listing to one side, then level again on the bed */
      const fall = Math.sin(PI * s.sink) * live;
      b.rig.rotation.set(0.5 * fall * b.side, -0.045 * b.amp * Math.sin(s.phase - 2.4) * live, -0.2 * fall);
      /* light. tint has set every material to its base times s.k; the animal trims its own parts. The armour is the strongest thing
         here; the soft body is a pale presence behind it, and it is the soft body that the silt takes */
      const softK = 1 - ss(0.05, 0.9, s.cover), fine = 0.55 + 0.45 * ss(70, 300, s.px), small = Math.pow(Math.min(1, s.px / 110), 0.7);
      flanks(b.object.quaternion, 0.1, FL);
      b.plates[0].opacity *= fine * small * FL[0]; b.plates[1].opacity *= fine * small * FL[1];
      b.armour.uniforms.uI.value *= 0.7 + 0.3 * fine; b.inner.uniforms.uI.value *= fine;
      b.skin.material.uniforms.uI.value *= softK; b.throat.material.uniforms.uI.value *= softK; b.lens[0].uniforms.uI.value *= softK * small * FL[0]; b.lens[1].uniforms.uI.value *= softK * small * FL[1];
      b.soft.material.opacity *= softK * fine * small; b.fins[0].opacity *= softK * fine * small * FL[0]; b.fins[1].opacity *= softK * fine * small * FL[1];
    },

    /* what the black shale keeps: the head shield, the trunk shield, the blades and the eye ring, a little apart, and nothing behind */
    fossil(g) {
      const F = tables().F, px = 1 / g.lineWidth, w = g.lineWidth, a0 = g.globalAlpha, o = [0, 0], q = [];
      for (let i = 0; i < F.length; i++) {
        const f = F[i]; if (f.a < 0.55 && px < 120) continue;                                    // sutures drop out of a small imprint
        q.length = 0; for (let k = 0; k < f.p.length; k += 2) { posed(f.g, f.p[k], f.p[k + 1], 1, o); q.push(o[0], o[1]); }
        g.globalAlpha = a0 * (0.3 + 0.7 * f.a); g.lineWidth = w * (f.a > 0.8 ? 1.25 : f.a > 0.5 ? 1 : 0.8); strokeXY(g, q);
      }
      g.globalAlpha = a0; g.lineWidth = w;
    }
  };
})();
T.defineSpecies(DUNK);

/* =====================================================================================================
   HELICOPRION (Permian; a ratfish relative with a shark's outline, after the 2013 CT reconstruction).
   Its signature is the tooth whorl: a closed logarithmic spiral of blade teeth, about three turns, tiny at the
   centre, standing upright INSIDE the midline of the lower jaw and filling it. Only the newest outer arc shows
   in the mouth, as one saw ridge. The body is glass, so the whole spiral is faintly visible through the jaw
   (an X-ray), brightest along the exposed arc. Never a coil hanging off the chin.
   Unit frame: snout at x +0.5, tail tips at -0.5; the ORIGIN IS LEVEL WITH THE CENTRE OF THE WHORL, because the
   whorl is all the stone keeps: the imprint box (fossilAspect) is the whorl's own height, so the animal comes to
   rest on its jaw and the lone whorl is left lying on the bed where the imprint will appear.
   ===================================================================================================== */
const HELI = (function () {
  const WX = 0.406, WR = 0.066, GROW = 1.85, TURNS = 3.3, TH0 = 2.88, KEEP = 1.4;          // whorl: centre, radius to the tooth tips, growth per turn, turns, where the outer (newest) end sits; and how much larger it lies in the stone, pressed flat and freed of the jaw
  const JX = 0.335, JY = -0.006, EX = 0.432, EY = 0.072, NSEC = 2.15;
  const yT = curve([[0.5, 0.044], [0.488, 0.064], [0.462, 0.086], [0.432, 0.104], [0.39, 0.12], [0.33, 0.128], [0.25, 0.132], [0.15, 0.132], [0.05, 0.124], [-0.05, 0.108], [-0.15, 0.088], [-0.25, 0.066], [-0.33, 0.05], [-0.385, 0.042]]);
  /* the underside: a short snout over the mouth, the chin and keel of the lower jaw (it wraps the whorl), the throat and belly */
  const yU = curve([[0.5, 0.044], [0.492, 0.033], [0.4795, 0.027], [0.475, 0.006], [0.467, -0.024], [0.453, -0.05], [0.433, -0.068], [0.405, -0.078], [0.36, -0.08], [0.31, -0.082], [0.25, -0.084], [0.15, -0.083], [0.05, -0.074], [-0.05, -0.055], [-0.15, -0.034], [-0.25, -0.012], [-0.33, 0.006], [-0.385, 0.014]]);
  const wB = curve([[0.5, 0.003], [0.49, 0.014], [0.47, 0.029], [0.44, 0.044], [0.4, 0.058], [0.33, 0.072], [0.25, 0.08], [0.15, 0.08], [0.05, 0.072], [-0.05, 0.06], [-0.15, 0.045], [-0.25, 0.03], [-0.33, 0.02], [-0.385, 0.016]]);
  const yM = x => 0.026 - 0.012 * ss(0.39, 0.345, x);                                      // the line of the mouth, back to its corner by the jaw joint
  const XM = 0.479, XC = 0.345;
  const ax = x => lerp(yU(x), yT(x), 0.6);
  const zf = (x, y) => { const t = yT(x), b = yU(x), h = clamp((y - (t + b) / 2) / ((t - b) / 2), -1, 1); return wB(x) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(h), NSEC)), 1 / NSEC); };
  const XS = [0.5, 0.492, 0.482, 0.476, 0.468, 0.453, 0.433, 0.405, 0.38, 0.358, 0.336, 0.31, 0.28, 0.24, 0.2, 0.15, 0.1, 0.05, 0, -0.05, -0.1, -0.15, -0.2, -0.25, -0.29, -0.33, -0.36, -0.385, -0.41, -0.44, -0.47, -0.5], NST = XS.length, NSKIN = 28, NHEAD = 10, NA = 20;
  const WCACHE = {}, FR = {};
  let sh = null;

  /* the whorl in outline, about its own centre: { p: [x, y, ...], a, k } k: 0 the saw edge, 1 the root spiral, 2 the crown bases, 3 the tooth shafts.
     n0 teeth on the outer turn (fewer on each turn inward, as the animal was smaller when it grew them) */
  function whorl(n0) {
    if (WCACHE[n0]) return WCACHE[n0];
    const b = Math.log(GROW) / TAU, R0 = WR / Math.pow(GROW, 0.97), fmax = TURNS * TAU, out = [], hot = [];
    const P = (f, lift, o) => { const r = R0 * Math.exp(-b * f) * Math.pow(GROW, lift), a = TH0 - f; o.push(r * Math.cos(a), r * Math.sin(a)); };
    const saw = [[], [], []], base = [], root = [];
    let f = 0;
    while (f < fmax) {
      const turn = f / TAU, df = Math.min(TAU / (n0 * (1 - 0.19 * turn)), fmax - f + 1e-6), t = Math.min(2, Math.floor(turn)), z = saw[t];
      if (!z.length) P(f, 0.44, z);
      P(f + df * 0.46, 0.97, z); P(f + df, 0.44, z);                                       // one blade: up to its point and down to the next
      { const sft = []; P(f, 0.44, sft); P(f + df * 0.75, 0, sft); out.push({ p: sft, a: 0.34, k: 3 }); }   // its long root, raked forward
      if (turn < 1) {                                                                      // the arc that stands in the mouth
        const am = TH0 - (f + df * 0.5), w = ss(0.25, 0.75, am) * (1 - ss(2.35, 2.75, am));
        if (w > 0.02) { const h = []; P(f, 0.44, h); P(f + df * 0.46, 0.97, h); P(f + df, 0.44, h); hot.push({ p: h, a: w }); }
      }
      f += df;
    }
    for (let i = 0; i <= 120; i++) { const q = fmax * i / 120; P(q, 0.44, base); P(q, 0, root); }
    saw.forEach((z, t) => { if (z.length) out.push({ p: z, a: [1, 0.82, 0.66][t], k: 0 }); });
    out.push({ p: root, a: 0.62, k: 1 }, { p: base, a: 0.3, k: 2 });
    { const e = []; P(0, 0, e); P(0, 0.44, e); out.push({ p: e, a: 0.6, k: 1 }); }
    return (WCACHE[n0] = { F: out, hot });
  }

  function shared() {
    if (sh) return sh;
    const g = {};
    /* the body: one soft skin from the snout to the tail stalk */
    g.skin = loft(XS, 0, NSKIN - 1, NA, (j, a) => { const x = XS[j], tp = yT(x), b = yU(x); return [(tp + b) / 2 + (tp - b) / 2 * sgp(Math.sin(a), 2 / NSEC), wB(x) * sgp(Math.cos(a), 2 / NSEC)]; });
    /* the lower jaw is part of the skin: each head vertex below the line of the mouth knows how far it follows the jaw when it drops */
    g.jawK = new Float32Array(NHEAD * NA);
    for (let j = 0; j < NHEAD; j++) for (let a = 0; a < NA; a++) { const x = XS[j], y = g.skin.O[(j * NA + a) * 3 + 1], m = yM(x); g.jawK[j * NA + a] = x > XM || x < JX ? 0 : ss(0, 1, clamp((m - y) / Math.max(1e-4, m - yU(x)))) * (x - JX); }
    /* midline things: notochord and arches, the contours, one large dorsal fin, a tall forked tail */
    const db = new DB(XS);
    { const p = []; for (let x = 0.32; x > -0.386; x -= 0.02) p.push(x, ax(x)); p.push(-0.41, 0.056, -0.44, 0.1, -0.47, 0.152, -0.492, 0.196); db.path(p, 0, 0.55, 0.25); }
    for (let x = 0.3; x > -0.38; x -= 0.0185) {
      const a = ax(x), k = 0.7 + 0.3 * ss(-0.38, 0, x);
      db.seg(x, a + 0.004, 0, 0, 0.4 * k, x - 0.013, a + 0.45 * (yT(x) - a), 0, 0, 0.06);
      if (x < 0.02) db.seg(x, a - 0.004, 0, 0, 0.36 * k, x - 0.013, a - 0.45 * (a - yU(x)), 0, 0, 0.06);
    }
    { const p = []; for (let i = 0; i <= 44; i++) { const x = 0.5 - 0.885 * i / 44; p.push(x, yT(x)); } db.path(p, 0, 0.42, 0.36); }
    { const p = []; for (let i = 0; i <= 34; i++) { const x = 0.31 - 0.695 * i / 34; p.push(x, yU(x)); } db.path(p, 0, 0.36, 0.34); }
    { const b = []; for (let x = 0.13; x > -0.031; x -= 0.01) b.push(x, yT(x));
      db.fin(fin(b, [0.13, yT(0.13), 0.09, 0.172, 0.045, 0.212, -0.004, 0.238], [-0.004, 0.238, -0.02, 0.195, -0.034, 0.152, -0.03, yT(-0.03)], 17, 0.55), 0, 1, 1); }
    db.fin(fin([-0.385, 0.042, -0.402, 0.028], [-0.385, 0.042, -0.425, 0.095, -0.465, 0.16, -0.5, 0.215], [-0.5, 0.215, -0.476, 0.15, -0.452, 0.085, -0.436, 0.03], 14, 0.4), 0, 0.3, 1);
    db.fin(fin([-0.385, 0.014, -0.402, 0.028], [-0.385, 0.014, -0.42, -0.04, -0.455, -0.1, -0.485, -0.15], [-0.485, -0.15, -0.468, -0.09, -0.45, -0.03, -0.436, 0.03], 14, 0.4), 0, 0.3, 1);
    g.mid = db.done();
    /* on each flank: the line of the upper jaw, five gill slits, the rim of the eye */
    const fl = [new DB(XS), new DB(XS)];
    const both = (p, a) => { for (let sd = 0; sd < 2; sd++) for (let i = 0; i + 3 < p.length; i += 2) fl[sd].seg(p[i], p[i + 1], (sd ? -1 : 1) * zf(p[i], p[i + 1]), 0, a, p[i + 2], p[i + 3], (sd ? -1 : 1) * zf(p[i + 2], p[i + 3]), 0, a); };
    { const p = []; for (let i = 0; i <= 12; i++) { const x = XM - (XM - XC) * i / 12; p.push(x, yM(x) + 0.002); } both(p, 0.34); }
    for (let k = 0; k < 5; k++) { const x0 = 0.3 - 0.016 * k, p = []; for (let i = 0; i <= 6; i++) { const t = i / 6; p.push(x0 - 0.007 * Math.sin(PI * t) - 0.008 * t, lerp(-0.022, 0.04 - 0.004 * k, t)); } both(p, 0.4 - 0.03 * k); }
    both(circ(EX, EY, 0.0125, 14), 0.75);
    g.fl = [fl[0].done(), fl[1].done()];
    /* the lower jaw in line: its keel in the midline, its lip on each flank */
    { const lb = new LB(), p = [], q = [];
      for (let i = 0; i <= 18; i++) { const x = XM - (XM - XC) * i / 18; q.push(x, yM(x)); } for (let i = 0; i <= 18; i++) { const x = 0.474 - (0.474 - JX) * i / 18; p.push(x, yU(x) + 0.004); }
      for (let i = 0; i < 18; i++) { lb.seg(p[i * 2] - JX, p[i * 2 + 1] - JY, 0, p[i * 2 + 2] - JX, p[i * 2 + 3] - JY, 0, 0.5); for (let sd = -1; sd <= 1; sd += 2) lb.seg(q[i * 2] - JX, q[i * 2 + 1] - JY, sd * zf(q[i * 2], q[i * 2 + 1]), q[i * 2 + 2] - JX, q[i * 2 + 3] - JY, sd * zf(q[i * 2 + 2], q[i * 2 + 3]), 0.42); }
      g.jawLines = lb.geo(); }
    /* the whorl: one flat blade of teeth in the midline, and the exposed arc again, a little apart, so the saw ridge has an edge */
    { const w = whorl(26), lb = new LB(), hb = new LB();
      for (const f of w.F) for (let i = 0; i + 3 < f.p.length; i += 2) lb.seg(f.p[i], f.p[i + 1], 0, f.p[i + 2], f.p[i + 3], 0, f.a);
      for (const f of w.hot) for (let sd = -1; sd <= 1; sd += 2) for (let i = 0; i + 3 < f.p.length; i += 2) hb.seg(f.p[i], f.p[i + 1], sd * 0.0035, f.p[i + 2], f.p[i + 3], sd * 0.0035, f.a);
      g.whorl = lb.geo(); g.hot = hb.geo(); }
    /* a pectoral fin: a stiff triangle of rays (root chord along -x, span along +z) */
    { const lb = new LB(), rays = fin([0, 0, -0.08, 0], [0, 0, -0.03, 0.075, -0.075, 0.165], [-0.075, 0.165, -0.092, 0.1, -0.09, 0.04, -0.08, 0], 13, 0.45);
      for (const r of rays) { const p = r.p, n = p.length / 3; for (let i = 0; i < n - 1; i++) lb.seg(p[i * 3], 0.01 * Math.sin(PI * p[i * 3 + 2]), p[i * 3 + 1], p[i * 3 + 3], 0.01 * Math.sin(PI * p[i * 3 + 5]), p[i * 3 + 4], lerp(r.a0, r.a1, p[i * 3 + 2]), lerp(r.a0, r.a1, p[i * 3 + 5])); }
      g.pec = lb.geo(); }
    FR.F = frames(NST); FR.M = new Float32Array(NST);
    let m = 0; for (let j = 0; j < NSKIN; j++) { FR.M[j] = (yT(XS[j]) - yU(XS[j])) * wB(XS[j]) * (j ? XS[j - 1] - XS[j] : 0.01); m += FR.M[j]; } for (let j = 0; j < NSKIN; j++) FR.M[j] /= m;
    FR.jj = db.near(JX); FR.je = db.near(EX); FR.jp = db.near(0.24);
    sh = g;
    return g;
  }

  return {
    id: 'helicoprion', ages: ['permian'], habit: 'swimmer',
    len: 3.4, count: [1, 2], life: [60, 95], speed: 0.62, zone: [1.0, 3.2],
    restView: 'side', fossilAspect: 0.14, thick: 0.16, stride: 0.7, idle: 0.2, agility: 0.4, bank: 0.45,

    build(T) {
      THREE = T.THREE; const S = shared();
      const object = new THREE.Group(), rig = new THREE.Group(), jaw = new THREE.Group(), whorlG = new THREE.Group(), pecL = new THREE.Group(), pecR = new THREE.Group();
      const skin = mkSkin(S.skin, T.softGlass(T.palette.bone, 0.4)), mid = mkLines(S.mid, 0.5), flP = mkLines(S.fl[0], 0.5), flN = mkLines(S.fl[1], 0.5);
      const jawLines = stLines(S.jawLines, 0.5);
      const whole = stLines(S.whorl, 0.8), hot = stLines(S.hot, 0.9);
      const lens = [T.glass(T.palette.bone, 0.8), T.glass(T.palette.bone, 0.8)]; lens[0].uniforms.uP.value = lens[1].uniforms.uP.value = 1.6;
      const eyes = [stMesh(ball(), lens[0]), stMesh(ball(), lens[1])]; eyes[0].scale.set(0.0095, 0.0095, 0.005); eyes[1].scale.copy(eyes[0].scale);
      const fins = [T.line(0xffffff, 0.42), T.line(0xffffff, 0.42)]; fins[0].vertexColors = fins[1].vertexColors = true;
      pecR.add(stLinesM(S.pec, fins[0])); pecL.add(stLinesM(S.pec, fins[1])); pecL.scale.z = -1;
      whorlG.add(whole, hot); whorlG.position.set(WX - JX, -JY, 0); jaw.add(jawLines, whorlG);
      rig.add(skin, mid, flP, flN, jaw, eyes[0], eyes[1], pecL, pecR); object.add(rig);
      return { object, rig, jaw, whorlG, pecL, pecR, skin, mid, flP, flN, jawLines, whole, hot, lens, eyes, fins, tf: 0, ts: 0, amp: 0.5, bite: 0, biteIn: 6 + rnd() * 14, fan: rnd() * TAU, side: 1 };
    },
    reset(b, seed) { b.tf = b.ts = 0; b.bite = 0; b.biteIn = 5 + h01(seed, 3) * 14; b.side = h01(seed, 5) < 0.5 ? -1 : 1; b.amp = 0.5; },

    /* an easy cruiser: the whole body carries the wave, widest at the tall tail. Now and then the jaw opens a little and closes slowly,
       and as it closes the whorl turns backward a few degrees, like a saw drawn through what it holds */
    animate(b, s, dt, T) {
      b.tf += (s.turn - b.tf) * clamp(dt * 2.4); b.ts += (s.turn - b.ts) * clamp(dt * 0.8);
      b.amp += ((0.45 + 0.55 * Math.min(1, s.u)) * s.vital - b.amp) * clamp(dt * 1.5); b.fan += dt * 0.5;
      if (s.vital > 0.99 && s.rest < 0.01) { if (b.bite <= 0 && (b.biteIn -= dt) < 0) { b.bite = 1e-4; b.biteIn = 14 + rnd() * 20; } }
      if (b.bite > 0) { b.bite += dt / 7; if (b.bite >= 1) b.bite = 0; }
      if (!T.drawing) return;
      const S = sh, F = FR.F, live = 1 - s.rest, limp = 1 - s.vital, A = F.A, G = F.G, Y = F.Y, X = F.X, Z = F.Z;
      for (let j = 0; j < NST; j++) {
        const u = 0.5 - XS[j], e = 0.045 + 0.955 * u * u, th = s.phase - 6.4 * u, lag = lerp(b.tf, b.ts, u);
        A[j] = (0.5 * b.amp * e * Math.sin(th) + clamp(lag * 1.3, -0.55, 0.55) * (0.3 - u)) * live;
        G[j] = (0.2 * b.amp * e * Math.sin(th - 0.9) - lag * 0.05) * live;
        Y[j] = -0.045 * u * u * limp * live + 0.012 * u * u * s.rest;
      }
      spine(F, XS, NST);
      { let zc = 0; const M = FR.M; for (let j = 0; j < NSKIN; j++) zc += M[j] * Z[j]; for (let j = 0; j < NST; j++) Z[j] -= zc; }     // the head answers the tail: the body swings about its own middle
      wSkin(b.skin, S.skin, F); wLines(b.mid, S.mid, F); wLines(b.flP, S.fl[0], F); wLines(b.flN, S.fl[1], F);
      /* the jaw rides the head; the whorl rides the jaw; the skin of the chin follows them down */
      const p = b.bite, open = p > 0 ? ss(0, 0.28, p) : 0, shut = p > 0 ? ss(0.4, 0.82, p) : 0, back = p > 0 ? ss(0.86, 1, p) : 0;
      const gape = (0.045 + 0.2 * open * (1 - shut) - 0.045 * shut * (1 - back) + 0.14 * limp) * live, sawA = 0.34 * (shut - back) * live;
      { const sp = b.skin.geometry.attributes.position.array, K = S.jawK, tg = Math.tan(gape); for (let i = 0, n = NHEAD * NA; i < n; i++) sp[i * 3 + 1] -= K[i] * tg; }
      let j = FR.jj, dx = JX - XS[j];
      b.jaw.position.set(X[j] + dx * F.C[j], Y[j] + JY, Z[j] + dx * F.S[j]); b.jaw.rotation.set(0, -A[j], -gape, 'YXZ');
      const tip = -0.06 * s.rest;                                                          // at the end it lies nose-down on its jaw, about the whorl
      const freed = lerp(1, KEEP, Math.max(ss(0.15, 0.95, s.cover), s.ghost > 0 ? ss(0.35, 1, s.rest) : 0));   // freed of the jaw it lies flat, as large as the stone will keep it
      b.whorlG.rotation.z = sawA - tip; b.whorlG.scale.setScalar(freed);
      j = FR.je; dx = EX - XS[j];
      for (let sd = 0; sd < 2; sd++) { const z = (sd ? -1 : 1) * (zf(EX, EY) - 0.002); b.eyes[sd].position.set(X[j] + dx * F.C[j] - z * F.S[j], Y[j] + EY, Z[j] + dx * F.S[j] + z * F.C[j]); b.eyes[sd].rotation.y = -A[j]; }
      j = FR.jp; dx = 0.245 - XS[j];
      const droop = 0.72 + 0.05 * Math.sin(b.fan) - 0.5 * s.rest, sweep = 0.32 + 0.75 * s.rest + 0.2 * limp * live, trim = clamp(b.tf * 0.45, -0.2, 0.2) * live;
      for (let sd = 0; sd < 2; sd++) {
        const sg = sd ? -1 : 1, z = sg * 0.07, o = sd ? b.pecL : b.pecR;
        o.position.set(X[j] + dx * F.C[j] - z * F.S[j], Y[j] - 0.052, Z[j] + dx * F.S[j] + z * F.C[j]); o.rotation.set(sg * (droop + sg * trim), -A[j] - sg * sweep, -0.1, 'YXZ');
      }
      const fall = Math.sin(PI * s.sink) * live;
      b.rig.rotation.set(0.55 * fall * b.side, 0, -0.16 * fall + tip);
      b.rig.position.set(WX - WX * Math.cos(tip), -WX * Math.sin(tip), 0);
      /* light: the body is a pale presence, the whorl inside it a fine bright mechanism. Silt takes the whole body and leaves the whorl */
      const softK = 1 - ss(0.05, 0.9, s.cover), fine = 0.55 + 0.45 * ss(70, 300, s.px), small = Math.pow(Math.min(1, s.px / 110), 0.7), lone = Math.max(ss(0.1, 0.9, s.cover), 0.55 * s.rest);
      flanks(b.object.quaternion, 0.1, FL);
      b.skin.material.uniforms.uI.value *= softK; b.lens[0].uniforms.uI.value *= softK * small * FL[0]; b.lens[1].uniforms.uI.value *= softK * small * FL[1];
      b.mid.material.opacity *= softK * fine * small; b.flP.material.opacity *= softK * fine * small * FL[0]; b.flN.material.opacity *= softK * fine * small * FL[1];
      b.jawLines.material.opacity *= softK * fine * small; b.fins[0].opacity *= softK * fine * small * FL[0]; b.fins[1].opacity *= softK * fine * small * FL[1];
      b.whole.material.opacity *= lerp(0.34, 1, lone) * (0.6 + 0.4 * fine); b.hot.material.opacity *= (1 - 0.6 * lone) * small * 0.8;
    },

    /* the stone keeps the lone whorl, lying flat: a circular saw of about three turns */
    fossil(g) {
      const d = 2 * WR * KEEP / g.lineWidth, w = g.lineWidth, a0 = g.globalAlpha, F = whorl(d >= 80 ? 26 : d >= 40 ? 19 : d >= 18 ? 14 : 10).F;
      g.save(); g.translate(WX, 0); g.scale(KEEP, KEEP); g.lineWidth = w / KEEP;
      for (let i = 0; i < F.length; i++) {
        const f = F[i]; if ((f.k === 3 && d < 80) || (f.k === 2 && d < 40)) continue;
        g.globalAlpha = a0 * (0.35 + 0.65 * f.a); g.lineWidth = w / KEEP * (f.k === 0 ? 1.2 : f.k === 1 ? 1 : 0.75); strokeXY(g, f.p);
      }
      g.restore(); g.globalAlpha = a0; g.lineWidth = w;
    }
  };
})();
T.defineSpecies(HELI);

/* =====================================================================================================
   TELEOST: a shoal of herring (after Xyne grex, the Miocene herring of the Monterey diatomite). ONE body is a
   whole shoal of 9 to 13 fish in shared buffers. Unit frame: the shoal spans about 1 x 0.5 x 0.5 body lengths
   and swims toward +x; one herring is FISH (0.18) of that, so with len 2.2 a herring is 0.4 world units.
   Each fish: a slim glass spindle flattened side to side, four times longer than deep, a large eye, a small
   upturned mouth, one short dorsal fin mid-back, a deeply forked tail, and through the glass a faint backbone
   with fine ribs (herringbone). It beats its tail quickly from the rear half. The shoal is tight and aligned,
   breathes, and a turn passes through it as a wave from the leading fish back.
   The imprint box (fossilAspect) is ONE herring lying at the centre of the shoal's resting place: the dead fish
   settle along the bed one by one, and the stone keeps a handful of small whole skeletons (scatter).
   ===================================================================================================== */
const HERR = (function () {
  const NF = 13, FISH = 0.18, ASPECT = 0.05, NA = 8, NP = 15;
  const FX = [0.5, 0.468, 0.41, 0.31, 0.18, 0.04, -0.1, -0.22, -0.31, -0.385, -0.44, -0.5], NS = FX.length, NRING = 10;
  const top = curve([[0.5, 0.004], [0.48, 0.03], [0.44, 0.062], [0.38, 0.09], [0.28, 0.115], [0.15, 0.127], [0, 0.122], [-0.15, 0.098], [-0.28, 0.06], [-0.385, 0.03]]);
  const bot = curve([[0.5, -0.004], [0.48, -0.035], [0.44, -0.066], [0.38, -0.093], [0.28, -0.116], [0.15, -0.128], [0, -0.126], [-0.15, -0.1], [-0.28, -0.058], [-0.385, -0.028]]);
  const yb = x => lerp(0.024, 0.001, clamp((0.3 - x) / 0.685));                              // the backbone
  let tab = null, sh = null;
  const FR = {};

  /* one herring in outline (fish units, snout at +0.5): { p, a, m: in the body's bold lines, f: in its fine lines, s: in the skeleton the stone keeps, w: lag of a fin tip } */
  function table() {
    if (tab) return tab;
    const E = [], add = (p, a, o) => E.push(Object.assign({ p, a, m: 0, f: 0, s: 0, w: 0 }, o));
    { const p = []; for (let i = 0; i <= 9; i++) { const x = 0.3 - 0.685 * i / 9; p.push(x, yb(x)); } add(p, 0.85, { m: 1, s: 1, spine: 1 }); }
    /* the skull, the orbit, the gill cover, the small upturned mouth */
    add(smooth([0.5, 0, 0.47, 0.042, 0.42, 0.077, 0.34, 0.102, 0.29, 0.088, 0.268, 0.02, 0.285, -0.068, 0.34, -0.094, 0.42, -0.072, 0.47, -0.036, 0.5, 0], 3), 0.8, { s: 1 });
    add(circ(0.405, 0.014, 0.036, 12), 0.9, { m: 1, s: 1 });
    add(smooth([0.33, 0.07, 0.303, 0.002, 0.323, -0.076], 3), 0.5, { m: 1, s: 1 });
    add([0.5, 0.002, 0.478, -0.012, 0.457, -0.028], 0.55, { m: 1, s: 1 });
    /* herringbone: neural spines above, ribs under the belly, haemal spines behind it */
    for (let i = 0; i < 12; i++) { const x = 0.26 - 0.05 * i, y = yb(x); add([x, y, x - 0.02, y + 0.3 * (top(x) - y), x - 0.045, y + 0.62 * (top(x - 0.04) - y)], 0.5, { f: 1, s: 1 }); }
    for (let i = 0; i < 8; i++) { const x = 0.255 - 0.042 * i, y = yb(x); add([x, y, x - 0.018, y - 0.45 * (y - bot(x)), x - 0.05, y - 0.9 * (y - bot(x - 0.05))], 0.55, { f: 1, s: 1 }); }
    for (let i = 0; i < 6; i++) { const x = -0.1 - 0.047 * i, y = yb(x); add([x, y, x - 0.02, y - 0.3 * (y - bot(x)), x - 0.045, y - 0.62 * (y - bot(x - 0.04))], 0.5, { f: 1, s: 1 }); }
    /* the deeply forked tail */
    add([-0.385, 0.03, -0.44, 0.09, -0.5, 0.16], 0.75, { m: 1, s: 1, w: 1 }); add([-0.5, 0.16, -0.455, 0.07, -0.425, 0.004], 0.4, { m: 1, w: 1 });
    add([-0.385, -0.028, -0.44, -0.09, -0.5, -0.16], 0.75, { m: 1, s: 1, w: 1 }); add([-0.5, -0.16, -0.455, -0.07, -0.425, 0.004], 0.4, { m: 1, w: 1 });
    for (let k = 0; k < 4; k++) for (let sd = -1; sd <= 1; sd += 2) { const t = (k + 1) / 5; add([-0.39, sd * 0.022 * (1 - t), lerp(-0.5, -0.428, t * t), sd * lerp(0.16, 0.012, t)], 0.4, { f: 1, s: 1, w: 1 }); }
    /* one short dorsal fin mid-back; small pelvic fins under it; a low anal fin far back; a pectoral fin behind the gill cover */
    add([0.045, top(0.045), 0.0, 0.2, -0.075, top(-0.075)], 0.6, { m: 1, w: 1 });
    for (let k = 0; k < 5; k++) { const t = k / 4, x = lerp(0.04, -0.07, t); add([x, top(x) - 0.004, lerp(0.0, -0.072, t), lerp(0.195, 0.125, t)], 0.42, { f: 1, s: 1, w: 1 }); }
    for (let k = 0; k < 3; k++) add([-0.01 - 0.014 * k, bot(-0.01) + 0.004, -0.05 - 0.016 * k, -0.17 + 0.012 * k], 0.4, { f: 1, s: 1 });
    for (let k = 0; k < 4; k++) { const x = -0.2 - 0.028 * k; add([x, bot(x) + 0.004, x - 0.026, bot(x) - 0.03 + 0.005 * k], 0.36, { f: 1, s: 1 }); }
    for (let k = 0; k < 3; k++) add([0.275, -0.07, 0.2 + 0.012 * k, -0.1 - 0.012 * k], 0.38, { f: 1, s: 1 });
    tab = { E };
    return tab;
  }

  function shared() {
    if (sh) return sh;
    const g = {}, E = table().E;
    g.skin = loft(FX, 0, NRING - 1, NA, (j, a) => { const x = FX[j], tp = top(x), b = bot(x), h = (tp - b) / 2; return [(tp + b) / 2 + h * sgp(Math.sin(a), 0.95), 0.42 * h * sgp(Math.cos(a), 0.95)]; });
    const main = new DB(FX), fine = new DB(FX);
    for (const e of E) { const d = e.m ? main : e.f ? fine : null; if (!d) continue; const n = e.p.length / 2; for (let i = 0; i < n - 1; i++) { const t0 = i / (n - 1), t1 = (i + 1) / (n - 1); d.seg(e.p[i * 2], e.p[i * 2 + 1], 0, e.w * t0, e.a, e.p[i * 2 + 2], e.p[i * 2 + 3], 0, e.w * t1, e.a * (e.f ? 0.45 : 1)); } }
    g.main = main.done(); g.fine = fine.done();
    FR.F = frames(NS); FR.q = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    sh = g;
    return g;
  }
  /* write one fish: its stations are in FR.F (fish units); M is its frame in the shoal (scaled axes), c its place */
  function writeFish(i, b, S, F, c, M) {
    const X = F.X, Z = F.Z, C = F.C, Sn = F.S, G = F.G;
    { const t = S.skin, n = t.n, p = b.skin.geometry.attributes.position.array, q = b.skin.geometry.attributes.normal.array, J = t.J, O = t.O, N = t.N; let k = i * n * 3;
      for (let v = 0, o = 0; v < n; v++, o += 3, k += 3) {
        const j = J[v], cs = C[j], sn = Sn[j], dz = O[o + 2], x = X[j] - dz * sn, y = O[o + 1], z = Z[j] + dz * cs, nx = N[o] * cs - N[o + 2] * sn, ny = N[o + 1], nz = N[o] * sn + N[o + 2] * cs;
        p[k] = c[0] + M[0] * x + M[3] * y + M[6] * z; p[k + 1] = c[1] + M[1] * x + M[4] * y + M[7] * z; p[k + 2] = c[2] + M[2] * x + M[5] * y + M[8] * z;
        q[k] = M[0] * nx + M[3] * ny + M[6] * nz; q[k + 1] = M[1] * nx + M[4] * ny + M[7] * nz; q[k + 2] = M[2] * nx + M[5] * ny + M[8] * nz;
      } }
    for (let pass = 0; pass < 2; pass++) {
      const t = pass ? S.fine : S.main, n = t.n, p = (pass ? b.fine : b.main).geometry.attributes.position.array, J = t.J, O = t.O, W = t.W; let k = i * n * 3;
      for (let v = 0, o = 0; v < n; v++, o += 3, k += 3) {
        const j = J[v], dx = O[o], dz = W[v] * G[j], x = X[j] + dx * C[j] - dz * Sn[j], y = O[o + 1], z = Z[j] + dx * Sn[j] + dz * C[j];
        p[k] = c[0] + M[0] * x + M[3] * y + M[6] * z; p[k + 1] = c[1] + M[1] * x + M[4] * y + M[7] * z; p[k + 2] = c[2] + M[2] * x + M[5] * y + M[8] * z;
      }
    }
  }
  const CC = [0, 0, 0], MM = [0, 0, 0, 0, 0, 0, 0, 0, 0];

  return {
    id: 'teleost', ages: ['cenozoic'], habit: 'swimmer',
    len: 2.2, count: [2, 3], life: [50, 85], speed: 0.62, zone: [1.15, 3.5],
    restView: 'side', fossilAspect: ASPECT, thick: 0.46, stride: 0.72 * FISH, idle: 1.1, agility: 0.34, bank: 0, school: 0.45,
    scatter: { n: 6, spread: 0.42 },

    build(T) {
      THREE = T.THREE; const S = shared(), object = new THREE.Group();
      const rep = (t, k) => { const a = new Float32Array(t.length * NF); for (let i = 0; i < NF; i++) a.set(t, i * t.length); return a; };
      const sg = new THREE.BufferGeometry(), idx = new Uint16Array(S.skin.I.length * NF);
      for (let i = 0; i < NF; i++) for (let k = 0; k < S.skin.I.length; k++) idx[i * S.skin.I.length + k] = S.skin.I[k] + i * S.skin.n;
      sg.setAttribute('position', dynAttr(S.skin.n * NF, 3)); sg.setAttribute('normal', dynAttr(S.skin.n * NF, 3)); sg.setIndex(new THREE.BufferAttribute(idx, 1));
      const gm = T.glass(T.palette.bone, 0.5); gm.uniforms.uP.value = 2.2; gm.uniforms.uF.value = 0.025;
      const skin = new THREE.Mesh(sg, gm); skin.frustumCulled = false;
      const mk = (t, op) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', dynAttr(t.n * NF, 3)); g.setAttribute('color', new THREE.BufferAttribute(rep(t.C), 3)); const m = T.line(0xffffff, op); m.vertexColors = true; const o = new THREE.LineSegments(g, m); o.frustumCulled = false; return o; };
      const main = mk(S.main, 0.62), fine = mk(S.fine, 0.5);
      object.add(skin, main, fine);
      const b = { object, skin, main, fine, n: NF, P: new Float32Array(NF * NP), H: new Float32Array(NF), HV: new Float32Array(NF), amp: 0.6, breath: rnd() * TAU, wan: rnd() * 50, tf: 0 };
      this.reset(b, Math.floor(rnd() * 1e9));
      return b;
    },
    /* a new shoal: how many, where each swims in the formation, and where each will lie when it is over */
    reset(b, seed) {
      const S = sh, P = b.P, n = b.n = Math.min(NF, 9 + Math.floor(h01(seed, 1) * 5), T.narrow ? 10 : NF), a0 = h01(seed, 2) * TAU;
      b.skin.geometry.setDrawRange(0, S.skin.I.length * n); b.main.geometry.setDrawRange(0, S.main.n * n); b.fine.geometry.setDrawRange(0, S.fine.n * n);
      const mid = Math.round((n - 1) * (0.35 + 0.3 * h01(seed, 3)));                         // the fish that will lie at the centre, where the first imprint is drawn
      for (let i = 0; i < n; i++) {
        const o = i * NP, h = k => h01(seed, 10 + i * 7 + k), an = a0 + i * 2.39996, rad = 0.5 + 0.5 * h(0), size = 0.86 + 0.24 * h(1);
        P[o] = 0.41 - 0.82 * (i + 0.5 * (h(2) - 0.5)) / (n - 1); P[o + 1] = 0.19 * rad * Math.sin(an); P[o + 2] = 0.2 * rad * Math.cos(an);
        P[o + 3] = h(3) * TAU; P[o + 4] = size; P[o + 5] = 0.85 + 0.3 * h(4);
        const k = (i - mid + n) % n, side = k % 2 ? 1 : -1, tilt = i === mid ? 0 : (h(5) - 0.5) * 0.7;
        P[o + 6] = i === mid ? 0 : side * (0.1 + 0.36 * (Math.ceil(k / 2) - 0.6 * h(6)) / Math.ceil((n - 1) / 2)); P[o + 7] = i === mid ? 0 : (h(0) - 0.5) * 0.44;
        P[o + 8] = tilt; P[o + 9] = i !== mid && h(4) < 0.3 ? 1 : 0;
        P[o + 10] = n > 1 ? ((i * 5 + Math.floor(h01(seed, 4) * n)) % n) / (n - 1) : 0;         // the order in which they fall out of formation
        P[o + 11] = h(5) * TAU; P[o + 12] = h(6) * TAU; P[o + 13] = h(2) < 0.5 ? -1 : 1; P[o + 14] = 0.12 + 1.0 * (0.41 - P[o]) / 0.82;
        b.H[i] = 0; b.HV[i] = 0;
      }
      b.amp = 0.6; b.tf = 0;
    },

    /* s.phase is one herring's tail beat (stride is a fraction of a fish length). s.turn reaches each fish after a delay that grows with
       its place behind the leader, so the shoal bends through a turn. Dying, they fall out of formation one by one and settle on the bed */
    animate(b, s, dt, T) {
      const P = b.P, n = b.n;
      b.amp += ((0.5 + 0.5 * Math.min(1, s.u)) * s.vital - b.amp) * clamp(dt * 2); b.breath += dt * 0.31; b.wan += dt; b.tf += (s.turn - b.tf) * clamp(dt * 3);
      for (let i = 0; i < n; i++) { const tau = P[i * NP + 14], h0 = b.H[i]; b.H[i] += (-s.turn * tau - h0) * clamp(dt / tau); b.HV[i] = dt > 0 ? (b.H[i] - h0) / dt : 0; }   // each fish hears of a turn a little later than the one ahead
      if (!T.drawing) return;
      const S = sh, F = FR.F, A = F.A, G = F.G, o3 = b.object, q = o3.quaternion, L = o3.scale.x || 1;
      /* where the bed is, seen from inside the shoal's own frame: the fish that have fallen lie on it, whatever the shoal's centre is doing */
      const m10 = 2 * (q.x * q.y + q.w * q.z), m11 = Math.max(0.5, 1 - 2 * (q.x * q.x + q.z * q.z)), m12 = 2 * (q.y * q.z - q.w * q.x);
      const yRest = (0.5 * ASPECT * Math.sqrt(Math.max(0, 1 - m10 * m10)) + 0.5 * Math.abs(m10)) * 0.92, drop = Math.max(o3.position.y / L, yRest);
      const D = Math.max(s.rest, 0.2 * (1 - s.vital) + 0.8 * s.sink), sp = 1 + 0.13 * Math.sin(b.breath) + 0.25 * (1 - s.vital) * (1 - s.rest), x0 = P[0];
      const fineK = ss(20, 60, s.px * FISH), boldK = Math.pow(Math.min(1, s.px * FISH / 26), 0.6);
      for (let i = 0; i < n; i++) {
        const o = i * NP, d = ss(P[o + 10] * 0.55, P[o + 10] * 0.55 + 0.45, D), up = 1 - d, hang = Math.sin(PI * d), size = P[o + 4] * FISH;
        const w1 = Math.sin(b.wan * 0.43 + P[o + 11]), w2 = Math.sin(b.wan * 0.31 + P[o + 12]), h = clamp(b.H[i], -0.7, 0.7) * up;
        /* its place: in the formation (breathing, wandering a little, trailing through a turn), or on the bed */
        const fx = (P[o] * (0.94 + 0.06 * sp) + 0.012 * w1) , fy = P[o + 1] * sp + 0.012 * w2, fz = P[o + 2] * sp + 0.012 * w1 * w2 - h * (x0 - P[o]) * 0.55;
        const tilt = P[o + 8], hb = size * (0.128 * Math.cos(tilt) + 0.42 * Math.abs(Math.sin(tilt))), rx = P[o + 6] + 0.035 * hang * Math.sin(5 * d + P[o + 11]), rz = P[o + 7];
        const cx = lerp(fx, rx, d), cz = lerp(fz, rz, d), ry = (hb - drop - m10 * cx - m12 * cz) / m11;
        CC[0] = cx; CC[1] = lerp(fy, ry, d); CC[2] = cz;
        /* its heading, pitch and roll: aligned in the shoal; tumbling slowly as it falls; in profile, at its own tilt, on the bed */
        const yaw = lerp(h + 0.05 * w2 * up, P[o + 9] * PI, d), pit = tilt * d - 0.55 * hang + 0.03 * w1 * up, rol = P[o + 13] * 1.15 * hang - clamp(b.HV[i] + s.turn, -0.6, 0.6) * 0.35 * up;
        const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pit), spi = Math.sin(pit), cr = Math.cos(rol), sr = Math.sin(rol);
        const ux = -spi * cy, uy = cp, uz = -spi * sy, rx0 = -sy, rz0 = cy;
        MM[0] = size * cp * cy; MM[1] = size * spi; MM[2] = size * cp * sy;
        MM[3] = size * (ux * cr + rx0 * sr); MM[4] = size * uy * cr; MM[5] = size * (uz * cr + rz0 * sr);
        MM[6] = size * (rx0 * cr - ux * sr); MM[7] = size * -uy * sr; MM[8] = size * (rz0 * cr - uz * sr);
        /* its own spine: quick small beats from the rear half, a bend into its own turn */
        const am = b.amp * P[o + 5] * up, ph = s.phase + P[o + 3], bend = clamp((b.HV[i] + s.turn) * 0.9, -0.5, 0.5) * up;
        for (let j = 0; j < NS; j++) { const u = 0.5 - FX[j], e = u > 0.42 ? Math.pow((u - 0.42) / 0.58, 1.4) : 0, th = ph - 6.6 * u; A[j] = 0.52 * am * e * Math.sin(th) + bend * (0.35 - u) * 1.2 + 0.06 * am * Math.sin(th + 1.2) * (1 - e); G[j] = 0.1 * am * e * Math.sin(th - 1); }
        spine(F, FX, NS);
        { const zc = 0.5 * (F.Z[3] + F.Z[5]); for (let j = 0; j < NS; j++) F.Z[j] -= zc; }
        writeFish(i, b, S, F, CC, MM);
      }
      b.skin.geometry.attributes.position.needsUpdate = true; b.skin.geometry.attributes.normal.needsUpdate = true;
      b.main.geometry.attributes.position.needsUpdate = true; b.fine.geometry.attributes.position.needsUpdate = true;
      /* light: thirty-odd small fish must not crowd into a glare. The herringbone shows only when a fish is large enough to carry it */
      b.fine.material.opacity *= fineK; b.main.material.opacity *= boldK * (0.75 + 0.25 * fineK);
      b.skin.material.uniforms.uI.value *= (0.7 + 0.3 * boldK) * (1 - 0.35 * s.rest);
    },

    /* each imprint is one small whole skeleton on its side: skull, beaded backbone with fine ribs, fin rays, forked tail. index 0 lies at the
       centre; the scattered pieces differ a little in size and in the arch of the back */
    fossil(g, T, index) {
      const E = table().E, k = index | 0, sz = FISH * (0.9 + 0.2 * h01(k, 77)), arch = (h01(k, 78) - 0.4) * 0.5 * (k ? 1 : 0), px = sz / g.lineWidth, w = g.lineWidth, a0 = g.globalAlpha, q = [];
      g.save(); g.scale(sz, sz);
      for (let i = 0; i < E.length; i++) {
        const e = E[i]; if (!e.s) continue; if (e.f && px < 18) continue;
        q.length = 0; for (let j = 0; j < e.p.length; j += 2) { const x = e.p[j], t = 0.25 - x; q.push(x, e.p[j + 1] - (t > 0 ? arch * t * t : 0)); }
        g.globalAlpha = a0 * (e.f ? (px < 40 ? 0.55 : 0.7) : 0.4 + 0.6 * e.a); g.lineWidth = w / sz * (e.spine ? 1.5 : e.f ? 0.8 : 1); strokeXY(g, q);
        if (e.spine && px > 46) { g.lineWidth = w / sz * 0.9; g.beginPath(); for (let j = 0; j < 22; j++) { const x = 0.29 - 0.03 * j, y = yb(x) - (0.25 - x > 0 ? arch * (0.25 - x) * (0.25 - x) : 0); g.moveTo(x, -y - 0.011); g.lineTo(x, -y + 0.011); } g.stroke(); }   // vertebrae: the backbone is beaded
      }
      g.restore(); g.globalAlpha = a0; g.lineWidth = w;
    }
  };
})();
T.defineSpecies(HERR);

})();
