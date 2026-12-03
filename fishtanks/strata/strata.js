/* Strata section: the living geological column that fills the lower part of the tank and keeps the fossils.
   One module (see API.md, BRIEF 4.3 and 7). How it works, in one paragraph:
   the rock is a TAPE in material space. Beds are planned a little ahead of the present from the deep clock (so every
   boundary layer lands on time), shaded per pixel into 8 px tiles as they are about to be deposited, and never
   repainted. Each frame the tiles are blitted as strips whose height is the tile's deposited thickness times its
   compaction (1 - a / A)^q, a = its burial age: the seabed line never moves, everything beneath sinks and thins, and
   the motion is a continuous resampling (no stepping, no re-registration). Three vertically halved copies of the tape
   serve the deep, thin strips. Fossils are sprites that ride a material coordinate. Units: "rp" = 1/360 of the section
   height (about one css px on a laptop, about one deep second of sediment); x is measured in rp from the centre. */
(function () {
'use strict';
const T = window.Tank, TAU = Math.PI * 2;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { x = (x - a) / (b - a); x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };
function rng32(seed) { return function () { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rnd = rng32((Date.now() ^ 0x51ed27) | 0);

/* ================= tuning ================= */
const HREF = 360;                 // rp per section height
const A_COMP = 1100;              // deep seconds of burial at which a bed has thinned to nothing (everything has left the section long before)
const AGE_FILL = 0.31;            // share of the section an age fills at the moment it is complete
const Q_SOFT = 2.52, Q_HARD = 1.68, Q_MUD = 2.6;   // compaction exponents: rock.compact 1 (mud) .. 0.4 (early-cemented limestone); boundary clays
const AMAX = 16;                  // rp: the furthest a bed boundary may stray from its nominal level (undulation, drape, nodules)
const FINGER = 52, FINGER_NARROW = 46;             // css px: the height of a remembered band
const WAKE_MAX = 8, WAKE_NARROW = 5, DRAW_MAX = 160, DRAW_NARROW = 96, HOLD_MAX = 640;
const SPRITE_BUDGET = 14e6, SPRITE_BUDGET_NARROW = 5e6;   // pixels of cached imprint sprites

/* ================= noise ================= */
const NT = new Float32Array(65536), N1 = new Float32Array(1024), H1 = new Float32Array(1024);
{ const R = rng32(60221); for (let i = 0; i < 65536; i++) NT[i] = R(); for (let i = 0; i < 1024; i++) { N1[i] = R() * 2 - 1; H1[i] = R(); } }
function vn(x, y) {   // smooth value noise 0..1
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const r0 = (yi & 255) << 8, r1 = ((yi + 1) & 255) << 8, c0 = xi & 255, c1 = (xi + 1) & 255, a = NT[r0 | c0], b = NT[r0 | c1], c = NT[r1 | c0], d = NT[r1 | c1];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function n1(u) { const i = Math.floor(u); let f = u - i; f = f * f * (3 - 2 * f); const a = N1[i & 1023]; return a + (N1[(i + 1) & 1023] - a) * f; }   // smooth 1D noise -1..1
/* cloud: a 512 x 512 tileable field of warped fractal noise, 0..1, for mottling; two lookups at unrelated scales never visibly repeat */
const MT = new Float32Array(262144);
{
  const pv = (x, y, P) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), x0 = ((xi % P) + P) % P, x1 = (x0 + 1) % P, y0 = (((yi % P) + P) % P) << 8, y1 = ((((yi + 1) % P) + P) % P) << 8;
    const a = NT[y0 | x0], b = NT[y0 | x1], c = NT[y1 | x0], d = NT[y1 | x1]; return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
  let lo = 9, hi = -9;
  for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
    const u0 = x / 32, v0 = y / 32, u = u0 + 1.5 * (pv(u0 + 5, v0 + 9, 16) - 0.5), v = v0 + 1.5 * (pv(u0 + 11, v0 + 2, 16) - 0.5);
    const f = pv(u, v, 16) * 0.5 + pv(u * 2 + 3, v * 2 + 11, 32) * 0.28 + pv(u * 4 + 7, v * 4 + 5, 64) * 0.15 + pv(u * 8 + 1, v * 8 + 13, 128) * 0.07;
    MT[y << 9 | x] = f; if (f < lo) lo = f; if (f > hi) hi = f;
  }
  for (let i = 0; i < 262144; i++) MT[i] = (MT[i] - lo) / (hi - lo);
}
function cloud(u, v) {   // u, v in texels; one lattice cell is 32 texels
  const xi = Math.floor(u), yi = Math.floor(v), fx = u - xi, fy = v - yi, x0 = xi & 511, x1 = (xi + 1) & 511, r0 = (yi & 511) << 9, r1 = ((yi + 1) & 511) << 9, a = MT[r0 | x0], b = MT[r0 | x1], c = MT[r1 | x0], d = MT[r1 | x1];
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
/* grain: a 256 x 256 tile of soft-edged speckle, -1..1, a little longer along the bedding; one texel per tape pixel, so it flattens with the bed */
let GR = null, grainFor = 0;
function buildGrain(rps) {
  if (grainFor === rps && GR) return; grainFor = rps;
  const R = rng32(1859), a = new Float32Array(65536), b = new Float32Array(65536); for (let i = 0; i < 65536; i++) a[i] = R() * 2 - 1;
  const pass = (s, d, dx, dy) => { for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) d[y << 8 | x] = 0.25 * s[((y - dy) & 255) << 8 | ((x - dx) & 255)] + 0.5 * s[y << 8 | x] + 0.25 * s[((y + dy) & 255) << 8 | ((x + dx) & 255)]; };
  let s = a, d = b; const swap = () => { const t = s; s = d; d = t; };
  for (let i = 0; i < rps + 1; i++) { pass(s, d, 1, 0); swap(); }
  for (let i = 0; i < rps; i++) { pass(s, d, 0, 1); swap(); }
  let v = 0; for (let i = 0; i < 65536; i++) v += s[i] * s[i]; v = Math.sqrt(v / 65536) * 2.4;
  GR = new Float32Array(65536); for (let i = 0; i < 65536; i++) GR[i] = clamp(s[i] / v, -1, 1);
}

/* ================= the rock: bed styles and the per-age tables (this is where the look is tuned) ================= */
const BAND = 0, GRADED = 1, VARVE = 2, FISS = 3, MASS = 4, LIME = 5, TILT = 6, CLAY = 7, GRIT = 8, CHERT = 9;
const D_STYL = 1, D_HASH = 2, D_CONE = 3, D_BEL = 4, D_PYR = 5, D_PYL = 6, D_BUR = 7, D_CHON = 8, D_DROP = 9, D_VEIN = 10, D_CRIN = 11, D_BITS = 12, D_JOINT = 13;
const C = (r, g, b) => [r, g, b];
/* a bed: st style; d deposited thickness (rp); c0 its ground colour, c1 the colour of its lighter laminae or mottles;
   lf lamination frequency (per rp), la its strength; gr grain, fl pale flecks, mo/mk slow mottle and its scale, ms mottle size (MASS, LIME);
   bev a faint light on its upper edge and shade under it (hard beds); a FILM lies on top of the bed (mat film, shale parting, rust parting):
   fk strength, ft thickness, fv lateral variation, fL its wavelength, fc colour; xl/xw/xd ripple cross-lamination (height, wavelength, climb);
   uA how much it follows the shared undulation of the pile, uS/uL its own pinch and swell; rip/rL wave ripples on its top; tone a brightness trim;
   gap: the bed is broken into lenses, the gaps taking colour fc (nodular limestone); q compaction exponent (0: the age's); bright: the K-Pg hairline; bd 1 boundary layer, 2 barren beds after it; deco(bed, R) scatters the ambient record.
   The second line of fields is filled in when the bed is laid (addBed). */
function S(st, d, c0, c1, o) {
  const b = { st, d, c0, c1, la: 1, lf: 0.5, gr: 0.05, fl: 0, mo: 0.04, mk: 0.03, ms: 12, bev: 0, fk: 0, ft: 0, fv: 0.5, fL: 40, fc: null,
    xl: 0, xw: 30, xd: 2, uA: 1, uS: 0.5, uL: 60, rip: 0, rL: 30, tone: 1, q: 0, bright: 0, bd: 0, gap: 0, deco: null,
    B: 0, t0: 0, dur: 1, ai: 0, s0: 0, uid: 0, sd: 0, ls: 0, rA: 0, rP: 0, decor: null, cv: null, cvS: 0 };
  if (o) for (const k in o) b[k] = o[k];
  return b;
}
let W = 300, Hs = 100, sb = 150, U = 1, DPR = 1;                 // css width, section height, seabed row, css px per rp, backing scale
const cnt = (R, per) => { const e = per * W / (1000 * U); return (e | 0) + (R() < e - (e | 0) ? 1 : 0); };   // how many of a thing in a bed: per 1000 rp of width
const xAny = R => (R() * 2 - 1) * (W / (2 * U) + 30);
function addDecor(b, o) { o.seed = (rnd() * 4294967296) | 0; (b.decor || (b.decor = [])).push(o); }
function joints(b, R, per) { for (let i = cnt(R, per); i > 0; i--) addDecor(b, { t: D_JOINT, x: xAny(R), v: 0, len: Math.min(AMAX + b.d * 0.5, b.d * (0.6 + 1.7 * R())), lean: (R() - 0.5) * 0.3 }); }

const ROCK = {
  /* 1. pale ochre rippled siltstone: thin flat to wavy beds, some ripple cross-laminated, each sealed by a paper-thin dark mat film; no burrows at all */
  ediacaran: {
    gen(g, ph, left, R) {
      const red = R() < 0.2, c0 = red ? C(95, 71, 50) : C(91, 77, 52), c1 = red ? C(121, 94, 65) : C(127, 109, 75), film = C(35, 28, 19);
      if (ph === 0) {
        const rip = R() < 0.42;
        return S(BAND, rip ? 5 + 4 * R() : 4.5 + 7 * R(), c0, c1, { lf: rip ? 1.0 : 0.45 + 0.4 * R(), la: rip ? 0.75 : 0.5, gr: 0.11, fl: 0.07, mo: 0.09, mk: 0.02,
          xl: rip ? 0.8 + 0.5 * R() : 0, xw: 22 + 16 * R(), xd: (R() < 0.5 ? -1 : 1) * (1.4 + 1.6 * R()), rip: rip ? 0.9 + 0.5 * R() : R() < 0.35 ? 0.4 : 0, rL: 22 + 14 * R(),
          uA: 2.8, uS: 1.1, uL: 60 + 30 * R(), fk: R() < 0.8 ? 0.9 : 0, ft: 0.5 + 0.45 * R(), fv: 0.75, fL: 7 + 6 * R(), fc: film, tone: 0.92 + 0.16 * R(), deco(b, R) { joints(b, R, 0.1); } });
      }
      if (ph === 1) return S(BAND, 2.6 + 1.6 * R(), c0, c1, { lf: 0.9, la: 0.5, gr: 0.1, uA: 2, uS: 0.6, fk: 0.95, ft: 0.75, fv: 0.6, fL: 8, fc: film, tone: Math.max(0.7, 0.9 - 0.05 * g.k) });
      if (g.k === 0) return S(CLAY, 2.4, C(32, 26, 18), C(52, 42, 28), { lf: 2.2, la: 0.7, gr: 0.05, uA: 2, uS: 0.6, uL: 9, q: Q_MUD, bd: 1 });     // the dark organic film
      return S(BAND, 3.6 + 2 * R(), C(72, 60, 41), C(96, 81, 55), { lf: 0.5, la: 0.4, gr: 0.1, uA: 1.8, uS: 0.5, tone: 0.88 + 0.03 * g.k, bd: 2 });
    }
  },
  /* 2. dark grey-green shale: millimetre graded laminae, each sharp and silty at the base, fading up to dark clay; very flat; a few small burrows */
  cambrian: {
    gen(g, ph, left, R) {
      if (ph === 0) {
        if (g.n % 5 === 4 && R() < 0.5) return S(BAND, 1.3 + 0.9 * R(), C(74, 84, 71), C(98, 106, 89), { lf: 1.2, la: 0.5, gr: 0.09, fl: 0.05, uA: 1.1, uS: 0.3, uL: 90 });   // a paler silt lamina
        return S(GRADED, 9 + 6 * R(), C(33, 40, 34), C(96, 106, 88), { lf: 1 / (2.2 + 2 * R()), la: 0.85 + 0.15 * R(), gr: 0.05, mo: 0.08, mk: 0.015, uA: 1.7, uS: 0.4, uL: 110, tone: 0.93 + 0.14 * R(),
          deco(b, R) { for (let i = cnt(R, 0.45); i > 0; i--) addDecor(b, { t: D_BUR, x: xAny(R), v: 0.2 + 0.6 * R(), n: 2 + (R() * 4 | 0), light: 1 }); joints(b, R, 0.1); } });
      }
      if (ph === 1) return S(GRADED, 3.6 + 2 * R(), C(30, 36, 31), C(68, 77, 65), { lf: 1 / 1.6, la: 0.9, gr: 0.04, uA: 1, uS: 0.3, tone: 0.93 });
      if (g.k === 0) return S(CLAY, 1.15, C(20, 25, 22), C(32, 38, 34), { lf: 2, la: 0.6, gr: 0.03, uA: 1, uS: 0.25, q: Q_MUD, bd: 1 });                    // a hairline dark parting: a gentle turnover
      return S(GRADED, 3.4 + 2 * R(), C(42, 48, 42), C(100, 104, 90), { lf: 1 / 2.2, la: 0.9, gr: 0.05, uA: 1.2, uS: 0.4, bd: 2 });                      // limy laminae begin
    }
  },
  /* 3. pale wavy to nodular limestone: beds that pinch and swell, grey-green shale partings that wrap them, shell-hash lenses, stylolites, orthocones cut across */
  ordovician: {
    gen(g, ph, left, R) {
      const part = C(46, 55, 47);
      const lime = (d, tone) => S(LIME, d, C(75, 77, 70), C(114, 114, 103), { lf: 0.35, ms: 14 + 9 * R(), gr: 0.07, fl: 0.14, mo: 0.07, mk: 0.012, bev: 0.06, uA: 4.2, uS: 3.2, uL: 34 + 22 * R(),
        fk: 1, ft: 0.7 + 0.8 * R(), fv: 0.95, fL: 26 + 22 * R(), fc: part, tone, q: Q_HARD,
        deco(b, R) {
          for (let i = cnt(R, 0.55); i > 0; i--) addDecor(b, { t: D_HASH, x: xAny(R), v: 0.2 + 0.5 * R(), w: 20 + 40 * R(), h: Math.min(b.d * 0.3, 2.2 + 2 * R()), n: 14 + (R() * 24 | 0) });
          for (let i = cnt(R, 0.28); i > 0; i--) { const x0 = xAny(R); addDecor(b, { t: D_STYL, x0, x1: x0 + 130 + 380 * R(), v: 0.3 + 0.4 * R(), a: 0.6 + 0.6 * R() }); }
          for (let i = cnt(R, 0.24); i > 0; i--) addDecor(b, { t: D_CONE, x: xAny(R), v: 0.32 + 0.36 * R(), L: 20 + 26 * R(), w: Math.min(b.d * 0.4, 2.6 + 1.8 * R()), a: (R() - 0.5) * 0.12, dir: R() < 0.5 ? -1 : 1 });
          for (let i = cnt(R, 0.14); i > 0; i--) addDecor(b, { t: D_CRIN, x: xAny(R), v: 0.25 + 0.5 * R(), w: 14 + 20 * R(), h: Math.min(b.d * 0.3, 3), n: 4 + (R() * 6 | 0) });
          for (let i = cnt(R, 0.12); i > 0; i--) addDecor(b, { t: D_VEIN, x: xAny(R), v: 0.1, len: b.d * (0.5 + 0.4 * R()), lean: (R() - 0.5) * 0.5 });
          joints(b, R, 0.45);
        } });
      if (ph === 0) return lime(9 + 9 * R(), 0.93 + 0.14 * R());
      if (ph === 1) {
        if (g.k === 0) return lime(Math.max(3, left - 2.7), 0.86);
        return S(GRIT, 2.7, C(106, 104, 92), C(140, 137, 120), { la: 0.5, gr: 0.11, fl: 0.34, uA: 3, uS: 0.6, uL: 40, q: Q_HARD, bd: 1,                      // ice: a pale gritty seam with dropstones
          deco(b, R) { for (let i = cnt(R, 2.4); i > 0; i--) dropstone(b, xAny(R), R); } });
      }
      if (g.k === 0) return S(CLAY, 4.2, C(25, 30, 28), C(40, 47, 43), { lf: 1.6, la: 0.7, gr: 0.03, uA: 2.4, uS: 0.4, q: Q_MUD, bd: 1 });                  // then anoxia: a thin dark shale
      if (g.k === 1) return S(BAND, 3.4, C(44, 52, 46), C(62, 70, 60), { lf: 1.3, la: 0.7, gr: 0.04, uA: 2, uS: 0.4, q: Q_SOFT, bd: 2 });
      return S(LIME, 2.6, C(66, 68, 62), C(96, 97, 88), { lf: 0.5, ms: 12, gr: 0.06, fl: 0.08, uA: 2, uS: 0.7, fk: 1, ft: 0.6, fv: 0.8, fL: 30, fc: part, q: Q_HARD, bd: 2 });
    }
  },
  /* 4. black pyritic shale: flaky, with a thin sheen along the partings, rust films, brassy pyrite streaks and glints, the odd small concretion */
  devonian: {
    gen(g, ph, left, R) {
      const rust = C(106, 61, 38);
      const pyl = (b, R) => { addDecor(b, { t: D_PYL, v: 0.04 }); };
      if (ph === 0) return S(FISS, 9 + 7 * R(), C(21, 22, 25), C(57, 60, 68), { lf: 1.25, la: 0.85, gr: 0.055, mo: 0.09, mk: 0.014, uA: 1.7, uS: 0.4, uL: 90, rip: R() < 0.3 ? 0.3 : 0, rL: 22,
        fk: g.n % 2 === 1 ? 0.85 : 0, ft: 0.45 + 0.4 * R(), fv: 1.2, fL: 22 + 20 * R(), fc: rust, tone: 0.92 + 0.16 * R(),
        deco(b, R) {
          for (let i = cnt(R, 0.45); i > 0; i--) addDecor(b, { t: D_PYR, x: xAny(R), v: 0.15 + 0.7 * R(), w: 18 + 40 * R(), h: 0.25, n: 8 + (R() * 12 | 0) });      // a pyrite lamina
          for (let i = cnt(R, 1.6); i > 0; i--) addDecor(b, { t: D_PYR, x: xAny(R), v: 0.1 + 0.8 * R(), w: 10 + 26 * R(), h: b.d * 0.3, n: 2 + (R() * 4 | 0) });     // loose glints
          for (let i = cnt(R, 0.1); i > 0; i--) nodule(b, xAny(R), 0.3 + 0.4 * R(), 2.6 + 2.2 * R(), 1.5 + 0.8 * R(), C(14, 14, 16), C(124, 104, 60), 1);
          joints(b, R, 0.12);
        } });
      if (ph === 1) {
        if (g.k === 0) return S(CLAY, 2.9, C(6, 6, 8), C(17, 17, 21), { lf: 2, la: 0.5, gr: 0.025, uA: 1.2, uS: 0.3, q: Q_MUD, bd: 1, deco: pyl });            // the first black band
        return S(FISS, left, C(52, 46, 44), C(104, 72, 52), { lf: 1.1, la: 0.75, gr: 0.05, uA: 1.2, uS: 0.3, fk: 0.9, ft: 0.8, fv: 0.8, fL: 30, fc: rust, bd: 2 });  // a rusty parting between
      }
      if (g.k === 0) return S(CLAY, 3.3, C(6, 6, 8), C(17, 17, 21), { lf: 2, la: 0.5, gr: 0.025, uA: 1.2, uS: 0.3, q: Q_MUD, bd: 1, deco: pyl });              // the second
      return S(FISS, 4 + 2 * R(), C(19, 20, 23), C(42, 45, 52), { lf: 1.3, la: 0.6, gr: 0.045, uA: 1.2, uS: 0.3, tone: 0.94, bd: 2 });
    }
  },
  /* 5. pale grey-buff massive limestone: thick, mottled, almost unbedded; faint pressure seams, hairline calcite veins, joints, a few crinoid ossicles */
  permian: {
    gen(g, ph, left, R) {
      const mass = (d, tone) => S(MASS, d, C(71, 69, 62), C(109, 106, 93), { ms: 15 + 9 * R(), gr: 0.07, fl: 0.08, mo: 0.1, mk: 0.009, bev: 0.04, uA: 3.6, uS: 1.8, uL: 80,
        fk: 0.5, ft: 0.4, fv: 1.3, fL: 26, fc: C(48, 46, 42), tone, q: Q_HARD,
        deco(b, R) {
          for (let i = cnt(R, 0.5); i > 0; i--) { const x0 = xAny(R); addDecor(b, { t: D_STYL, x0, x1: x0 + 160 + 420 * R(), v: 0.2 + 0.6 * R(), a: 0.5 + 0.5 * R() }); }
          for (let i = cnt(R, 1.0); i > 0; i--) addDecor(b, { t: D_VEIN, x: xAny(R), v: 0.1 + 0.5 * R(), len: 6 + Math.min(b.d * 0.5, 16) * R(), lean: (R() - 0.5) * 0.7 });
          for (let i = cnt(R, 0.5); i > 0; i--) addDecor(b, { t: D_CRIN, x: xAny(R), v: 0.2 + 0.6 * R(), w: 16 + 30 * R(), h: 3 + 3 * R(), n: 4 + (R() * 7 | 0) });
          joints(b, R, 1.1);
        } });
      if (ph === 0) return mass(26 + 16 * R(), 0.97 + 0.06 * R());
      if (ph === 1) {
        if (g.k === 0) return mass(Math.max(2, left - 2.9), 0.84);
        return S(CLAY, 2.9, C(122, 124, 118), C(146, 147, 140), { lf: 1.5, la: 0.5, gr: 0.04, uA: 2.6, uS: 0.35, uL: 50, q: Q_MUD, bd: 1 });                 // the pale ash clay
      }
      if (g.k === 0) return S(CLAY, 7.6, C(9, 8, 8), C(22, 20, 19), { lf: 1.8, la: 0.55, gr: 0.03, uA: 2.2, uS: 0.4, q: Q_MUD, bd: 1 });                     // under the black clay: the heaviest line
      return S(BAND, left, C(43, 42, 39), C(64, 62, 56), { lf: 1.5, la: 0.6, gr: 0.05, uA: 1.8, uS: 0.4, tone: 0.95, q: Q_SOFT, bd: 2 });                    // barren, unburrowed lime mud
    }
  },
  /* 6. blue-grey marl: a decimetre rhythm of pale limestone and dark laminated shale; nodule bands the laminae wrap; belemnites, pyrite, pale burrows piped into the shale */
  mesozoic: {
    gen(g, ph, left, R) {
      if (ph === 0) {
        if (g.n % 2 === 0) return S(BAND, 6 + 8 * R(), C(36, 42, 50), C(62, 70, 80), { lf: 1.3, la: 0.75, gr: 0.05, mo: 0.08, mk: 0.014, uA: 2.2, uS: 0.4, uL: 80, tone: 0.93 + 0.14 * R(),
          deco(b, R) {
            for (let i = cnt(R, 0.3); i > 0; i--) addDecor(b, { t: D_BEL, x: xAny(R), v: 0.25 + 0.5 * R(), L: 11 + 10 * R(), w: Math.min(b.d * 0.36, 2.1 + R()), a: (R() - 0.5) * 0.16, dir: R() < 0.5 ? -1 : 1 });
            for (let i = cnt(R, 0.6); i > 0; i--) addDecor(b, { t: D_CHON, x: xAny(R), v: 0.97, n: 5 + (R() * 6 | 0), len: Math.min(b.d * 0.5, 3.6) });
            for (let i = cnt(R, 0.25); i > 0; i--) addDecor(b, { t: D_PYR, x: xAny(R), v: 0.2 + 0.6 * R(), w: 10 + 20 * R(), h: 0.3, n: 3 + (R() * 5 | 0) });
            if (R() < 0.3 && b.d > 7.5) { const xh = W / (2 * U) + 30; for (let x = -xh + 150 * R(); x < xh; x += 60 + 160 * R()) nodule(b, x, 0.42 + 0.14 * R(), 3.6 + 3.4 * R(), Math.min(b.d * 0.3, 1.9 + 0.9 * R()), C(80, 88, 97), C(101, 108, 117), 0); }
          } });
        return S(LIME, 3.5 + 6.5 * R(), C(76, 84, 93), C(104, 111, 119), { lf: 0.4, ms: 13, gr: 0.055, fl: 0.05, mo: 0.06, mk: 0.012, bev: 0.07, uA: 2.2, uS: 1.7, uL: 26 + 18 * R(), tone: 0.93 + 0.12 * R(), q: 1.95,
          gap: R() < 0.22 ? 0.26 + 0.12 * R() : 0, fc: C(40, 46, 55),
          deco(b, R) { joints(b, R, 0.8); } });
      }
      if (ph === 1) {
        if (g.k === 0) return S(BAND, Math.max(2, left - 1.25), C(30, 36, 43), C(48, 56, 66), { lf: 1.5, la: 0.7, gr: 0.04, uA: 2, uS: 0.4, tone: 0.95 });
        return S(CLAY, 1.25, C(150, 144, 124), C(178, 170, 144), { lf: 1, la: 0.5, gr: 0.03, uA: 2, uS: 0.3, uL: 70, q: 2.0, bright: 1, bd: 1 });            // the one pale, faintly bright hairline
      }
      if (g.k === 0) return S(CLAY, 3.3, C(18, 19, 22), C(31, 32, 36), { lf: 1.8, la: 0.6, gr: 0.03, uA: 2, uS: 0.35, q: Q_MUD, bd: 1 });                    // under a thin dark clay
      return S(BAND, left, C(45, 51, 57), C(62, 69, 77), { lf: 0.9, la: 0.5, gr: 0.045, uA: 1.8, uS: 0.4, bd: 2 });
    }
  },
  /* 7. cream diatomite and ooze: very fine, even lamination in bundles; thin dark chert bands that pinch and swell; then the long quiet's plain darker ooze */
  cenozoic: {
    gen(g, ph, left, R) {
      if (ph === 0) {
        if (g.chert) { g.chert = false; return S(CHERT, 1.5 + 1.4 * R(), C(36, 33, 31), C(58, 54, 50), { lf: 1.2, la: 0.5, gr: 0.015, mo: 0.1, uA: 1.5, uS: 0.5, uL: 26 + 20 * R(), q: 1.3, gap: R() < 0.55 ? 0.2 + 0.2 * R() : 0, fc: C(98, 92, 79), deco(b, R) { joints(b, R, 2.5); } }); }
        g.chert = R() < 0.5;
        if (R() < 0.25) return S(BAND, 5 + 5 * R(), C(96, 89, 74), C(114, 107, 90), { lf: 0.5, la: 0.45, gr: 0.045, mo: 0.07, mk: 0.012, uA: 1, uS: 0.3, uL: 100 });   // a bed of plain ooze
        return S(VARVE, 8 + 8 * R(), C(84, 77, 62), C(133, 125, 104), { lf: 0.75 + 0.3 * R(), la: 1, gr: 0.04, mo: 0.07, mk: 0.012, uA: 1.5, uS: 0.3, uL: 120, tone: 0.93 + 0.14 * R(),
          deco(b, R) { for (let i = cnt(R, 0.3); i > 0; i--) addDecor(b, { t: D_BITS, x: xAny(R), v: 0.2 + 0.6 * R(), w: 10 + 16 * R(), n: 2 + (R() * 4 | 0) }); joints(b, R, 0.1); } });
      }
      if (ph === 1) return S(VARVE, 3.4 + 1.5 * R(), C(80, 75, 63), C(120, 114, 98), { lf: 0.9, la: Math.max(0.3, 0.7 - 0.09 * g.k), gr: 0.035, uA: 1, uS: 0.3, tone: Math.max(0.72, 0.92 - 0.05 * g.k), bd: g.k > 1 ? 1 : 0 });
      return S(MASS, 8 + 4 * R(), C(56, 52, 45), C(72, 68, 59), { ms: 26, gr: 0.04, mo: 0.06, la: 0.6, uA: 0.9, uS: 0.4, uL: 90, tone: Math.min(1.04, 0.9 + 0.03 * g.k), bd: g.k === 0 ? 1 : 2 });   // soft, dark, structureless
    }
  }
};
/* what lay here before the first sea: old, dark, tilted rock (only seen when the piece opens on its first age) */
function basementBed() {
  return S(TILT, 900, C(28, 29, 34), C(54, 53, 58), { lf: 0.2, la: 0.85, gr: 0.07, mo: 0.12, mk: 0.008, uA: 0, uS: 0, q: 1,
    deco(b, R) { for (let i = cnt(R, 2.2); i > 0; i--) addDecor(b, { t: D_VEIN, x: xAny(R), v: 0.55 + 0.42 * R(), len: 30 + 90 * R(), lean: 1.2 + R(), pale: 1 }); } });
}

/* ================= state ================= */
let ctx = null, ready = false, frameNo = 0;
let now = 0, Mnow = 0;                                         // deep seconds (never wraps); the material level being deposited right now (rp)
const beds = []; let cur = 0;                                  // the pile, oldest first; index of the bed being laid
const spans = [], nods = [], bumps = [], brights = [];         // age instances; concretions; things the bedding drapes over; K-Pg hairlines
let spanUid = 1;
const plan = { M: 0, t: 0, ai: 0, s: 0, g: null };             // the planning head: level, deep time, age index and time within it, per-age generator state
let AGES = null, WHEEL = 860;
const ROCKQ = {}, RATE = {};
/* tape */
let RPS = 1, TR = 8, TM = 8, TW = 0, SX = 1, tapeU = 1, tapeW = 0, stale = false, staleAt = 0;
const tapes = [null, null, null, null], tapeX = [null, null, null, null], tmpC = [null, null, null, null], tmpX = [null, null, null, null], NL = [0, 0, 0, 0];
let img = null, CB = null, curI = null, NCAP = 0, tT = null, tQ = null, yT = null, cT = null;
let kTop = 0, kHead = -1, kLow = 0, kBot = 0, dirtyFrom = 1e9, lastTileMs = 0, fillMs = 0, drawMs = 0;
/* fossils */
const fossils = [], byId = new Map(); let nextId = 1, nDrawn = 0;
const sprites = new Map(); let spritePx = 0, spriteStamp = 1, builtThisFrame = 0;
/* remembering */
const bandA = { M0: 0, M1: 0, x: 0, tx: 0, lvl: 0, tgt: 0, uid: 0 }, bandB = { M0: 0, M1: 0, x: 0, tx: 0, lvl: 0, tgt: 0, uid: 0 };
let lastWake = -9, dwell = 0, bandIdx = -1;
let glowCv = null, glintCv = null, bandCv = null, bandCv2 = null, lipCv = null, depthGrad = null;
const lit = new Int16Array(DRAW_MAX + 8);
const top = { r: 60, g: 60, b: 60, css: 'rgb(60,60,60)', key: -1 };
let lastFillT = -1, lastFillAge = '';

function comp(a, q) { return a <= 0 ? 1 : a >= A_COMP ? 0 : Math.pow(1 - a / A_COMP, q); }
function rateFor(q, dur) { const e = q + 1; return AGE_FILL * HREF / (A_COMP / e * (1 - Math.pow(1 - dur / A_COMP, e))); }   // rp per deep second, so a finished age fills AGE_FILL
function findBed(M) { let lo = 0, hi = beds.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (beds[m].B <= M) lo = m; else hi = m - 1; } return lo; }
function timeOfM(M) { const b = beds[findBed(M)]; return b.t0 + b.dur * clamp((M - b.B) / b.d, 0, 1); }
function MofTime(t) { let lo = 0, hi = beds.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (beds[m].t0 <= t) lo = m; else hi = m - 1; } const b = beds[lo]; return b.B + b.d * clamp((t - b.t0) / b.dur, 0, 1); }

/* ================= the shape of a bed boundary ================= */
/* the base of bed b at x (rp from its nominal level): the pile's shared slow undulation, the bed's own pinch and swell, wave ripples left by the bed below */
function curve(b, xr) {
  let o = 0;
  if (b.uA !== 0) o += b.uA * ((vn(xr * 0.0057 + 3.3, b.B * 0.024 + 1.1) - 0.5) * 2.1 + (vn(xr * 0.0151 + 7.7, b.B * 0.045 + 5.5) - 0.5) * 1.1);
  if (b.uS !== 0) o += b.uS * (n1(xr / b.uL + b.sd) * 0.7 + n1(xr / (b.uL * 0.37) + b.sd * 1.7) * 0.3);
  if (b.rA !== 0) { const u = (xr / b.rL + b.rP + 0.25 * n1(xr * 0.013 + b.sd)) * TAU; o += b.rA * (Math.cos(u) * 0.75 + Math.cos(2 * u) * 0.25); }
  return o;
}
function bumpMag(bm, B) {   // how far a boundary at level B is pushed by one buried thing: up above it, down below it, dying away with distance
  const dM = B - bm.M;
  if (dM >= 0) { if (bm.hU === 0) return 0; const m = bm.hU * Math.exp(-dM / bm.dec); return bm.ramp > 0 ? m * sstep(0, bm.ramp, dM) : m; }
  return bm.hD === 0 ? 0 : -bm.hD * Math.exp(dM / bm.dec);
}
/* a bed's base as levels sampled every CV_STEP css px across the width (drape included); cached until something new is buried near it */
const CV_STEP = 6; let cvN = 0, cvStamp = 1;
function bedCurve(b) {
  if (b.cv && b.cvS === cvStamp && b.cv.length === cvN) return b.cv;
  if (!b.cv || b.cv.length !== cvN) b.cv = new Float32Array(cvN);
  const a = b.cv, B = b.B;
  for (let i = 0; i < cvN; i++) a[i] = B + curve(b, ((i - 1) * CV_STEP - W / 2) / U);
  for (let n = 0; n < bumps.length; n++) {
    const bm = bumps[n]; if (Math.abs(B - bm.M) > bm.dec * 5) continue;
    const mag = bumpMag(bm, B); if (mag > -0.02 && mag < 0.02) continue;
    const i0 = Math.max(0, Math.floor(((bm.x - bm.w) * U + W / 2) / CV_STEP) + 1), i1 = Math.min(cvN - 1, Math.ceil(((bm.x + bm.w) * U + W / 2) / CV_STEP) + 1);
    for (let i = i0; i <= i1; i++) { const t = (((i - 1) * CV_STEP - W / 2) / U - bm.x) / bm.w; if (t > -1 && t < 1) { const s = 1 - t * t; a[i] += mag * s * s; } }
  }
  b.cvS = cvStamp; return a;
}
function curveAt(b, xr) {   // absolute level of the base of b at x (rp from the centre)
  const a = bedCurve(b), g = clamp((xr * U + W / 2) / CV_STEP + 1, 0, cvN - 1.001), i = g | 0;
  return a[i] + (a[i + 1] - a[i]) * (g - i);
}
function addBump(x, M, w, hU, hD, dec, ramp) {
  bumps.push({ x, M, w, hU, hD, dec, ramp: ramp || 0 });
  for (let j = beds.length - 1; j >= 0 && beds[j].B > M - dec * 5 - 1; j--) if (beds[j].B < M + dec * 5 + 1) beds[j].cvS = 0;
}
function nodule(b, x, v, rx, ry, c, rim, kind) {
  const M = curveAt(b, x) + v * b.d;
  nods.push({ x, M, rx, ry, c, rim, kind, sd: rnd() * 255 | 0 }); addBump(x, M, rx * 1.9, ry * 0.85, ry * 0.85, ry * 1.3, 0);
}
function dropstone(b, x, R) { const r = 0.9 + 1.1 * R(); addDecor(b, { t: D_DROP, x, v: 0.15 + 0.5 * R(), r }); addBump(x, curveAt(b, x) + 0.2 * b.d, r * 3.4, 0, r * 0.8, r * 1.6, 0); }

/* ================= planning: the next bed, from the deep clock ================= */
function wheelPos(ai, s) { let p = s; for (let i = 0; i < ai; i++) p += AGES[i].duration; return p; }
function planBed() {
  let A = AGES[plan.ai];
  while (plan.s >= A.duration - 1e-4) { plan.s -= A.duration; if (plan.s < 0) plan.s = 0; plan.ai = (plan.ai + 1) % AGES.length; A = AGES[plan.ai]; plan.g = null; }
  if (!plan.g) { plan.g = { n: 0, k: 0, ph: -1, uid: spanUid++, chert: false }; spans.push({ ai: plan.ai, id: A.id, name: A.name, M0: plan.M, t0: plan.t - plan.s, uid: plan.g.uid }); }
  const g = plan.g, dq = A.duration - A.quiet, dd = dq - A.dying, ph = plan.s < dd ? 0 : plan.s < dq ? 1 : 2, end = ph === 0 ? dd : ph === 1 ? dq : A.duration;
  if (ph !== g.ph) { g.ph = ph; g.k = 0; }
  const rate = RATE[A.id], left = Math.max(0.05, (end - plan.s) * rate), b = ROCK[A.id].gen(g, ph, left, rnd);
  if (b.d > left - 0.7) b.d = left;                            // a bed closes its phase exactly; never a sliver
  addBed(b, rate, ROCKQ[A.id], g.uid); g.n++; g.k++;
}
function addBed(b, rate, q0, uid) {
  const prev = beds.length ? beds[beds.length - 1] : null;
  b.B = plan.M; b.t0 = plan.t; b.dur = b.d / rate; b.q = b.q || q0; b.ai = plan.ai; b.s0 = plan.s; b.uid = uid;
  b.sd = rnd() * 97; b.ls = rnd() * 211;
  if (!b.fc) b.fk = 0;
  if (prev) {   // boundaries must never cross: the relief of the pile changes gradually, and a bed's own relief is small beside its thickness
    const lim = 0.3 * Math.min(prev.d, b.d);
    b.uA = clamp(b.uA, prev.uA - 0.3 * prev.d, prev.uA + 0.3 * prev.d); b.uS = Math.min(b.uS, lim); b.rA = Math.min(prev.rip, lim * 0.8); b.rL = prev.rL; b.rP = prev.sd;
  } else { b.rA = 0; b.rL = 30; b.rP = 0; }
  beds.push(b); plan.M += b.d; plan.t += b.dur; plan.s += b.dur;
  if (b.deco) { const f = b.deco; b.deco = null; f(b, rnd); }
  if (b.bright) brights.push(b);
}
function locate() { while (cur < beds.length - 1 && now >= beds[cur].t0 + beds[cur].dur) cur++; const b = beds[cur]; Mnow = b.B + b.d * clamp((now - b.t0) / b.dur, 0, 1); }
function planAhead() { while (plan.t <= now + 1) planBed(); locate(); const need = (Math.floor(Mnow / TM) + 2) * TM + AMAX + 1; while (plan.M < need) planBed(); }
/* the clock was moved by hand (dev "Next age"): keep what has been laid, forget what was only planned, and plan again from the true time */
function replan() {
  const b = beds[cur], rate = b.d / b.dur;
  beds.length = cur + 1;
  b.d = Math.max(0.3, Mnow - b.B) + 0.6; b.dur = b.d / rate;
  plan.M = b.B + b.d; plan.t = b.t0 + b.dur; plan.ai = T.age.i; plan.s = Math.max(0, T.age.time + (plan.t - now));
  for (let i = spans.length - 1; i >= 0 && spans[i].M0 > Mnow; i--) spans.pop();
  for (let i = nods.length - 1; i >= 0; i--) if (nods[i].M > plan.M) nods.splice(i, 1);
  for (let i = brights.length - 1; i >= 0; i--) if (brights[i].B >= plan.M) brights.splice(i, 1);
  const last = spans[spans.length - 1];
  if (last && last.ai === plan.ai && plan.g) plan.g.ph = -1; else plan.g = null;
  planAhead(); const k0 = Math.floor(Mnow / TM);
  for (let k = k0; k <= kHead; k++) setTile(k);
  dirtyFrom = Math.min(dirtyFrom, k0);
}

/* ================= shading one point of one bed ================= */
/* the beds a tile touches are packed into one flat array first: the inner loop reads numbers, not objects */
const NP = 30; let PB = new Float64Array(NP * 24);
function pack(b, o) {
  const P = PB, fine = 0.8 * RPS * U;      // never ask for laminae finer than the tape can hold
  const whole = b.st === MASS || b.st === LIME;                // mottling runs on through the beds of one age: seeded by the age, not the bed
  P[o] = b.st; P[o + 1] = b.d; P[o + 2] = b.st === GRADED ? Math.min(b.lf, fine * 0.6) : Math.min(b.lf, fine); P[o + 3] = whole ? (b.uid * 37.7) % 211 : b.ls; P[o + 4] = whole ? (b.uid * 17.3) % 97 : b.sd; P[o + 5] = b.la;
  P[o + 6] = b.xl; P[o + 7] = b.xd; P[o + 8] = TAU / b.xw; P[o + 9] = 32 / b.ms; P[o + 10] = b.mo; P[o + 11] = b.mk * 32; P[o + 12] = b.gr; P[o + 13] = b.fl; P[o + 14] = b.tone;
  P[o + 15] = b.c0[0]; P[o + 16] = b.c0[1]; P[o + 17] = b.c0[2]; P[o + 18] = b.c1[0] - b.c0[0]; P[o + 19] = b.c1[1] - b.c0[1]; P[o + 20] = b.c1[2] - b.c0[2];
  P[o + 21] = b.fk; P[o + 22] = b.ft; P[o + 23] = b.fv; P[o + 24] = 1 / b.fL; if (b.fc) { P[o + 25] = b.fc[0]; P[o + 26] = b.fc[1]; P[o + 27] = b.fc[2]; } P[o + 28] = b.bev; P[o + 29] = b.gap;
}
const SO = new Float64Array(3); let FT = new Float32Array(1), MOT = new Float32Array(1);
/* o: the bed's offset in PB; ci: its row offset plus the column (per-column film thickness and lens noise are in FT); mot: the slow mottle here, -1..1 */
function shade(o, ci, xr, M, w, th, gi, aa, mot) {
  const P = PB, st = P[o], ls = P[o + 3], sd = P[o + 4];
  if (w < 0) w = 0; else if (w > th) w = th;
  let xi = th > 1e-4 ? w / th * P[o + 1] : 0, k;
  if (st === BAND) {
    if (P[o + 6] !== 0) xi -= P[o + 6] * Math.cos((xr - P[o + 7] * xi) * P[o + 8] + sd);
    k = 0.5 + 0.5 * n1(xi * P[o + 2] + ls); k = k * k * (3 - 2 * k);
  } else if (st === GRADED) {   // each lamina: a sharp pale silty base that fades upward into dark clay
    let u = xi * P[o + 2] + ls; u += 0.8 * n1(u * 0.27 + 3.3); const f = Math.floor(u), p = u - f;       // laminae of uneven thickness, some strong, some faint, each fading along the bed
    k = p < 0.13 ? p / 0.13 : 1 - (p - 0.13) / 0.87; k = k * Math.sqrt(k) * (0.22 + 0.78 * H1[f & 1023]) * (0.72 + 0.28 * n1(xr * 0.017 + f * 7.31));
  } else if (st === VARVE) {    // fine laminae, each its own tone, soft-edged; in bundles, now crisp, now almost lost; the odd dark organic one
    const u = xi * P[o + 2] + ls + 0.5 * n1(xi * P[o + 2] * 0.31 + sd), f = Math.floor(u), p = u - f, e = p < 0.3 ? p / 0.3 : 1, env = 0.5 + 0.5 * n1(u * 0.09 + 5.7);
    const a = H1[(f + 1023) & 1023], b = H1[f & 1023]; k = a + (b - a) * e * e * (3 - 2 * e);
    k = 0.5 + (k - 0.5) * (0.35 + 0.65 * env) + 0.2 * (env - 0.5); if (b < 0.07) k -= 0.35 * e;
    k = k < 0 ? 0 : k > 1 ? 1 : k;
  } else if (st === FISS) {     // dark, with thin lighter partings that come and go along the bed
    const s = vn(xr * 0.016 + ls, xi * P[o + 2] * 1.6 + sd), s2 = n1(xi * P[o + 2] * 2.9 + ls);
    k = sstep(0.63, 0.71, s) * (0.45 + 0.55 * s2) + 0.12 * (0.5 + 0.5 * s2) + (GR[(gi + 9001) & 65535] > 0.72 ? 0.5 : 0);
  } else if (st === MASS) {     // cloudy mottling, as tall as it is wide
    const f = P[o + 9], s = cloud(xr * f + ls, M * f + sd) * 0.62 + cloud(xr * f * 2.37 + 71.3 + sd, M * f * 2.37 + 13.7) * 0.38;
    k = sstep(0.24, 0.78, s);
  } else if (st === LIME) {     // mottling drawn out along the bedding, a ghost of lamination
    const f = P[o + 9], s = cloud(xr * f * 0.5 + ls, M * f + sd) * 0.62 + cloud(xr * f * 1.6 + 71.3 + sd, M * f * 2.5 + 13.7) * 0.38;
    k = sstep(0.24, 0.78, s) * 0.84 + 0.16 * (0.5 + 0.5 * n1(xi * P[o + 2] + ls));
  } else if (st === TILT) {
    const u = (M + xr * 0.21) * P[o + 2]; k = 0.5 + 0.5 * n1(u + 1.4 * vn(xr * 0.012 + 9, M * 0.02)); k = k * k * (3 - 2 * k); k = k * 0.7 + 0.3 * sstep(0.55, 0.8, 0.5 + 0.5 * n1(u * 5.3));
  } else if (st === GRIT) k = 0.5 + 0.5 * GR[(gi * 3 + 977) & 65535];
  else k = 0.5 + 0.5 * n1(xi * P[o + 2] + ls);
  k *= P[o + 5];
  const gn = GR[gi], dT = th - w;
  let m = P[o + 14] * (1 + 1.35 * P[o + 12] * gn);
  m *= 1 + P[o + 10] * mot;
  if (P[o + 28] !== 0) { if (dT < 0.8) m *= 1 + P[o + 28] * (1 - dT / 0.8); else if (w < 0.8) m *= 1 - P[o + 28] * (1 - w / 0.8); }
  let r = (P[o + 15] + P[o + 18] * k) * m, g = (P[o + 16] + P[o + 19] * k) * m, bl = (P[o + 17] + P[o + 20] * k) * m;
  if (P[o + 13] !== 0) { const s = GR[(gi + 23171) & 65535]; if (s > 0.5) { const f = (s - 0.5) * P[o + 13] * 150; r += f; g += f; bl += f * 0.9; } }
  if (P[o + 29] !== 0) {   // a bed broken into lenses: it thins to rounded ends and the shale closes round it
    const v = th > 1e-4 ? w / th : 0.5, a = sstep(-0.05, 0.05, FT[ci] - P[o + 29] - (v - 0.5) * (v - 0.5) * 0.8);
    r = P[o + 25] + (r - P[o + 25]) * a; g = P[o + 26] + (g - P[o + 26]) * a; bl = P[o + 27] + (bl - P[o + 27]) * a;
  }
  if (st === CHERT && dT < 0.5) { const f = 1 + 0.3 * (1 - dT / 0.5); r *= f; g *= f; bl *= f; }   // a glassy edge
  if (P[o + 21] !== 0) {
    const ft = FT[ci];
    if (ft > 0.05 && dT < ft + aa) { let a = (ft - dT) / aa + 0.5; a = (a < 0 ? 0 : a > 1 ? 1 : a) * P[o + 21] * (ft < 0.3 ? ft / 0.3 : 1); const fm = 1 + 0.6 * P[o + 12] * gn; r += (P[o + 25] * fm - r) * a; g += (P[o + 26] * fm - g) * a; bl += (P[o + 27] * fm - bl) * a; }
  }
  SO[0] = r; SO[1] = g; SO[2] = bl;
}

/* ================= the ambient record: small things the rock keeps without being asked ================= */
function drawDecor(g, b, d, lwMin) {
  const R = rng32(d.seed), lw = w => Math.max(w, lwMin), base = x => curveAt(b, x) + d.v * b.d;
  g.lineCap = 'round'; g.lineJoin = 'round';
  switch (d.t) {
    case D_STYL: {   // a pressure seam: dark, toothed, running with the bedding; teeth of every size, with quiet stretches between
      const L = d.x1 - d.x0; let x = d.x0, yc = base(x), s = 1, nextB = x + 12, amp = 0.4;
      g.strokeStyle = 'rgba(18,20,19,0.75)'; g.lineWidth = lw(0.4); g.beginPath(); g.moveTo(x, yc);
      while (x < d.x1) {
        if (x >= nextB) { yc = base(x); nextB = x + 12; }
        const e = Math.min(1, Math.min(x - d.x0, d.x1 - x) / (L * 0.12 + 4));
        if (R() < 0.08) amp = 0.15 + 1.5 * R() * R();                       // the seam changes temper along its length
        if (R() < 0.12) { x += 2 + 7 * R(); g.lineTo(x, yc + (R() - 0.5) * 0.25); continue; }   // a quiet stretch
        const a = d.a * e * amp * (0.3 + 1.4 * R()) * (R() < 0.06 ? 2.2 : 1), w = 0.5 + 1.5 * R() * R(); s = -s;
        g.lineTo(x + 0.25 * R(), yc + s * a); x += w; g.lineTo(x, yc + s * a * (0.5 + 0.5 * R()));
      }
      g.stroke(); break;
    }
    case D_HASH: {   // a lens of shell hash: thin curved valves, mostly convex up
      g.lineWidth = lw(0.36);
      for (let i = 0; i < d.n; i++) {
        const dx = (R() + R() - 1), x = d.x + dx * d.w, y = base(x) + (R() - 0.5) * 2 * d.h * (1 - dx * dx), l = 1.1 + 2.6 * R(), c = (R() < 0.78 ? 1 : -1) * (0.35 + 0.8 * R()), sl = (R() - 0.5) * 0.5;
        g.strokeStyle = 'rgba(' + (b.c1[0] + 40 | 0) + ',' + (b.c1[1] + 38 | 0) + ',' + (b.c1[2] + 30 | 0) + ',' + (0.5 + 0.4 * R()).toFixed(2) + ')';
        g.beginPath(); g.moveTo(x - l / 2, y - sl); g.quadraticCurveTo(x, y + c, x + l / 2, y + sl); g.stroke();
      }
      break;
    }
    case D_CONE: {   // an orthocone cut lengthwise: tapering shell, septa, siphuncle, mud in the living chamber
      const L = d.L, w = d.w, pale = 'rgba(' + (b.c1[0] + 40 | 0) + ',' + (b.c1[1] + 38 | 0) + ',' + (b.c1[2] + 30 | 0) + ',';
      g.save(); g.translate(d.x, base(d.x)); g.rotate(d.a); g.scale(d.dir, 1);
      g.beginPath(); g.moveTo(-L / 2, 0); g.lineTo(L / 2, w / 2); g.lineTo(L / 2, -w / 2); g.closePath(); g.fillStyle = pale + '0.16)'; g.fill();
      g.beginPath(); g.moveTo(L * 0.22, w * 0.36); g.lineTo(L / 2, w / 2); g.lineTo(L / 2, -w / 2); g.lineTo(L * 0.22, -w * 0.36); g.closePath(); g.fillStyle = 'rgba(30,34,31,0.3)'; g.fill();
      g.strokeStyle = pale + '0.68)'; g.lineWidth = lw(0.36); g.beginPath(); g.moveTo(L / 2, w / 2); g.lineTo(-L / 2, 0); g.lineTo(L / 2, -w / 2); g.stroke();
      g.strokeStyle = pale + '0.46)'; g.lineWidth = lw(0.3); g.beginPath();
      for (let x = -L / 2 + 2.2, st = 1.5; x < L * 0.22; x += st, st *= 1.09) { const hw = w / 2 * (x + L / 2) / L; g.moveTo(x, -hw); g.quadraticCurveTo(x - hw * 0.7, 0, x, hw); }
      g.moveTo(-L / 2 + 1.5, 0.03 * w); g.lineTo(L * 0.22, -0.12 * w); g.stroke(); g.restore(); break;
    }
    case D_BEL: {    // a belemnite guard: a dark honey bullet with its conical socket
      const L = d.L, w = d.w;
      g.save(); g.translate(d.x, base(d.x)); g.rotate(d.a); g.scale(d.dir, 1);
      g.beginPath(); g.moveTo(L / 2, w / 2); g.lineTo(L / 2 - L * 0.24, 0); g.lineTo(L / 2, -w / 2); g.lineTo(-L / 2 + w * 1.6, -w * 0.46); g.quadraticCurveTo(-L / 2 + w * 0.4, -w * 0.3, -L / 2, 0);
      g.quadraticCurveTo(-L / 2 + w * 0.4, w * 0.3, -L / 2 + w * 1.6, w * 0.46); g.closePath();
      g.fillStyle = 'rgba(88,76,58,0.92)'; g.fill(); g.strokeStyle = 'rgba(146,134,110,0.5)'; g.lineWidth = lw(0.32); g.stroke();
      g.strokeStyle = 'rgba(150,138,112,0.3)'; g.beginPath(); g.moveTo(L / 2 - L * 0.24, 0); g.lineTo(-L / 2 + 0.6, 0); g.stroke(); g.restore(); break;
    }
    case D_PYR: {    // pyrite: tiny brassy cubes, in a streak along a lamina or loose
      for (let i = 0; i < d.n; i++) {
        const dx = R() * 2 - 1, x = d.x + dx * d.w, y = base(x) + (R() - 0.5) * 2 * d.h, s = 0.42 + 0.5 * R() * R(), hot = R() < 0.14;
        g.fillStyle = hot ? 'rgba(214,188,118,0.85)' : 'rgba(168,140,76,' + (0.3 + 0.45 * R()).toFixed(2) + ')'; g.fillRect(x, y, Math.max(s, lwMin * 1.2), Math.max(s * 0.8, lwMin * 1.2));
      }
      break;
    }
    case D_PYL: {    // a broken hairline of pyrite along the sharp base of a black band
      const xh = W / (2 * U) + 20; g.strokeStyle = 'rgba(160,134,74,0.5)'; g.lineWidth = lw(0.34);
      for (let x = -xh + 30 * R(); x < xh;) { const l = 5 + 30 * R() * R(); g.beginPath(); g.moveTo(x, base(x)); g.lineTo(x + l * 0.5, base(x + l * 0.5)); g.lineTo(x + l, base(x + l)); g.stroke(); x += l + 4 + 60 * R() * R(); }
      break;
    }
    case D_BUR: {    // small burrows along the bedding, filled with paler silt
      for (let i = 0; i < d.n; i++) {
        const x = d.x + (R() - 0.5) * 30, y = base(x) + (R() - 0.5) * 1.6;
        g.fillStyle = 'rgba(' + (b.c1[0] + 8) + ',' + (b.c1[1] + 8) + ',' + (b.c1[2] + 6) + ',' + (0.3 + 0.25 * R()).toFixed(2) + ')';
        g.beginPath(); g.ellipse(x, y, 1.4 + 2 * R(), 0.42 + 0.25 * R(), (R() - 0.5) * 0.3, 0, TAU); g.fill();
      }
      break;
    }
    case D_CHON: {   // fine branching burrows piped down from the pale bed above
      g.strokeStyle = 'rgba(96,106,119,0.6)'; g.lineWidth = lw(0.42);
      for (let i = 0; i < d.n; i++) {
        const x = d.x + (R() - 0.5) * 16, y = base(x), a = -Math.PI / 2 + (R() - 0.5) * 1.5, l = d.len * (0.4 + 0.6 * R());
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
        if (R() < 0.6) { const a2 = a + (R() < 0.5 ? -0.7 : 0.7), l2 = l * 0.5; g.moveTo(x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.5); g.lineTo(x + Math.cos(a) * l * 0.5 + Math.cos(a2) * l2, y + Math.sin(a) * l * 0.5 + Math.sin(a2) * l2); }
        g.stroke();
      }
      break;
    }
    case D_DROP: {   // a dropstone
      const y = base(d.x), n = 5 + (R() * 3 | 0); g.beginPath();
      for (let i = 0; i < n; i++) { const a = i / n * TAU, r = d.r * (0.7 + 0.45 * R()); if (i) g.lineTo(d.x + Math.cos(a) * r * 1.2, y + Math.sin(a) * r); else g.moveTo(d.x + r * 1.2, y); }
      g.closePath(); g.fillStyle = 'rgba(116,116,108,0.95)'; g.fill(); g.strokeStyle = 'rgba(40,42,40,0.6)'; g.lineWidth = lw(0.3); g.stroke(); break;
    }
    case D_VEIN: {   // a hairline calcite vein across the bedding
      let x = d.x, y = base(d.x); const n = 3 + (R() * 3 | 0);
      g.strokeStyle = d.pale ? 'rgba(120,120,128,0.3)' : 'rgba(' + (b.c1[0] + 40) + ',' + (b.c1[1] + 40) + ',' + (b.c1[2] + 36) + ',0.3)'; g.lineWidth = lw(0.38); g.beginPath(); g.moveTo(x, y);
      for (let i = 0; i < n; i++) { const l = d.len / n; x += l * d.lean * (0.6 + 0.8 * R()); y += l * (d.pale ? -1 : 1); g.lineTo(x + (R() - 0.5) * 0.8, y); }
      g.stroke(); break;
    }
    case D_CRIN: {   // crinoid ossicles: little rings and short stacked lengths of stem
      g.strokeStyle = 'rgba(' + (b.c1[0] + 36) + ',' + (b.c1[1] + 35) + ',' + (b.c1[2] + 30) + ',0.5)'; g.lineWidth = lw(0.32);
      for (let i = 0; i < d.n; i++) {
        const dx = R() * 2 - 1, x = d.x + dx * d.w, y = base(x) + (R() - 0.5) * 2 * d.h;
        if (R() < 0.55) { const r = 0.55 + 0.4 * R(); g.beginPath(); g.ellipse(x, y, r, r * 0.8, 0, 0, TAU); g.stroke(); g.fillStyle = g.strokeStyle; g.fillRect(x - 0.12, y - 0.12, 0.24, 0.24); }
        else { const a = (R() - 0.5) * 1.2, m = 3 + (R() * 3 | 0), ca = Math.cos(a), sa = Math.sin(a); g.beginPath(); for (let j = 0; j <= m; j++) { const px = x + ca * j * 0.62, py = y + sa * j * 0.62; g.moveTo(px - sa * 0.55, py + ca * 0.55); g.lineTo(px + sa * 0.55, py - ca * 0.55); } g.stroke(); }
      }
      break;
    }
    case D_JOINT: {  // a hairline joint: a fine dark crack across the bedding with a breath of light on one side
      let x = d.x, y = base(d.x); const n = 2 + (R() * 3 | 0), l = d.len / n;
      g.beginPath(); g.moveTo(x, y); for (let i = 0; i < n; i++) { x += l * d.lean * (0.3 + 1.4 * R()) + (R() - 0.5) * 0.5; y += l; g.lineTo(x, y); }
      g.strokeStyle = 'rgba(10,11,11,0.42)'; g.lineWidth = lw(0.32); g.stroke();
      g.save(); g.translate(lwMin * 0.9, 0); g.strokeStyle = 'rgba(' + (b.c1[0] + 30) + ',' + (b.c1[1] + 30) + ',' + (b.c1[2] + 28) + ',0.13)'; g.stroke(); g.restore(); break;
    }
    case D_BITS: {   // fish debris in the diatomite: a few dark amber flecks
      g.strokeStyle = 'rgba(64,50,34,0.5)'; g.lineWidth = lw(0.36);
      for (let i = 0; i < d.n; i++) { const x = d.x + (R() * 2 - 1) * d.w, y = base(x) + (R() - 0.5), l = 0.7 + 1.3 * R(); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y + 0.25, x + l, y); g.stroke(); }
      break;
    }
  }
}

/* ================= the tape ================= */
function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
const mod = (k, n) => ((k % n) + n) % n;
const slotY = (l, k) => (NL[l] - 1 - mod(k, NL[l])) * (TR >> l);
function setTile(k) { const Mm = (k + 0.5) * TM, b = beds[findBed(Mm)], kk = mod(k, NCAP); tT[kk] = b.t0 + b.dur * clamp((Mm - b.B) / b.d, 0, 1); tQ[kk] = b.q; }
function allocTape() {
  RPS = DPR > 1 ? 2 : 1; TR = 8 * RPS; TM = 8 / U; TW = Math.min(4096, Math.round(W * RPS)); SX = TW / W; tapeU = U; tapeW = W;
  const per = Hs / 8; NL[0] = Math.ceil(per * 1.3) + 4; NL[1] = Math.ceil(per * 2.1) + 4; NL[2] = NL[3] = Math.ceil(per * 3.4) + 8;
  for (let l = 0; l < 4; l++) {
    const rows = NL[l] * (TR >> l);
    if (!tapes[l] || tapes[l].width !== TW || tapes[l].height !== rows) { tapes[l] = canvas(TW, rows); tapeX[l] = tapes[l].getContext('2d'); }
    if (!tmpC[l] || tmpC[l].width !== TW || tmpC[l].height !== (TR >> l)) { tmpC[l] = canvas(TW, TR >> l); tmpX[l] = tmpC[l].getContext('2d'); }
  }
  img = tmpX[0].createImageData(TW, TR); CB = new Float32Array(24 * TW); curI = new Int16Array(TW);
  NCAP = NL[3]; tT = new Float64Array(NCAP); tQ = new Float32Array(NCAP); yT = new Float32Array(NCAP); cT = new Float32Array(NCAP);
  buildGrain(RPS);
}
const prof = [0, 0, 0, 0, 0], pending = [];
function renderTile(k) {
  const p0 = performance.now();
  const Mb = k * TM, Mt = Mb + TM, j0 = findBed(Mb - AMAX), j1 = Math.max(j0, findBed(Mt + AMAX)), nb = j1 - j0 + 1, nc = nb + 1;
  if (CB.length < (nc + 1) * TW) CB = new Float32Array((nc + 4) * TW);
  if (FT.length < CB.length) FT = new Float32Array(CB.length);
  if (MOT.length < 2 * TW) MOT = new Float32Array(2 * TW);
  const invS = 1 / (SX * U), rowM = 1 / (RPS * U), gk = 1 / (SX * CV_STEP);
  if (PB.length < nc * NP) PB = new Float64Array((nc + 6) * NP);
  for (let c = 0; c < nc; c++) {   // every boundary that can reach this tile, spread to each column
    const b = c < nb ? beds[j0 + c] : (beds[j1 + 1] || null), row = c * TW;
    if (c < nb) pack(b, c * NP);
    if (!b) { const B = beds[j1].B + beds[j1].d; for (let ix = 0; ix < TW; ix++) CB[row + ix] = B; }
    else { const a = bedCurve(b); for (let ix = 0; ix < TW; ix++) { const g = (ix + 0.5) * gk + 1, i0 = g | 0; CB[row + ix] = a[i0] + (a[i0 + 1] - a[i0]) * (g - i0); } }
    if (c > 0) { const dmin = beds[j0 + c - 1].d * 0.22, p = row - TW; for (let ix = 0; ix < TW; ix++) if (CB[row + ix] < CB[p + ix] + dmin) CB[row + ix] = CB[p + ix] + dmin; }
    if (c < nb && b.fk !== 0) { const iL = 1 / b.fL, s7 = b.sd * 7.1, s3 = b.sd * 3.3; for (let ix = 0; ix < TW; ix++) { const xr = (ix + 0.5 - TW / 2) * invS; FT[row + ix] = b.ft * (1 + b.fv * n1(xr * iL + s7) + 0.3 * n1(xr * 0.83 + s3)); } }   // the film on its top: thickness along the bed
    else if (c < nb && b.gap !== 0) { const s3 = b.sd * 3.1; for (let ix = 0; ix < TW; ix++) { const xr = (ix + 0.5 - TW / 2) * invS; FT[row + ix] = 0.5 + 0.5 * (n1(xr * 0.015 + s3) * 0.7 + n1(xr * 0.051 + b.sd) * 0.3); } }                          // or where its lenses lie
  }
  for (let ix = 0; ix < TW; ix++) { const u = (ix + 0.5 - TW / 2) * invS * 0.36 + 17; MOT[ix] = 2 * cloud(u, Mt * 0.8 + 5) - 1; MOT[TW + ix] = 2 * cloud(u, Mb * 0.8 + 5) - 1; }   // slow mottle: one field through the whole pile
  const p1 = performance.now(); prof[0] += p1 - p0;
  const d = img.data, R0 = k * TR, half = TW / 2;
  for (let ix = 0; ix < TW; ix++) curI[ix] = nb - 1;
  for (let iy = 0; iy < TR; iy++) {
    const M = Mt - (iy + 0.5) * rowM, m1 = M + 0.5 * rowM, m0 = M - 0.5 * rowM, gy = ((R0 + TR - 1 - iy) & 255) << 8, fy = (iy + 0.5) / TR; let p = iy * TW * 4;
    for (let ix = 0; ix < TW; ix++, p += 4) {
      let c = curI[ix]; while (c > 0 && M < CB[c * TW + ix]) c--; curI[ix] = c;
      const ci = c * TW + ix, lo = CB[ci], up = CB[ci + TW], xr = (ix + 0.5 - half) * invS, gi = gy | (ix & 255), mot = MOT[ix] + (MOT[TW + ix] - MOT[ix]) * fy;
      shade(c * NP, ci, xr, M, M - lo, up - lo, gi, rowM, mot);
      let r = SO[0], g = SO[1], bl = SO[2];
      if (up < m1 && c + 1 < nb) { const w = (m1 - up) / rowM; shade((c + 1) * NP, ci + TW, xr, M, 0.01, CB[ci + 2 * TW] - up, gi, rowM, mot); r += (SO[0] - r) * w; g += (SO[1] - g) * w; bl += (SO[2] - bl) * w; }
      else if (lo > m0 && c > 0) { const w = (lo - m0) / rowM, lo0 = CB[ci - TW]; shade((c - 1) * NP, ci - TW, xr, M, lo - lo0 - 0.01, lo - lo0, gi, rowM, mot); r += (SO[0] - r) * w; g += (SO[1] - g) * w; bl += (SO[2] - bl) * w; }
      d[p] = r; d[p + 1] = g; d[p + 2] = bl; d[p + 3] = 255;
    }
  }
  const p2 = performance.now(); prof[1] += p2 - p1;
  for (let i = 0; i < nods.length; i++) {   // concretions: pale or pyritic lenses, a little taller than wide so they are round once the bed has settled
    const n = nods[i]; if (n.M - n.ry * 1.2 > Mt || n.M + n.ry * 1.2 < Mb) continue;
    const x0 = Math.max(0, Math.floor((n.x - n.rx * 1.2) / invS + half)), x1 = Math.min(TW - 1, Math.ceil((n.x + n.rx * 1.2) / invS + half));
    for (let iy = 0; iy < TR; iy++) {
      const dy = (Mt - (iy + 0.5) * rowM - n.M) / n.ry; if (dy < -1.2 || dy > 1.2) continue;
      const gy = ((R0 + TR - 1 - iy + n.sd) & 255) << 8;
      for (let ix = x0; ix <= x1; ix++) {
        const dx = ((ix + 0.5 - half) * invS - n.x) / n.rx, e = dx * dx + dy * dy; if (e > 1.25) continue;
        const a = sstep(1.25, 0.8, e), gn = 1 + 0.06 * GR[gy | (ix & 255)], rim = n.kind ? sstep(0.45, 1.05, e) : e * e * 0.7, lift = 1 + 0.1 * dy * (1 - e), p = (iy * TW + ix) * 4;
        d[p] += ((n.c[0] + (n.rim[0] - n.c[0]) * rim) * gn * lift - d[p]) * a; d[p + 1] += ((n.c[1] + (n.rim[1] - n.c[1]) * rim) * gn * lift - d[p + 1]) * a; d[p + 2] += ((n.c[2] + (n.rim[2] - n.c[2]) * rim) * gn * lift - d[p + 2]) * a;
      }
    }
  }
  const g = tmpX[0]; g.setTransform(1, 0, 0, 1, 0, 0); g.putImageData(img, 0, 0);
  g.setTransform(SX * U, 0, 0, -RPS * U, half, Mt * RPS * U);   // draw the record in rp, y up
  const lwMin = 0.75 / (RPS * U);
  for (let j = j0; j <= j1; j++) { const b = beds[j]; if (b.decor) for (let i = 0; i < b.decor.length; i++) drawDecor(g, b, b.decor[i], lwMin); }
  g.setTransform(1, 0, 0, 1, 0, 0);
  const p3 = performance.now(); prof[2] += p3 - p2;
  storeTile(k);
  prof[3] += performance.now() - p3; prof[4]++;
}
function storeTile(k) {   // keep the tile at four vertical resolutions: a thin old strip is drawn from a copy that was averaged, not skipped through
  for (let l = 0; l < 4; l++) {
    if (l > 0) tmpX[l].drawImage(tmpC[l - 1], 0, 0, TW, TR >> (l - 1), 0, 0, TW, TR >> l);
    if (k > kHead - NL[l]) tapeX[l].drawImage(tmpC[l], 0, slotY(l, k));
  }
}
function shadePending(ms) { const t0 = performance.now(); while (pending.length) { const k = pending.shift(); if (k >= kLow && k <= kHead) renderTile(k); if (performance.now() - t0 > ms) break; } }
/* tile geometry for this instant: where each strip starts below the seabed (css px) and how compacted it is */
function layout() {
  kTop = Math.floor(Mnow / TM); let y = 0, k = kTop;
  for (; k >= kLow; k--) {
    const kk = mod(k, NCAP), c = comp(now - tT[kk], tQ[kk]), mat = (k === kTop ? Mnow - k * TM : TM) * U;
    yT[kk] = y; cT[kk] = c; y += mat * c;
    if (y > Hs + 3) break;
  }
  kBot = Math.max(k, kLow);
}
function yOf(M) { const k = Math.floor(M / TM); if (k > kTop) return sb; if (k < kBot) return 1e9; const kk = mod(k, NCAP); return sb + yT[kk] + ((k === kTop ? Mnow : (k + 1) * TM) - M) * U * cT[kk]; }
function cOf(M) { const k = Math.floor(M / TM); return k > kTop ? 1 : k < kBot ? 0 : cT[mod(k, NCAP)]; }
function Mat(y) {   // the material level at a screen row
  const yr = y - sb; if (yr <= 0) return Mnow;
  for (let k = kTop; k >= kBot; k--) { const kk = mod(k, NCAP), top = k === kTop ? Mnow : (k + 1) * TM, h = (top - k * TM) * U * cT[kk]; if (yr <= yT[kk] + h || k === kBot) return cT[kk] > 1e-5 ? top - (yr - yT[kk]) / (U * cT[kk]) : top; }
  return kBot * TM;
}
/* build everything for the present size: the tape, every tile in view */
function rebuild() {
  const t0 = performance.now();
  allocTape(); stale = false; planAhead();
  kTop = Math.floor(Mnow / TM); kHead = kTop + 1; kLow = 0;
  let y = 0, k = kTop;
  for (; k >= 0 && y <= Hs + 6 && kTop - k < NCAP - 3; k--) { setTile(k); const kk = mod(k, NCAP); y += (k === kTop ? Mnow - k * TM : TM) * U * comp(now - tT[kk], tQ[kk]); }
  kLow = Math.max(k + 1, kHead - NCAP + 1, Math.floor(beds[0].B / TM));
  setTile(kHead);
  pending.length = 0;
  for (let i = kHead; i >= kLow; i--) {   // the upper, legible part now; the deep thin part as plain bands at once, shaded over the next frames (see update)
    const kk = mod(i, NCAP);
    if (i >= kTop - 1 || comp(now - tT[kk], tQ[kk]) >= 0.6) renderTile(i);
    else { const b = beds[findBed((i + 0.5) * TM)], f = 0.42 * b.la * b.tone; tmpX[0].fillStyle = 'rgb(' + ((b.c0[0] + (b.c1[0] - b.c0[0]) * f) | 0) + ',' + ((b.c0[1] + (b.c1[1] - b.c0[1]) * f) | 0) + ',' + ((b.c0[2] + (b.c1[2] - b.c0[2]) * f) | 0) + ')'; tmpX[0].fillRect(0, 0, TW, TR); storeTile(i); pending.push(i); }
  }
  dirtyFrom = 1e9; layout(); spriteStamp++; depthGrad = null;
  fillMs = Math.round(performance.now() - t0);
}

/* ================= fossils ================= */
function addFossil(rec, Mtop, a) {
  const tilt = +rec.tilt || 0, size = Math.max(4, +rec.size || 40), def = T.species && T.species[rec.species], h = +rec.h || size * (def ? def.fossilAspect : 0.4);
  const ext = h * Math.abs(Math.cos(tilt)) + size * Math.abs(Math.sin(tilt));
  const f = { id: nextId++, sp: rec.species, ix: rec.index | 0, n: rec.n || 1, xr: (rec.x - W / 2) / U, M: Mtop - (ext / 2 + 1.5) / U, sz: size / U, hr: h / U, ext: ext / U, flip: !!rec.flip, tilt, ct: Math.cos(-tilt), st: Math.sin(-tilt),
    seed: rec.seed, a, out: false, ok: 0, sw: -1, tOut: 0, main: 0, y: 0, c: 1, vis: false, pos: { x: rec.x, y: sb }, spr: null, stamp: 0 };
  if (f.ix > 0) for (let i = fossils.length - 1; i >= 0 && i > fossils.length - 40; i--) { const m = fossils[i]; if (m.ix === 0 && m.sp === f.sp && m.seed === f.seed) { f.main = m.id; break; } }   // a scattered piece follows its animal
  fossils.push(f); byId.set(f.id, f);
  addBump(f.xr, Mtop, (size * Math.abs(Math.cos(tilt)) + h * Math.abs(Math.sin(tilt))) * 0.56 / U, Math.min(2.6, 0.9 + 0.045 * f.ext), 0, 5 + 0.08 * f.ext, 3);   // later beds drape over it
  if (fossils.length > HOLD_MAX) { const o = fossils.shift(); byId.delete(o.id); }
  return f;
}
function sizeOf(def, scale, R) { let l = def.len * scale; if (T.narrow && l > 1.5) l = 1.5 + (l - 1.5) * 0.6; return Math.min(l, 0.62 * T.front) * (0.92 + 0.16 * R()); }
/* a believable record for rock that was laid before anyone watched: each age's own animals, some through its life, most in the bed under its boundary */
function populate() {
  const R = rnd, sp = T.species || {}, n = AGES.length;
  const put = (d, scale, t, grow) => {
    if (t > now - 3) return;
    const z = -0.4 - 1.1 * R(), size = sizeOf(d, scale, R) * grow * T.pxPerUnit(z), h = size * d.fossilAspect, Mtop = MofTime(t), seed = 1 + (R() * 1e9 | 0), tilt = (R() * 2 - 1) * (d.restView === 'dorsal' ? 0.22 : 0.1);
    let x = 0;
    for (let tries = 0; tries < 10; tries++) {
      x = W * 0.5 + (R() * 2 - 1) * Math.max(20, W * 0.5 - size * 0.42); let clash = false;
      for (let i = fossils.length - 1; i >= 0 && i > fossils.length - 60; i--) { const o = fossils[i]; if (Math.abs(o.xr * U + W / 2 - x) < (o.sz * U + size) * 0.45 && Math.abs(o.M - Mtop) * U < (o.hr * U + h) * 0.6) { clash = true; break; } }
      if (!clash) break;
    }
    const k = d.scatter ? d.scatter.n : 1, flip = R() < 0.5;
    for (let i = 0; i < k; i++) {
      const rec = { species: d.id, x, size, flip, tilt, seed, index: i, n: k, h };
      if (i) { rec.x = clamp(x + (R() * 2 - 1) * d.scatter.spread * size, 6, W - 6); rec.tilt = tilt + (R() * 2 - 1) * 0.7; rec.flip = R() < 0.5; }
      addFossil(rec, Mtop, 1);
    }
  };
  for (let si = 0; si < spans.length; si++) {
    const s = spans[si], A = AGES[s.ai], tDy = s.t0 + A.duration - A.quiet - A.dying, next = AGES[(s.ai + 1) % n].id;
    for (const id in sp) {
      const d = sp[id]; if (!d || d.__dead || !d.ages || d.ages.indexOf(A.id) < 0) continue;
      const ov = d.__age && d.__age[A.id], cn = ov && ov.count ? [].concat(ov.count) : d.count; let c = (cn[0] + (cn.length > 1 ? cn[1] : cn[0])) / 2; if (T.narrow) c = Math.max(1, c * 0.65);
      const scale = ov && ov.scale ? ov.scale : 1, stays = d.ages.indexOf(next) >= 0, nLife = Math.round(c * 0.6 + R() * 0.8), nEnd = stays ? Math.round(c * 0.3) : Math.round(c * 0.8 + R() * 0.8);
      for (let i = 0; i < nLife; i++) put(d, scale, s.t0 + 26 + R() * (tDy - s.t0 - 30), 1);
      for (let i = 0; i < nEnd; i++) put(d, scale, tDy + 8 + R() * 12, R() < 0.3 ? 0.45 + 0.4 * R() : 1);
    }
  }
  fossils.sort((a, b) => a.M - b.M);
}
/* imprint sprites: fine bone-amber line, a soft warm halo and a faint darkening of the stone, cached per (species, piece, size bucket) */
function blurInto(dst, src, w, h, passes) {
  let s = src, sw = w, sh = h;
  const a = canvas(Math.ceil(w / 2), Math.ceil(h / 2)), ax = a.getContext('2d'), b = canvas(Math.ceil(w / 4), Math.ceil(h / 4)), bx = b.getContext('2d');
  ax.drawImage(s, 0, 0, sw, sh, 0, 0, a.width, a.height); bx.drawImage(a, 0, 0, a.width, a.height, 0, 0, b.width, b.height);
  ax.clearRect(0, 0, a.width, a.height); ax.drawImage(b, 0, 0, b.width, b.height, 0, 0, a.width, a.height);
  const g = dst.getContext('2d'); for (let i = 0; i < passes; i++) g.drawImage(a, 0, 0, a.width, a.height, 0, 0, w, h);
}
function makeSprite(sp, ix, S) {
  const def = T.species && T.species[sp], asp = def ? def.fossilAspect : 0.4, pad = 10, cw = S + 2 * pad, ch = Math.max(8, S * Math.max(asp, 0.08) * 1.16) + 2 * pad;
  const dens = Math.min(DPR, 1200 / cw), pw = Math.ceil(cw * dens), ph = Math.ceil(ch * dens);
  const line = canvas(pw, ph), g = line.getContext('2d'); g.setTransform(dens, 0, 0, dens, pw / 2, ph / 2); g.strokeStyle = '#' + ('00000' + T.palette.fossil.toString(16)).slice(-6); g.globalAlpha = 0.86;
  let ok = false; try { ok = T.life && T.life.fossil(g, sp, S, clamp(S / 170, 0.7, 1.05), ix); } catch (err) { ok = false; }
  if (!ok) { g.lineWidth = 1; g.beginPath(); g.ellipse(0, 0, S * 0.46, S * 0.1, 0, 0, TAU); g.stroke(); }     // an unknown species still leaves a mark
  const under = canvas(pw, ph), ug = under.getContext('2d'); blurInto(under, line, pw, ph, 3);
  ug.globalCompositeOperation = 'source-in'; ug.fillStyle = 'rgb(9,7,5)'; ug.fillRect(0, 0, pw, ph); ug.globalCompositeOperation = 'source-over';
  ug.setTransform(pw / 2, 0, 0, ph / 2, pw / 2, ph / 2); const rg = ug.createRadialGradient(0, 0, 0, 0, 0, 1); rg.addColorStop(0, 'rgba(8,6,4,0.2)'); rg.addColorStop(0.6, 'rgba(8,6,4,0.12)'); rg.addColorStop(1, 'rgba(8,6,4,0)');
  ug.fillStyle = rg; ug.fillRect(-1, -1, 2, 2);
  const glow = canvas(pw, ph), gg = glow.getContext('2d'); blurInto(glow, line, pw, ph, 2); gg.globalCompositeOperation = 'source-in'; gg.fillStyle = '#' + ('00000' + T.palette.amber.toString(16)).slice(-6); gg.fillRect(0, 0, pw, ph);
  const cv = canvas(pw, ph), cg = cv.getContext('2d'); cg.drawImage(under, 0, 0); cg.globalAlpha = 0.2; cg.drawImage(glow, 0, 0); cg.globalAlpha = 1; cg.drawImage(line, 0, 0);
  return { cv, line, under, glow, cw, ch, S, px: pw * ph * 4, used: frameNo, dead: false };
}
function spriteFor(f) {
  if (f.spr && f.stamp === spriteStamp && !f.spr.dead) { f.spr.used = frameNo; return f.spr; }
  const size = f.sz * U, bk = Math.ceil(Math.log(size) / Math.log(1.14)), key = f.sp + '|' + f.ix + '|' + bk;
  let s = sprites.get(key);
  if (!s) {
    if (builtThisFrame >= 5 && frameNo > 2) return null; builtThisFrame++;
    s = makeSprite(f.sp, f.ix, Math.pow(1.14, bk)); sprites.set(key, s); spritePx += s.px;
    const budget = T.narrow ? SPRITE_BUDGET_NARROW : SPRITE_BUDGET;
    if (spritePx > budget) for (const [k2, o] of sprites) { if (spritePx <= budget * 0.8) break; if (o.used < frameNo - 30) { o.dead = true; spritePx -= o.px; sprites.delete(k2); } }
  }
  f.spr = s; f.stamp = spriteStamp; s.used = frameNo; return s;
}

/* ================= remembering ================= */
function spanAt(M) { for (let i = spans.length - 1; i >= 0; i--) if (spans[i].M0 <= M) return i; return 0; }
function spanTop(i) { return i + 1 < spans.length ? spans[i + 1].M0 : Mnow; }
const pick = { M0: 0, M1: 0, uid: 0, idx: 0, id: '' };
function bandAround(y) {   // the band a finger covers at row y: a run of beds one finger tall inside one age, or the whole age where it has grown thin
  const fh = T.narrow ? FINGER_NARROW : FINGER, yy = clamp(y, sb + 2, sb + Hs - 2), M = Mat(yy), si = spanAt(M), s = spans[si], sTop = Math.min(spanTop(si), Mnow), sBot = Math.max(s.M0, kBot * TM);
  const y0 = yOf(sTop), y1 = Math.min(sb + Hs, yOf(sBot));
  pick.uid = s.uid; pick.idx = spanAt(Mnow) - si; pick.id = s.id;
  if (y1 - y0 <= fh * 1.35) { pick.M0 = sBot; pick.M1 = sTop; return; }
  const c = clamp(yy, y0 + fh / 2, y1 - fh / 2); pick.M1 = Mat(c - fh / 2); pick.M0 = Mat(c + fh / 2);
}
const inBand = (f, M0, M1) => f.M >= M0 - 1.5 && f.M <= M1 + 1.5 && f.a > 0.6;
function chooseBand(x, y) {
  let any = false;
  if (y > sb) { bandAround(y); for (let i = 0; i < fossils.length; i++) { const f = fossils[i]; if (f.ix === 0 && inBand(f, pick.M0, pick.M1)) { any = true; break; } } }
  if (!any) {   // the water, or barren stone: the nearest stratum that keeps something
    let best = null, bd = 1e9; const yy = Math.max(y, sb);
    for (let i = 0; i < fossils.length; i++) { const f = fossils[i]; if (f.ix !== 0 || f.a < 0.6 || f.y > sb + Hs - 2) continue; const d = Math.abs(f.y - yy) + Math.abs(f.xr * U + W / 2 - x) * 0.04; if (d < bd) { bd = d; best = f; } }
    if (best) bandAround(best.y); else if (y <= sb) bandAround(sb + (T.narrow ? FINGER_NARROW : FINGER) * 0.5);
  }
}
function remember(x, y) {
  if (!ready || !beds.length) return;
  chooseBand(x, y);
  const same = bandA.lvl > 0.02 && bandA.uid === pick.uid && pick.M0 < bandA.M1 && pick.M1 > bandA.M0;
  if (!same && bandA.lvl > bandB.lvl) { bandB.M0 = bandA.M0; bandB.M1 = bandA.M1; bandB.x = bandA.x; bandB.tx = bandA.tx; bandB.lvl = bandA.lvl; bandB.tgt = 0; bandB.uid = bandA.uid; bandA.lvl = 0; }
  bandA.M0 = pick.M0; bandA.M1 = pick.M1; bandA.uid = pick.uid; bandA.tx = x; if (!same) bandA.x = x; bandA.tgt = 1; bandIdx = pick.idx;
  const cap = T.narrow ? WAKE_NARROW : WAKE_MAX, c = [];
  for (let i = 0; i < fossils.length; i++) { const f = fossils[i]; if (f.ix === 0 && inBand(f, pick.M0, pick.M1) && f.y < sb + Hs) c.push(f); }
  c.sort((a, b) => (a.out === b.out ? Math.abs(a.xr * U + W / 2 - x) - Math.abs(b.xr * U + W / 2 - x) : a.out ? -1 : 1));   // those already out stay out; then nearest the finger
  const list = [];
  for (let i = 0; i < c.length && i < cap; i++) { const f = c[i]; f.out = true; f.tOut = T.rt; f.sw = -1; list.push({ id: f.id, species: f.sp, x: f.pos.x, y: f.y, size: f.sz * U, flip: f.flip, tilt: f.tilt, seed: f.seed, index: 0 }); }
  lastWake = T.t; dwell = 0;
  T.emit('wake', { fossils: list, band: { x, y0: Math.max(sb, yOf(pick.M1)), y1: Math.min(sb + Hs, yOf(pick.M0)), age: pick.id, index: pick.idx } });
}
function clearBands() { bandA.lvl = bandA.tgt = bandB.lvl = bandB.tgt = 0; bandIdx = -1; }

/* ================= reset: an empty first sea over old rock, or a section already full of history ================= */
function reset(history, agesBack) {
  beds.length = 0; spans.length = 0; nods.length = 0; bumps.length = 0; brights.length = 0; fossils.length = 0; byId.clear(); clearBands();
  cur = 0; plan.g = null; plan.M = 0;
  const n = AGES.length; let i = T.age.i, back = T.age.time;
  if (history) { const want = agesBack === undefined ? 9 : agesBack; for (let c = 0; c < want && back < 1000; c++) { i = (i - 1 + n) % n; back += AGES[i].duration; } }
  plan.ai = -1; plan.t = now - back - 1; plan.s = 0; TM = 8 / U;
  addBed(basementBed(), 900, 1, 0);
  plan.ai = i; plan.s = 0; plan.t = now - back;
  planAhead();
  if (history) populate();
  rebuild(); lastFillT = T.t; lastFillAge = T.age.id;
  const b = AGES[T.age.i].rock.base; top.r = parseInt(b.slice(1, 3), 16); top.g = parseInt(b.slice(3, 5), 16); top.b = parseInt(b.slice(5, 7), 16); top.key = -1;
}

/* ================= drawing ================= */
function makeSprites() {
  glowCv = canvas(64, 64); let g = glowCv.getContext('2d'), rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  rg.addColorStop(0, 'rgba(240,194,122,0.55)'); rg.addColorStop(0.35, 'rgba(240,194,122,0.2)'); rg.addColorStop(1, 'rgba(240,194,122,0)'); g.fillStyle = rg; g.fillRect(0, 0, 64, 64);
  glintCv = canvas(32, 8); g = glintCv.getContext('2d'); g.setTransform(16, 0, 0, 4, 16, 4); rg = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  rg.addColorStop(0, 'rgba(226,196,146,0.9)'); rg.addColorStop(0.4, 'rgba(217,185,138,0.35)'); rg.addColorStop(1, 'rgba(217,185,138,0)'); g.fillStyle = rg; g.fillRect(-1, -1, 2, 2);
  /* the remembering glow: brightest near the finger, a floor along the whole bed, feathered above and below */
  const mk = (rgb) => { const c = canvas(256, 48), q = c.getContext('2d'), im = q.createImageData(256, 48), d = im.data;
    for (let y = 0; y < 48; y++) for (let x = 0; x < 256; x++) { const u = (x - 127.5) / 127.5, v = (y + 0.5) / 48, a = (0.26 + 0.74 * Math.exp(-u * u / 0.05)) * sstep(0, 0.3, v) * sstep(1, 0.7, v) * sstep(1, 0.85, Math.abs(u)), p = (y * 256 + x) * 4; d[p] = rgb[0]; d[p + 1] = rgb[1]; d[p + 2] = rgb[2]; d[p + 3] = a * 255; }
    q.putImageData(im, 0, 0); return c; };
  bandCv = mk([126, 100, 60]); bandCv2 = mk([240, 194, 122]);
  lipCv = canvas(1, 8); g = lipCv.getContext('2d'); const im = g.createImageData(1, 8); for (let y = 0; y < 8; y++) { const a = 1 - y / 8; im.data[y * 4 + 3] = 255 * 0.34 * a * a; } g.putImageData(im, 0, 0);
}
function drawBand(b) {
  if (b.lvl < 0.004) return;
  const y0 = Math.max(sb - 4, yOf(b.M1)), y1 = Math.min(sb + Hs + 4, yOf(b.M0)); if (y1 <= y0) return;
  const f = Math.max(7, (y1 - y0) * 0.3), span = Math.max(W, 760) * 1.05, lv = b.lvl * b.lvl * (3 - 2 * b.lvl);
  ctx.globalCompositeOperation = 'color-dodge'; ctx.globalAlpha = lv * 0.8; ctx.drawImage(bandCv, b.x - span, y0 - f, span * 2, y1 - y0 + 2 * f);     // light along the bedding: pale laminae take it first
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = lv * 0.13; ctx.drawImage(bandCv2, b.x - span, y0 - f, span * 2, y1 - y0 + 2 * f);
}
const bandLight = (b, f) => (b.lvl > 0.004 && f.M >= b.M0 - 1.5 && f.M <= b.M1 + 1.5) ? b.lvl * (0.5 + 0.5 * Math.exp(-Math.pow((f.pos.x - b.x) / (0.3 * Math.max(W, 700)), 2))) : 0;
function draw() {
  const D = DPR, x = ctx; frameNo++; builtThisFrame = 0;
  x.setTransform(D, 0, 0, D, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  x.clearRect(0, sb - 1, W, Hs + 2);
  x.save(); x.beginPath(); x.rect(0, sb, W, Hs); x.clip();
  /* 1. the rock: one strip per tile, oldest first, each overlapping the one beneath by a device pixel so no seam can open */
  const sU = U / tapeU, dx = W / 2 - tapeW / 2 * sU, dw = tapeW * sU, ov = 1 / D + 0.05;
  for (let k = kBot; k <= kTop; k++) {
    const kk = mod(k, NCAP), c = cT[kk], frac = k === kTop ? (Mnow - k * TM) / TM : 1, h = frac * TM * U * c; if (h <= 0.001) continue;
    let l = c >= 0.62 ? 0 : c >= 0.31 ? 1 : c >= 0.155 ? 2 : 3; while (l < 3 && k <= kHead - NL[l]) l++;
    if (k <= kHead - NL[l]) continue;
    const rows = TR >> l, sh = frac * rows, sy = slotY(l, k) + rows - sh, per = rows / (TM * U * c), ml = mod(k, NL[l]);   // per: source rows per css px
    const below = Math.min(ov * per, ml * rows, Math.max(0, k - Math.max(kBot, kHead - NL[l] + 1)) * rows);   // older rock drawn into the overlap, where the tape holds it contiguously
    let above = 0;
    if (k === kTop) above = Math.min(2, rows - sh + (ml !== NL[l] - 1 && k + 1 <= kHead ? rows : 0));   // and a little of what is still to come, hidden by the clip, so the seabed edge samples cleanly
    x.drawImage(tapes[l], 0, sy - above, TW, sh + above + below, dx, sb + yT[kk] - above / per, dw, h + above / per + ov);
  }
  /* 2. depth: the pile darkens as it goes down */
  if (!depthGrad) { depthGrad = x.createLinearGradient(0, sb, 0, sb + Hs); depthGrad.addColorStop(0, 'rgba(4,5,7,0)'); depthGrad.addColorStop(0.5, 'rgba(4,5,7,0.13)'); depthGrad.addColorStop(1, 'rgba(4,5,7,0.36)'); }
  x.fillStyle = depthGrad; x.fillRect(0, sb, W, Hs);
  /* 3. the one bright line */
  for (let i = 0; i < brights.length; i++) drawBright(brights[i]);
  /* 4. remembering: the band's glow */
  drawBand(bandB); drawBand(bandA);
  x.globalCompositeOperation = 'source-over';
  /* 5. imprints */
  const cap = T.narrow ? DRAW_NARROW : DRAW_MAX; let n = 0, nl = 0;
  for (let i = fossils.length - 1; i >= 0; i--) {
    const f = fossils[i]; f.vis = false; if (f.y > sb + Hs + 1 || f.a <= 0.002) continue;
    const px = f.pos.x, size = f.sz * U; if (px < -size || px > W + size) continue;
    const c = f.c, fade = f.a * f.a * (3 - 2 * f.a), yr = (f.y - sb) / Hs, dim = fade * (1 - 0.58 * sstep(0.03, 0.95, yr)), gk = sstep(0.1, 0.045, c);
    if (gk > 0.01) { const gw = Math.max(5, size * 0.5); x.setTransform(D, 0, 0, D, 0, 0); x.globalAlpha = dim * gk * (0.75 + 0.5 * bandLight(bandA, f)); x.drawImage(glintCv, px - gw / 2, f.y - 1.1, gw, 2.2); }   // deep down: a glint in a hairline band
    if (gk > 0.99 || n >= cap) continue;
    const s = spriteFor(f); if (!s) continue;
    const sq = c >= 0.16 ? Math.max(0.4, Math.pow(c, 0.7)) : 0.4 * c / 0.16, kS = size / s.S, fx = f.flip ? -1 : 1, al = dim * (1 - gk);
    x.setTransform(D * f.ct * fx * kS, D * sq * f.st * fx * kS, -D * f.st * kS, D * sq * f.ct * kS, D * px, D * f.y);
    if (f.ok > 0.004) { x.globalAlpha = al * (1 - 0.45 * f.ok); x.drawImage(s.under, -s.cw / 2, -s.ch / 2, s.cw, s.ch); x.globalAlpha = al * (1 - 0.8 * f.ok); x.drawImage(s.line, -s.cw / 2, -s.ch / 2, s.cw, s.ch); }   // its ghost is out: a faint hollow
    else { x.globalAlpha = al; x.drawImage(s.cv, -s.cw / 2, -s.ch / 2, s.cw, s.ch); }
    f.vis = true; n++;
    if (nl < lit.length && (f.sw >= 0 || bandA.lvl > 0.004 || bandB.lvl > 0.004 || f.a < 1)) lit[nl++] = i;
  }
  nDrawn = n;
  x.globalCompositeOperation = 'lighter';
  for (let j = 0; j < nl; j++) {   // light on the imprints: the band's, the swell of a ghost come home, the first warmth of a fresh burial
    const f = fossils[lit[j]], s = f.spr; if (!s || s.dead) continue;
    let g = Math.max(bandLight(bandA, f), bandLight(bandB, f)) * 0.75 * (1 - 0.7 * f.ok);
    if (f.sw >= 0) { const u = f.sw / 1.1; g += u * Math.exp(1 - u) * 0.95; }
    if (f.a < 1) g += 0.35 * Math.sin(Math.PI * f.a);
    if (g < 0.01) continue;
    const size = f.sz * U, c = f.c, sq = c >= 0.16 ? Math.max(0.4, Math.pow(c, 0.7)) : 0.4 * c / 0.16, kS = size / s.S, fx = f.flip ? -1 : 1, yr = (f.y - sb) / Hs, dim = (1 - 0.4 * sstep(0.05, 1, yr)) * (1 - sstep(0.1, 0.045, c));
    x.setTransform(D * f.ct * fx * kS, D * sq * f.st * fx * kS, -D * f.st * kS, D * sq * f.ct * kS, D * f.pos.x, D * f.y);
    x.globalAlpha = Math.min(1, g * dim); x.drawImage(s.glow, -s.cw / 2, -s.ch / 2, s.cw, s.ch);
    x.globalAlpha = Math.min(1, g * dim * 0.5); x.drawImage(s.line, -s.cw / 2, -s.ch / 2, s.cw, s.ch);
  }
  x.setTransform(D, 0, 0, D, 0, 0);
  /* 6. ghosts travelling inside the stone */
  const mo = T.life && T.life.motes;
  if (mo) for (let i = 0; i < mo.length; i++) { const m = mo[i]; if (!m.on) continue; const r = Math.max(22, m.size * 0.6); x.globalAlpha = clamp(0.2 + 0.8 * m.k, 0, 1) * 0.8; x.drawImage(glowCv, m.x - r, m.y - r * 0.7, r * 2, r * 1.4); }
  /* 7. the seabed: fresh sediment takes the colour of the bed above, a soft dark contact, a faint lip of light on the cut edge */
  x.globalCompositeOperation = 'source-over';
  const key = (top.r | 0) << 16 | (top.g | 0) << 8 | (top.b | 0); if (key !== top.key) { top.key = key; top.css = 'rgb(' + (top.r | 0) + ',' + (top.g | 0) + ',' + (top.b | 0) + ')'; }
  x.fillStyle = top.css; for (let i = 0; i < 5; i++) { const a = 1 - i / 5; x.globalAlpha = 0.5 * a * a; x.fillRect(0, sb + i, W, 1); }
  x.globalAlpha = 1; x.drawImage(lipCv, 0, sb + 1, W, 9);
  x.globalAlpha = 0.2; x.fillStyle = 'rgb(232,218,192)'; x.fillRect(0, sb, W, 1);
  x.globalAlpha = 1; x.restore();
}
function drawBright(b) {   // the K-Pg hairline: thin, pale, faintly luminous, following its own bedding all the way down
  if (b.B > Mnow) return;
  const Mm = b.B + b.d * 0.5, y = yOf(Mm); if (y > sb + Hs + 2) return;
  const cv = bedCurve(b), c = cOf(Mm), sc = U * c, yr = (y - sb) / Hs, a = sstep(0, 2.5, Mnow - b.B - b.d) * (0.6 - 0.28 * yr), x = ctx, wl = clamp(b.d * sc, 0.7, 1.25), y0 = y + (b.B + b.d * 0.5) * sc;
  if (a < 0.01) return;
  x.beginPath(); for (let i = 0; i < cvN; i++) { const yy = y0 - cv[i] * sc; if (i) x.lineTo((i - 1) * CV_STEP, yy); else x.moveTo(-CV_STEP, yy); }
  x.globalCompositeOperation = 'lighter'; x.lineJoin = 'round';
  x.strokeStyle = 'rgb(255,232,190)'; x.globalAlpha = a * 0.09; x.lineWidth = wl + 4.5; x.stroke();
  x.globalAlpha = a * 0.15; x.lineWidth = wl + 1.6; x.stroke();
  x.strokeStyle = 'rgb(255,244,222)'; x.globalAlpha = a * 0.6; x.lineWidth = wl; x.stroke();
  x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
}

/* ================= the module ================= */
function measure() {
  const w0 = W, u0 = U; W = T.W; Hs = T.sectionH; sb = T.seabedPx; U = Math.max(0.2, Hs / HREF); DPR = T.dpr || 1;
  if (W !== w0 || U !== u0 || !cvN) { cvN = Math.ceil(W / CV_STEP) + 4; cvStamp++; }
}
function ease(v, t, dt, up, down) { return v + (t - v) * (1 - Math.exp(-dt / (t > v ? up : down))); }

T.strata = {
  /* life hands over a body the silt has covered: rec { species, x, size, flip, tilt, seed, index, n, y, h, z }; returns the fossil's id */
  bury(rec) {
    if (!ready || !rec) return 0;
    const f = addFossil(rec, Mnow, 0); dirtyFrom = Math.min(dirtyFrom, kTop); f.y = yOf(f.M); f.pos.y = f.y; return f.id;
  },
  where(id) { const f = byId.get(id); return f && f.y <= sb + Hs ? f.pos : null; },
  layerAt(y) {
    if (!ready || !(y >= sb) || y > sb + Hs) return null;
    const M = Mat(y), b = beds[findBed(M)], si = spanAt(M), s = spans[si]; let n = 0;
    const M1 = Math.min(spanTop(si), Mnow), M0 = Math.max(s.M0, kBot * TM); for (let i = 0; i < fossils.length; i++) if (fossils[i].M >= M0 && fossils[i].M <= M1) n++;
    return { age: s.id, name: s.name, i: s.ai, index: spanAt(Mnow) - si, rock: AGES[s.ai].rock.name, boundary: b.bd === 1, barren: b.bd === 2, y0: Math.max(sb, yOf(b.B + b.d)), y1: Math.min(sb + Hs, yOf(b.B)),
      ageY0: Math.max(sb, yOf(M1)), ageY1: Math.min(sb + Hs, yOf(M0)), depth: (y - sb) / Hs, compaction: cOf(M), buried: now - timeOfM(M), fossils: n };
  },
  count() { return fossils.length; }
};

T.register({
  name: 'strata',
  init(T) {
    ctx = document.getElementById('rock').getContext('2d');
    AGES = T.ages; WHEEL = 0;
    for (let i = 0; i < AGES.length; i++) { const A = AGES[i], cmp = A.rock && A.rock.compact !== undefined ? A.rock.compact : 0.7; WHEEL += A.duration; ROCKQ[A.id] = lerp(Q_HARD, Q_SOFT, clamp((cmp - 0.4) / 0.6, 0, 1)); RATE[A.id] = rateFor(ROCKQ[A.id], A.duration); if (!ROCK[A.id]) ROCK[A.id] = ROCK.cambrian; }
    makeSprites();
    T.on('age', e => { if (e.jump && ready && !(lastFillT === T.t && lastFillAge === e.id)) { measure(); reset(true); } });
    T.on('remember', e => remember(e.x, e.y));
    T.on('release', () => { bandA.tgt = 0; bandB.tgt = 0; });
    T.on('home', e => { const f = byId.get(e.id); if (f && f.out) { f.out = false; f.sw = 0; } });
    const D = T.debug || (T.debug = {});
    D.strata = {
      fill(ages) { measure(); reset(true, ages); shadePending(1e9); return D.strata.info(); },
      buryTest(n, species) {
        const ids = Object.keys(T.species || {}), out = [];
        for (let i = 0; i < (n || 6); i++) {
          const id = species || ids[(rnd() * ids.length) | 0], d = T.species[id]; if (!d) continue;
          const size = sizeOf(d, 1, rnd) * T.pxPerUnit(-1), k = d.scatter ? d.scatter.n : 1, x = W * (0.08 + 0.84 * (i + 0.5) / (n || 6)), seed = 1 + (rnd() * 1e9 | 0), tilt = (rnd() * 2 - 1) * 0.12;
          for (let j = 0; j < k; j++) out.push(T.strata.bury({ species: id, x: j ? x + (rnd() * 2 - 1) * d.scatter.spread * size : x, size, flip: rnd() < 0.5, tilt: j ? tilt + (rnd() * 2 - 1) * 0.7 : tilt, seed, index: j, n: k, y: sb - 8, h: size * d.fossilAspect, z: -1 }));
        }
        return out;
      },
      info() {
        const sp = []; for (let i = spans.length - 1; i >= 0; i--) { if (spans[i].M0 > Mnow) continue; const y0 = yOf(Math.min(spanTop(i), Mnow)), y1 = Math.min(sb + Hs, yOf(Math.max(spans[i].M0, kBot * TM))); if (y0 >= sb + Hs) break; sp.push(spans[i].id + ' ' + ((y1 - y0) / Hs * 100).toFixed(1) + '%'); }
        let out = 0; for (let i = 0; i < fossils.length; i++) if (fossils[i].out) out++;
        return { laminae: beds.length - 0, fossils: fossils.length, drawn: nDrawn, out, ages: sp, tiles: kTop - kBot + 1, tape: TW + 'x' + TR + ' rps ' + RPS, sprites: sprites.size, spriteMpx: +(spritePx / 4e6).toFixed(2), bumps: bumps.length, nodules: nods.length, pending: pending.length, prof: prof.map(v => Math.round(v)), tileMs: +lastTileMs.toFixed(2), drawMs: +drawMs.toFixed(2), fillMs, now: +now.toFixed(1) };
      },
      flush() { if (stale) rebuild(); shadePending(1e9); return fillMs; },
      bench(n, back) { const k = kTop - (back || 0), p = prof.slice(), t0 = performance.now(); for (let i = 0; i < (n || 20); i++) renderTile(k); const ms = (performance.now() - t0) / (n || 20); return { ms: +ms.toFixed(2), nsPerPx: Math.round(ms * 1e6 / (TW * TR)), split: prof.map((v, i) => +((v - p[i]) / (n || 20)).toFixed(2)), rock: beds[findBed((k + 0.5) * TM)].st }; },
      beds, spans, fossils
    };
  },
  resize(T) {
    const first = !ready; measure(); depthGrad = null;
    if (first) { ready = true; reset(!!(T.opening && T.opening.jump)); }
    else if (W !== tapeW || Math.abs(U - tapeU) > 1e-6 || (DPR > 1 ? 2 : 1) !== RPS) { stale = true; staleAt = T.rt; for (let i = 0; i < fossils.length; i++) fossils[i].pos.x = fossils[i].xr * U + W / 2; }
    layout(); place(0); draw();
  },
  update(dt, T) {
    if (!ready) return;
    now += T.ddt;
    if (stale && T.rt - staleAt > 0.25) rebuild();
    /* the pile: lay sediment, keep the plan a little ahead of the present, notice when the clock was moved by hand */
    locate();
    { const b = beds[cur]; if (b.ai >= 0) { let e = wheelPos(b.ai, b.s0 + (now - b.t0)) - wheelPos(T.age.i, T.age.time); e -= Math.round(e / WHEEL) * WHEEL; if (Math.abs(e) > 0.75) replan(); } }
    planAhead();
    const kt = Math.floor(Mnow / TM), wantHead = Mnow - kt * TM > TM - 2.5 ? kt + 1 : kt;
    if (wantHead > kHead || dirtyFrom <= kHead) {
      const t0 = performance.now();
      for (let k = Math.min(dirtyFrom, kHead + 1); k <= Math.max(kHead, wantHead); k++) { if (k > kHead) { kHead = k; setTile(k); } renderTile(k); }
      dirtyFrom = 1e9; lastTileMs = performance.now() - t0;
    }
    layout();
    if (kBot > kLow) {   // what has passed under the plinth is forgotten
      kLow = kBot; const Mb = kLow * TM - AMAX - TM; let n = 0; while (n < cur - 1 && beds[n].B + beds[n].d < Mb) n++;
      if (n >= 12) { beds.splice(0, n); cur -= n; }
      while (spans.length > 1 && spans[1].M0 < Mb) spans.shift();
      for (let i = nods.length - 1; i >= 0; i--) if (nods[i].M < Mb - 8) nods.splice(i, 1);
      for (let i = bumps.length - 1; i >= 0; i--) if (bumps[i].M < Mb - 30) bumps.splice(i, 1);
      for (let i = brights.length - 1; i >= 0; i--) if (brights[i].B < Mb) brights.splice(i, 1);
    }
    place(dt);
    /* remembering: the glow eases in and ebbs; it follows a finger that moves, and wakes another stratum only when the finger has settled on it */
    bandA.lvl = ease(bandA.lvl, bandA.tgt, dt, 1.0, 2.4); bandB.lvl = ease(bandB.lvl, bandB.tgt, dt, 1.0, 2.0);
    if (bandA.tgt === 0 && bandA.lvl < 0.004) bandIdx = -1;
    const hd = T.hold;
    if (hd && hd.on && bandA.tgt > 0) {
      bandA.tx = hd.x;
      if (!hd.auto && hd.y > sb + 2) { const M = Mat(hd.y), pad = (bandA.M1 - bandA.M0) * 0.2; if (M < bandA.M0 - pad || M > bandA.M1 + pad) { dwell += dt; if (dwell > 0.7 && T.t - lastWake > 1.8) remember(hd.x, hd.y); } else dwell = 0; }
    }
    bandA.x = ease(bandA.x, bandA.tx, dt, 0.5, 0.5);
    /* the fresh top takes the colour of the present age's bed */
    { const A = AGES[T.age.i].rock.base, k = 1 - Math.exp(-T.ddt / 5); top.r += (parseInt(A.slice(1, 3), 16) - top.r) * k; top.g += (parseInt(A.slice(3, 5), 16) - top.g) * k; top.b += (parseInt(A.slice(5, 7), 16) - top.b) * k; }
    if (T.drawing && pending.length) shadePending(7);
    if (T.drawing) { const t0 = performance.now(); draw(); drawMs += (performance.now() - t0 - drawMs) * 0.1; }
  },
  stats() { return beds.length + ' laminae, ' + fossils.length + ' fossils, band ' + (bandIdx < 0 ? '-' : bandIdx); }
});
/* fossils ride their material: position, compaction, fading in, the hollow while a ghost is out, the swell when it comes home */
function place(dt) {
  let dead = 0; const fade = T.life && T.life.BURY_FADE ? T.life.BURY_FADE : 3;
  for (let i = 0; i < fossils.length; i++) {
    const f = fossils[i]; f.y = yOf(f.M); f.c = cOf(f.M); f.pos.y = f.y;
    if (f.y > sb + Hs + 0.5) { f.dead = true; dead++; continue; }
    if (f.a < 1) f.a = Math.min(1, f.a + T.ddt / fade);
    let out = f.out; if (f.main) { const m = byId.get(f.main); out = !!(m && m.out); if (m && m.sw >= 0 && f.sw < 0 && f.ok > 0.3) f.sw = 0; }
    if (f.out && T.rt - f.tOut > 150) { f.out = false; f.sw = 0; }   // a ghost that never came home: the stone closes anyway
    f.ok = ease(f.ok, out ? 1 : 0, dt, 0.7, 1.3);
    if (f.sw >= 0) { f.sw += dt; if (f.sw > 10) f.sw = -1; }
  }
  if (dead) { let j = 0; for (let i = 0; i < fossils.length; i++) { const f = fossils[i]; if (f.dead) byId.delete(f.id); else fossils[j++] = f; } fossils.length = j; }
}
})();
