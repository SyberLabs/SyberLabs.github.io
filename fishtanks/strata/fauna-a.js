/* Strata fauna A: charnia, dickinsonia (Ediacaran) and anomalocaris (Cambrian).
   Each is one Tank.defineSpecies (API.md): a body of glass and fine line built in the unit frame, its own way of moving,
   a rest pose, and an imprint drawn from the same tables as the body. Notes for the integrator: NOTES-fauna-a.md. */
(function () {
'use strict';
const T = window.Tank; if (!T || !T.defineSpecies) return;
const PI = Math.PI, TAU = PI * 2, rnd = Math.random;
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const lerp = (a, b, k) => a + (b - a) * k;
const ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const dynAttr = (n, k) => { const a = new T.THREE.BufferAttribute(new Float32Array(n * k), k); a.setUsage(T.THREE.DynamicDrawUsage); return a; };
const shared = o => { o.userData.shared = true; return o; };
function lineSet(n, opacity, col) {   // a LineSegments with its own dynamic positions; light per vertex if `col` is given
  const THREE = T.THREE, g = new THREE.BufferGeometry(); g.setAttribute('position', dynAttr(n, 3));
  const m = T.line(col ? 0xffffff : T.palette.bone, opacity);
  if (col) { g.setAttribute('color', new THREE.BufferAttribute(col.slice(), 3)); m.vertexColors = true; }
  const o = new THREE.LineSegments(g, m); o.frustumCulled = false; return o;
}
function glassSet(nv, index, I, P, F) {   // a glass mesh with its own dynamic positions and normals (soft glass if no rim exponent is given)
  const THREE = T.THREE, g = new THREE.BufferGeometry(); g.setAttribute('position', dynAttr(nv, 3)); g.setAttribute('normal', dynAttr(nv, 3)); g.setIndex(new THREE.BufferAttribute(index.slice(), 1));
  const m = P === undefined ? T.softGlass(T.palette.bone, I) : T.glass(T.palette.bone, I); if (P !== undefined) m.uniforms.uP.value = P; if (F !== undefined) m.uniforms.uF.value = F;
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; return o;
}
/* a quilted film: light gathers in the seams between pillows and at the rim, whatever the angle of view (a flat animal is
   mostly seen square-on or edge-on, where a fresnel shell is either dark or a slab). aQ = (a along the module, b across it,
   count of second-order cells along it, their stagger). uC and uI as the framework's glass, so the default tint applies. */
let quiltBase = null;
function quiltSet(nv, index, quilt, I, opt) {
  const THREE = T.THREE;
  if (!quiltBase) quiltBase = new THREE.ShaderMaterial({
    uniforms: { uC: { value: new THREE.Color(T.palette.bone) }, uI: { value: 1 }, uP: { value: 2.6 }, uF: { value: 0.02 }, uK: { value: 0.5 }, uR: { value: 0.5 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'attribute vec4 aQ;varying vec4 vQ;void main(){vQ=aQ;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: 'uniform vec3 uC;uniform float uI;uniform float uP;uniform float uF;uniform float uK;uniform float uR;varying vec4 vQ;void main(){float x=abs(2.0*vQ.y-1.0);float f=uF+pow(x,uP);if(vQ.z>0.5){float a=max(vQ.x-(0.5*(vQ.y-0.5)+0.11*sin(6.2832*vQ.y))/vQ.z,0.0);float k=vQ.z*pow(a,1.087);f+=uK*pow(abs(cos(3.14159*(k-vQ.w))),10.0)*smoothstep(0.2,0.7,k)*(1.0-x*x);}f+=uR*pow(vQ.x,7.0);gl_FragColor=vec4(uC*f*uI,1.0);}'
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', dynAttr(nv, 3)); g.setAttribute('aQ', new THREE.BufferAttribute(quilt.slice(), 4)); g.setIndex(new THREE.BufferAttribute(index.slice(), 1));
  const m = quiltBase.clone(); m.uniforms.uC.value = new THREE.Color(T.palette.bone); m.uniforms.uI.value = I;
  if (opt) for (const k in opt) m.uniforms[k].value = opt[k];
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; return o;
}
const dprK = () => Math.min(2, T.dpr || 1);

/* The imprint of one individual. API.md gives fossil(g, T, index) no seed, so by default every imprint of a species is the
   same canonical one. If the framework is extended to pass the buried body's seed as a fourth argument (see NOTES), the
   imprints vary by seed, and the rest poses with them. We ask once, with a probe, whether the seed gets through. */
let seedOK = null, probing = false, probed = false;
function seedsPass() {
  if (seedOK !== null) return seedOK;
  seedOK = false;
  try {
    const c = document.createElement('canvas'); c.width = c.height = 2;
    probing = true; probed = false; T.life.fossil(c.getContext('2d'), 'dickinsonia', 8, 1, 0, 4242); seedOK = probed;
  } catch (err) { seedOK = false; }
  probing = false;
  return seedOK;
}
if (T.debug) T.debug.faunaSeeds = v => { seedOK = v === undefined ? null : !!v; return seedsPass(); };   // tests: force seeded imprints on or off (no argument: ask again)

/* =====================================================================================================
   CHARNIA: a frond standing from a small bulbous holdfast. Unit frame: holdfast at x -0.5, tip at +0.5, the
   blade in the x-y plane (the framework stands x upright). Two rows of first-order branches meet on a
   zigzag seam, the rows offset by half a step (glide symmetry, no midrib). Everything is drawn between the
   branch dividers D[side][j], so one table gives the body at any growth and bend, and the imprint.
   ===================================================================================================== */
const CHA = (function () {
  const NB = 16, NJ = NB + 1, M = 9, M3 = M * 3, NC = 5, NG = M * NC + 6;       // branches a side; samples along a divider; glass columns across a branch
  const XF = -0.385, FL = 0.885, WMAX = 0.13, WK = 2.38;        // frond base, frond length, greatest half-width
  const XB = -0.47, HR = 0.03, N0 = 5, SA = 0.036, NK = 24, ZK = 0.25;      // holdfast centre and radius; branches a side when it sprouts; S-curve; axis stations
  const wOf = u => (u <= 0 || u >= 1) ? 0 : WMAX * WK * Math.sqrt(u) * Math.pow(1 - u, 0.8);   // leaf outline: rounded base, pointed tip
  const D = new Float32Array(2 * NJ * M3), DF = new Float32Array(2 * NJ * M3), DS = new Float32Array(2 * NJ * M3);                  // dividers now (scratch) and adult, flat (the imprint)
  const AX = new Float32Array(NK + 1), AY = new Float32Array(NK + 1), AZ = new Float32Array(NK + 1), AC = new Float32Array(NK + 1), AS = new Float32Array(NK + 1);
  let tb = null;

  /* the dividers between first-order branches, flat, for a frond of n branches a side. Upper dividers leave the seam at
     odd half-steps and lower ones at even: that offset is the zigzag. A divider whose station lies beyond the tip is
     folded into the apex, so new branches bud there as n grows. */
  function dividers(D, n, ph, br, zk) {
    const sp = FL / n; let o = 0;
    for (let s = 0; s < 2; s++) {
      const sg = s ? -1 : 1;
      for (let j = 0; j < NJ; j++) {
        let u = s ? j / n : (2 * j - 1) / (2 * n); u = u < 0 ? 0 : u > 1 ? 1 : u;
        const zz = zk * sp * Math.min(1, wOf(u) / 0.06), ax = XF + FL * u, ay = sg * zz;
        const ta = Math.tan(1.0 - 0.4 * u + br * Math.sin(ph - 5 * u + s * 1.3)) * FL;      // forward-angled: 62 degrees at the base, 38 at the tip
        let ue = Math.min(1, u + 0.08);
        for (let it = 0; it < 6; it++) ue = Math.min(1, u + Math.max(0, wOf(ue) - zz) / ta);
        const cx = XF + FL * ue - ax, cy = sg * wOf(ue) - ay;
        for (let m = 0; m < M; m++, o += 3) {
          const a = m / (M - 1), w = SA * Math.sin(TAU * a) * sg;                              // a gentle S
          D[o] = ax + cx * a - cy * w; D[o + 1] = ay + cy * a + cx * w; D[o + 2] = 0;
        }
      }
    }
  }

  /* a point of the frond: between dividers j and j+1 of side s, `a` along them, `b` across; `e` pushes a margin point
     out along the branch (the scalloped edge). Stored as an offset into D, so it follows whatever D holds. */
  function pt(s, j, a, b, e) {
    a = clamp(a, 0, 1); const f = a * (M - 1), ai = Math.min(M - 2, Math.floor(f));
    return { o: ((s * NJ + j) * M + ai) * 3, af: f - ai, b: b || 0, e: e || 0, ax: 0, ay: 0 };
  }
  const axp = (x, y) => ({ o: -1, af: 0, b: 0, e: 0, ax: x, ay: y });   // a point of the stem: bends with the axis
  function tables() {
    if (tb) return tb;
    dividers(DF, NB, 0, 0, ZK);
    const P1 = [], P2 = [], P3 = [], N2 = new Float32Array(2 * NB), ST = new Float32Array(2 * NB);   // polylines of first, second and third order: { p: [points], a: light }
    /* stem: a short narrow tube from the bulb into the base of the blade */
    for (let sg = -1; sg <= 1; sg += 2) { const p = []; for (let i = 0; i <= 5; i++) { const t = i / 5; p.push(axp(lerp(XB + HR * 0.86, XF + 0.014, t), sg * lerp(0.0085, 0.003, t * t))); } P1.push({ p, a: 0.8, j: 0 }); }
    /* the zigzag seam */
    for (let j = 1; j <= NB; j++) P1.push({ p: [pt(1, j - 1, 0), pt(0, j, 0), pt(1, j, 0)], a: 1, j });
    for (let s = 0; s < 2; s++) {
      for (let j = 0; j <= NB; j++) { const p = []; for (let m = 0; m < M; m++) p.push(pt(s, j, m / (M - 1))); P1.push({ p, a: j ? 0.8 : 0.9, j }); }   // dividers
      for (let j = 0; j < NB; j++) { const p = []; for (let c = 0; c <= 4; c++) p.push(pt(s, j, 1, c / 4, 0.5 * Math.sin(PI * c / 4))); P1.push({ p, a: 0.95, j }); }   // the margin, one soft scallop a branch
      for (let j = 0; j < NB; j++) {
        /* second order: lozenges across the branch, leaning outward, each with a slight S; third order: ticks within them */
        const o0 = (s * NJ + j) * M3, o1 = o0 + M3, e = M3 - 3;
        const len = 0.5 * (Math.hypot(DF[o0 + e] - DF[o0], DF[o0 + e + 1] - DF[o0 + 1]) + Math.hypot(DF[o1 + e] - DF[o1], DF[o1 + e + 1] - DF[o1 + 1]));
        const n2 = clamp(Math.round(len / 0.0215), 1, 9), st = j % 2 ? 0.5 : 0;   // neighbours are staggered, so the cells read as lozenges and not as long stripes
        N2[s * NB + j] = n2; ST[s * NB + j] = st;
        const aAt = (k, b) => Math.pow(clamp(k / n2), 0.92) + (0.5 * (b - 0.5) + 0.11 * Math.sin(TAU * b)) / n2;   // (the film's shader draws the same seams)
        for (let k = st ? 0 : 1; k < n2; k++) { const p = []; for (let c = 0; c <= 4; c++) p.push(pt(s, j, aAt(k + st, c / 4), c / 4)); P2.push({ p, a: 0.85, j }); }
        for (let k = 0; k < n2 + (st ? 1 : 0); k++) for (let q = 0; q < 2; q++) {
          const b = 0.34 + 0.34 * q + (k % 2 ? 0.05 : -0.03), a0 = Math.max(0.03, aAt(Math.max(0, k - st), b)), a1 = Math.min(0.97, aAt(Math.min(n2, k + 1 - st), b)), g = (a1 - a0) * 0.16;
          if (a1 - a0 > 0.03) P3.push({ p: [pt(s, j, a0 + g, b - 0.035), pt(s, j, a1 - g, b + 0.035)], a: 0.8, j });
        }
      }
    }
    /* polylines to line vertices */
    function pack(P) {   // in order of branch, so a young frond draws (and computes) only the branches it has
      P.sort((a, b) => a.j - b.j);
      let n = 0; for (const l of P) n += (l.p.length - 1) * 2;
      const cum = new Int32Array(NB + 2);
      const O = new Int32Array(n), A = new Float32Array(n), B = new Float32Array(n), E = new Float32Array(n), C = new Float32Array(n * 3), J = new Uint8Array(n); let k = 0, jj = 0;
      const put = (q, a) => { O[k] = q.o; A[k] = q.o < 0 ? q.ax : q.af; B[k] = q.o < 0 ? q.ay : q.b; E[k] = q.e; C[k * 3] = C[k * 3 + 1] = C[k * 3 + 2] = a; J[k] = jj; k++; };
      for (const l of P) { jj = l.j; for (let i = 0; i + 1 < l.p.length; i++) { put(l.p[i], l.a); put(l.p[i + 1], l.a); } for (let j = l.j; j < NB + 2; j++) cum[j] = k; }
      return { n, O, A, B, E, C, J, cum };
    }
    /* the holdfast: a small bulb, drawn as its disc with a central boss (shared, static: the frond does not bend there) */
    const THREE = T.THREE, hp = [];
    for (let r = 0; r < 2; r++) { const R = r ? HR * 0.42 : HR, N = r ? 14 : 28; for (let i = 0; i < N; i++) { const a0 = i / N * TAU, a1 = (i + 1) / N * TAU; hp.push(XB + R * Math.cos(a0), R * Math.sin(a0), 0, XB + R * Math.cos(a1), R * Math.sin(a1), 0); } }
    const holdGeo = shared(new THREE.BufferGeometry()); holdGeo.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3));
    const bulbGeo = shared(new THREE.SphereGeometry(HR, 18, 12)); bulbGeo.scale(0.9, 1, 0.82); bulbGeo.translate(XB, 0, 0);
    /* the film: a grid over each branch, M along by NC across, and two triangles for the wedge that reaches into the seam */
    const gi = [], gq = new Float32Array(2 * NB * NG * 4);
    for (let bi = 0; bi < 2 * NB; bi++) {   // indices in order of branch (both rows of branch j, then j + 1)
      const br = (bi % 2) * NB + (bi >> 1), v0 = br * NG; let k = v0 * 4;
      for (let m = 0; m < M; m++) for (let c = 0; c < NC; c++) { gq[k++] = m / (M - 1); gq[k++] = c / (NC - 1); gq[k++] = N2[br]; gq[k++] = ST[br]; }
      for (let i = 0; i < 6; i++) { gq[k++] = 0; gq[k++] = i === 2 || i === 5 ? 0.5 : i < 2 ? 0 : 1; gq[k++] = N2[br]; gq[k++] = ST[br]; }
      for (let m = 0; m < M - 1; m++) for (let c = 0; c < NC - 1; c++) { const a = v0 + m * NC + c, b = a + 1, d = a + NC, e = d + 1; gi.push(a, d, b, b, d, e); }
      const w = v0 + M * NC; gi.push(w, w + 1, w + 2, w + 3, w + 4, w + 5);
    }
    const giN = gi.length / (2 * NB);
    tb = { giN, P1, P2, P3, L1: pack(P1), L2: pack(P2), L3: pack(P3), holdGeo, bulbGeo, gi: new Uint16Array(gi), gq, nv: 2 * NB * NG };
    return tb;
  }

  /* bend D in place about the curved axis (built in AX.. by axis()) */
  function axis(by1, by2, bz1, bz2, ph, k, cv, cw) {
    let x = -0.5, y = 0, z = 0; const ds = 1 / NK;
    for (let i = 0; i <= NK; i++) {
      const s = i / NK;
      let th = 1.7 * (0.6 * by1 * s + by2 * s * s), fz = 1.7 * (0.6 * bz1 * s + bz2 * s * s);
      th = 0.95 * Math.tanh(th / 0.95) + k * 0.05 * Math.sin(ph - 3.2 * s) * s + cv * s * s; fz = 0.8 * Math.tanh(fz / 0.8) + k * 0.06 * Math.sin(0.63 * ph - 2.4 * s + 1.7) * s + cw * s * (1.4 - s);
      const c = Math.cos(th), sn = Math.sin(th), cz = Math.cos(fz);
      if (i) { x += c * cz * ds; y += sn * cz * ds; z += Math.sin(fz) * ds; }
      AX[i] = x; AY[i] = y; AZ[i] = z; AC[i] = c; AS[i] = sn;
    }
  }
  let BX = 0, BY = 0, BZ = 0;
  function bendPt(x, y) {
    const f = clamp((x + 0.5) * NK, 0, NK - 0.0001), i = f | 0, r = f - i, c = AC[i] + (AC[i + 1] - AC[i]) * r, s = AS[i] + (AS[i + 1] - AS[i]) * r;
    BX = AX[i] + (AX[i + 1] - AX[i]) * r - y * s; BY = AY[i] + (AY[i + 1] - AY[i]) * r + y * c; BZ = AZ[i] + (AZ[i + 1] - AZ[i]) * r;
  }
  function bendAll() { for (let o = 0; o < D.length; o += 3) { bendPt(D[o], D[o + 1]); D[o] = BX; D[o + 1] = BY; D[o + 2] = BZ; } }

  /* write one line set from D */
  function fill(pos, L, n) {
    const O = L.O, A = L.A, B = L.B, E = L.E;
    for (let i = 0, k = 0; i < n; i++, k += 3) {
      const o = O[i];
      if (o < 0) { bendPt(A[i], B[i]); pos[k] = BX; pos[k + 1] = BY; pos[k + 2] = BZ; continue; }
      const af = A[i], b = B[i], p = o + M3;
      let x0 = D[o] + (D[o + 3] - D[o]) * af, y0 = D[o + 1] + (D[o + 4] - D[o + 1]) * af, z0 = D[o + 2] + (D[o + 5] - D[o + 2]) * af;
      if (b > 0) { x0 += (D[p] + (D[p + 3] - D[p]) * af - x0) * b; y0 += (D[p + 1] + (D[p + 4] - D[p + 1]) * af - y0) * b; z0 += (D[p + 2] + (D[p + 5] - D[p + 2]) * af - z0) * b; }
      const e = E[i];
      if (e > 0) { const ex = lerp(D[o + 3] - D[o], D[p + 3] - D[p], b), ey = lerp(D[o + 4] - D[o + 1], D[p + 4] - D[p + 1], b); x0 += ex * e; y0 += ey * e; }
      pos[k] = x0; pos[k + 1] = y0; pos[k + 2] = z0;
    }
  }
  /* a branch newly budded at the tip has no subdivisions yet: they come up as it matures (and nothing crowds the apex) */
  function shade(o, L, cnt, n) {
    const c = o.geometry.attributes.color.array, C = L.C, J = L.J;
    for (let i = 0, k = 0; i < cnt; i++, k += 3) c[k] = c[k + 1] = c[k + 2] = C[k] * ss(0.9, 2.4, n + 0.5 - J[i]);
    o.geometry.attributes.color.needsUpdate = true;
  }
  function fillFilm(pos) {
    let k = 0;
    for (let br = 0; br < 2 * NB; br++) {
      const s = br < NB ? 0 : 1, j = br - s * NB, o0 = (s * NJ + j) * M3;
      for (let m = 0; m < M; m++) {
        const oa = o0 + m * 3, ob = oa + M3;
        for (let c = 0; c < NC; c++, k += 3) { const b = c / (NC - 1); pos[k] = D[oa] + (D[ob] - D[oa]) * b; pos[k + 1] = D[oa + 1] + (D[ob + 1] - D[oa + 1]) * b; pos[k + 2] = D[oa + 2] + (D[ob + 2] - D[oa + 2]) * b; }
      }
      /* the wedge: this branch's two seam corners, the corner of the other row that lies between them, and the middle of its own base */
      const oa = o0, ob = o0 + M3, ot = s ? (j + 1) * M3 : (NJ + j) * M3;
      for (let i = 0; i < 6; i++, k += 3) {
        if (i === 2 || i === 5) { pos[k] = 0.5 * (D[oa] + D[ob]); pos[k + 1] = 0.5 * (D[oa + 1] + D[ob + 1]); pos[k + 2] = 0.5 * (D[oa + 2] + D[ob + 2]); }
        else { const o = i === 0 ? oa : i === 4 ? ob : ot; pos[k] = D[o]; pos[k + 1] = D[o + 1]; pos[k + 2] = D[o + 2]; }
      }
    }
  }

  return {
    id: 'charnia', ages: ['ediacaran'], habit: 'sessile', len: 1.6, count: [4, 5], life: [55, 95],
    restView: 'side', fossilAspect: 0.3, thick: 0.06, idle: 0.1,

    build(T) {
      const THREE = T.THREE, t = tables(), object = new THREE.Group();
      const film = quiltSet(t.nv, t.gi, t.gq, 0.24, { uP: 2.8, uF: 0.03, uK: 0.42, uR: 0.5 });
      const bulb = new THREE.Mesh(t.bulbGeo, T.glass(T.palette.bone, 0.5));
      const hold = new THREE.LineSegments(t.holdGeo, T.line(T.palette.bone, 0.5));
      const l1 = lineSet(t.L1.n, 0.56, t.L1.C), l2 = lineSet(t.L2.n, 0.36, t.L2.C), l3 = lineSet(t.L3.n, 0.2, t.L3.C);
      object.add(film, bulb, hold, l1, l2, l3);
      return { object, film, bulb, hold, l1, l2, l3, acc: 0, init: false, lx: 0, ly: 0, lz: 0, mx: 0, my: 0, mz: 0, cv: 0, cw: 0, nc: -1 };
    },
    reset(b) { b.init = false; b.acc = 0; b.nc = -1; b.cv = (rnd() - 0.5) * 0.5; b.cw = (rnd() - 0.5) * 0.4; },   // no two fronds stand alike: each has its own slight curve

    animate(b, s, dt, T) {
      b.acc += dt;
      if (!T.drawing) return;
      const t = tables(), q = b.object.quaternion, qx = q.x, qy = q.y, qz = q.z, qw = q.w;
      /* the tip lags: two memories of where the frond pointed (in the world), a quick one and a slow one, bend it back toward them */
      const dx = 1 - 2 * (qy * qy + qz * qz), dy = 2 * (qx * qy + qz * qw), dz = 2 * (qx * qz - qy * qw);
      if (!b.init) { b.init = true; b.lx = b.mx = dx; b.ly = b.my = dy; b.lz = b.mz = dz; }
      const k1 = 1 - Math.exp(-b.acc / 0.9), k2 = 1 - Math.exp(-b.acc / 2.2); b.acc = 0;
      b.lx += (dx - b.lx) * k1; b.ly += (dy - b.ly) * k1; b.lz += (dz - b.lz) * k1; b.mx += (b.lx - b.mx) * k2; b.my += (b.ly - b.my) * k2; b.mz += (b.lz - b.mz) * k2;
      const yx = 2 * (qx * qy - qz * qw), yy = 1 - 2 * (qx * qx + qz * qz), yz = 2 * (qy * qz + qx * qw), zx = 2 * (qx * qz + qy * qw), zy = 2 * (qy * qz - qx * qw), zc = 1 - 2 * (qx * qx + qy * qy);
      const live = 1 - ss(0.55, 1, s.rest), ax1 = b.lx - dx, ay1 = b.ly - dy, az1 = b.lz - dz, ax2 = b.mx - dx, ay2 = b.my - dy, az2 = b.mz - dz;
      axis((ax1 * yx + ay1 * yy + az1 * yz) * live, (ax2 * yx + ay2 * yy + az2 * yz) * live, (ax1 * zx + ay1 * zy + az1 * zc) * live, (ax2 * zx + ay2 * zy + az2 * zc) * live, s.phase, live * (0.3 + 0.7 * s.vital), b.cv * live, b.cw * live);
      /* growth: branches bud at the tip (a felled frond is drawn at its full count, as the stone keeps it) */
      const n = lerp(N0, NB, Math.max(s.grow, 1 - live));
      dividers(D, n, s.phase * 2, 0.03 * live * s.vital, ZK); bendAll();
      /* how much fits: apparent size in device pixels decides which orders of branching are worth their light */
      const px = s.px * dprK(), o2 = ss(60, 150, px), o3 = ss(210, 420, px), fine = 0.55 + 0.45 * ss(60, 300, px);
      const jm = clamp(Math.ceil(n + 0.5) - 1, 0, NB), n1 = t.L1.cum[jm], n2 = t.L2.cum[jm], n3 = t.L3.cum[jm];   // branches beyond these are still folded into the tip
      fill(b.l1.geometry.attributes.position.array, t.L1, n1); b.l1.geometry.attributes.position.needsUpdate = true; b.l1.geometry.setDrawRange(0, n1);
      b.l2.visible = o2 > 0.01 && n2 > 0; b.l3.visible = o3 > 0.01 && n3 > 0;
      if (Math.abs(n - b.nc) > 0.004) { b.nc = n; shade(b.l2, t.L2, n2, n); shade(b.l3, t.L3, n3, n); }
      if (b.l2.visible) { fill(b.l2.geometry.attributes.position.array, t.L2, n2); b.l2.geometry.attributes.position.needsUpdate = true; b.l2.geometry.setDrawRange(0, n2); }
      if (b.l3.visible) { fill(b.l3.geometry.attributes.position.array, t.L3, n3); b.l3.geometry.attributes.position.needsUpdate = true; b.l3.geometry.setDrawRange(0, n3); }
      fillFilm(b.film.geometry.attributes.position.array); b.film.geometry.attributes.position.needsUpdate = true; b.film.geometry.setDrawRange(0, Math.min(jm + 1, NB) * 2 * t.giN);
      b.l1.material.opacity *= fine; b.l2.material.opacity *= o2 * fine; b.l3.material.opacity *= o3;
      b.film.material.uniforms.uI.value *= (0.5 + 0.5 * fine) * (1 - 0.6 * s.cover);
      b.hold.material.opacity *= fine;
    },

    /* the imprint: the frond felled flat at full length, with its holdfast disc. Same tables, read from the adult dividers */
    fossil(g) {
      const t = tables(), px = 1 / g.lineWidth, w = g.lineWidth, a0 = g.globalAlpha;
      /* small, an imprint cannot hold sixteen branches a side: it is drawn with fewer and a bolder zigzag, so the seam still reads */
      let DF_ = DF; if (px < 90) { DF_ = DS; dividers(DS, clamp(Math.round(px / 7), 6, NB - 2), 0, 0, lerp(0.38, 0.28, ss(50, 90, px))); }
      const X = q => q.o < 0 ? q.ax : fx(q), Y = q => q.o < 0 ? -q.ay : -fy(q);
      function fx(q) { const D = DF_, o = q.o, p = o + M3; let v = D[o] + (D[o + 3] - D[o]) * q.af; if (q.b > 0) v += (D[p] + (D[p + 3] - D[p]) * q.af - v) * q.b; if (q.e > 0) v += lerp(D[o + 3] - D[o], D[p + 3] - D[p], q.b) * q.e; return v; }
      function fy(q) { const D = DF_, o = q.o + 1, p = o + M3; let v = D[o] + (D[o + 3] - D[o]) * q.af; if (q.b > 0) v += (D[p] + (D[p + 3] - D[p]) * q.af - v) * q.b; if (q.e > 0) v += lerp(D[o + 3] - D[o], D[p + 3] - D[p], q.b) * q.e; return v; }
      const draw = (P, al, lw) => { g.lineWidth = w * lw; for (const l of P) { g.globalAlpha = a0 * al * l.a; g.beginPath(); g.moveTo(X(l.p[0]), Y(l.p[0])); for (let i = 1; i < l.p.length; i++) g.lineTo(X(l.p[i]), Y(l.p[i])); g.stroke(); } };
      if (px >= 190) draw(t.P3, 0.34, 0.7);
      if (px >= 90) draw(t.P2, lerp(0.36, 0.55, ss(100, 150, px)), lerp(0.6, 0.8, ss(100, 150, px)));
      draw(t.P1, 1, px < 70 ? 0.95 : 1.15);
      g.globalAlpha = a0; g.lineWidth = w * 1.1; g.beginPath(); g.arc(XB, 0, HR, 0, TAU); g.stroke();
      if (px >= 70) { g.globalAlpha = a0 * 0.7; g.lineWidth = w * 0.8; g.beginPath(); g.arc(XB, 0, HR * 0.42, 0, TAU); g.stroke(); }
      g.globalAlpha = a0; g.lineWidth = w;
    }
  };
})();
T.defineSpecies(CHA);

/* =====================================================================================================
   DICKINSONIA: a flat, quilted oval a few millimetres thick, lying on the bed. Unit frame: the body in the
   x-z plane, front (the single unpaired wedge lobe) at x +0.5, the growth zone with the smallest modules
   at -0.5. Narrow modules radiate from a midline groove and fan at both ends, left and right offset by half
   a step. The whole sheet is a fan of RAYS (every module boundary, plus a few across the front lobe): each
   ray is laid out flat, then rolled up from some point outward (a lifted edge, a cupped rim, a fold), so one
   routine gives the creeping animal, its rest pose and its imprint.
   ===================================================================================================== */
const DIC = (function () {
  const NM = 40, NR1 = NM + 1, NLB = 5, NR = 2 * NR1 + NLB, S = 8, S3 = S * 3, N0 = 13;
  const XA = 0.3, XPM = -0.488, HW = 0.365, TA = 0.36, TA0 = 0.62, TIP = 0.2;      // lobe apex, end of the midline, half-width, half-angle of the front lobe (adult, newborn)
  const AS = [0, 0.2, 0.4, 0.56, 0.7, 0.82, 0.92, 1];                   // stations along a ray, closer toward the rim
  const RP = new Float32Array(NR * S3), RW = new Float32Array(NR), RA = new Float32Array(NR);   // the rays now; each ray's share of the fold; its bearing round the body
  const V = { type: 0, th: 0, tw: 0.6, ic: 4, lam: 0 };                 // the fold of the imprint being drawn
  let tb = null, OX = 0, OZ = 0, QW = null, QI = null;
  function outline(th, hw) { const c = Math.cos(th), sn = Math.sin(th); OX = 0.5 * Math.sign(c) * Math.pow(Math.abs(c), 0.9); OZ = hw * (1 + 0.07 * c) * Math.sign(sn) * Math.pow(Math.abs(sn), 0.9); }
  const kOf = r => r < NR1 ? NM - r : r < NR1 + NLB ? -1 : r - NR1 - NLB;   // module index of ray r (rays run round the body: right side back to front, the lobe, left side front to back); -1 across the lobe
  const sideOf = r => r < NR1 ? -1 : 1;

  /* all rays, for a body of n modules a side. Roll: beyond station a0 (soft over aw) a ray turns up by `lam` times its
     share `win` (a bell of half-width tw round bearing th); `cup` lifts the whole rim; `rip` is the slow ripple of the edge */
  function rays(n, thA, hw, th, tw, a0, aw, lam, cup, rip, ph, crp) {
    for (let r = 0, o = 0; r < NR; r++) {
      const k = kOf(r), sd = sideOf(r);
      let mx = 0, ex = 0, ez = 0, cx = 0, cz = 0;
      if (k < 0) { outline(thA * (-1 + 2 * (r - NR1 + 1) / (NLB + 1)), hw); mx = XA; ex = OX; ez = OZ; cx = 0.5 * (mx + ex); cz = 0.5 * ez; }
      else {
        const t = sd > 0 ? k / n : Math.max(0, (k - 0.5) / n);
        if (t >= 1) { for (let i = 0; i < S; i++, o += 3) { RP[o] = -0.5; RP[o + 1] = 0; RP[o + 2] = 0; } RA[r] = PI; RW[r] = 0; continue; }   // not grown yet: folded into the hind tip
        else {
          mx = XA - (XA - XPM) * (1 - Math.pow(1 - t, 1.55));                              // modules crowd toward the back
          const fan = thA + (PI - thA - 0.02) * t, perp = Math.acos(clamp(mx / 0.5, -1, 1));   // they fan at both ends, and stand square to the midline between
          outline(sd * lerp(fan, perp, 0.72 * Math.pow(Math.sin(PI * t), 0.7)), hw); ex = OX; ez = OZ; cx = mx + 0.2 * (ex - mx); cz = 0.52 * ez;
        }
      }
      const be = Math.atan2(ez / hw, ex / 0.5); RA[r] = be;
      let d = Math.abs(be - th); if (d > PI) d = TAU - d;
      const win = lam ? ss(1, 0.55, d / tw) : 0; RW[r] = win;
      let px = mx, py = 0, pz = 0, fx = mx, fz = 0;
      RP[o] = px; RP[o + 1] = 0; RP[o + 2] = 0; o += 3;
      for (let i = 1; i < S; i++, o += 3) {
        const a = AS[i], q = 1 - a, nx = q * q * mx + 2 * a * q * cx + a * a * ex, nz = 2 * a * q * cz + a * a * ez, am = 0.5 * (a + AS[i - 1]);
        const dx = nx - fx, dz = nz - fz, l = lam * win * ss(a0 - aw, a0 + aw, am) + cup * am * am; fx = nx; fz = nz;
        if (l > 0.001) { const c = Math.cos(l); px += dx * c; pz += dz * c; py += Math.sqrt(dx * dx + dz * dz) * Math.sin(l); } else { px += dx; pz += dz; }
        RP[o] = px; RP[o + 1] = py + rip * a * a * a * Math.sin(ph - 2 * be) + crp * a * Math.sin(2 * ph - 9 * nx); RP[o + 2] = pz;
      }
    }
  }
  /* the imprint's own accident, by seed: most are whole; some have an edge folded over, some an edge lifted as the sand came */
  function variant(seed, v) {
    v.type = 0; v.lam = 0; v.th = 0; v.tw = 0.6; v.ic = 4;
    if (seed === undefined || seed === null || !isFinite(seed)) return v;
    const R = mulberry((seed | 0) ^ 0x5bd1e995), u = R();
    if (u < 0.5) return v;
    v.type = u < 0.78 ? 1 : 2; v.th = (R() < 0.5 ? -1 : 1) * lerp(0.75, 2.5, R()); v.tw = lerp(0.5, 0.85, R());
    if (v.type === 1) { v.ic = R() < 0.5 ? 4 : 5; v.lam = 3.02; } else { v.ic = 3 + (R() * 2 | 0); v.lam = lerp(1.0, 1.3, R()); }
    return v;
  }
  const A0 = v => 0.5 * (AS[v.ic] + 0.5 * (AS[v.ic - 1] + AS[v.ic + 1]));     // the crease lies at station ic

  function tables() {
    if (tb) return tb;
    /* everything is listed in order of module index k, so a young body (fewer modules) draws only the first part of each set */
    const seg = (A, r0, i0, r1, i1, l0, l1, k) => A.push({ a: r0 * S + i0, b: r1 * S + i1, l0, l1, k });
    const ra = [], rb = [], mn = [], kk = r => Math.max(0, kOf(r));
    for (let r = 0; r < NR; r++) {
      const k = kOf(r); if (k < 0) continue;
      const t = k / NM, lum = k ? lerp(1, 0.42, t * t) : 1, odd = k % 2 === 1;
      for (let i = 0; i < S - 1; i++) seg(odd ? rb : ra, r, i, r, i + 1, lum * (0.55 + 0.45 * AS[i]), lum * (0.55 + 0.45 * AS[i + 1]), k);     // a rib is faintest in the groove
    }
    for (let r = 0; r < NR; r++) { const q = (r + 1) % NR, k = Math.max(kk(r), kk(q)); seg(mn, r, S - 1, q, S - 1, 1, 1, k); seg(mn, r, S - 2, q, S - 2, 0.3, 0.3, k); }   // the rim, and a soft second line just inside it
    for (let k = 0; k < NM; k++) { const r = NR1 + NLB + k; seg(mn, r, 0, r + 1, 0, 0.9, 0.9, k + 1); }                                                     // the midline groove
    const pack = A => {
      A.sort((x, y) => x.k - y.k);
      const idx = new Uint16Array(A.length * 2), col = new Float32Array(A.length * 6), cum = new Int32Array(NM + 1);
      A.forEach((e, i) => { idx[i * 2] = e.a; idx[i * 2 + 1] = e.b; col[i * 6] = col[i * 6 + 1] = col[i * 6 + 2] = e.l0; col[i * 6 + 3] = col[i * 6 + 4] = col[i * 6 + 5] = e.l1; for (let k = e.k; k <= NM; k++) cum[k] = (i + 1) * 2; });
      return { idx, col, cum };
    };
    /* the film: one strip per module; valleys along the rays, none across the smooth front lobe */
    const NV = NR * 2 * S, gq = new Float32Array(NV * 4), gr = new Uint16Array(NV), strips = [];
    for (let r = 0, v = 0; r < NR; r++) {
      const q = (r + 1) % NR, l0 = kOf(r) < 0, l1 = kOf(q) < 0;
      for (let h = 0; h < 2; h++) for (let i = 0; i < S; i++, v++) { gr[v] = (h ? q : r) * S + i; gq[v * 4] = AS[i]; gq[v * 4 + 1] = (h ? l1 : l0) ? 0.76 : h; }
      strips.push({ r, k: Math.max(kk(r), kk(q)) });
    }
    strips.sort((x, y) => x.k - y.k);
    const gi = [], gcum = new Int32Array(NM + 1);
    for (const st of strips) { for (let i = 0; i < S - 1; i++) { const a = st.r * 2 * S + i, b = a + 1, d = a + S, e = d + 1; gi.push(a, d, b, b, d, e); } for (let k = st.k; k <= NM; k++) gcum[k] = gi.length; }
    tb = { ra: pack(ra), rb: pack(rb), mn: pack(mn), gq, gi: new Uint16Array(gi), gcum, gr, NV };
    return tb;
  }
  function copy(pos, idx, n) { for (let i = 0, k = 0; i < n; i++, k += 3) { const o = idx[i] * 3; pos[k] = RP[o]; pos[k + 1] = RP[o + 1]; pos[k + 2] = RP[o + 2]; } }
  function setLines(o, L, km) { const c = L.cum[km]; copy(o.geometry.attributes.position.array, L.idx, c); o.geometry.attributes.position.needsUpdate = true; o.geometry.setDrawRange(0, c); }
  function crease(pos, ic, on) {   // the fold line, where the sheet turns back on itself
    for (let r = 0, k = 0; r < NR; r++, k += 6) {
      const q = (r + 1) % NR, o = (r * S + ic) * 3, p = on && RW[r] > 0.55 && RW[q] > 0.55 ? (q * S + ic) * 3 : o;
      pos[k] = RP[o]; pos[k + 1] = RP[o + 1]; pos[k + 2] = RP[o + 2]; pos[k + 3] = RP[p]; pos[k + 4] = RP[p + 1]; pos[k + 5] = RP[p + 2];
    }
  }

  return {
    id: 'dickinsonia', ages: ['ediacaran'], habit: 'glider', len: 1.0, count: [4, 5], life: [55, 95], speed: 0.032, zone: [0, 0],
    restView: 'dorsal', fossilAspect: 0.76, thick: 0.03, stand: 0.012, stride: 0.5, idle: 0.05, agility: 0.12, pause: [10, 28],

    build(T) {
      const THREE = T.THREE, t = tables(), object = new THREE.Group();
      const film = quiltSet(t.NV, t.gi, t.gq, 0.26, { uP: 3, uF: 0.035, uK: 0, uR: 0.55 });
      const main = lineSet(t.mn.idx.length, 0.62, t.mn.col), ribA = lineSet(t.ra.idx.length, 0.4, t.ra.col), ribB = lineSet(t.rb.idx.length, 0.4, t.rb.col), fold = lineSet(NR * 2, 0.6);
      const rig = new THREE.Group(); rig.add(film, main, ribA, ribB, fold); object.add(rig);
      if (!QW) { QW = new THREE.Quaternion(); QI = new THREE.Quaternion(); }
      return { object, rig, film, main, ribA, ribB, fold, wait: 4 + rnd() * 26, lp: 0, on: false, dur: 20, th: 1.5, tw: 0.8, vseed: -1, v: { type: 0, th: 0, tw: 0.6, ic: 4, lam: 0 } };
    },
    reset(b) { b.wait = 4 + rnd() * 26; b.lp = 0; b.on = false; b.vseed = -1; },

    animate(b, s, dt, T) {
      /* now and then it lifts one edge off the mat, holds it, and lets it down */
      if (b.on) { b.lp += dt / b.dur; if (b.lp >= 1) { b.on = false; b.lp = 0; b.wait = 16 + rnd() * 34; } }
      else if (s.vital >= 1 && s.rest <= 0) b.wait -= dt;
      if (!T.drawing) return;
      const t = tables(), q = b.object.quaternion;
      const face = Math.abs(2 * (q.y * q.z + q.x * q.w)), far = 1 - 2 * (q.x * q.x + q.y * q.y) < 0 ? 1 : -1;   // 0 lying flat .. 1 back to the glass; which flank is away from the eye
      if (!b.on && b.wait <= 0 && s.vital >= 1 && s.rest <= 0) { b.on = true; b.lp = 0; b.dur = 16 + rnd() * 12; b.th = (rnd() < 0.8 ? far : -far) * (0.8 + rnd() * 1.5); b.tw = 0.75 + rnd() * 0.5; }
      /* licence: alive, the sheet is shown tipped a few degrees toward the glass (a flat animal on a bed seen from seven degrees
         is a hairline); it lies true again as it comes to rest */
      const tip = TIP * (1 - ss(0, 0.5, s.sink)) * (1 - ss(0, 0.45, s.rest));
      if (tip > 0.001) { QW.set(Math.sin(tip / 2), 0, 0, Math.cos(tip / 2)); QI.copy(q).invert(); b.rig.quaternion.copy(QI).multiply(QW).multiply(q); b.rig.position.y = Math.sin(tip) * lerp(0.3, 0.42, Math.abs(2 * (q.x * q.z - q.w * q.y))); }
      else { b.rig.quaternion.set(0, 0, 0, 1); b.rig.position.y = 0; }
      if (b.vseed !== s.seed) { b.vseed = s.seed; variant(seedsPass() ? s.seed : undefined, b.v); }
      const v = b.v, live = 1 - ss(0.5, 1, s.rest), fo = v.type ? ss(0.55, 1, s.rest) : 0, g = Math.max(s.grow, 1 - live);
      const env = b.on ? ss(0, 0.28, b.lp) * (1 - ss(0.62, 1, b.lp)) * s.vital * live : 0;
      const cup = (0.42 * Math.sin(PI * s.sink) + 0.1 * (1 - s.vital)) * live;                 // carried to its rest, the limp rim curls up
      const n = lerp(N0, NM, g), thA = lerp(TA0, TA, g), hw = lerp(0.4, HW, g);                // the young are rounder, with fewer modules and a larger lobe
      if (fo > 0) rays(n, thA, hw, v.th, v.tw, A0(v), 0.055, v.lam * fo, cup, 0, 0, 0);
      else rays(n, thA, hw, b.th, b.tw, 0.5, 0.3, 0.95 * env, cup, 0.028 * live * (0.25 + 0.75 * s.vital), s.phase, 0.005 * live * Math.min(1, s.u) * s.vital);
      const km = clamp(Math.ceil(n + 0.5), 0, NM);                                           // modules beyond this are not grown yet
      setLines(b.main, t.mn, km); setLines(b.ribA, t.ra, km);
      const px = s.px * dprK(), dense = ss(90, 190, px * NM / n);      // the odd ribs only when there is room for them
      b.ribB.visible = dense > 0.01; if (b.ribB.visible) setLines(b.ribB, t.rb, km);
      b.fold.visible = fo > 0.01; if (b.fold.visible) { crease(b.fold.geometry.attributes.position.array, v.ic, true); b.fold.geometry.attributes.position.needsUpdate = true; }
      copy(b.film.geometry.attributes.position.array, t.gr, t.NV); b.film.geometry.attributes.position.needsUpdate = true; b.film.geometry.setDrawRange(0, t.gcum[km]);
      /* edge-on (alive on the bed) the whole sheet stacks into a few pixels: hold it far back; face-on it opens out */
      const flat = Math.min(1, lerp(0.62, 1, face * face) + 0.3 * env), fine = 0.6 + 0.4 * ss(60, 260, px);
      b.main.material.opacity *= lerp(0.55, 1, face) * fine; b.ribA.material.opacity *= flat * fine * (1 - 0.25 * dense); b.ribB.material.opacity *= flat * fine * dense * 0.75;
      b.fold.material.opacity *= fo * (v.type === 1 ? 1 : 0.55);
      b.film.material.uniforms.uI.value *= Math.min(1, lerp(0.3, 1, face * face) + 0.4 * env) * (1 - 0.5 * s.cover);
    },

    /* the ribbed thumbprint. With a seed (see the note at the top of this file) some carry a folded or a lifted edge */
    fossil(g, T, index, seed) {
      if (probing) { probed = seed === 4242; return; }
      const t = tables(), px = 1 / g.lineWidth, w = g.lineWidth, a0 = g.globalAlpha, v = variant(seed, V);
      rays(NM, TA, HW, v.th, v.tw, A0(v), 0.055, v.lam, 0, 0, 0, 0);
      const X = (r, i) => RP[(r * S + i) * 3], Z = (r, i) => RP[(r * S + i) * 3 + 2], step = px < 52 ? 3 : px < 84 ? 2 : 1;
      for (let r = 0; r < NR; r++) {
        const k = kOf(r); if (k < 0 || (k % step && k !== NM)) continue;
        const tt = k / NM; g.globalAlpha = a0 * (k ? lerp(0.8, 0.45, tt * tt) : 0.95) * (step === 1 && k % 2 ? 0.75 : 1); g.lineWidth = w * (k ? 0.85 : 1);
        g.beginPath(); g.moveTo(X(r, 0), Z(r, 0)); for (let i = 1; i < S; i++) g.lineTo(X(r, i), Z(r, i)); g.stroke();
      }
      g.globalAlpha = a0; g.lineWidth = w * 1.2; g.beginPath(); g.moveTo(X(0, S - 1), Z(0, S - 1)); for (let r = 1; r < NR; r++) g.lineTo(X(r, S - 1), Z(r, S - 1)); g.closePath(); g.stroke();
      if (px >= 120) { g.globalAlpha = a0 * 0.35; g.lineWidth = w * 0.7; g.beginPath(); g.moveTo(X(0, S - 2), Z(0, S - 2)); for (let r = 1; r < NR; r++) g.lineTo(X(r, S - 2), Z(r, S - 2)); g.closePath(); g.stroke(); }
      g.globalAlpha = a0 * 0.95; g.lineWidth = w * 1.1; g.beginPath(); g.moveTo(XA, 0); g.lineTo(XPM, 0); g.stroke();
      if (v.type) {
        g.globalAlpha = a0 * (v.type === 1 ? 1 : 0.6); g.lineWidth = w; g.beginPath();
        for (let r = 0; r < NR; r++) { const q = (r + 1) % NR; if (RW[r] > 0.55 && RW[q] > 0.55) { g.moveTo(X(r, v.ic), Z(r, v.ic)); g.lineTo(X(q, v.ic), Z(q, v.ic)); } }
        g.stroke();
      }
      g.globalAlpha = a0; g.lineWidth = w;
    }
  };
})();
T.defineSpecies(DIC);

/* =====================================================================================================
   ANOMALOCARIS: the first great predator. Unit frame: tips of the frontal appendages at x +0.5, tail fan at
   -0.5, y up (dorsal), z to its right. A flattened glass body in a chain of parts (head, 3 neck and 13
   trunk segments, tail); a flap on each side of every segment, beating in a wave that runs back along the
   row; stalked eyes, a small head shield, the mouth disc beneath; a tail fan of three pairs of upswept
   blades and a centre piece; and two frontal appendages of 14 segments with paired spines, each a chain
   that curls and reaches on its own slow clock. The dorsal plan of all of it is one table: the rest pose
   and the imprint are drawn from it.
   ===================================================================================================== */
const ANO = (function () {
  const NKN = 3, NTR = 13, NSG = NKN + NTR, NP = NSG + 2, XH = 0.25, NKL = 0.025, SP = 0.0365, XT = XH - NKN * NKL - NTR * SP;   // tail base at about -0.3
  const NRG = 12, KAP = TAU / 11, NPD = 14, NTU = 6, APN = (NPD * 3 + (NPD - 1) * 2 + 7 + 2) * 2, APG = (NPD + 1) * NTU;
  const AX0 = 0.352, AY0 = -0.012, AZ0 = 0.036;                 // where a frontal appendage leaves the head
  const SPN = [0.27, 0.36, 0.45, 0.8, 0.93, 1, 1, 0.97, 0.9, 0.82, 0.73, 0.63, 0.53, 0.44, 0.36, 0.28], SPAN = 0.155;   // flap spans: three small neck pairs, then widest at trunk flaps 3 to 5
  const BL = [   // tail fan: side, base x and z, length, spread from the axis, upsweep, half-width
    [1, -0.3, 0.02, 0.18, 0.9, 0.62, 0.021], [1, -0.312, 0.016, 0.19, 0.55, 0.5, 0.021], [1, -0.324, 0.012, 0.185, 0.25, 0.38, 0.019],
    [-1, -0.3, 0.02, 0.18, 0.9, 0.62, 0.021], [-1, -0.312, 0.016, 0.19, 0.55, 0.5, 0.021], [-1, -0.324, 0.012, 0.185, 0.25, 0.38, 0.019], [0, -0.326, 0, 0.12, 0, 0.12, 0.013]];
  const pivotX = p => p <= 1 ? XH : p <= NKN + 1 ? XH - (p - 1) * NKL : XH - NKN * NKL - (p - NKN - 1) * SP;
  const segLen = p => p < 1 || p > NSG ? 0 : p <= NKN ? NKL : SP;
  function hw(x) {   // half-width of the body
    if (x > 0.305) { const q = (x - 0.305) / 0.07; return 0.046 * Math.sqrt(Math.max(0, 1 - q * q)); }
    if (x > XH) return 0.046;
    if (x > 0.175) return lerp(0.046, 0.056, (XH - x) / 0.075);
    const t = clamp((0.175 - x) / 0.475);
    return t < 0.24 ? lerp(0.056, 0.08, ss(0, 0.24, t)) : lerp(0.08, 0.018, Math.pow((t - 0.24) / 0.76, 1.25));
  }
  const top = x => 0.62 * hw(x) + (x > XH ? 0.004 * ss(XH, 0.29, x) : 0), bot = x => 0.36 * hw(x);
  const Ys = (x, z) => { const w = hw(x); if (w < 1e-5) return 0; const v = clamp(Math.abs(z) / w); return top(x) * Math.pow(1 - v * v, 0.6); };   // the back

  /* ---- the frontal appendage: a chain in its own plane (p forward, q toward the spines) ---- */
  const APL = new Float32Array(NPD), APH = new Float32Array(NPD + 1), SPL = new Float32Array(NPD);
  for (let i = 0; i < NPD; i++) { APL[i] = i ? 0.0185 * (1 - 0.035 * i) : 0.026; SPL[i] = i ? (i % 2 ? 1 : 0.55) * 0.052 * (1 - i / 16) : 0; }
  for (let i = 0; i <= NPD; i++) APH[i] = 0.004 + 0.027 * Math.pow(1 - i / (NPD + 1), 0.9);
  const AK = new Float32Array(NPD), ATH = new Float32Array(NPD + 1), AJP = new Float32Array(NPD + 1), AJQ = new Float32Array(NPD + 1), ANP = new Float32Array(NPD + 1), ANQ = new Float32Array(NPD + 1);
  const AV = new Float32Array(APN * 3), AG = new Float32Array(APG * 3), AN = new Float32Array(APG * 3);
  let apc = null;
  function curlRest(K) { for (let i = 1; i < NPD; i++) K[i] = 1.95 / 13 * (0.7 + 0.6 * i / 13); return -0.66; }          // as the stone keeps it: an open, inward curve
  function curlLone(K) { for (let i = 1; i < NPD; i++) K[i] = 2.7 / 13 * (0.55 + 0.9 * i / 13); return 0.05; }           // the classic lone find, more tightly curled
  function chain(th0) {
    let p = 0, q = 0, th = th0;
    for (let i = 0; i < NPD; i++) { if (i) th += AK[i]; ATH[i] = th; AJP[i] = p; AJQ[i] = q; p += APL[i] * Math.cos(th); q += APL[i] * Math.sin(th); }
    AJP[NPD] = p; AJQ[NPD] = q; ATH[NPD] = th;
    for (let i = 0; i <= NPD; i++) { const a = i === 0 ? ATH[0] : i === NPD ? ATH[NPD - 1] : 0.5 * (ATH[i - 1] + ATH[i]); ANP[i] = -Math.sin(a); ANQ[i] = Math.cos(a); }
  }
  /* the lines of one appendage into AV as (p, q, w): both edges, the joints, a pair of spines under each segment (long and
     short by turns, the long ones barbed), two claws. `spl` spreads each pair out of the plane (0 when pressed flat). */
  function appLines(spl) {
    let k = 0;
    const put = (p, q, w) => { AV[k++] = p; AV[k++] = q; AV[k++] = w; };
    for (let i = 0; i < NPD; i++) {
      const h0 = 0.5 * APH[i], h1 = 0.5 * APH[i + 1], j = i + 1;
      put(AJP[i] - ANP[i] * h0, AJQ[i] - ANQ[i] * h0, 0); put(AJP[j] - ANP[j] * h1, AJQ[j] - ANQ[j] * h1, 0);
      put(AJP[i] + ANP[i] * h0, AJQ[i] + ANQ[i] * h0, 0); put(AJP[j] + ANP[j] * h1, AJQ[j] + ANQ[j] * h1, 0);
      put(AJP[i] - ANP[i] * h0, AJQ[i] - ANQ[i] * h0, 0); put(AJP[i] + ANP[i] * h0, AJQ[i] + ANQ[i] * h0, 0);
    }
    for (let i = 1; i < NPD; i++) {
      const j = i + 1, f = 0.55, bp = lerp(AJP[i] + ANP[i] * 0.5 * APH[i], AJP[j] + ANP[j] * 0.5 * APH[j], f), bq = lerp(AJQ[i] + ANQ[i] * 0.5 * APH[i], AJQ[j] + ANQ[j] * 0.5 * APH[j], f), L = SPL[i];
      for (let e = -1; e <= 1; e += 2) { const a = ATH[i] + 1.36 + e * 0.17; put(bp, bq, 0); put(bp + L * Math.cos(a), bq + L * Math.sin(a), e * 0.32 * L * spl); }
      if (i % 2) { const a = ATH[i] + 1.36 - 0.17, b = a - 0.75, mp = bp + 0.5 * L * Math.cos(a), mq = bq + 0.5 * L * Math.sin(a); put(mp, mq, -0.16 * L * spl); put(mp + 0.3 * L * Math.cos(b), mq + 0.3 * L * Math.sin(b), -0.16 * L * spl); }
    }
    for (let e = 0; e < 2; e++) { const a = ATH[NPD] + (e ? 1.0 : 0.3), L = e ? 0.011 : 0.016; put(AJP[NPD], AJQ[NPD], 0); put(AJP[NPD] + L * Math.cos(a), AJQ[NPD] + L * Math.sin(a), 0); }
  }
  function appColors() {
    if (apc) return apc;
    apc = new Float32Array(APN * 3); let k = 0; const c = (v, n) => { for (let i = 0; i < n * 3; i++) apc[k++] = v; };
    for (let i = 0; i < NPD; i++) { const d = 1 - 0.25 * i / NPD; c(d, 2); c(d, 2); c(0.5 * d, 2); }
    for (let i = 1; i < NPD; i++) { c(0.95, 1); c(0.5, 1); c(0.95, 1); c(0.5, 1); if (i % 2) c(0.45, 2); }
    c(0.9, 4);
    return apc;
  }
  const TC = new Float32Array(NTU), TS = new Float32Array(NTU); for (let m = 0; m < NTU; m++) { TC[m] = Math.cos(m / NTU * TAU); TS[m] = Math.sin(m / NTU * TAU); }
  function appTube() {   // a glass sheath round the chain
    for (let i = 0, k = 0; i <= NPD; i++) for (let m = 0; m < NTU; m++, k += 3) {
      const h = 0.5 * APH[i];
      AG[k] = AJP[i] + ANP[i] * h * TC[m]; AG[k + 1] = AJQ[i] + ANQ[i] * h * TC[m]; AG[k + 2] = 0.62 * h * TS[m];
      AN[k] = ANP[i] * TC[m]; AN[k + 1] = ANQ[i] * TC[m]; AN[k + 2] = TS[m];
    }
  }

  /* ---- the tables: line and glass vertices by kind (rigid to a part, on a flap, on a tail blade), and the dorsal plan ---- */
  let tb = null;
  const FLP = [];   // per flap: part, hinge z and y, span, chord geometry
  function tables() {
    if (tb) return tb;
    const mk = () => ({ rd: [], rp: [], rc: [], fd: [], fi: [], fc: [], td: [], ti: [], tc: [] });
    const A = mk(), B = mk(), F = [];   // main lines, fine lines, and the plan: { p: [x, z, ...], a: weight, px: least size to draw at }
    const rseg = (L, lum, x0, y0, z0, p0, x1, y1, z1, p1) => { L.rd.push(x0 - pivotX(p0), y0, z0, x1 - pivotX(p1), y1, z1); L.rp.push(p0, p1); L.rc.push(lum, lum, lum, lum, lum, lum); };
    function rpoly(L, part, lum, pts, fos, fpx) {   // pts [x, y, z, ...] rigid to one part
      for (let i = 0; i + 5 < pts.length; i += 3) rseg(L, lum, pts[i], pts[i + 1], pts[i + 2], part, pts[i + 3], pts[i + 4], pts[i + 5], part);
      if (fos) { const p = []; for (let i = 0; i < pts.length; i += 3) p.push(pts[i], pts[i + 2]); F.push({ p, a: fos, px: fpx || 0 }); }
    }
    /* body: the outline at its widest line, an arc over the back at each joint, rows of gill blades */
    const ST = [0.374, 0.366, 0.35, 0.325, 0.295, 0.27], RG = [];   // ring stations: head, then every pivot, then the tail stump
    for (const x of ST) RG.push({ x, part: 0 });
    for (let p = 1; p <= NSG + 1; p++) RG.push({ x: pivotX(p), part: p });
    RG.push({ x: XT - 0.014, part: NP - 1 }, { x: XT - 0.026, part: NP - 1 });
    for (let sd = -1; sd <= 1; sd += 2) {
      const pl = [];
      for (let i = 0; i < RG.length; i++) { const r = RG[i]; pl.push(r.x, sd * hw(r.x)); if (i) { const q = RG[i - 1]; rseg(A, 0.72, q.x, 0, sd * hw(q.x), q.part, r.x, 0, sd * hw(r.x), r.part); } }
      F.push({ p: pl, a: 1, px: 0 });
    }
    F.push({ p: [0.374, -hw(0.374), 0.3755, 0, 0.374, hw(0.374)], a: 1, px: 0 }); rseg(A, 0.9, 0.374, 0, -hw(0.374), 0, 0.374, 0, hw(0.374), 0);
    for (let p = 1; p <= NSG + 1; p++) {
      const x = pivotX(p), w = hw(x), a = [];
      for (let i = 0; i <= 8; i++) { const f = i / 8 * PI; a.push(x, top(x) * Math.pow(Math.sin(f), 0.8), -w * Math.cos(f)); }
      rpoly(A, p, 0.4, a); F.push({ p: [x, -w, x, w], a: 0.5, px: 70 });
      if (p > NSG) continue;
      const sl = segLen(p), xm = x - 0.5 * sl, wm = hw(xm);
      for (let sd = -1; sd <= 1; sd += 2) for (let g = 0; g < 6; g++) {   // gill blades: a comb on each side of the back, sweeping rearward
        const c = 0.2 + 0.13 * g, x0 = x - 0.08 * sl, z0 = sd * c * w, x1 = x - 0.9 * sl, z1 = sd * (c + 0.06) * wm;
        rpoly(B, p, 0.55, [x0, Ys(x0, z0) + 0.002, z0, x1, Ys(x1, z1) + 0.002, z1], 0.4, 150);
      }
    }
    /* head: the small oval shield, two stalked eyes, the mouth disc beneath */
    { const a = []; for (let i = 0; i <= 24; i++) { const f = i / 24 * TAU, x = 0.322 + 0.046 * Math.cos(f), z = 0.035 * Math.sin(f); a.push(x, Ys(x, z * 0.98) + 0.005, z); } rpoly(A, 0, 0.9, a, 0.9, 0); }
    rpoly(A, 0, 0.4, [0.366, Ys(0.366, 0) + 0.006, 0, 0.322, Ys(0.322, 0) + 0.016, 0, 0.278, Ys(0.278, 0) + 0.006, 0], 0.4, 110);
    const EX = 0.27, EY = 0.034, EZ = 0.082, ER = 0.022;
    for (let sd = -1; sd <= 1; sd += 2) {
      for (let e = -1; e <= 1; e += 2) rpoly(A, 0, 0.7, [0.292 + e * 0.007, 0.018, sd * 0.04, EX + e * 0.008, EY - 0.004, sd * (EZ - ER * 0.9)], 0.7, 60);
      for (let r = 0; r < 3; r++) {   // the eye: its equator and a ring of facets above and below (a globe, not a dot)
        const y = r === 0 ? 0 : (r === 1 ? 0.72 : -0.72) * ER, R = Math.sqrt(ER * ER - y * y), a = [];
        for (let i = 0; i <= 16; i++) { const f = i / 16 * TAU; a.push(EX + R * Math.cos(f), EY + y, sd * EZ + R * Math.sin(f)); }
        rpoly(r ? B : A, 0, r ? 0.6 : 1, a, r === 2 ? 0 : r ? 0.6 : 1, r ? 90 : 0);
      }
    }
    const MX = 0.31, MY = -bot(0.31) - 0.004, MR = 0.03, MP = [];   // mouth disc: three large plates with smaller ones between, round a small opening
    for (let r = 0; r < 2; r++) { const R = r ? 0.011 : MR, a = []; for (let i = 0; i <= 20; i++) { const f = i / 20 * TAU; a.push(MX + R * Math.cos(f), MY, R * Math.sin(f)); } rpoly(B, 0, 0.26, a); MP.push({ p: a.filter((v, i) => i % 3 !== 1), a: r ? 0.8 : 1 }); }
    for (let i = 0; i < 27; i++) { const big = i % 9 === 0, f = i / 27 * TAU + 0.3, r0 = big ? 0.011 : 0.017, a = [MX + r0 * Math.cos(f), MY, r0 * Math.sin(f), MX + MR * Math.cos(f), MY, MR * Math.sin(f)]; rpoly(B, 0, big ? 0.26 : 0.16, a); MP.push({ p: [a[0], a[2], a[3], a[5]], a: big ? 1 : 0.55 }); }
    /* flaps: a swept, overlapping lobe on each side of every segment; outline (leading edge bright), strengthening rays, a film */
    const mq = [], mi = [], mfd = [], mfi = [], mtd = [], mti = [];
    for (let f = 0; f < NSG; f++) {
      const part = f + 1, x0 = pivotX(part), sl = segLen(part), xm = x0 - 0.5 * sl, span = SPN[f] * SPAN;
      const g = { part, zh: 0.9 * hw(xm), yh: -0.12 * hw(xm), span }; FLP.push(g);
      /* a rounded lobe leaning back: root from just ahead of its joint to nearly two segments behind (so the flaps overlap) */
      const lobe = t => [lerp(0.3 * sl, -1.95 * sl, Math.pow(t, 0.85)) - 0.34 * span * Math.pow(Math.sin(PI * t), 1.6), span * Math.pow(Math.sin(PI * t), 0.72)];
      const lead = t => lobe(0.5 * t), trail = t => lobe(0.5 + 0.5 * t);
      const at = (t, c) => { const a = lead(t), b = trail(1 - t); return [lerp(a[0], b[0], c), lerp(a[1], b[1], c), c]; };
      for (let sd = -1; sd <= 1; sd += 2) {
        const fl = (L, lum, pts, fos, fpx) => {   // pts: [lx, r, c] triples on this flap
          for (let i = 0; i + 1 < pts.length; i++) for (let e = 0; e < 2; e++) { const q = pts[i + e]; L.fd.push(q[0], q[1], q[1] / span, q[2]); L.fi.push(f, sd); L.fc.push(lum, lum, lum); }
          if (fos) F.push({ p: [].concat(...pts.map(q => [x0 + q[0], sd * (g.zh + q[1])])), a: fos, px: fpx || 0 });
        };
        const le = [], tr = []; for (let i = 0; i <= 6; i++) le.push(at(i / 6, 0)); for (let i = 0; i <= 5; i++) tr.push(at(1 - i / 5, 1));
        fl(A, 0.95, le, 1, 0); fl(A, 0.5, tr, 0.55, 64);
        for (let q = 1; q <= 3; q++) fl(B, 0.5, [at(0, q * 0.17), at(0.42, q * 0.17), at(0.8, q * 0.17)], 0.4, 150);
        const v0 = mq.length / 4;
        for (let i = 0; i < 3; i++) for (let c = 0; c < 4; c++) { const q = at(i / 2, c / 3); mfd.push(q[0], q[1], q[1] / span, q[2]); mfi.push(f, sd); mq.push(q[1] / span, 0.5 * c / 3, 0, 0); }
        for (let i = 0; i < 2; i++) for (let c = 0; c < 3; c++) { const a = v0 + i * 4 + c, b2 = a + 1, d = a + 4, e = d + 1; mi.push(a, d, b2, b2, d, e); }
      }
    }
    /* tail fan: lanceolate blades, each with a midrib */
    const nfv = mq.length / 4;
    BL.forEach((bl, bi) => {
      const sd = bl[0], len = bl[3], wm = bl[6], wAt = d => wm * Math.pow(Math.sin(PI * Math.pow(d, 0.8)), 0.85) + 0.0015 * (1 - d);
      const plan = (d, c) => { const dx = -Math.cos(bl[4]), dz = (sd || 1) * Math.sin(bl[4]); return [bl[1] + d * len * dx - c * dz, sd * bl[2] + d * len * dz + c * dx]; };
      const tl = (L, lum, pts, fos, fpx) => {   // pts: [d 0..1, c] pairs on this blade
        for (let i = 0; i + 1 < pts.length; i++) for (let e = 0; e < 2; e++) { const q = pts[i + e]; L.td.push(q[0] * len, q[1]); L.ti.push(bi); L.tc.push(lum, lum, lum); }
        if (fos) F.push({ p: [].concat(...pts.map(q => plan(q[0], q[1]))), a: fos, px: fpx || 0 });
      };
      const e0 = [], e1 = []; for (let i = 0; i <= 7; i++) { const d = i / 7; e0.push([d, wAt(d)]); e1.push([d, -wAt(d)]); }
      tl(A, 0.9, e0, 0.95, 0); tl(A, 0.9, e1, 0.95, 0); tl(B, 0.55, [[0, 0], [0.5, 0], [0.92, 0]], 0.45, 100);
      const v0 = nfv + bi * 18;
      for (let i = 0; i < 6; i++) for (let c = 0; c < 3; c++) { const d = i / 5; mtd.push(d * len, (c - 1) * wAt(d)); mti.push(bi); mq.push(d * 0.9, c / 2, 0, 0); }
      for (let i = 0; i < 5; i++) for (let c = 0; c < 2; c++) { const a = v0 + i * 3 + c, b2 = a + 1, d = a + 3, e = d + 1; mi.push(a, d, b2, b2, d, e); }
    });
    /* the glass: the body in rings, the dome of the head shield, the eyes; then room for the two appendage sheaths */
    const gd = [], gp = [], gn = [], gix = [];
    for (const r of RG) for (let m = 0; m < NRG; m++) {
      const f = m / NRG * TAU, c = Math.cos(f), sn = Math.sin(f), w = Math.max(hw(r.x), 0.002), h = sn >= 0 ? top(r.x) : bot(r.x), y = h * (sn >= 0 ? Math.pow(sn, 0.8) : sn);
      gd.push(r.x - pivotX(r.part), y, w * c); gp.push(r.part);
      const ny = sn / Math.max(h, 0.004), nz = c / w, nl = Math.hypot(ny, nz) || 1; gn.push(0, ny / nl, nz / nl);
    }
    for (let i = 0; i < RG.length - 1; i++) for (let m = 0; m < NRG; m++) { const a = i * NRG + m, b2 = i * NRG + (m + 1) % NRG, d = a + NRG, e = b2 + NRG; gix.push(a, d, b2, b2, d, e); }
    { const v0 = gd.length / 3; gd.push(0.322 - XH, Ys(0.322, 0) + 0.019, 0); gp.push(0); gn.push(0, 1, 0);
      for (let r = 1; r <= 4; r++) for (let m = 0; m < 10; m++) { const rho = [0, 0.4, 0.7, 0.9, 1][r], f = m / 10 * TAU, x = 0.322 + 0.046 * rho * Math.cos(f), z = 0.035 * rho * Math.sin(f); gd.push(x - XH, Ys(x, z * 0.98) + 0.005 + 0.014 * (1 - rho * rho), z); gp.push(0); const nx = rho * Math.cos(f) * 1.1, nz = rho * Math.sin(f) * 1.3, nl = Math.hypot(nx, 1 - 0.5 * rho, nz); gn.push(nx / nl, (1 - 0.5 * rho) / nl, nz / nl); }
      for (let m = 0; m < 10; m++) gix.push(v0, v0 + 1 + m, v0 + 1 + (m + 1) % 10);
      for (let r = 0; r < 3; r++) for (let m = 0; m < 10; m++) { const a = v0 + 1 + r * 10 + m, b2 = v0 + 1 + r * 10 + (m + 1) % 10, d = a + 10, e = b2 + 10; gix.push(a, d, b2, b2, d, e); } }
    for (let sd = -1; sd <= 1; sd += 2) {
      const v0 = gd.length / 3, NLA = 6, NLO = 8;
      for (let i = 0; i <= NLA; i++) for (let m = 0; m < NLO; m++) { const th = i / NLA * PI, f = m / NLO * TAU, nx = Math.sin(th) * Math.cos(f), ny = Math.cos(th), nz = Math.sin(th) * Math.sin(f); gd.push(EX + ER * nx - XH, EY + ER * ny, sd * EZ + ER * nz); gp.push(0); gn.push(nx, ny, nz); }
      for (let i = 0; i < NLA; i++) for (let m = 0; m < NLO; m++) { const a = v0 + i * NLO + m, b2 = v0 + i * NLO + (m + 1) % NLO, d = a + NLO, e = b2 + NLO; gix.push(a, d, b2, b2, d, e); }
    }
    const ngr = gd.length / 3;
    for (let ap = 0; ap < 2; ap++) for (let i = 0; i < NPD; i++) for (let m = 0; m < NTU; m++) { const a = ngr + ap * APG + i * NTU + m, b2 = ngr + ap * APG + i * NTU + (m + 1) % NTU, d = a + NTU, e = b2 + NTU; gix.push(a, d, b2, b2, d, e); }
    /* the appendage in the plan (as at rest), for the imprint: [p, q] pairs of segments, with their weights */
    const KIND = []; for (let i = 0; i < NPD; i++) KIND.push(0, 0, 1); for (let i = 1; i < NPD; i++) { KIND.push(2, 3); if (i % 2) KIND.push(4); } KIND.push(5, 5);   // edge, joint, spines of a pair, barb, claw
    const appPlan = (curl) => { const th0 = curl(AK); chain(th0); appLines(0); const o = []; for (let i = 0; i < APN; i += 2) o.push(AV[i * 3], AV[i * 3 + 1], AV[i * 3 + 3], AV[i * 3 + 4], KIND[i / 2]); return o; };
    const pack = L => ({ nr: L.rp.length, rd: new Float32Array(L.rd), rp: new Uint8Array(L.rp), nf: L.fi.length / 2, fd: new Float32Array(L.fd), fi: new Int8Array(L.fi), nt: L.ti.length, td: new Float32Array(L.td), ti: new Uint8Array(L.ti),
      n: L.rp.length + L.fi.length / 2 + L.ti.length, col: new Float32Array(L.rc.concat(L.fc, L.tc)) });
    const apR = appPlan(curlRest), apO = appPlan(curlLone);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < apO.length; i += 5) { x0 = Math.min(x0, apO[i]); x1 = Math.max(x1, apO[i]); y0 = Math.min(y0, apO[i + 1]); y1 = Math.max(y1, apO[i + 1]); }
    tb = { A: pack(A), B: pack(B), F, MP, apR, apO, apC: [0.5 * (x0 + x1), 0.5 * (y0 + y1)],
      gd: new Float32Array(gd), gp: new Uint8Array(gp), gn: new Float32Array(gn), ngr, gix: new Uint16Array(gix), ngv: ngr + 2 * APG,
      mq: new Float32Array(mq), mi: new Uint16Array(mi), nfv, mfd: new Float32Array(mfd), mfi: new Int8Array(mfi), mtd: new Float32Array(mtd), mti: new Uint8Array(mti), nmv: mq.length / 4 };
    return tb;
  }

  /* ---- per-frame scratch (one animal at a time) ---- */
  const Px = new Float32Array(NP), Py = new Float32Array(NP), Pz = new Float32Array(NP), Cf = new Float32Array(NP), Sf = new Float32Array(NP), Cp = new Float32Array(NP), Sp = new Float32Array(NP);
  const FPH = new Float32Array(NSG), FA = new Float32Array(NSG * 2), FB = new Float32Array(NSG);
  const BDX = new Float32Array(7), BDY = new Float32Array(7), BDZ = new Float32Array(7), BEX = new Float32Array(7), BEZ = new Float32Array(7), BFL = new Float32Array(7);
  let O0 = 0, O1 = 0, O2 = 0, GS = 1;
  function xf(i, dx, dy, dz) { const x1 = dx * Cp[i] - dy * Sp[i]; O0 = Px[i] + x1 * Cf[i] - dz * Sf[i]; O1 = Py[i] + dy * Cp[i] + dx * Sp[i]; O2 = Pz[i] + x1 * Sf[i] + dz * Cf[i]; }
  function xr(i, dx, dy, dz) { const x1 = dx * Cp[i] - dy * Sp[i]; O0 = x1 * Cf[i] - dz * Sf[i]; O1 = dy * Cp[i] + dx * Sp[i]; O2 = x1 * Sf[i] + dz * Cf[i]; }
  function wRigid(pos, k, D, P, n) { for (let i = 0, o = 0; i < n; i++, o += 3) { xf(P[i], D[o], D[o + 1], D[o + 2]); pos[k++] = O0; pos[k++] = O1; pos[k++] = O2; } return k; }
  function wFlap(pos, k, D, I, n) {
    for (let i = 0, o = 0; i < n; i++, o += 4) {
      const f = I[i * 2], sd = I[i * 2 + 1], g = FLP[f], be = FB[f] + FA[f * 2 + (sd > 0 ? 1 : 0)] * Math.sin(FPH[f] - 0.9 * D[o + 2] - 0.7 * D[o + 3]), r = D[o + 1] * GS;   // the tip lags the root, the trailing edge the leading one
      xf(g.part, D[o], g.yh + r * Math.sin(be), sd * (g.zh + r * Math.cos(be))); pos[k++] = O0; pos[k++] = O1; pos[k++] = O2;
    }
    return k;
  }
  function wTail(pos, k, D, I, n) {
    for (let i = 0, o = 0; i < n; i++, o += 2) {
      const bi = I[i], bl = BL[bi], d = D[o], c = D[o + 1], dn = d / bl[3];
      xf(NP - 1, bl[1] - XT + d * BDX[bi] + c * BEX[bi], -0.004 + d * BDY[bi] + BFL[bi] * dn * dn, bl[0] * bl[2] + d * BDZ[bi] + c * BEZ[bi]); pos[k++] = O0; pos[k++] = O1; pos[k++] = O2;
    }
    return k;
  }
  /* one appendage, from its plane into the head's frame: lines, then its glass sheath */
  let E0 = 0, E1 = 0, E2 = 0, D0 = 0, D1 = 0, D2 = 0, W0 = 0, W1 = 0, W2 = 0;
  function basis(sd, tau, rho) {
    const cr = Math.cos(rho), sr = Math.sin(rho), ct = Math.cos(tau), st = Math.sin(tau);
    E0 = cr; E1 = 0; E2 = sd * sr; D0 = st * sr; D1 = -ct; D2 = -sd * st * cr;
    W0 = E1 * D2 - E2 * D1; W1 = E2 * D0 - E0 * D2; W2 = E0 * D1 - E1 * D0;
  }
  function wApp(pos, sd, sc) {
    const ax = AX0 - XH, az = sd * AZ0;
    for (let i = 0, k = 0; i < APN; i++, k += 3) { const p = AV[k] * sc, q = AV[k + 1] * sc, w = AV[k + 2] * sc * sd; xf(0, ax + p * E0 + q * D0 + w * W0, AY0 + p * E1 + q * D1 + w * W1, az + p * E2 + q * D2 + w * W2); pos[k] = O0; pos[k + 1] = O1; pos[k + 2] = O2; }
  }
  function wTube(pos, nor, k, sd, sc) {
    const ax = AX0 - XH, az = sd * AZ0;
    for (let i = 0, o = 0; i < APG; i++, o += 3, k += 3) {
      const p = AG[o] * sc, q = AG[o + 1] * sc, w = AG[o + 2] * sc;
      xf(0, ax + p * E0 + q * D0 + w * W0, AY0 + p * E1 + q * D1 + w * W1, az + p * E2 + q * D2 + w * W2); pos[k] = O0; pos[k + 1] = O1; pos[k + 2] = O2;
      const np = AN[o], nq = AN[o + 1], nw = AN[o + 2];
      xr(0, np * E0 + nq * D0 + nw * W0, np * E1 + nq * D1 + nw * W1, np * E2 + nq * D2 + nw * W2); nor[k] = O0; nor[k + 1] = O1; nor[k + 2] = O2;
    }
  }
  function variant(seed) {   // what the stone kept: 0 the faint film with one appendage; 1 the lone appendage; 2 film, appendage and the mouth disc
    if (seed === undefined || seed === null || !isFinite(seed)) return 0;
    const u = mulberry((seed | 0) ^ 0x2f6e2b1)(); return u < 0.52 ? 0 : u < 0.82 ? 1 : 2;
  }

  return {
    id: 'anomalocaris', ages: ['cambrian'], habit: 'swimmer', len: 1.8, count: [2, 2], life: [60, 95], speed: 0.42, zone: [0.9, 3.6],
    restView: 'dorsal', fossilAspect: 0.48, thick: 0.14, stride: 0.6, idle: 0.22, agility: 0.42, bank: 0.6, scatter: { n: 2, spread: 0.75 },

    build(T) {
      const THREE = T.THREE, t = tables(), object = new THREE.Group();
      const shell = glassSet(t.ngv, t.gix, 0.5);   // soft glass: a flattened body is nearly all silhouette, and a crisp rim there burns to a hot streak
      const mem = quiltSet(t.nmv, t.mi, t.mq, 0.22, { uP: 2.4, uF: 0.03, uK: 0, uR: 0.5 });
      const lnA = lineSet(t.A.n, 0.55, t.A.col), lnB = lineSet(t.B.n, 0.36, t.B.col), apL = lineSet(APN, 0.5, appColors()), apR = lineSet(APN, 0.5, appColors());
      const rig = new THREE.Group(); rig.add(shell, mem, lnA, lnB, apL, apR); object.add(rig);   // the rig rolls inside the framework's object
      return { object, rig, shell, mem, lnA, lnB, apL, apR, roll: 0, acc: 0, tf: 0, ts: 0, c0: rnd() * TAU, c1: rnd() * TAU, nod: rnd() * TAU, vseed: -1, vr: 0 };
    },
    reset(b) { b.tf = b.ts = 0; b.vseed = -1; b.roll = 0; b.acc = 0; b.rig.rotation.x = 0; },

    /* s.phase drives the flap wave (one cycle per `stride` body lengths swum, so the fins never slip against the water);
       s.turn bends the body, leans the wave to the outer side and swings the tail fan; the appendages keep their own time */
    animate(b, s, dt, T) {
      const act = 0.3 + 0.7 * s.vital;
      b.tf += (s.turn - b.tf) * clamp(dt * 3); b.ts += (s.turn - b.ts) * clamp(dt * 0.9);
      b.c0 += dt * 0.29 * act; b.c1 += dt * 0.36 * act; b.nod += dt * 0.45 * act; b.acc += dt;
      if (!T.drawing) return;
      /* it cruises with its back turned a little toward the glass (and more or less so, lazily), so the room sees the animal
         from above as well as its edge; level again as it dies */
      const q = b.object.quaternion, zc = 1 - 2 * (q.x * q.x + q.y * q.y), yz = 2 * (q.y * q.z + q.x * q.w);
      b.roll += ((0.42 + 0.14 * Math.sin(0.37 * b.nod)) * clamp(2.2 * zc, -1, 1) * (1 - ss(0, 0.3, s.rest)) * (0.35 + 0.65 * s.vital) - b.roll) * (1 - Math.exp(-b.acc / 1.6)); b.acc = 0;
      b.rig.rotation.x = b.roll;
      const t = tables(), live = 1 - s.rest, flat = ss(0, 0.5, s.rest), up = ss(0.5, 1, s.rest), limp = 1 - s.vital, u = Math.min(1, s.u), ph = s.phase;
      const fall = Math.sin(PI * clamp(s.sink)) * (1 - flat);            // sinking, the flaps and limbs trail upward
      /* the chain of parts */
      const nod = (0.04 * Math.sin(b.nod) - 0.03 * limp) * (1 - flat) - 0.1 * fall, hy = clamp(0.3 * b.tf, -0.14, 0.14) * (1 - flat);
      Px[0] = XH; Py[0] = 0; Pz[0] = 0; Cf[0] = Math.cos(hy); Sf[0] = Math.sin(hy); Cp[0] = Math.cos(nod); Sp[0] = Math.sin(nod);
      let px = XH, py = 0, pz = 0, fi = 0, ps = 0;
      for (let i = 1; i < NP; i++) {
        const w = (i - 1) / (NP - 2);
        fi += clamp(-0.085 * lerp(b.tf, b.ts, w), -0.032, 0.032) * (1 - flat);
        ps += (0.011 * Math.sin(ph - KAP * i + 1.2) * (0.3 + 0.7 * u) * s.vital + 0.022 * fall * w) * (1 - flat);
        Px[i] = px; Py[i] = py; Pz[i] = pz; Cf[i] = Math.cos(fi); Sf[i] = Math.sin(fi); Cp[i] = Math.cos(ps); Sp[i] = Math.sin(ps);
        const l = segLen(i), x1 = -l * Cp[i]; px += x1 * Cf[i]; py += -l * Sp[i]; pz += x1 * Sf[i];
      }
      /* the flap wave: amplitude with speed, more on the outer side of a turn; folded flat as the animal comes to rest */
      const amp = 0.52 * (0.4 + 0.6 * u) * Math.sqrt(s.vital) * (1 - flat), lean = clamp(b.tf / 0.42, -1, 1) * 0.35;
      GS = lerp(0.7, 1, s.grow);
      for (let f = 0; f < NSG; f++) {
        const k = f < NKN ? 0.55 : 1;
        FPH[f] = ph - KAP * f; FA[f * 2] = amp * k * (1 + lean); FA[f * 2 + 1] = amp * k * (1 - lean);
        FB[f] = (-0.1 * s.vital + 0.5 * fall - 0.22 * limp) * (1 - flat);
      }
      /* the tail fan: upswept in life, pressed flat at rest; it swings into a turn and rides the end of the wave */
      const steer = clamp(-0.9 * b.ts, -0.4, 0.4) * (1 - flat), lift = 1 - up;
      for (let bi = 0; bi < 7; bi++) {
        const bl = BL[bi], a = bl[0] * bl[4] + steer, v = (bl[5] * (1 - 0.35 * limp) + 0.3 * fall) * lift, cv = Math.cos(v);
        BDX[bi] = -Math.cos(a) * cv; BDY[bi] = Math.sin(v); BDZ[bi] = Math.sin(a) * cv; BEX[bi] = -Math.sin(a); BEZ[bi] = -Math.cos(a);
        BFL[bi] = bl[3] * 0.22 * Math.sin(ph - KAP * (NSG + 1.5) - 0.4 * (bi % 3)) * (0.3 + 0.7 * u) * s.vital * (1 - flat);
      }
      const A = t.A, B = t.B, px2 = s.px * dprK(), fine = ss(70, 170, px2);
      let p = b.lnA.geometry.attributes.position.array, k = wRigid(p, 0, A.rd, A.rp, A.nr); k = wFlap(p, k, A.fd, A.fi, A.nf); wTail(p, k, A.td, A.ti, A.nt); b.lnA.geometry.attributes.position.needsUpdate = true;
      b.lnB.visible = fine > 0.01;
      if (b.lnB.visible) { p = b.lnB.geometry.attributes.position.array; k = wRigid(p, 0, B.rd, B.rp, B.nr); k = wFlap(p, k, B.fd, B.fi, B.nf); wTail(p, k, B.td, B.ti, B.nt); b.lnB.geometry.attributes.position.needsUpdate = true; }
      p = b.mem.geometry.attributes.position.array; k = wFlap(p, 0, t.mfd, t.mfi, t.nfv); wTail(p, k, t.mtd, t.mti, 7 * 18); b.mem.geometry.attributes.position.needsUpdate = true;
      const sp = b.shell.geometry.attributes.position.array, sn = b.shell.geometry.attributes.normal.array;
      wRigid(sp, 0, t.gd, t.gp, t.ngr);
      for (let i = 0, o = 0; i < t.ngr; i++, o += 3) { xr(t.gp[i], t.gn[o], t.gn[o + 1], t.gn[o + 2]); sn[o] = O0; sn[o + 1] = O1; sn[o + 2] = O2; }
      /* the frontal appendages: each curls down and in, then reaches, on its own slow clock; a small wave runs along the chain */
      const pose = ss(0.25, 1, s.rest), tau = lerp(0.5 - 0.5 * fall, PI / 2, pose), rho = 0.14 * (1 - pose), asc = lerp(0.8, 1, s.grow);
      for (let sd = -1; sd <= 1; sd += 2) {
        const c = sd < 0 ? b.c0 : b.c1, cu = lerp(0.5 + 0.5 * Math.sin(c), 0.42, limp), tot = lerp(1.05, 3.5, cu) * (1 - 0.5 * fall);
        for (let i = 1; i < NPD; i++) AK[i] = tot / 13 * (0.55 + 0.9 * i / 13) * (1 + 0.4 * s.vital * Math.sin(1.3 * c - 0.5 * i));
        let th0 = lerp(-0.28, 0.4, cu) - 0.5 * fall;
        if (pose > 0) { for (let i = 1; i < NPD; i++) AK[i] = lerp(AK[i], 1.95 / 13 * (0.7 + 0.6 * i / 13), pose); th0 = lerp(th0, -0.66, pose); }
        chain(th0); appLines(1 - pose); appTube(); basis(sd, tau, rho);
        const ln = sd < 0 ? b.apL : b.apR; wApp(ln.geometry.attributes.position.array, sd, asc); ln.geometry.attributes.position.needsUpdate = true;
        wTube(sp, sn, (t.ngr + (sd < 0 ? 0 : APG)) * 3, sd, asc);
      }
      b.shell.geometry.attributes.position.needsUpdate = true; b.shell.geometry.attributes.normal.needsUpdate = true;
      /* light: side-on the whole plan stacks into a low band, so hold the lines back; from above they open out. Under the silt
         all but one appendage sinks toward the faint film the stone will keep */
      if (b.vseed !== s.seed) { b.vseed = s.seed; b.vr = seedsPass() ? variant(s.seed) : 0; }
      const face = Math.abs(yz * Math.cos(b.roll) + zc * Math.sin(b.roll)), open = lerp(0.42, 1, face), sm = 0.46 + 0.54 * ss(110, 340, px2), film = 1 - 0.55 * s.cover;
      b.lnA.material.opacity *= open * sm * film; b.lnB.material.opacity *= open * fine * film; b.apL.material.opacity *= sm * film; b.apR.material.opacity *= sm;
      b.shell.material.uniforms.uI.value *= (0.7 + 0.3 * sm) * lerp(0.5, 1, face) * (1 - 0.45 * up) * film; b.mem.material.uniforms.uI.value *= (0.6 + 0.4 * sm) * film;
    },

    /* what the stone keeps: mostly a faint dorsal film of body, flaps and tail fan, with one frontal appendage clearly drawn.
       The scattered piece (index 1) is a lone appendage. With a seed, some main imprints are the appendage alone, or add the mouth disc */
    fossil(g, T, index, seed) {
      if (probing) { probed = seed === 4242; return; }
      const t = tables(), px = 1 / g.lineWidth, w = g.lineWidth, a0 = g.globalAlpha, vr = variant(seed);
      const AL = [1, 0.5, 0.92, 0.8, 0.5, 0.9], MINPX = [0, 110, 0, 76, 150, 60];
      const app = (P, ox, oz, sd, sc, al, lw) => {   // an appendage is small: its lines stay fine, and its strength is in their light
        g.lineWidth = lw / px;
        for (let i = 0; i < P.length; i += 5) { const kd = P[i + 4]; if (px * sc < MINPX[kd]) continue; g.globalAlpha = a0 * al * AL[kd]; g.beginPath(); g.moveTo(ox + P[i] * sc, oz - sd * P[i + 1] * sc); g.lineTo(ox + P[i + 2] * sc, oz - sd * P[i + 3] * sc); g.stroke(); }
      };
      const fineW = clamp(px / 150, 0.85, 1.35);
      if (index > 0) { app(t.apO, -t.apC[0] * 1.35, -t.apC[1] * 1.35, -1, 1.35, 1, fineW); g.globalAlpha = a0; g.lineWidth = w; return; }
      if (vr !== 1) {
        const F = t.F;
        for (let i = 0; i < F.length; i++) {
          const f = F[i]; if (px < f.px) continue;
          g.globalAlpha = a0 * 0.42 * (0.35 + 0.65 * f.a); g.lineWidth = w * (f.a > 0.8 ? 1 : 0.8);
          g.beginPath(); g.moveTo(f.p[0], f.p[1]); for (let k = 2; k < f.p.length; k += 2) g.lineTo(f.p[k], f.p[k + 1]); g.stroke();
        }
        app(t.apR, AX0, -AZ0, -1, 1, 0.42, fineW * 0.8);
        if (vr === 2) for (const m of t.MP) { g.globalAlpha = a0 * 0.95 * m.a; g.lineWidth = fineW / px; g.beginPath(); g.moveTo(m.p[0], m.p[1]); for (let k = 2; k < m.p.length; k += 2) g.lineTo(m.p[k], m.p[k + 1]); g.stroke(); }
      }
      app(t.apR, AX0, AZ0, 1, 1, 1, fineW);
      g.globalAlpha = a0; g.lineWidth = w;
    }
  };
})();
T.defineSpecies(ANO);
})();
