/* Strata life: the fauna framework, and the reference species (trilobite).
   A species is one definition object (Tank.defineSpecies). The framework owns populations per age, locomotion by
   habit, growth, ageing, death, sinking, the rest pose, the burial hand-off to strata.js, and ghosts (remembering).
   The species owns its body, the motion of its own parts, and its fossil drawing. Contract: BRIEF.md 4.4 and API.md. */
(function () {
'use strict';
const T = window.Tank; if (!T) return;
const PI = Math.PI, TAU = PI * 2, rnd = Math.random;
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const lerp = (a, b, k) => a + (b - a) * k;
const ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const sm5 = x => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); };
const wrap = a => { a = (a + PI) % TAU; if (a < 0) a += TAU; return a - PI; };
const rr = (a, b) => a + (b - a) * rnd();
const pair = (v, a, b) => Array.isArray(v) && v.length > 1 ? [+v[0], +v[1]] : typeof v === 'number' ? [v, v] : [a, b];

/* ================= tunables (documented in API.md) ================= */
const CAP_WIDE = 13, CAP_NARROW = 9, NARROW_COUNT = 0.65;     // living bodies at once; share of each species' count kept on a narrow phone
const LEN_CAP = 0.62;                                          // no body longer than this share of the glass width
const GROW_T = 18, GROW_SHARE = 0.3, SMALL = 0.3;              // deep seconds to grow up (at most this share of the lifespan); size at birth
const FADE_IN = 3, VITAL_T = 2.6;                              // seconds to fade in; deep seconds for vital to fall 1 to 0
const COVER_MIN = 6, COVER_MAX = 10, COVER_RUSH = 1.8;         // deep seconds of silt before burial; how much faster through an ending
const BURY_FADE = 3, TIP_T = 2.6;                              // deep seconds: the body fades out as strata fades the fossil in; a dorsal animal tips up to show its back
const LAST_SPAWN = 14;                                         // no births in the last deep seconds before an age's ending
const GHOST_MAX = 10, RISE_GAP = 0.22, LIFT_T = 3.2;           // ghosts at once; stagger between risers; seconds from the bed into the water
const DIM_FAR = 0.42, K_DEAD = 0.55, K_SILT = 0.4;             // light lost at the back of the tank; light of a dead body; and of one under silt
const PULSE_MEAN = 0.43;
const HAB = {
  crawler: { agility: 0.55, idle: 0, pause: [2, 6], pitch: 0, bed: true },
  glider: { agility: 0.2, idle: 0.08, pause: [0, 3], pitch: 0, bed: true },
  sessile: { agility: 0, idle: 0.11, pause: [0, 0], pitch: 0, bed: true },
  swimmer: { agility: 0.5, idle: 0.25, pause: [0, 0], pitch: 0.32, bed: false },
  drifter: { agility: 0.2, idle: 0.2, pause: [0, 0], pitch: 0.1, bed: false }
};
const LIVE = 0, FAIL = 1, SINK = 2, REST = 3, BURY = 4, RISE = 5, LIFT = 6, OUT = 7, HOME = 8, ENTER = 9, PIN = 10, TIP = 11;
const ST_NAME = ['live', 'failing', 'sinking', 'resting', 'buried', 'rising', 'lifting', 'out', 'homing', 'entering', 'pinned', 'tipping'];

/* ================= species registry ================= */
const SP = T.species = {}, order = [];
T.defineSpecies = function (d) {
  if (!d || !d.id || typeof d.build !== 'function' || typeof d.animate !== 'function' || typeof d.fossil !== 'function') throw new Error('Tank.defineSpecies needs { id, build, animate, fossil }');
  const h = HAB[d.habit] ? d.habit : 'swimmer', H = HAB[h];
  d.habit = h; d.__age = {}; d.ages = (d.ages || []).map(a => { if (a && typeof a === 'object') { d.__age[a.id] = a; return a.id; } return a; });   // an age may carry overrides: { id, scale, count, life }
  d.len = +d.len || 1; d.count = pair(d.count, 2, 3); d.life = pair(d.life, 50, 90);
  d.speed = d.speed === undefined ? 0.4 : +d.speed; d.zone = pair(d.zone, 1, 3); d.fossilAspect = +d.fossilAspect || 0.4; d.restView = d.restView === 'dorsal' ? 'dorsal' : 'side';
  d.scatter = d.scatter && d.scatter.n > 1 ? { n: Math.min(12, d.scatter.n | 0), spread: d.scatter.spread === undefined ? 0.5 : +d.scatter.spread } : null;
  d.thick = d.thick === undefined ? 0.2 : +d.thick; d.stand = +d.stand || 0; d.stride = +d.stride || 1; d.idle = d.idle === undefined ? H.idle : +d.idle;
  d.agility = d.agility === undefined ? H.agility : +d.agility; d.pause = pair(d.pause, H.pause[0], H.pause[1]);
  d.school = +d.school || 0; d.stroke = +d.stroke || 0; d.back = !!d.back; d.bank = d.bank === undefined ? 0.5 : +d.bank; d.bob = d.bob === undefined ? (h === 'drifter' ? 0.12 : 0) : +d.bob;
  d.__pool = []; d.__dead = false; d.__n = 0; d.__want = 0;
  const old = SP[d.id]; if (old) { const i = order.indexOf(old); if (i >= 0) order.splice(i, 1); }
  SP[d.id] = d; order.push(d);
  return d;
};

/* ================= module state ================= */
const list = [], recPool = [], motes = [];
let THREE = null, ready = false, G = null, serial = 0, spawnT = 2, dbgRelease = -1, cBone = null, cAmber = null, cSilt = null;
const capNow = () => (T.narrow ? CAP_NARROW : CAP_WIDE);
const isGhost = m => m.st >= RISE && m.st <= ENTER;
const isBody = m => m.st <= BURY;

function fail(d, where, err) {   // one broken species must not stop the others
  if (!d.__dead) { d.__dead = true; console.error('[life] species "' + d.id + '" failed in ' + where + '():', err); }
}

/* ---- bodies are pooled per species: build() runs a few times, never per frame ---- */
function tintDefault(body, color, k) {
  const a = body.__mats;
  for (let i = 0; i < a.length; i++) { const e = a[i], m = e.m; if (e.u) { m.uniforms.uC.value.copy(color); m.uniforms.uI.value = e.b * k; } else { m.color.copy(color); m.opacity = e.b * k; } }
}
function takeBody(d) {
  let b = d.__pool.pop();
  if (!b) {
    b = d.build(T);
    if (!b || !b.object) throw new Error('build() must return { object }');
    b.__mats = [];
    b.object.traverse(o => {
      const mm = o.material; if (!mm) return;
      (Array.isArray(mm) ? mm : [mm]).forEach(m => {
        if (m.userData && m.userData.shared) return;
        if (m.uniforms && m.uniforms.uC && m.uniforms.uI) b.__mats.push({ m, u: true, b: m.uniforms.uI.value });
        else if (m.color) b.__mats.push({ m, u: false, b: m.opacity === undefined ? 1 : m.opacity });
      });
    });
    T.scene.add(b.object);
  }
  b.object.visible = true;
  return b;
}
function trimPools() {
  for (let i = 0; i < order.length; i++) {
    const d = order[i], keep = d.ages.indexOf(T.age.id) >= 0 ? 6 : 2;
    while (d.__pool.length > keep) { const b = d.__pool.pop(); try { if (d.dispose) d.dispose(b); } catch (err) {} T.dispose(b.object); }
  }
}

function mkRec() {
  return { def: null, body: null, st: LIVE, ghost: false, gid: 0, seed: 0, time: 0,
    s: { phase: 0, speed: 0, turn: 0, climb: 0, grow: 1, vital: 1, ghost: 0, rest: 0, sink: 0, k: 1, color: new THREE.Color(), seed: 0, t: 0, u: 0, cover: 0, scale: 1, px: 100 },
    pos: new THREE.Vector3(), q: new THREE.Quaternion(), p0: new THREE.Vector3(), p1: new THREE.Vector3(), q0: new THREE.Quaternion(), q1: new THREE.Quaternion(),
    L: 1, L0: 1, L1: 1, sc: 1, vary: 1, age: 0, span: 60, growT: GROW_T, fade: 1, dieIn: -1, rush: false,
    head: 0, pitch: 0, bank: 0, speed: 0, turn: 0, tx: 0, ty: 0, tz: 0, wt: 0, pauseT: 0, lane: -3, a1: 0, a2: 0, lean: 0, yaw: 0, bx: 0, bz: 0, stamp: 0, lead: -1, ox: 0, oy: 0, oz: 0,
    tt: 0, td: 1, arc: 0, swA: 0, r0: 0, r1: 1, flip: false, tilt: 0, y0: 0, drop: 0, wait: 0, hx: 0, hy: 0, hs: 0, zr: -1, pin: null };
}
function take(d) {
  const m = recPool.pop() || mkRec(), s = m.s;
  m.def = d; m.body = takeBody(d); m.st = LIVE; m.ghost = false; m.gid = 0; m.seed = s.seed = Math.floor(rnd() * 1e9); m.time = 0;
  s.phase = rnd() * TAU; s.speed = s.turn = s.climb = 0; s.grow = 1; s.vital = 1; s.ghost = 0; s.rest = 0; s.sink = 0; s.k = 0; s.t = 0; s.u = 0; s.cover = 0;
  const ov = d.__age[T.age.id], lf = ov && ov.life ? pair(ov.life, d.life[0], d.life[1]) : d.life;
  m.vary = 0.92 + rnd() * 0.16; m.scale = s.scale = ov && ov.scale ? +ov.scale : 1; m.L = m.L0 = m.L1 = lenOf(d) * m.vary * m.scale; m.sc = 1; m.age = 0; m.span = rr(lf[0], lf[1]); m.growT = Math.min(GROW_T, m.span * GROW_SHARE); m.fade = 0; m.dieIn = -1; m.rush = false;
  m.head = rnd() < 0.5 ? 0 : PI; m.pitch = m.bank = m.speed = m.turn = 0; m.wt = 0; m.pauseT = 0; m.a1 = rnd() * TAU; m.a2 = rnd() * TAU; m.lean = 0; m.yaw = rr(-0.5, 0.5); m.stamp = 0; m.lead = -1;
  m.ox = rr(-1, 1); m.oy = rr(-1, 1); m.oz = rr(-1, 1); m.lane = laneZ(serial++); m.tt = 0; m.arc = 0; m.swA = 0; m.flip = false; m.tilt = 0; m.wait = 0; m.pin = null;
  if (d.reset) d.reset(m.body, m.seed);
  list.push(m);
  return m;
}
function free(m, i) {
  if (m.body) { m.body.object.visible = false; m.def.__pool.push(m.body); }
  m.body = null; list.splice(i, 1); recPool.push(m);
}
/* adult length in the tank: on a narrow phone the large animals are drawn in a little, and nothing is longer than LEN_CAP of the glass */
const lenOf = d => { let l = d.len; if (T.narrow && l > 1.5) l = 1.5 + (l - 1.5) * 0.6; return Math.min(l, LEN_CAP * T.front); };
function laneZ(i) { const B = T.bounds, f = (i * 0.618034 + 0.31) % 1; return lerp(B.zNear - 0.4, B.zBack + 0.4, f); }

/* ================= orientation ================= */
function qLive(m, out) {
  const d = m.def;
  if (d.habit === 'sessile') G.e.set(m.lean * 0.5, m.yaw, PI / 2 + m.lean, 'YZX');
  else if (d.back) G.e.set(m.bank, -(m.head + PI), -m.pitch, 'YZX');
  else G.e.set(m.bank, -m.head, m.pitch, 'YZX');
  return out.setFromEuler(G.e);
}
function qRest(m, out) {
  if (m.def.restView === 'dorsal') G.e.set(PI / 2, 0, m.tilt + (m.flip ? PI : 0), 'ZYX'); else G.e.set(0, m.flip ? PI : 0, m.tilt, 'ZYX');
  return out.setFromEuler(G.e);
}
const restY = m => m.L * (0.5 * m.def.fossilAspect * Math.abs(Math.cos(m.tilt)) + 0.5 * Math.abs(Math.sin(m.tilt))) * 0.92;
const restZ = (d, L) => -(0.35 + 0.5 * d.thick * L);
const bellyY = m => Math.max(m.def.stand, 0.5 * m.def.thick) * m.L * 0.95;

/* ================= locomotion by habit ================= */
function pulse(ph) { let c = (ph % TAU) / TAU; if (c < 0) c += 1; return c < 0.18 ? Math.sin(c / 0.18 * PI / 2) : Math.pow((1 - c) / 0.82, 1.6); }   // a jet: fast attack, slow decay
function zMin(m) { return m.ghost ? T.bounds.zBack * 0.6 : T.bounds.zBack + 0.2; }
function pickBed(m) {
  const B = T.bounds, L = m.L * m.sc, p = m.pos;
  const z = clamp(m.lane + rr(-1.1, 1.1), zMin(m), B.zNear - 0.35 * L), xm = Math.max(0.5, B.xMax(z) - 0.55 * L);
  let x = rr(-xm, xm); if (Math.abs(x - p.x) < 1.5) x = clamp(p.x + (p.x > 0 ? -1 : 1) * rr(2, 5), -xm, xm);
  m.tx = x; m.tz = z; m.wt = 20 + rnd() * 20;
}
function pickWater(m, lo, hi) {
  const d = m.def, B = T.bounds, L = m.L * m.sc, p = m.pos;
  const z = clamp(m.lane + rr(-1.3, 1.3), zMin(m), B.zNear - 0.5 * d.thick * L - 0.2), xm = Math.max(0.4, B.xMax(z) - 0.5 * L - 0.2);
  const side = (p.x > 0 ? -1 : 1) * (rnd() < 0.8 ? 1 : -1);
  m.tx = side * rr(0.25, 1) * xm; m.ty = lerp(p.y, rr(lo, hi), 0.65); m.tz = z; m.wt = 25 + rnd() * 25; m.stamp++;
}
function apart(m, dt, bed) {   // soft spacing: nobody is pushed hard, nobody sits inside another
  const p = m.pos, L = m.L * m.sc;
  for (let i = 0; i < list.length; i++) {
    const o = list[i]; if (o === m || o.st === BURY || o.st === RISE || o.st === ENTER) continue;
    const ob = HAB[o.def.habit].bed || o.st === REST; if (ob !== bed) continue;
    const dx = p.x - o.pos.x, dy = bed ? 0 : (p.y - o.pos.y) * 1.6, dz = p.z - o.pos.z, need = (L + o.L * o.sc) * (bed ? 0.42 : 0.5) + 0.1, d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < need * need && d2 > 1e-6) { const dd = Math.sqrt(d2), f = (need - dd) / dd * dt * 0.7; p.x += dx * f; p.z += dz * f; if (!bed) p.y += dy * f * 0.5; }
  }
}
function crawl(m, dt, pw) {
  const d = m.def, B = T.bounds, p = m.pos, L = m.L * m.sc;
  if (m.pauseT > 0) m.pauseT -= dt;
  const dx = m.tx - p.x, dz = m.tz - p.z;
  if (dx * dx + dz * dz < Math.pow(0.25 + 0.3 * L, 2) || (m.wt -= dt) < 0) { if (rnd() < 0.7) m.pauseT = rr(d.pause[0], d.pause[1]); pickBed(m); }
  const diff = wrap(Math.atan2(m.tz - p.z, m.tx - p.x) - m.head), go = m.pauseT > 0 ? 0 : 1;
  m.turn += (clamp(diff * 1.3, -d.agility, d.agility) * go * pw - m.turn) * clamp(dt * 2.5);
  m.head = wrap(m.head + m.turn * dt);
  m.a1 += dt * 0.37;
  const sv = d.speed * (0.45 + 0.55 * m.sc) * (1 - 0.6 * Math.min(1, Math.abs(diff) / 1.4)) * (0.82 + 0.18 * Math.sin(m.a1)) * go * pw;
  m.speed += (sv - m.speed) * clamp(dt * (sv > m.speed ? 1.2 : 2.2));
  p.x += Math.cos(m.head) * m.speed * dt; p.z += Math.sin(m.head) * m.speed * dt;
  apart(m, dt, true);
  const xm = B.xMax(p.z) - 0.3 * L; if (Math.abs(p.x) > xm) { p.x += (Math.sign(p.x) * xm - p.x) * clamp(dt * 2); if (m.tx * p.x > 0 && Math.abs(m.tx) > xm - 0.5) pickBed(m); }
  p.z = clamp(p.z, B.zBack, B.zNear - 0.3 * L); p.y = d.stand * L;
  m.pitch = 0; m.bank = 0;
}
function leaderOf(m) { for (let i = 0; i < list.length; i++) { const o = list[i]; if (o.def === m.def && o.st === m.st && o.ghost === m.ghost) return o; } return m; }
function swim(m, dt, pw) {
  const d = m.def, H = HAB[d.habit], B = T.bounds, p = m.pos, L = m.L * m.sc, hb = 0.5 * d.fossilAspect * L;
  const lo = Math.max(d.zone[0], hb + 0.15), hi = Math.max(lo + 0.2, Math.min(d.zone[1], B.topAt(p.z) - hb));
  if (d.school > 0) {   // a shoal shares its leader's journey, each a little apart
    const o = leaderOf(m);
    if (o !== m && m.lead !== o.stamp) { m.lead = o.stamp; const sp = (0.5 + 0.9 * L) * (1.2 - d.school); m.tx = o.tx + m.ox * sp * 1.6; m.ty = clamp(o.ty + m.oy * sp * 0.6, lo, hi); m.tz = clamp(o.tz + m.oz * sp, zMin(m), B.zNear - 0.3); m.wt = o.wt + 2; }
  }
  const dx = m.tx - p.x, dy = m.ty - p.y, dz = m.tz - p.z, hd = Math.hypot(dx, dz);
  if (hd < 0.5 + 0.4 * L || (m.wt -= dt) < 0) { if (d.school > 0 && leaderOf(m) !== m) m.wt = 3; else pickWater(m, lo, hi); }
  const diff = wrap(Math.atan2(dz, dx) - m.head);
  m.turn += (clamp(diff * 1.1, -d.agility, d.agility) * pw - m.turn) * clamp(dt * 1.8);
  m.head = wrap(m.head + m.turn * dt);
  let pd = clamp(Math.atan2(dy, hd + 1.5) * 1.4, -H.pitch, H.pitch);
  if (p.y > hi) pd = Math.min(pd, -0.5 * (p.y - hi)); else if (p.y < lo) pd = Math.max(pd, 0.5 * (lo - p.y));
  m.a1 += dt * 0.23; m.a2 += dt * 0.5;
  if (d.bob) pd += 0.1 * Math.sin(m.a2 * 0.7);
  const pv = clamp((pd - m.pitch) * 1.2, -0.5, 0.5) * pw; m.s.climb = pv; m.pitch = clamp(m.pitch + pv * dt, -0.6, 0.6);
  m.bank += (clamp(m.turn * d.bank, -0.4, 0.4) - m.bank) * clamp(dt * 2);
  const sv = d.speed * (0.5 + 0.5 * m.sc) * (1 - 0.35 * Math.min(1, Math.abs(diff) / 1.6)) * (0.85 + 0.15 * Math.sin(m.a1)) * pw;
  m.speed += (sv - m.speed) * clamp(dt * 0.9);
  let v = m.speed; if (d.stroke) v *= Math.max(0.05, 1 + d.stroke * (pulse(m.s.phase) - PULSE_MEAN) / PULSE_MEAN);
  const cp = Math.cos(m.pitch);
  p.x += Math.cos(m.head) * cp * v * dt; p.y += Math.sin(m.pitch) * v * dt + (d.bob ? Math.sin(m.a2) * d.bob * dt * pw : 0); p.z += Math.sin(m.head) * cp * v * dt;
  apart(m, dt, false);
  const xm = B.xMax(p.z) - 0.4 * L;
  if (Math.abs(p.x) > xm && m.tx * p.x > 0 && Math.abs(m.tx) > xm - 0.6) { if (d.school > 0 && leaderOf(m) !== m) m.tx = -m.tx * 0.5; else pickWater(m, lo, hi); }
  p.z = clamp(p.z, B.zBack - 0.3, B.zNear - 0.5 * d.thick * L); if (p.y < lo * 0.7) p.y += (lo * 0.7 - p.y) * clamp(dt * 2);
}
function stand(m, dt, pw) {
  const L = m.L * m.sc, prev = m.lean;
  m.a1 += dt * 0.42; m.a2 += dt * 0.27;
  m.lean = (0.1 * Math.sin(m.a1) + 0.05 * Math.sin(m.a2 * 1.7 + 1)) * (0.35 + 0.65 * pw) + (1 - pw) * 0.3 * (m.flip ? 1 : -1);
  m.turn = dt > 0 ? (m.lean - prev) / dt : 0; m.speed = 0;
  qLive(m, m.q);
  G.v1.set(0.5 * L, 0, 0).applyQuaternion(m.q);
  m.pos.set(m.bx + G.v1.x, G.v1.y, m.bz + G.v1.z);   // pivots about its holdfast
}
function locomote(m, dt, pw) {
  const h = m.def.habit;
  if (h === 'sessile') { stand(m, dt, pw); return; }
  if (h === 'crawler' || h === 'glider') crawl(m, dt, pw); else swim(m, dt, pw);
  qLive(m, m.q);
}

/* where a new body begins: young ones at the dim back of the tank (sessile ones sprout where they will stand) */
function place(m, mode) {
  const d = m.def, B = T.bounds, H = HAB[d.habit], L = m.L, p = m.pos;
  let z = mode === 'young' && d.habit !== 'sessile' ? rr(B.zBack + 0.2, lerp(B.zBack, B.zNear, 0.4)) : clamp(m.lane, B.zBack + 0.3, B.zNear - 0.4 * L);
  if (mode === 'near') z = B.zNear - 0.3 - 0.5 * L * (H.bed ? 0.5 : d.thick);
  const xm = Math.max(0.4, B.xMax(z) - 0.55 * L);
  let x = rr(-xm, xm);
  if (d.habit === 'sessile') {
    let best = -1;
    for (let n = 0; n < 8; n++) {
      const cx = rr(-xm, xm), cz = mode === 'near' ? z : rr(B.zBack + 0.5, B.zNear - 0.6); let near = 9;
      for (let i = 0; i < list.length; i++) { const o = list[i]; if (o !== m && o.def.habit === 'sessile' && o.st <= FAIL) near = Math.min(near, Math.hypot(o.bx - cx, (o.bz - cz) * 0.6)); }
      if (near > best) { best = near; x = cx; z = cz; }
    }
    m.bx = x; m.bz = z; m.flip = rnd() < 0.5; p.set(x, 0, z);
  } else if (H.bed) { p.set(x, d.stand * L, z); pickBed(m); }
  else {
    const hb = 0.5 * d.fossilAspect * L, lo = Math.max(d.zone[0], hb + 0.15), hi = Math.max(lo + 0.2, Math.min(d.zone[1], B.topAt(z) - hb));
    p.set(x, rr(lo, hi), z); pickWater(m, lo, hi);
  }
  m.head = m.tx > p.x ? rr(-0.3, 0.3) : PI + rr(-0.3, 0.3);
}
function spawn(d, mode) {
  if (d.__dead) return null;
  let m = null;
  try {
    m = take(d);
    if (mode === 'young') { m.age = 0; m.s.grow = 0; m.sc = SMALL; m.fade = 0; }
    else { m.age = mode === 'adult' ? m.growT + rr(0, 0.55) * (m.span - m.growT) : m.growT; m.fade = mode === 'adult' ? 0.01 : 1; }
    place(m, mode); locomote(m, 0, 1);
  } catch (err) { fail(d, 'build', err); if (m) { const i = list.indexOf(m); if (i >= 0) free(m, i); } return null; }
  return m;
}

/* ================= populations ================= */
function inAge(d, id) { return d.ages.indexOf(id) >= 0; }
function plan() {
  const a = T.age, here = [], cap = capNow(); let sum = 0;
  for (let i = 0; i < order.length; i++) {
    const d = order[i]; d.__want = 0; if (!inAge(d, a.id) || d.__dead) continue;
    const ov = d.__age[a.id], cn = ov && ov.count ? pair(ov.count, d.count[0], d.count[1]) : d.count;
    let c = Math.round(rr(cn[0], cn[1])); if (T.narrow) c = Math.max(1, Math.round(c * NARROW_COUNT));
    d.__want = c; sum += c; here.push(d);
  }
  while (sum > cap) { let b = null; for (const d of here) if (d.__want > 1 && (!b || d.__want > b.__want)) b = d; if (!b) break; b.__want--; sum--; }
}
function census() { let n = 0; for (let i = 0; i < order.length; i++) order[i].__n = 0; for (let i = 0; i < list.length; i++) { const m = list[i]; if (m.st === LIVE) { m.def.__n++; n++; } } return n; }
function births(ddt) {
  const a = T.age; if (a.phase !== 'bloom' && a.phase !== 'life') return;
  if (a.time > a.duration - T.ages[a.i].dying - T.ages[a.i].quiet - LAST_SPAWN) return;
  if ((spawnT -= ddt) > 0) return;
  const n = census(); let best = null, br = 0;
  for (let i = 0; i < order.length; i++) { const d = order[i]; if (d.__want > d.__n && !d.__dead) { const r = (d.__want - d.__n) / d.__want + rnd() * 0.2; if (r > br) { br = r; best = d; } } }
  if (best && n < capNow()) spawn(best, 'young');
  spawnT = a.phase === 'bloom' ? rr(0.9, 2.0) : rr(4, 9);
}
function seedAdults() { for (let i = 0; i < order.length; i++) { const d = order[i]; for (let k = 0; k < d.__want; k++) spawn(d, 'adult'); } }
function clearLiving() { for (let i = list.length - 1; i >= 0; i--) if (!isGhost(list[i])) free(list[i], i); }
function onAge(e) {
  if (!ready) return;
  if (e && e.jump) clearLiving();
  else for (let i = 0; i < list.length; i++) { const m = list[i]; if (m.st === LIVE && !inAge(m.def, T.age.id) && m.dieIn < 0) m.dieIn = rr(0, 2); }   // a straggler of the old fauna
  plan(); trimPools(); spawnT = 1.5;
  if (e && e.jump && T.age.time >= T.age.duration * 0.08) seedAdults();
}
/* an ending. The share `severity` of the doomed die within about four deep seconds, the rest before the dying phase is out
   (so all lie on the bed by the end of the quiet). Species that also live in the next age lose only about that share. */
function onDying(e) {
  const sev = clamp(e && e.severity !== undefined ? e.severity : 0.6), next = T.age.next, doomed = [];
  for (let i = 0; i < list.length; i++) { const m = list[i]; if (m.st !== LIVE || m.dieIn >= 0) continue; if (!inAge(m.def, next) || rnd() < sev * 0.8) doomed.push(m); }
  for (let i = doomed.length - 1; i > 0; i--) { const k = Math.floor(rnd() * (i + 1)), t = doomed[i]; doomed[i] = doomed[k]; doomed[k] = t; }
  const first = Math.max(1, Math.round(doomed.length * sev));
  for (let i = 0; i < doomed.length; i++) { const m = doomed[i]; m.dieIn = i < first ? rr(0.2, 4.2) : rr(4.5, 8); m.rush = true; }
}
function onQuiet() { const next = T.age.next; for (let i = 0; i < list.length; i++) { const m = list[i]; if (m.st === LIVE && m.dieIn < 0 && !inAge(m.def, next)) { m.dieIn = rr(0, 1.5); m.rush = true; } } }

/* ================= death, rest, burial ================= */
function tweenTo(m, st, dur, arc) { m.st = st; m.tt = 0; m.td = dur; m.arc = arc || 0; m.p0.copy(m.pos); m.q0.copy(m.q); m.r0 = m.s.rest; m.L0 = m.L; }
function tween(m, u, qa, qb) {
  const e = sm5(u);
  m.pos.x = lerp(m.p0.x, m.p1.x, e) + m.swA * Math.sin(u * PI * 3) * (1 - u);
  m.pos.y = lerp(m.p0.y, m.p1.y, e) + m.arc * Math.sin(PI * u);
  m.pos.z = lerp(m.p0.z, m.p1.z, e);
  m.q.copy(m.q0).slerp(m.q1, ss(qa, qb, u));
}
function facing(m) { return m.def.back ? m.head + PI : m.head; }
function beginSink(m) {
  const d = m.def, B = T.bounds, bed = HAB[d.habit].bed;
  m.L = m.L * m.sc; m.sc = 1;                                   // from here on its size is fixed
  if (d.habit !== 'sessile') m.flip = Math.cos(facing(m)) < 0;
  m.tilt = rr(-1, 1) * (d.restView === 'dorsal' ? 0.22 : 0.1);
  const L = m.L, zr = restZ(d, L), xm = Math.max(0.2, B.xMax(zr) - 0.5 * L - 0.15);
  let bx = clamp(m.pos.x, -xm, xm), best = -1;
  for (let n = 0; n < 6; n++) {                                 // lie near where it fell, beside the others rather than on them
    const cx = clamp(m.pos.x + (n ? rr(-1, 1) * (0.5 + 0.5 * n) : rr(-0.3, 0.3)), -xm, xm); let near = 9;
    for (let i = 0; i < list.length; i++) { const o = list[i]; if (o !== m && (o.st === SINK || o.st === REST)) near = Math.min(near, Math.abs((o.st === SINK ? o.p1.x : o.pos.x) - cx) / (0.5 * (L + o.L))); }
    const sc = Math.min(near, 1.2) - 0.12 * Math.abs(cx - m.pos.x);
    if (sc > best) { best = sc; bx = cx; }
  }
  m.zr = zr;
  if (d.restView === 'dorsal') { m.head = (m.flip ? PI : 0) + (d.back ? PI : 0); m.pitch = m.bank = 0; qLive(m, m.q1); m.p1.set(bx, bellyY(m), zr); }   // belly down first; it tips up afterwards
  else { qRest(m, m.q1); m.p1.set(bx, restY(m), zr); }
  const dist = Math.hypot(bx - m.pos.x, zr - m.pos.z), fall = Math.abs(m.pos.y - m.p1.y);
  tweenTo(m, SINK, clamp(2.4 + 0.75 * fall + 0.45 * dist, 3.5, 9) * (m.rush ? 0.8 : 1), bed ? 0.12 * L + 0.02 * dist : 0);
  m.swA = bed ? 0 : 0.1 * L * (rnd() < 0.5 ? -1 : 1);
}
function bury(m) {
  const d = m.def, pr = T.project(m.pos, G.pr), size = m.L * pr.s, sc = d.scatter, n = sc ? sc.n : 1;
  for (let i = 0; i < n; i++) {   // one imprint, or several pieces scattered about the rest position
    const rec = { species: d.id, x: pr.x, size, flip: m.flip, tilt: m.tilt, seed: m.seed, index: i, n, y: pr.y, h: size * d.fossilAspect, z: m.pos.z };
    if (i) { rec.x = clamp(pr.x + rr(-1, 1) * sc.spread * size, 6, T.W - 6); rec.tilt = m.tilt + rr(-0.7, 0.7); rec.flip = rnd() < 0.5; }
    if (T.strata && T.strata.bury) { try { T.strata.bury(rec); } catch (err) { if (!bury.logged) { bury.logged = true; console.error('[life] Tank.strata.bury failed:', err); } } }
    T.emit('bury', rec);
  }
  m.st = BURY; m.tt = 0; m.y0 = m.pos.y; m.drop = m.pos.y + 0.5 * d.fossilAspect * m.L + 0.08;   // it goes down through the seabed line as the imprint comes up in the stone
}

/* ================= ghosts ================= */
function findGhost(id) { for (let i = 0; i < list.length; i++) if (list[i].ghost && list[i].gid === id) return list[i]; return null; }
function whereIs(m) {
  let w = null;
  if (m.gid >= 0 && T.strata && T.strata.where) { try { w = T.strata.where(m.gid); } catch (err) { w = null; } }
  if (w && isFinite(w.x) && isFinite(w.y)) { m.hx = w.x; m.hy = Math.max(w.y, T.seabedPx + 2); }
  return m;   // falls back to where it started
}
function homePoint(m, yPx, out) { T.unproject(m.hx, yPx, m.zr, out); return out; }
function beginRise(m) { homePoint(m, T.seabedPx, G.v1); m.p1.set(G.v1.x, restY(m), m.zr); qRest(m, m.q1); tweenTo(m, RISE, clamp(0.7 + 0.5 * Math.abs(m.p1.y - m.pos.y), 0.9, 2.8), 0); m.swA = 0; }
function beginLift(m) {
  const d = m.def, B = T.bounds, bed = HAB[d.habit].bed; m.L1 = m.L;
  const L = m.L1;
  m.head = m.flip ? PI : 0; if (d.back) m.head += PI; m.pitch = m.bank = m.turn = m.speed = 0; m.lean = 0;
  if (d.habit === 'sessile') { m.bx = m.pos.x - (m.flip ? -0.5 : 0.5) * L; m.bz = m.zr - 0.25; m.p1.set(m.bx, 0.5 * L, m.bz); }   // it stands up on its own holdfast
  else if (bed) { m.p1.set(m.pos.x + (m.flip ? -0.5 : 0.5) * L, d.stand * L, clamp(m.zr - 0.5 - 0.3 * L, zMin(m), B.zNear)); }
  else {
    const hb = 0.5 * d.fossilAspect * L, z = clamp(m.zr - rr(1, 3), zMin(m), B.zNear - 0.5 * d.thick * L - 0.2), lo = Math.max(d.zone[0], hb + 0.15), hi = Math.max(lo + 0.2, Math.min(d.zone[1], B.topAt(z) - hb));
    const xm = Math.max(0.3, B.xMax(z) - 0.5 * L - 0.2);
    m.p1.set(clamp(m.pos.x + (m.flip ? -1 : 1) * rr(0.6, 1.6), -xm, xm), lerp(lo, hi, rr(0.15, 0.7)), z);
  }
  m.lane = d.habit === 'sessile' ? m.p1.z : rr(zMin(m), B.zNear - 0.5);   // ghosts spread through the nearer water, never out of sight
  const keep = m.pos; G.v2.copy(keep); m.pos.copy(m.p1); const q = m.q; G.q1.copy(q); qLive(m, m.q1); m.pos.copy(G.v2); q.copy(G.q1);
  tweenTo(m, LIFT, LIFT_T, bed ? 0.25 * L : 0); m.swA = 0; m.tx = m.p1.x + (m.flip ? -2 : 2); m.ty = m.p1.y; m.tz = m.p1.z; m.wt = 3;
}
function beginHome(m) {
  whereIs(m); homePoint(m, T.seabedPx, G.v1);
  m.L1 = m.hs / T.pxPerUnit(m.zr) * zk();
  const L = m.L1, keepL = m.L; m.L = L; m.p1.set(G.v1.x, restY(m), m.zr); m.L = keepL; qRest(m, m.q1);
  const dist = m.pos.distanceTo(m.p1);
  tweenTo(m, HOME, clamp(1.8 + dist / (2.2 * Math.max(0.25, m.def.speed)), 2.8, 6.5), HAB[m.def.habit].bed ? 0.2 * m.L : 0); m.swA = 0;
}
function beginEnter(m) { whereIs(m); tweenTo(m, ENTER, 1, 0); homePoint(m, m.hy, G.v1); m.td = clamp(0.8 + 0.45 * Math.abs(G.v1.y - m.pos.y), 1, 2.8); qRest(m, m.q1); }
const zk = () => T.pxPerUnit(0) / T.view.ppu0;   // 1, unless a debug zoom is on
function wakeOne(f, n) {
  const d = SP[f.species];
  if (f.index > 0) { pendingHome.push(f.id); return; }   // a scattered piece: the whole animal rises from its first imprint
  let m = findGhost(f.id);
  if (m) { if (m.st === ENTER) beginRise(m); else if (m.st === HOME) beginLift(m); m.keep = true; return; }
  let ghosts = 0; for (let i = 0; i < list.length; i++) if (list[i].ghost) ghosts++;
  if (!d || d.__dead || ghosts >= GHOST_MAX) { pendingHome.push(f.id); return; }
  try { m = take(d); } catch (err) { fail(d, 'build', err); pendingHome.push(f.id); return; }
  m.ghost = true; m.keep = true; m.gid = f.id; m.seed = m.s.seed = f.seed || m.seed; m.flip = !!f.flip; m.tilt = +f.tilt || 0; m.fade = 1;
  m.hx = f.x; m.hy = f.y; m.hs = f.size || 60;
  const L0 = lenOf(d) * m.vary; m.zr = restZ(d, L0);
  m.L = m.L0 = clamp(m.hs / T.pxPerUnit(m.zr) * zk(), 0.3 * L0, 1.3 * L0); m.sc = 1; m.scale = m.s.scale = clamp(m.L / L0, 0.3, 1);
  homePoint(m, m.hy, G.v1); m.pos.set(G.v1.x, G.v1.y, m.zr); qRest(m, m.q);
  m.s.rest = 1; m.s.ghost = 0; m.s.grow = 1; m.s.vital = 1; m.s.sink = 0; m.wait = n * RISE_GAP;
  beginRise(m);
}
const pendingHome = [];
function onWake(e) {
  if (!ready || !e || !e.fossils) return;
  for (let i = 0; i < list.length; i++) list[i].keep = false;
  for (let i = 0; i < e.fossils.length; i++) wakeOne(e.fossils[i], i);
  for (let i = 0; i < list.length; i++) { const m = list[i]; if (m.ghost && !m.keep) sendHome(m); }   // a new band remembers: the others go back
}
function sendHome(m) { if (m.st === RISE) beginEnter(m); else if (m.st === LIFT || m.st === OUT) beginHome(m); }
function onRelease() { for (let i = 0; i < list.length; i++) if (list[i].ghost) sendHome(list[i]); }

/* ================= one body, one sub-step ================= */
function stepBody(m, dt, ddt) {
  const d = m.def, s = m.s, B = T.bounds; let k = 1, u = 0, mix = 0, dist = 0;
  m.time += dt; s.t = m.time; s.cover = 0; s.climb = 0;
  switch (m.st) {
    case LIVE: {
      m.age += ddt; if (m.fade < 1) m.fade = Math.min(1, m.fade + dt / FADE_IN);
      s.grow = m.growT > 0 ? ss(0, 1, m.age / m.growT) : 1; m.sc = lerp(d.habit === 'sessile' ? 0.1 : SMALL, 1, s.grow);
      if (m.dieIn >= 0) { if ((m.dieIn -= ddt) < 0) m.st = FAIL; }
      else if (m.age > m.span) m.st = FAIL;
      else if (HAB[d.habit].bed && d.habit !== 'sessile' && m.age > m.span - 12) m.lane = B.zNear - 0.5;   // an old crawler drifts toward the glass
      locomote(m, dt, 1); dist = m.speed * dt; k = m.fade; break;
    }
    case FAIL: {
      s.vital = Math.max(0, s.vital - ddt / VITAL_T);
      locomote(m, dt, s.vital * s.vital); dist = m.speed * dt; k = lerp(K_DEAD, 1, s.vital) * m.fade;
      if (s.vital <= 0) beginSink(m); break;
    }
    case SINK: {
      const dor = d.restView === 'dorsal';
      m.tt += ddt; u = clamp(m.tt / m.td); tween(m, u, 0.2, 0.95); s.sink = u; s.rest = ss(0.25, 1, u) * (dor ? 0.5 : 1); m.speed = 0; m.turn = 0; k = K_DEAD * m.fade;
      if (u >= 1) {
        s.sink = 1;
        if (dor) { m.swA = 0; m.p1.y = restY(m); qRest(m, m.q1); tweenTo(m, TIP, TIP_T, 0); }
        else { m.st = REST; m.tt = 0; m.td = rr(COVER_MIN, COVER_MAX); s.rest = 1; }
      } break;
    }
    case TIP: {   // belly down on the bed, it tips to present its back, as the stone will keep it
      m.tt += ddt; u = clamp(m.tt / m.td); tween(m, u, 0, 1); s.rest = 0.5 + 0.5 * ss(0, 1, u); k = K_DEAD * m.fade;
      if (u >= 1) { m.st = REST; m.tt = 0; m.td = rr(COVER_MIN, COVER_MAX); s.rest = 1; } break;
    }
    case REST: {
      const ph = T.age.phase; m.tt += ddt * (ph === 'dying' || ph === 'quiet' ? COVER_RUSH : 1); u = clamp(m.tt / m.td);
      s.cover = u; mix = 0.45 * u; k = lerp(K_DEAD, K_SILT, u) * m.fade;
      if (u >= 1) bury(m); break;
    }
    case BURY: {
      m.tt += ddt; u = clamp(m.tt / BURY_FADE); m.pos.y = m.y0 - m.drop * ss(0, 1, u); s.cover = 1; mix = 0.45; k = K_SILT * m.fade * (1 - ss(0.1, 1, u));
      if (u >= 1) return false; break;
    }
    case RISE: {
      if (m.wait > 0) { m.wait -= dt; k = 0; break; }
      m.tt += dt; u = clamp(m.tt / m.td); tween(m, u, 0, 1); s.rest = 1; s.ghost += (1 - s.ghost) * clamp(dt * 2.2);
      if (u >= 1) beginLift(m); break;
    }
    case LIFT: {
      m.tt += dt; u = clamp(m.tt / m.td); tween(m, u, 0.05, 0.8); s.rest = m.r0 * (1 - ss(0.05, 0.8, u)); s.ghost += (1 - s.ghost) * clamp(dt * 2.2);
      m.L = lerp(m.L0, m.L1, ss(0, 1, u)); m.speed = d.speed * 0.6 * Math.sin(PI * u); dist = m.speed * dt;
      if (u >= 1) { m.st = OUT; s.rest = 0; m.speed = d.speed * 0.3; if (d.habit === 'sessile') { m.bx = m.pos.x; m.bz = m.pos.z; } } break;
    }
    case OUT: { s.ghost += (1 - s.ghost) * clamp(dt * 2.2); locomote(m, dt, 1); dist = m.speed * dt; break; }
    case HOME: {
      whereIs(m); homePoint(m, T.seabedPx, G.v1); m.p1.x = G.v1.x;
      m.tt += dt; u = clamp(m.tt / m.td); tween(m, u, 0.3, 1); s.rest = lerp(m.r0, 1, ss(0.3, 1, u)); m.L = lerp(m.L0, m.L1, ss(0.2, 1, u));
      m.speed = d.speed * Math.sin(PI * u); dist = m.speed * dt; m.turn = 0;
      if (u >= 1) beginEnter(m); break;
    }
    case ENTER: {
      whereIs(m); homePoint(m, m.hy, G.v1); m.p1.set(G.v1.x, G.v1.y, m.zr);
      m.tt += dt; u = clamp(m.tt / m.td); tween(m, u, 0, 0.4); s.rest = 1; m.speed = 0; s.ghost = Math.min(s.ghost, 1 - ss(0.7, 1, u));
      if (u >= 1) { T.emit('home', { id: m.gid }); return false; } break;
    }
    case PIN: { pinned(m, dt); dist = m.speed * dt; k = 1; break; }
  }
  const Ls = m.L * m.sc;
  s.speed = m.speed; s.turn = m.turn; s.u = d.speed > 0 ? m.speed / d.speed : 0;
  s.phase += TAU * (dist / (d.stride * Math.max(0.05, Ls)) + d.idle * dt * (1 - Math.min(1, s.u))) * Math.sqrt(s.vital);
  if (T.drawing) {
    const o = m.body.object;
    o.position.copy(m.pos); o.quaternion.copy(m.q); o.scale.setScalar(Ls);
    if (m.ghost) { s.color.copy(cAmber); k = s.ghost * 1.15 * (1 - 0.2 * ss(1, -B.zBack + 1, -m.pos.z)); }
    else if (m.st === PIN && m.pin.mode === 'ghost') s.color.copy(cAmber);
    else { s.color.copy(cBone); if (mix > 0) s.color.lerp(cSilt, mix); if (m.st !== PIN) k *= 1 - DIM_FAR * ss(1.2, -B.zBack + 1.5, -m.pos.z); }
    /* additive light crowds when a body is small or seen end-on: hold it back, so nothing burns to a white speck */
    { const q = m.q, xz = 2 * (q.x * q.z - q.w * q.y), fs = Math.sqrt(Math.max(0, 1 - xz * xz)); k *= (0.4 + 0.6 * fs) * (0.5 + 0.5 * m.sc); s.px = Ls * T.pxPerUnit(m.pos.z) * fs; }
    s.k = k;
    o.visible = k > 0.002;
    if (o.visible) { if (d.tint) d.tint(m.body, s.color, k); else tintDefault(m.body, s.color, k); }
  }
  d.animate(m.body, s, dt, T);
  return true;
}
function pinned(m, dt) {
  const d = m.def, s = m.s, P = m.pin;
  s.vital = P.mode === 'rest' ? 0 : 1; s.rest = P.mode === 'rest' ? 1 : 0; s.ghost = P.mode === 'ghost' ? 1 : 0; s.grow = 1; s.sink = 0; m.sc = 1;
  m.turn = P.turn || 0; m.speed = P.mode === 'rest' ? 0 : (P.speed === undefined ? d.speed : P.speed);
  if (P.mode === 'rest') { m.flip = !!P.flip; m.tilt = P.tilt || 0; qRest(m, m.q); m.pos.set(P.x, restY(m), P.z); }
  else { m.head = P.head || 0; m.pitch = P.pitch || 0; m.bank = 0; m.a1 += dt * 0.42; m.lean = d.habit === 'sessile' ? 0.08 * Math.sin(m.a1) : 0; qLive(m, m.q); m.pos.set(P.x, P.y, P.z); }
  m.ghost = false;
}

/* ================= the fossil drawing service ================= */
/* draw a species' imprint centred on the origin of g, its length `size` css px along x. Stroke colour is the caller's. */
function fossil(g, id, size, lw, index) {
  const d = SP[id]; if (!d) return false;
  g.save(); g.scale(size, size); g.lineWidth = (lw || Math.max(1, size / 110)) / size; g.lineCap = 'round'; g.lineJoin = 'round';
  try { d.fossil(g, T, index || 0); } catch (err) { fail(d, 'fossil', err); }
  g.restore(); return true;
}
function fossilSheet(show) {
  const old = document.getElementById('fsheet'); if (old) old.remove();
  if (show === false) return null;
  const n = order.length, cols = Math.min(4, Math.max(1, n)), rows = Math.ceil(n / cols), cw = 200, ch = 150, dpr = 2;
  const c = document.createElement('canvas'); c.width = cols * cw * dpr; c.height = rows * ch * dpr;
  const g = c.getContext('2d'); g.scale(dpr, dpr); g.fillStyle = '#2b2a26'; g.fillRect(0, 0, cols * cw, rows * ch);
  for (let i = 0; i < n; i++) {
    const d = order[i], x = (i % cols) * cw, y = Math.floor(i / cols) * ch;
    g.fillStyle = i % 2 ? '#33312b' : '#2b2a26'; g.fillRect(x, y, cw, ch);
    g.strokeStyle = '#e3c79a'; g.save(); g.translate(x + 96, y + 62); fossil(g, d.id, 160); g.restore();
    g.save(); g.translate(x + 170, y + 126); fossil(g, d.id, 44, 1); g.restore();                 // and at the size of an old, compacted imprint
    if (d.scatter) for (let k = 1; k < Math.min(d.scatter.n, 3); k++) { g.save(); g.translate(x + 30 + 50 * (k - 1), y + 124); fossil(g, d.id, 44, 1, k); g.restore(); }   // scattered pieces
    g.fillStyle = '#b9b2a2'; g.font = '11px system-ui, sans-serif'; g.fillText(d.id + '  ' + d.restView + '  aspect ' + d.fossilAspect + (d.scatter ? '  scatter ' + d.scatter.n : ''), x + 8, y + ch - 8);
  }
  if (show) { c.id = 'fsheet'; c.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:' + cols * cw + 'px;max-width:96vw;z-index:9;border:1px solid #555'; document.body.appendChild(c); }
  return c.toDataURL('image/png');
}

/* ================= module ================= */
T.life = {
  list, motes, fossil, BURY_FADE,
  count() { let n = 0; for (let i = 0; i < list.length; i++) if (list[i].st <= FAIL) n++; return n; },
  ghosts() { let n = 0; for (let i = 0; i < list.length; i++) if (list[i].ghost) n++; return n; },
  stateOf(m) { return ST_NAME[m.st]; }
};
for (let i = 0; i < GHOST_MAX; i++) motes.push({ on: false, id: 0, x: 0, y: 0, size: 0, k: 0 });

T.register({
  name: 'life',
  init(T) {
    if (!T.THREE || !T.scene) { this.off = true; return; }   // no WebGL: the page still shows the water and the stone
    THREE = T.THREE; ready = true;
    G = { e: new THREE.Euler(), v1: new THREE.Vector3(), v2: new THREE.Vector3(), q1: new THREE.Quaternion(), pr: {} };
    cBone = new THREE.Color(T.palette.bone); cAmber = new THREE.Color(T.palette.amber); cSilt = new THREE.Color(T.palette.silt).multiplyScalar(0.9);
    T.on('age', onAge); T.on('dying', onDying); T.on('quiet', onQuiet); T.on('wake', onWake); T.on('release', onRelease);
    const D = T.debug;
    D.spawn = (id, n, mode) => { const d = SP[id]; if (!d) return 0; let k = 0; for (let i = 0; i < (n || 1); i++) if (spawn(d, mode || 'grown')) k++; return k; };
    D.kill = id => { let n = 0; for (let i = 0; i < list.length; i++) { const m = list[i]; if (m.st === LIVE && (id === 'all' || id === undefined || m.def.id === id)) { m.dieIn = rr(0, 1.5); n++; } } return n; };
    D.clear = () => { for (let i = list.length - 1; i >= 0; i--) free(list[i], i); for (let i = 0; i < order.length; i++) order[i].__want = 0; return 0; };
    D.ghostAll = sec => {   // invented fossils, one per species, spread across the section; home again after `sec`
      const fs = [], n = order.length;
      for (let i = 0; i < n; i++) { const d = order[i], zr = restZ(d, lenOf(d)); fs.push({ id: -(i + 1), species: d.id, x: T.W * (0.1 + 0.8 * (i + 0.5) / n), y: T.seabedPx + T.sectionH * (0.08 + 0.3 * ((i * 0.618) % 1)), size: lenOf(d) * T.pxPerUnit(zr), flip: i % 2 === 1, tilt: (i % 3 - 1) * 0.08, seed: i + 1 }); }
      T.emit('wake', { fossils: fs, band: null }); dbgRelease = sec === undefined ? 8 : sec; return n;
    };
    D.pose = (id, mode, o) => {
      const d = SP[id]; if (!d) return null; o = o || {};
      for (let i = list.length - 1; i >= 0; i--) if (list[i].st === PIN && list[i].def === d && !o.keep) free(list[i], i);
      let m; try { m = take(d); } catch (err) { fail(d, 'build', err); return null; }
      const L = m.L = lenOf(d) * (o.scale || 1), B = T.bounds, bed = HAB[d.habit].bed; mode = mode || 'rest';
      const z = o.z !== undefined ? o.z : mode === 'rest' ? restZ(d, L) : B.zNear - 0.2 - 0.5 * L * (bed ? 0.6 : d.thick);
      m.pin = { mode, x: o.x || 0, z, y: o.y !== undefined ? o.y : d.habit === 'sessile' ? 0.5 * L : bed ? d.stand * L : lerp(d.zone[0], Math.min(d.zone[1], B.top), 0.4), head: o.head, pitch: o.pitch, turn: o.turn, speed: o.speed, flip: o.flip, tilt: o.tilt };
      m.s.scale = o.scale || 1; m.st = PIN; m.fade = 1; pinned(m, 0);
      const pr = T.project(m.pos, {}); return { x: Math.round(pr.x), y: Math.round(pr.y), size: Math.round(L * pr.s), h: Math.round(L * pr.s * d.fossilAspect) };
    };
    D.fossilSheet = fossilSheet;
    D.bodies = () => list.map(m => ({ id: m.def.id, st: ST_NAME[m.st], x: +m.pos.x.toFixed(2), y: +m.pos.y.toFixed(2), z: +m.pos.z.toFixed(2), grow: +m.s.grow.toFixed(2), age: Math.round(m.age), span: Math.round(m.span) }));
  },
  update(dt, T) {
    if (this.off) return;
    births(T.ddt);
    for (let i = list.length - 1; i >= 0; i--) {
      const m = list[i]; let on = true;
      if (m.def.__dead) on = false;
      else { try { on = stepBody(m, dt, T.ddt); } catch (err) { fail(m.def, 'animate', err); on = false; } }
      if (!on) { if (m.ghost && m.def.__dead) pendingHome.push(m.gid); free(m, i); }
    }
    while (pendingHome.length) T.emit('home', { id: pendingHome.pop() });   // a fossil whose ghost could not be made is never left hollow
    if (dbgRelease >= 0 && (dbgRelease -= dt) < 0) onRelease();
    if (!T.drawing) return;
    let n = 0;
    for (let i = 0; i < list.length && n < GHOST_MAX; i++) {   // ghosts inside the stone right now, for strata to light their passage
      const m = list[i]; if ((m.st !== RISE && m.st !== ENTER) || m.pos.y >= 0 || m.wait > 0) continue;
      const pr = T.project(m.pos, G.pr), o = motes[n++]; o.on = true; o.id = m.gid; o.x = pr.x; o.y = pr.y; o.size = m.L * pr.s; o.k = m.s.ghost;
    }
    for (; n < GHOST_MAX; n++) motes[n].on = false;
  },
  stats() {
    let live = 0, dead = 0, gh = 0; const by = {};
    for (let i = 0; i < list.length; i++) { const m = list[i]; if (m.ghost) gh++; else if (m.st <= FAIL) { live++; by[m.def.id] = (by[m.def.id] || 0) + 1; } else if (m.st !== PIN) dead++; }
    return `${live} living (${Object.keys(by).map(k => by[k] + ' ' + k).join(', ') || 'none'}), ${dead} at rest, ${gh} ghosts`;
  }
});

/* =====================================================================================================
   The reference species: TRILOBITE (after Olenoides, a Cambrian form). Read this as the worked example.
   Unit frame: head at x +0.5, tail at -0.5, y up (dorsal), z to the animal's right. The dorsal shield is a
   low glass vault in three lobes; everything else is fine line. One template (below) feeds the 3D body
   AND the fossil drawing, so the rest pose and the imprint are the same lines by construction.
   ===================================================================================================== */
const TRI = (function () {
  /* proportions after the animal: head shield, thorax and tail shield each about a third; seven thoracic segments */
  const NT = 7, XC = 0.18, XP = -0.17, SEG = (XC - XP) / NT, CL = 0.5 - XC, WC = 0.29, XG = 0.40, GR = 0.06, EX = XC + 0.135, PYL = 0.27, WP = 0.236, AXE = XP - 0.225, STAND = 0.058, NP = NT + 2;
  const NLEG = 15, DELTA = 0.62, STANCE = 0.62, STEP = 0.06;
  let tpl = null;
  /* ---- the shield: outline, lobes and height ---- */
  const cephFront = v => XC + CL * Math.pow(1 - Math.pow(Math.abs(v), 2.2), 0.55);
  function halfW(x) {
    if (x >= XC) { const q = clamp((x - XC) / CL); return WC * Math.pow(Math.max(0, 1 - Math.pow(q, 1 / 0.55)), 1 / 2.2); }
    if (x >= XP) return lerp(0.246, 0.275, (x - XP) / (XC - XP));
    const q = clamp((XP - x) / PYL); return WP * Math.sqrt(1 - q * q);
  }
  const cap = x => Math.sqrt(Math.max(0, 1 - Math.pow((x - XG) / GR, 2)));
  function axW(x) {   // half-width of the raised middle lobe: the glabella, the axial rings, the tapering axis of the tail
    if (x >= XC) return x < XG ? lerp(0.085, 0.095, (x - XC) / (XG - XC)) : 0.095 * cap(x);
    if (x >= XP) return lerp(0.072, 0.085, (x - XP) / (XC - XP));
    return x > AXE ? lerp(0.072, 0.022, (XP - x) / (XP - AXE)) : 0;
  }
  function hPl(x) { if (x >= XC) { const q = (x - XC) / CL; return 0.078 * (1 - q * q * q); } if (x >= XP) return 0.072; const q = clamp((XP - x) / PYL); return 0.068 * (1 - q * q); }
  function hAx(x) { if (x >= XC) return x < XG ? 0.062 : 0.062 * cap(x); if (x >= XP) return 0.05; return x > AXE ? lerp(0.045, 0.012, (XP - x) / (XP - AXE)) : 0; }
  function Y(x, z) {
    const W = halfW(x), v = Math.abs(z); if (W < 1e-4 || v >= W) return 0;
    const a = Math.min(axW(x), W * 0.9), hp = hPl(x);
    if (v < a) return hp * 0.86 + hAx(x) * Math.pow(Math.cos(v / a * PI / 2), 0.8);
    const t = (v - a) / (W - a); return hp * (1 - Math.pow(t, 2.4)) * (1 - 0.14 * Math.exp(-Math.pow(t / 0.13, 2)));
  }
  const pivotX = part => part === 0 ? XC : XC - (part - 1) * SEG;      // each part hinges on the midline at its front edge (the head at its back edge)
  const sweep = (x0, z, W, a) => { const v = Math.abs(z); return v < a ? x0 + 0.007 * (1 - (v / a) * (v / a)) : x0 - 0.03 * Math.pow((v - a) / (W - a), 3); };

  function template() {
    if (tpl) return tpl;
    const L = [], F = [];   // 3D line vertices [x, y, z, part, lum]; fossil polylines { p: [x, z, ...], a }
    /* a polyline in the dorsal plane (x, z); `fos` false keeps it out of the imprint */
    function pl(part, lum, pts, fos) {
      for (let i = 0; i + 3 < pts.length; i += 2) L.push(pts[i], Y(pts[i], pts[i + 1]) + 0.003, pts[i + 1], part, lum, pts[i + 2], Y(pts[i + 2], pts[i + 3]) + 0.003, pts[i + 3], part, lum);
      if (fos !== false) F.push({ p: pts, a: lum });
    }
    const both = (part, lum, f, fos) => { pl(part, lum, f(1), fos); pl(part, lum, f(-1), fos); };
    /* cephalon: semicircular shield, cheek spines back to the third segment, a long parallel-sided glabella, small crescent eyes */
    { const a = []; for (let i = 0; i <= 28; i++) { const v = -1 + i / 14; a.push(cephFront(v), WC * v); } pl(0, 1, a); }
    { const a = []; for (let i = 0; i <= 12; i++) { const v = -1 + i / 6; a.push(XC - 0.012 * Math.pow(Math.abs(v), 3), WC * v); } pl(0, 0.75, a); }
    both(0, 0.85, s => [XC, s * WC, XC - 0.07, s * 0.305, XC - 0.125, s * 0.311, XC - 3 * SEG - 0.012, s * 0.303, XC - 0.125, s * 0.297, XC - 0.07, s * 0.287, XC - 0.012, s * 0.262]);
    { const a = []; for (let i = 0; i <= 24; i++) { const v = (-1 + i / 12) * 0.95; a.push(XC + (CL - 0.038) * Math.pow(1 - Math.pow(Math.abs(v), 2.2), 0.55), 0.262 * v); } pl(0, 0.34, a); }   // border furrow
    { const a = [XC, -0.085, XG, -0.095]; for (let i = 1; i < 12; i++) { const t = -PI / 2 + i / 12 * PI; a.push(XG + GR * Math.cos(t), 0.095 * Math.sin(t)); } a.push(XG, 0.095, XC, 0.085); pl(0, 0.9, a); }   // glabella
    for (let k = 0; k < 3; k++) both(0, 0.42, s => [XC + 0.082 + 0.05 * k, s * 0.091, XC + 0.07 + 0.05 * k, s * (0.036 + 0.008 * k)]);
    pl(0, 0.5, [XC + 0.027, -0.086, XC + 0.033, 0, XC + 0.027, 0.086]);
    both(0, 1, s => { const a = []; for (let i = 0; i <= 10; i++) { const t = -1.15 + i / 10 * 2.3; a.push(EX + 0.052 * Math.sin(t), s * (0.15 + 0.034 * Math.cos(t))); } return a; });            // the crescent eye
    both(0, 0.55, s => { const a = []; for (let i = 0; i <= 8; i++) { const t = -1.15 + i / 8 * 2.3; a.push(EX + 0.052 * Math.sin(t), s * (0.154 + 0.013 * Math.cos(t))); } return a; });
    both(0, 0.36, s => [EX + 0.048, s * 0.164, XG - 0.006, s * 0.128, XG + 0.016, s * 0.094]);
    /* thorax: seven articulated segments, each a transverse edge, the two axial furrows, a pleural furrow and a needle tip */
    for (let i = 0; i < NT; i++) {
      const part = i + 1, xf = XC - i * SEG, xb = xf - SEG, Wf = halfW(xf - 1e-4), Wb = halfW(Math.max(xb, XP + 1e-4)), af = axW(xf - 1e-4), ab = axW(Math.max(xb, XP + 1e-4));
      { const a = []; for (let k = 0; k <= 24; k++) { const v = -1 + k / 12; a.push(sweep(xb, Wb * v, Wb, ab), Wb * v); } pl(part, 0.72, a); }
      both(part, 0.95, s => [xf, s * af, xb, s * ab]);
      both(part, 0.3, s => [xf - 0.2 * SEG, s * (af + 0.012), xf - 0.78 * SEG - 0.008, s * (af + 0.74 * (Wf - af))]);
      both(part, 0.8, s => [xf - 0.03, s * Wf, xb - 0.052, s * (Wb + 0.016), xb - 0.03, s * Wb]);
    }
    /* pygidium: a semicircular tail shield as long as the head, six axial rings, five pairs of backward spines */
    const P8 = NT + 1;
    { const a = []; for (let i = 0; i <= 24; i++) { const v = -1 + i / 12; a.push(XP - PYL * Math.sqrt(1 - v * v), WP * v); } pl(P8, 1, a); }
    pl(P8, 0.9, [XP, -0.072, AXE, -0.022, AXE - 0.014, 0, AXE, 0.022, XP, 0.072]);
    for (let k = 0; k < 6; k++) { const x = XP - (k + 1) * (XP - AXE) / 6.6, a = axW(x); pl(P8, 0.6, [x, -a, x + 0.005, 0, x, a]); }
    [0.95, 0.85, 0.7, 0.5, 0.27].forEach((v, k) => both(P8, 0.6, s => { const x0 = XP - 0.012 - 0.04 * k, a0 = axW(x0), x1 = XP - PYL * Math.sqrt(1 - v * v), z1 = WP * v, dx = x1 - x0, dz = z1 - a0, l = Math.hypot(dx, dz); return [x0, s * a0, x1, s * z1, x1 + dx / l * 0.03 - 0.022, s * (z1 + dz / l * 0.03 - 0.004)]; }));
    /* the glass vault: a grid per part, (rows along x) x (NVC columns across) */
    const NVC = 23, SV = [], SI = [];
    function grid(part, rows) {   // rows: [{ x, W, a, lift }]; columns sweep back toward the tips on the thorax
      const base = SV.length / 4;
      for (let r = 0; r < rows.length; r++) for (let c = 0; c < NVC; c++) {
        const R = rows[r], v = -1 + 2 * c / (NVC - 1), z = R.W * v, x = R.sw ? sweep(R.x, z, R.W, R.a) : R.fx ? R.fx(v) : R.x;
        SV.push(x, Y(R.yx === undefined ? x : R.yx, z * 0.999) * (R.k || 1) + (R.lift || 0), z, part);
      }
      for (let r = 0; r < rows.length - 1; r++) for (let c = 0; c < NVC - 1; c++) { const a = base + r * NVC + c, b = a + 1, d = a + NVC, e = d + 1; SI.push(a, d, b, b, d, e); }
    }
    { const rows = []; for (let r = 0; r <= 9; r++) { const u = r / 9, uu = 1 - Math.pow(1 - u, 1.6); rows.push({ W: WC, fx: v => XC + (cephFront(v) - XC) * uu }); } grid(0, rows); }
    for (let i = 0; i < NT; i++) { const xf = XC - i * SEG, xb = xf - SEG, xm = (xf + xb) / 2; grid(i + 1, [{ x: xf - 0.004, W: halfW(xf - 1e-4), a: axW(xf - 1e-4), sw: 1, k: 0.92 }, { x: xm, W: halfW(xm), a: axW(xm), sw: 1 }, { x: xb, W: halfW(Math.max(xb, XP + 1e-4)), a: axW(Math.max(xb, XP + 1e-4)), sw: 1, yx: Math.max(xb, XP + 1e-4), lift: 0.006 }]); }
    { const rows = []; for (let r = 0; r <= 7; r++) { const u = r / 7; rows.push({ W: WP, fx: v => XP - PYL * Math.sqrt(1 - v * v) * u }); } grid(P8, rows); }
    /* to part-local offsets */
    const nl = L.length / 5, LT = new Float32Array(nl * 3), LP = new Uint8Array(nl), LC = new Float32Array(nl * 3);
    for (let i = 0; i < nl; i++) { const p = L[i * 5 + 3]; LT[i * 3] = L[i * 5] - pivotX(p); LT[i * 3 + 1] = L[i * 5 + 1]; LT[i * 3 + 2] = L[i * 5 + 2]; LP[i] = p; LC[i * 3] = LC[i * 3 + 1] = LC[i * 3 + 2] = L[i * 5 + 4]; }
    const ns = SV.length / 4, ST = new Float32Array(ns * 3), SPt = new Uint8Array(ns), flat = new Float32Array(ns * 3);
    for (let i = 0; i < ns; i++) { const p = SV[i * 4 + 3]; flat[i * 3] = SV[i * 4]; flat[i * 3 + 1] = SV[i * 4 + 1]; flat[i * 3 + 2] = SV[i * 4 + 2]; ST[i * 3] = SV[i * 4] - pivotX(p); ST[i * 3 + 1] = SV[i * 4 + 1]; ST[i * 3 + 2] = SV[i * 4 + 2]; SPt[i] = p; }
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(flat, 3)); tg.setIndex(SI); tg.computeVertexNormals();
    const SN = new Float32Array(tg.attributes.normal.array); tg.dispose();
    /* legs: three pairs under the head, one under each thoracic segment, five small pairs under the tail */
    const legs = [];
    for (let j = 0; j < NLEG; j++) {
      let part, x;
      if (j < 3) { part = 0; x = XC + 0.165 - 0.052 * j; } else if (j < 3 + NT) { part = j - 2; x = XC - (j - 3 + 0.5) * SEG; } else { part = P8; x = XP - 0.03 - 0.036 * (j - 3 - NT); }
      const u = (j + 1) / (NLEG + 1), sz = 0.5 + 0.5 * Math.sin(PI * Math.pow(u, 0.85));
      legs.push({ part, dx: x - pivotX(part), sz, reach: Math.min(halfW(x) * 0.86, 0.1 + 0.14 * sz) });
    }
    tpl = { nl, LT, LP, LC, ns, ST, SPt, SN, SI: new Uint16Array(SI), F, legs };
    return tpl;
  }

  const NANT = 9, NCER = 6, NLS = 5, NDYN = (NLEG * 2 * NLS + 2 * (NANT - 1) + 2 * (NCER - 1)) * 2;   // dynamic line vertices: legs, antennae, cerci
  /* per-frame scratch (shared by all trilobites: animate is never re-entered) */
  const Px = new Float32Array(NP), Py = new Float32Array(NP), Pz = new Float32Array(NP), Cf = new Float32Array(NP), Sf = new Float32Array(NP), Cp = new Float32Array(NP), Sp = new Float32Array(NP), O = [0, 0, 0];
  let DP = null, DK = 0;
  function put() { DP[DK++] = O[0]; DP[DK++] = O[1]; DP[DK++] = O[2]; }
  function xf(i, dx, dy, dz) { const x1 = dx * Cp[i] - dy * Sp[i]; O[0] = Px[i] + x1 * Cf[i] - dz * Sf[i]; O[1] = Py[i] + dy * Cp[i] + dx * Sp[i]; O[2] = Pz[i] + x1 * Sf[i] + dz * Cf[i]; }

  return {
    id: 'trilobite', ages: ['cambrian', { id: 'permian', scale: 0.55, count: [2, 3] }], habit: 'crawler',
    len: 1.0, count: [3, 5], life: [45, 80], speed: 0.26, zone: [0, 0],
    fossilAspect: 0.64, restView: 'dorsal', thick: 0.2, stand: STAND, stride: 2 * STEP / STANCE, pause: [2, 7],

    build(T) {
      const t = template(), dyn = (n, k) => { const a = new THREE.BufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };
      /* the dorsal exoskeleton in fine line: light per vertex, tint from the material colour (the framework's default tint) */
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', dyn(t.nl, 3)); lg.setAttribute('color', new THREE.BufferAttribute(t.LC.slice(), 3));
      const lm = T.line(0xffffff, 0.7); lm.vertexColors = true;
      const lines = new THREE.LineSegments(lg, lm); lines.frustumCulled = false;
      /* the glass vault */
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', dyn(t.ns, 3)); sg.setAttribute('normal', dyn(t.ns, 3)); sg.setIndex(new THREE.BufferAttribute(t.SI.slice(), 1));
      const sm = T.glass(T.palette.bone, 0.5); sm.uniforms.uP.value = 2.3; sm.uniforms.uF.value = 0.02;
      const shell = new THREE.Mesh(sg, sm); shell.frustumCulled = false;
      /* legs, antennae and cerci: they fade as the animal comes to rest, so they have their own material */
      const dg = new THREE.BufferGeometry(); dg.setAttribute('position', dyn(NDYN, 3));
      const dc = new Float32Array(NDYN * 3); let k = 0;
      const lum = (a, b) => { dc[k] = dc[k + 1] = dc[k + 2] = a; dc[k + 3] = dc[k + 4] = dc[k + 5] = b; k += 6; };
      for (let j = 0; j < NLEG * 2; j++) for (let i = 0; i < NLS; i++) lum(0.9 - 0.75 * i / NLS, 0.9 - 0.75 * (i + 1) / NLS);     // a leg is brightest at the hip and dissolves toward the foot
      for (let a = 0; a < 2; a++) for (let i = 0; i < NANT - 1; i++) lum(0.95 - 0.8 * i / (NANT - 1), 0.95 - 0.8 * (i + 1) / (NANT - 1));
      for (let a = 0; a < 2; a++) for (let i = 0; i < NCER - 1; i++) lum(0.7 - 0.6 * i / (NCER - 1), 0.7 - 0.6 * (i + 1) / (NCER - 1));
      dg.setAttribute('color', new THREE.BufferAttribute(dc, 3));
      const dm = T.line(0xffffff, 0.6); dm.vertexColors = true;
      const limbs = new THREE.LineSegments(dg, dm); limbs.frustumCulled = false;
      const object = new THREE.Group(); object.add(shell, lines, limbs);
      return { object, lines, shell, limbs, tf: 0, ts: 0, nod: rnd() * TAU, ant: rnd() * TAU };
    },
    reset(b) { b.tf = b.ts = 0; },

    /* s.phase is the gait (one cycle per stride, integrated by the framework from the distance walked, so feet do not slide);
       s.turn bends the body into the turn; s.rest folds the legs away; s.sink curls it a little as it falls */
    animate(b, s, dt, T) {
      b.tf += (s.turn - b.tf) * clamp(dt * 4); b.ts += (s.turn - b.ts) * clamp(dt * 1.1);     // the tail hears of a turn later than the head
      b.nod += dt * (0.5 + 1.1 * Math.min(1, s.u)) * s.vital; b.ant += dt * (0.9 + 0.8 * Math.min(1, s.u)) * (0.25 + 0.75 * s.vital);
      if (!T.drawing) return;
      const t = template(), live = 1 - s.rest, limp = 1 - s.vital;
      const curl = Math.sin(PI * s.sink) * live * 0.15, nod = (-0.03 - 0.035 * Math.sin(b.nod)) * live * (1 - 0.6 * limp) - 0.5 * curl;
      /* the chain of parts: head, seven segments, tail */
      Px[0] = XC; Py[0] = 0; Pz[0] = 0; Cf[0] = 1; Sf[0] = 0; Cp[0] = Math.cos(nod); Sp[0] = Math.sin(nod);
      let px = XC, py = 0, pz = 0, fi = 0, ps = 0;
      for (let i = 1; i < NP; i++) {
        const u = i / (NP - 1);
        fi += clamp(-0.24 * lerp(b.tf, b.ts, u), -0.075, 0.075) * live; ps += curl + 0.012 * Math.sin(s.phase - i * 0.9) * live * Math.min(1, s.u);
        Px[i] = px; Py[i] = py; Pz[i] = pz; Cf[i] = Math.cos(fi); Sf[i] = Math.sin(fi); Cp[i] = Math.cos(ps); Sp[i] = Math.sin(ps);
        const x1 = -SEG * Cp[i]; px += x1 * Cf[i]; py += -SEG * Sp[i]; pz += x1 * Sf[i];
      }
      /* the shield: lines and glass ride their part */
      const lp = b.lines.geometry.attributes.position.array, LT = t.LT, LP = t.LP;
      for (let i = 0, n = t.nl; i < n; i++) { const k = i * 3; xf(LP[i], LT[k], LT[k + 1], LT[k + 2]); lp[k] = O[0] - 0; lp[k + 1] = O[1]; lp[k + 2] = O[2]; }
      b.lines.geometry.attributes.position.needsUpdate = true;
      const sp = b.shell.geometry.attributes.position.array, sn = b.shell.geometry.attributes.normal.array, ST = t.ST, SN = t.SN, SPt = t.SPt;
      for (let i = 0, n = t.ns; i < n; i++) {
        const k = i * 3, p = SPt[i]; xf(p, ST[k], ST[k + 1], ST[k + 2]); sp[k] = O[0]; sp[k + 1] = O[1]; sp[k + 2] = O[2];
        const nx = SN[k], ny = SN[k + 1], nz = SN[k + 2], x1 = nx * Cp[p] - ny * Sp[p];
        sn[k] = x1 * Cf[p] - nz * Sf[p]; sn[k + 1] = ny * Cp[p] + nx * Sp[p]; sn[k + 2] = x1 * Sf[p] + nz * Cf[p];
      }
      b.shell.geometry.attributes.position.needsUpdate = true; b.shell.geometry.attributes.normal.needsUpdate = true;
      /* limbs: a metachronal wave runs forward along fourteen pairs of legs */
      const dp = DP = b.limbs.geometry.attributes.position.array; DK = 0;
      const fold = ss(0, 0.7, s.rest), gy = -STAND;
      for (let j = 0; j < NLEG; j++) {
        const g = t.legs[j], part = g.part;
        for (let sd = -1; sd <= 1; sd += 2) {
          let c = ((s.phase + j * DELTA + (sd > 0 ? PI : 0)) % TAU) / TAU; if (c < 0) c += 1;       // left and right step in turn
          let sx, lift;
          if (c < STANCE) { sx = 1 - 2 * c / STANCE; lift = 0; } else { const w = (c - STANCE) / (1 - STANCE), e = w * w * (3 - 2 * w); sx = -1 + 2 * e; lift = Math.sin(PI * w); }
          /* hip under the axial furrow, knee out and up, foot on the bed: one smooth arc through them */
          const hz = 0.05 + 0.012 * g.sz, fz = lerp(g.reach, 0.07, fold), fx = g.dx + STEP * sx * (1 - fold) * (1 - 0.5 * limp), fy = lerp(gy + lift * 0.03 * g.sz, -0.02, fold) + limp * live * 0.01;
          const kx = g.dx + (fx - g.dx) * 0.3, kz = lerp(hz, fz, 0.75) + 0.035 * (1 - fold), ky = lerp(0.03 + 0.03 * g.sz + lift * 0.016, -0.004, fold);
          xf(part, g.dx, 0.004, sd * hz); let qx = O[0], qy = O[1], qz = O[2];
          for (let i = 1; i <= NLS; i++) {
            const w = i / NLS, a = (1 - w) * (1 - w), bb = 2 * w * (1 - w), cc = w * w;
            xf(part, a * g.dx + bb * kx + cc * fx, a * 0.004 + bb * ky + cc * fy, sd * (a * hz + bb * kz + cc * fz));
            dp[DK++] = qx; dp[DK++] = qy; dp[DK++] = qz; put(); qx = O[0]; qy = O[1]; qz = O[2];
          }
        }
      }
      /* antennae feel ahead and sweep the bed; they trail outward in a turn and back at speed */
      const sw = Math.min(1, s.u);
      for (let sd = -1; sd <= 1; sd += 2) {
        let ax = 0.438 - XC, ay = 0.004, az = sd * 0.05;
        xf(0, ax, ay, az); let qx = O[0], qy = O[1], qz = O[2];
        for (let i = 1; i < NANT; i++) {
          const u = i / (NANT - 1), lag = lerp(b.tf, b.ts, u);
          const al = sd * (0.45 + 0.95 * u + 0.3 * sw * u + 0.16 * Math.sin(b.ant - 2.2 * u + sd * 0.8) * u * (1 - 0.7 * limp)) - lag * 0.7 * u + limp * sd * 0.3 * u;
          const dy = (0.1 - 0.42 * u * u) * (1 - limp) - 0.2 * limp * u + 0.1 * Math.sin(b.ant * 1.3 - 1.5 * u + sd) * u * live;
          const sl = 0.062 * (1 - 0.35 * fold);
          ax += Math.cos(al) * sl; az += Math.sin(al) * sl; ay += dy * sl;
          xf(0, ax, Math.max(ay, gy + 0.004), az);
          dp[DK++] = qx; dp[DK++] = qy; dp[DK++] = qz; put(); qx = O[0]; qy = O[1]; qz = O[2];
        }
      }
      /* cerci: two fine filaments trailing from under the tail */
      for (let sd = -1; sd <= 1; sd += 2) {
        let ax = -0.21, ay = 0.0, az = sd * 0.03;
        xf(NP - 1, ax, ay, az); let qx = O[0], qy = O[1], qz = O[2];
        for (let i = 1; i < NCER; i++) {
          const u = i / (NCER - 1), al = sd * (0.3 + 0.2 * u + 0.1 * Math.sin(b.ant * 0.8 - 1.8 * u + sd)) + b.ts * 0.5 * u;
          ax -= Math.cos(al) * 0.05; az += Math.sin(al) * 0.05; ay += (-0.02 - 0.1 * u) * 0.05;
          xf(NP - 1, ax, Math.max(ay, gy + 0.004), az);
          dp[DK++] = qx; dp[DK++] = qy; dp[DK++] = qz; put(); qx = O[0]; qy = O[1]; qz = O[2];
        }
      }
      b.limbs.geometry.attributes.position.needsUpdate = true;
      /* light. tint ran just before us and set every material to its base times s.k; here the animal trims its own parts.
         Seen side-on (alive) the whole shield stacks into a band a few pixels tall, so its lines are held far back; face-on
         (at rest) they open out and may shine. Small on screen, the same lines crowd: s.px holds them back again. */
      const q = b.object.quaternion, face = Math.abs(2 * (q.y * q.z + q.w * q.x));   // 0 edge-on .. 1 back toward the glass
      const fine = (0.62 + 0.38 * ss(60, 420, s.px)) * Math.pow(Math.min(1, s.px / 80), 0.8);
      b.lines.material.opacity *= lerp(0.42, 1, face * face) * fine;
      b.limbs.material.opacity *= (1 - ss(0.1, 0.9, s.rest)) * fine;       // at rest only the shield remains, as in the imprint
      b.shell.material.uniforms.uI.value *= (1 - 0.4 * s.rest) * (0.6 + 0.4 * fine);
    },

    /* the classic dorsal imprint, drawn from the same template as the body. On entry g is scaled so the body spans
       x -0.5..0.5 (y down = the animal's right), g.lineWidth is one css px, and the stroke colour is the caller's */
    fossil(g) {
      const F = template().F, px = 1 / g.lineWidth, w = g.lineWidth, a0 = g.globalAlpha;
      for (let i = 0; i < F.length; i++) {
        const f = F[i]; if (f.a < 0.45 && px < 64) continue;           // the faintest furrows drop out of a small imprint
        g.globalAlpha = a0 * (0.35 + 0.65 * f.a); g.lineWidth = w * (f.a > 0.8 ? 1.25 : f.a > 0.5 ? 1 : 0.8);
        g.beginPath(); g.moveTo(f.p[0], f.p[1]); for (let k = 2; k < f.p.length; k += 2) g.lineTo(f.p[k], f.p[k + 1]); g.stroke();
      }
      g.globalAlpha = a0; g.lineWidth = w;
    }
  };
})();
T.defineSpecies(TRI);
})();
