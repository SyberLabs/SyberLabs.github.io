/* Strata fauna D: ammonite, ichthyosaur, whale.
   Three species for the life framework (life.js, API.md). Each is built in the unit frame (head at x +0.5, tail at
   -0.5, y up, z to the animal's right), of glass shells and fine line, from one table of outlines that also draws
   its imprint. Notes for the integrator: NOTES-fauna-d.md. */
(function () {
'use strict';
const T = window.Tank; if (!T || !T.defineSpecies) return;
const PI = Math.PI, TAU = PI * 2;
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const lerp = (a, b, k) => a + (b - a) * k;
const ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const hash = n => { n = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b); n ^= n >>> 13; n = Math.imul(n, 0xc2b2ae35); n ^= n >>> 16; return (n >>> 0) / 4294967296; };
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
/* a smooth curve through a table (xs ascending): cubic Hermite with finite-difference tangents */
function curve(xs, vs) {
  const n = xs.length, m = new Float64Array(n);
  for (let i = 0; i < n; i++) m[i] = i === 0 ? (vs[1] - vs[0]) / (xs[1] - xs[0]) : i === n - 1 ? (vs[n - 1] - vs[n - 2]) / (xs[n - 1] - xs[n - 2]) : 0.5 * ((vs[i + 1] - vs[i]) / (xs[i + 1] - xs[i]) + (vs[i] - vs[i - 1]) / (xs[i] - xs[i - 1]));
  return x => {
    if (x <= xs[0]) return vs[0]; if (x >= xs[n - 1]) return vs[n - 1];
    let i = 0; while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * vs[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * vs[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}
/* the framework's jet (life.js `pulse`): fast attack just after the phase passes 0, slow decay */
function jetOf(ph) { let c = (ph % TAU) / TAU; if (c < 0) c += 1; return c < 0.18 ? Math.sin(c / 0.18 * PI / 2) : Math.pow((1 - c) / 0.82, 1.6); }
function dynAttr(THREE, n, k) { const a = new THREE.BufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; }
function staticLines(THREE, arr) {   // arr: [x, y, z, lum] per vertex, in pairs -> a shared LineSegments geometry with light per vertex
  const n = arr.length / 4, p = new Float32Array(n * 3), c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { p[i * 3] = arr[i * 4]; p[i * 3 + 1] = arr[i * 4 + 1]; p[i * 3 + 2] = arr[i * 4 + 2]; c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = arr[i * 4 + 3]; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.userData.shared = true;
  return g;
}
function mergeGeos(THREE, list) {   // static meshes into one shared, non-indexed geometry (positions and normals)
  let n = 0; const parts = list.map(g => { const q = g.index ? g.toNonIndexed() : g; n += q.attributes.position.count; return q; });
  const p = new Float32Array(n * 3), nn = new Float32Array(n * 3); let o = 0;
  parts.forEach((q, i) => { p.set(q.attributes.position.array, o); nn.set(q.attributes.normal.array, o); o += q.attributes.position.count * 3; if (q !== list[i]) q.dispose(); list[i].dispose(); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.userData.shared = true;
  return g;
}
function vline(T, op) { const m = T.line(0xffffff, op); m.vertexColors = true; return m; }
function strokePoly(g, p, close) { g.beginPath(); g.moveTo(p[0], -p[1]); for (let k = 2; k < p.length; k += 2) g.lineTo(p[k], -p[k + 1]); if (close) g.closePath(); g.stroke(); }   // table y is up, canvas y is down

/* =====================================================================================================
   AMMONITE (after Dactylioceras). An open, flat serpenticone: every whorl visible, round in section, close
   sharp ribs leaning forward, most forking in two near the rim and crossing it. The coil lies in the animal's
   own x-y plane, so side-on the spiral faces the glass. It hangs with the body chamber low and the gas chambers
   above, and jets backward (species `back`), rocking on each pulse; ten arms trail with lag.
   One table (the spiral rv, the rib list, ribPt) feeds the glass tube, the 3D rib lines and the imprint.
   ===================================================================================================== */
const AMM = (function () {
  const W = 1.7, TA = -62 * PI / 180, BCL = 3.05, LNW = Math.log(W) / TAU, OVL = 0.97;   // whorl expansion; aperture angle; body chamber (radians of coil)
  const KA = (1 - OVL / W) / 2, KC = (1 + OVL / W) / 2;                                 // tube radius and tube-centre radius, as shares of the venter radius
  const WH_RIB = 3.7, WH_ALL = 6.6, PSI0 = 0.9 * PI, PSIF = 0.36 * PI, NRG = 12;
  const NARM = 10, NSEG = 9, NAR = 5, NAV = NARM * (NSEG + 1) * NAR;
  let RA = 1, CX = 0, CY = 0, WD = 0.9, HT = 0.9;
  const rv = th => RA * Math.exp(LNW * (th - TA));
  (function () {   // set the shell 0.9 across its longer way, centred on the origin (the imprint box keeps a margin for a nodule's outline)
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i <= 360; i++) { const th = TA - i / 360 * TAU, r = rv(th), x = r * Math.cos(th), y = r * Math.sin(th); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const k = 0.9 / Math.max(x1 - x0, y1 - y0); RA = k; CX = (x0 + x1) / 2 * k; CY = (y0 + y1) / 2 * k; WD = (x1 - x0) * k; HT = (y1 - y0) * k;
  })();
  const O = [0, 0, 0];
  function surf(th, psi, k) { const r0 = rv(th), r = r0 * (KC + KA * k * Math.cos(psi)); O[0] = r * Math.cos(th) - CX; O[1] = r * Math.sin(th) - CY; O[2] = r0 * KA * k * Math.sin(psi); }
  /* the aperture frame: its centre, the way the head points (TH), the ventral side (U1) */
  const TH = [-Math.sin(TA), Math.cos(TA)], U1 = [Math.cos(TA), Math.sin(TA)], AC = [KC * RA * Math.cos(TA) - CX, KC * RA * Math.sin(TA) - CY], AR = KA * RA;
  /* ribs, from the lip inward: about 46 on the outer whorl, fewer and finer within; four in five fork */
  const ribs = [];
  { let th = TA - 0.03, k = 0; while ((TA - th) / TAU < WH_RIB) { const wi = (TA - th) / TAU, d = TAU / Math.max(26, 46 - 5.5 * wi); ribs.push({ th, d, wi, fork: k % 5 !== 3 && wi < 2.7 }); th -= d; k++; } }
  const lean = (rib, psi) => 0.95 * rib.d * Math.pow(Math.max(0, 1 - psi / PSI0), 1.3);
  function ribTh(rib, psi, br) { let th = rib.th + lean(rib, psi); if (br && psi < PSIF) th += br * 0.25 * rib.d * Math.pow(1 - psi / PSIF, 0.8); return th; }
  let tpl = null;
  function template(THREE) {
    if (tpl) return tpl;
    const LA = [], LB = [], SE = [];
    const seg = (L, a, la, b, lb) => { L.push(a[0], a[1], a[2], la, b[0], b[1], b[2], lb); };
    const P = (th, psi, k) => { surf(th, psi, k === undefined ? 1.012 : k); return [O[0], O[1], O[2]]; };
    /* the coil in line: the venter (the outline of every whorl, seen flat) and the umbilical seam on either flank */
    { const n = Math.round(WH_ALL * 72); let a = P(TA, 0), s1 = P(TA, PSI0), s2 = P(TA, -PSI0);
      for (let i = 1; i <= n; i++) { const th = TA - i / 72 * TAU, wi = i / 72, l = 0.85 - 0.08 * wi, b = P(th, 0), t1 = P(th, PSI0), t2 = P(th, -PSI0); seg(LA, a, l, b, l); if (wi < 4.5) { seg(LA, s1, 0.4, t1, 0.4); seg(LA, s2, 0.4, t2, 0.4); } a = b; s1 = t1; s2 = t2; } }
    /* the aperture: a lip around the mouth of the tube, and a fainter growth line just behind it */
    for (let q = 0; q < 2; q++) { const th = TA - q * 0.035, k = q ? 1.02 : 1.06; let a = P(th, 0, k); for (let j = 1; j <= 24; j++) { const b = P(th, j / 24 * TAU, k); seg(LA, a, q ? 0.4 : 0.95, b, q ? 0.4 : 0.95); a = b; } }
    /* ribs on both flanks, meeting over the rim */
    for (let k = 0; k < ribs.length; k++) {
      const rb = ribs[k], L = rb.wi < 1.3 ? LA : LB, lum = 0.95 - 0.13 * rb.wi, n1 = rb.wi < 2 ? 5 : 3, n2 = rb.wi < 2 ? 3 : 2;
      for (let sd = -1; sd <= 1; sd += 2) {
        let a = P(ribTh(rb, PSI0, 0), sd * PSI0);
        for (let i = 1; i <= n1; i++) { const psi = lerp(PSI0, PSIF, i / n1), b = P(ribTh(rb, psi, 0), sd * psi); seg(L, a, lum * (0.35 + 0.65 * (i - 1) / n1), b, lum * (0.35 + 0.65 * i / n1)); a = b; }
        const fa = a;
        for (let br = rb.fork ? -1 : 0; br <= (rb.fork ? 1 : 0); br += 2) { a = fa; for (let i = 1; i <= n2; i++) { const psi = lerp(PSIF, 0, i / n2), b = P(ribTh(rb, psi, br), sd * psi); seg(L, a, lum, b, lum); a = b; } }
      }
    }
    /* gas chambers behind the body chamber: septa bowed toward the aperture, and the siphuncle along the outer edge (both in the median plane) */
    { let th = TA - BCL, n = 0;
      while ((TA - th) / TAU < 2.25) {
        const wi = (TA - th) / TAU, d = (17 + 3 * wi) * PI / 180, lum = (n === 0 ? 0.95 : 0.7) * (1 - 0.3 * wi), r0 = rv(th);
        let a = null;
        for (let i = 0; i <= 7; i++) { const s = i / 7, r = r0 * lerp(OVL / W * 1.03, 0.975, s), t2 = th + 0.42 * d * Math.sin(PI * Math.pow(s, 0.8)), b = [r * Math.cos(t2) - CX, r * Math.sin(t2) - CY, 0]; if (a) seg(SE, a, lum, b, lum); a = b; }
        th -= d; n++;
      }
      let a = null; for (let i = 0; i <= 150; i++) { const t2 = TA - BCL - i / 150 * 2.2 * TAU, r = rv(t2) * 0.945, b = [r * Math.cos(t2) - CX, r * Math.sin(t2) - CY, 0]; if (a) seg(SE, a, 0.5, b, 0.5); a = b; }
    }
    /* the glass tube: rings on every rib crest and in every trough between (so the rim is faintly scalloped), smooth within */
    const rings = [];
    rings.push({ th: TA, k: 1.05, rb: null });
    for (let k = 0; k < ribs.length; k++) { const rb = ribs[k], amp = 0.05 * (1 - 0.2 * rb.wi); rings.push({ th: rb.th, k: 1 + amp, rb }, { th: rb.th - rb.d / 2, k: 1 - amp * 0.4, rb }); }
    { let th = rings[rings.length - 1].th; while ((TA - th) / TAU < WH_ALL) { th -= TAU / 20; rings.push({ th, k: 1, rb: null }); } }
    const nr = rings.length, sp = new Float32Array(nr * NRG * 3), si = new Uint16Array((nr - 1) * NRG * 6);
    for (let i = 0; i < nr; i++) for (let j = 0; j < NRG; j++) {
      const R = rings[i], psi = j / NRG * TAU, pf = psi > PI ? TAU - psi : psi, th = R.th + (R.rb ? lean(R.rb, pf) : 0);
      surf(th, psi, R.k); sp[(i * NRG + j) * 3] = O[0]; sp[(i * NRG + j) * 3 + 1] = O[1]; sp[(i * NRG + j) * 3 + 2] = O[2];
    }
    { let q = 0; for (let i = 0; i < nr - 1; i++) for (let j = 0; j < NRG; j++) { const a = i * NRG + j, b = i * NRG + (j + 1) % NRG, c = a + NRG, d = b + NRG; si[q++] = a; si[q++] = c; si[q++] = b; si[q++] = b; si[q++] = c; si[q++] = d; } }
    const shell = new THREE.BufferGeometry(); shell.setAttribute('position', new THREE.BufferAttribute(sp, 3)); shell.setIndex(new THREE.BufferAttribute(si, 1)); shell.computeVertexNormals(); shell.userData.shared = true;
    /* the animal in its body chamber: a soft form filling the last half-whorl */
    const NB = 26, NBR = 10, bp = new Float32Array(NB * NBR * 3), bn = new Float32Array(NB * NBR * 3), bi = new Uint16Array((NB - 1) * NBR * 6);
    for (let i = 0; i < NB; i++) for (let j = 0; j < NBR; j++) {
      const u = i / (NB - 1), th = TA - BCL * 0.96 * (1 - u), psi = j / NBR * TAU, k = 0.8 * Math.pow(Math.sin(PI * (0.06 + 0.5 * Math.min(1, u * 2.2))), 0.7) * (1 - 0.12 * ss(0.85, 1, u)), q = (i * NBR + j) * 3;
      surf(th, psi, k); bp[q] = O[0]; bp[q + 1] = O[1]; bp[q + 2] = O[2];
      bn[q] = Math.cos(psi) * Math.cos(th); bn[q + 1] = Math.cos(psi) * Math.sin(th); bn[q + 2] = Math.sin(psi);
    }
    { let q = 0; for (let i = 0; i < NB - 1; i++) for (let j = 0; j < NBR; j++) { const a = i * NBR + j, b = i * NBR + (j + 1) % NBR, c = a + NBR, d = b + NBR; bi[q++] = a; bi[q++] = c; bi[q++] = b; bi[q++] = b; bi[q++] = c; bi[q++] = d; } }
    const flesh = new THREE.BufferGeometry(); flesh.setAttribute('position', new THREE.BufferAttribute(bp, 3)); flesh.setAttribute('normal', new THREE.BufferAttribute(bn, 3)); flesh.setIndex(new THREE.BufferAttribute(bi, 1)); flesh.userData.shared = true;
    /* head, funnel and eyes (static; they ride the `soft` group, which draws back into the shell) */
    /* the head: a bullet that fills the aperture and narrows to the crown of arms, an eye bulging on either side (built along +x from the aperture's centre) */
    let head;
    { const pts = []; for (let i = 0; i <= 14; i++) { const u = i / 14, x = -0.07 + 0.215 * u, r = AR * (u < 0.3 ? 0.9 : lerp(0.9, 0.4, ss(0.3, 1, u))) * (i === 14 ? 0.6 : 1); pts.push(new THREE.Vector2(Math.max(0.002, r * (i === 0 ? 0.5 : 1)), x)); }
      const hl = new THREE.LatheGeometry(pts, 18); hl.rotateZ(-PI / 2); hl.scale(1, 1, 0.9);
      const e1 = new THREE.SphereGeometry(0.03, 12, 8), e2 = new THREE.SphereGeometry(0.03, 12, 8);
      e1.scale(1, 1, 0.6); e1.translate(0.082, 0.018, 0.074); e2.scale(1, 1, 0.6); e2.translate(0.082, 0.018, -0.074);
      head = mergeGeos(THREE, [hl, e1, e2]); }
    const fun = new THREE.CylinderGeometry(0.55, 1, 1, 12, 3, true); fun.rotateZ(-PI / 2); fun.translate(0.5, 0, 0); fun.userData.shared = true;   // along +x from its root, narrowing to the nozzle
    const EY = [], ex = AC[0] + TH[0] * 0.082 - U1[0] * 0.018, ey = AC[1] + TH[1] * 0.082 - U1[1] * 0.018;
    for (let sd = -1; sd <= 1; sd += 2) {
      const z = sd * 0.083;
      for (let i = 0; i < 16; i++) { const a0 = i / 16 * TAU, a1 = (i + 1) / 16 * TAU; EY.push(ex + 0.026 * Math.cos(a0), ey + 0.026 * Math.sin(a0), z, 0.9, ex + 0.026 * Math.cos(a1), ey + 0.026 * Math.sin(a1), z, 0.9); }
      for (let i = 0; i < 8; i++) { const a0 = -0.9 + i / 8 * 1.8 + PI / 2 + Math.atan2(TH[1], TH[0]), a1 = a0 + 1.8 / 8; EY.push(ex + 0.012 * Math.cos(a0), ey + 0.012 * Math.sin(a0), z * 1.03, 0.7, ex + 0.012 * Math.cos(a1), ey + 0.012 * Math.sin(a1), z * 1.03, 0.7); }   // the slit of the pupil
    }
    /* arms: ten tapering glass tubes, rebuilt each frame; one index list */
    const ai = new Uint16Array(NARM * NSEG * NAR * 6);
    { let q = 0; for (let j = 0; j < NARM; j++) for (let i = 0; i < NSEG; i++) for (let k = 0; k < NAR; k++) { const a = (j * (NSEG + 1) + i) * NAR + k, b = (j * (NSEG + 1) + i) * NAR + (k + 1) % NAR, c = a + NAR, d = b + NAR; ai[q++] = a; ai[q++] = c; ai[q++] = b; ai[q++] = b; ai[q++] = c; ai[q++] = d; } }
    tpl = { shell, flesh, head, fun, gA: staticLines(THREE, LA), gB: staticLines(THREE, LB), gS: staticLines(THREE, SE), gE: staticLines(THREE, EY), ai };
    return tpl;
  }
  /* each arm: where it springs from the crown, and how long */
  const RC = [], RS = []; for (let k = 0; k < NAR; k++) { RC.push(Math.cos(k / NAR * TAU)); RS.push(Math.sin(k / NAR * TAU)); }
  const ARM = []; for (let j = 0; j < NARM; j++) { const al = (j + 0.5) / NARM * TAU; ARM.push({ c: Math.cos(al), s: Math.sin(al), len: 0.36 + 0.09 * hash(j * 7 + 3) + 0.05 * Math.abs(Math.sin(al)), ph: hash(j * 13 + 1) * TAU }); }

  return {
    id: 'ammonite', ages: ['mesozoic'], habit: 'drifter', len: 1.2, count: [4, 6], life: [50, 85], speed: 0.21, zone: [0.75, 4.3],
    restView: 'side', fossilAspect: 1.0, thick: 0.22, stride: 0.5, idle: 0.3, stroke: 0.7, back: true, agility: 0.22, bank: 0.25, bob: 0.1,

    build(T) {
      const THREE = T.THREE, t = template(THREE), bone = T.palette.bone;
      const inner = new THREE.Group(), soft = new THREE.Group();
      const shM = T.glass(bone, 0.42); shM.uniforms.uP.value = 3.0; shM.uniforms.uF.value = 0.01;
      const shell = new THREE.Mesh(t.shell, shM);
      const linesA = new THREE.LineSegments(t.gA, vline(T, 0.5)), linesB = new THREE.LineSegments(t.gB, vline(T, 0.42)), septa = new THREE.LineSegments(t.gS, vline(T, 0.42));
      const flesh = new THREE.Mesh(t.flesh, T.softGlass(bone, 0.4));
      const head = new THREE.Mesh(t.head, T.glass(bone, 0.42)); head.material.uniforms.uP.value = 2.4;
      head.position.set(AC[0], AC[1], 0); head.rotation.z = Math.atan2(TH[1], TH[0]);
      const fun = new THREE.Mesh(t.fun, T.glass(bone, 0.15)); fun.material.uniforms.uP.value = 3;
      fun.position.set(AC[0] + TH[0] * 0.035 + U1[0] * AR * 0.7, AC[1] + TH[1] * 0.035 + U1[1] * AR * 0.7, 0); fun.rotation.z = Math.atan2(TH[1] + 0.75 * U1[1], TH[0] + 0.75 * U1[0]);
      const eyes = new THREE.LineSegments(t.gE, vline(T, 0.7));
      const ag = new THREE.BufferGeometry(); ag.setAttribute('position', dynAttr(THREE, NAV, 3)); ag.setAttribute('normal', dynAttr(THREE, NAV, 3)); ag.setIndex(new THREE.BufferAttribute(t.ai.slice(), 1));
      const arms = new THREE.Mesh(ag, T.glass(bone, 0.46)); arms.material.uniforms.uP.value = 1.8; arms.material.uniforms.uF.value = 0.035;
      [shell, linesA, linesB, septa, flesh, head, fun, eyes, arms].forEach(o => { o.frustumCulled = false; });
      soft.add(head, fun, eyes, arms); inner.add(shell, linesA, linesB, septa, flesh, soft);
      const object = new THREE.Group(); object.add(inner);
      return { object, inner, soft, shell, linesA, linesB, septa, flesh, head, fun, eyes, arms, jet: 0, rock: 0, rv: 0, rk1: 0, rk2: 0, tf: 0, ts: 0, wph: 0, list: 0, kick: 1 };
    },
    reset(b, seed) { b.jet = b.rock = b.rv = b.rk1 = b.rk2 = b.tf = b.ts = 0; b.wph = hash(seed) * TAU; b.list = (hash(seed + 5) - 0.5) * 0.16; b.kick = 0.8 + 0.4 * hash(seed + 9); },

    animate(b, s, dt, T) {
      const live = s.vital, P = jetOf(s.phase) * live * Math.min(1, 0.35 + s.u);
      b.jet += (P - b.jet) * clamp(dt * 6);
      /* each pulse pushes from below the centre, so the whole shell swings like a slow pendulum and settles */
      b.rv += (-0.62 * b.kick * (P - 0.3 * live) - 4.2 * b.rock - 1.5 * b.rv) * dt; b.rock += b.rv * dt;
      b.rk1 += (b.rock - b.rk1) * clamp(dt * 3.2); b.rk2 += (b.rock - b.rk2) * clamp(dt * 1.1);
      b.tf += (s.turn - b.tf) * clamp(dt * 3); b.ts += (s.turn - b.ts) * clamp(dt * 0.9);
      b.wph += dt * (0.8 + 0.5 * b.jet) * (0.15 + 0.85 * live);
      if (!T.drawing) return;
      const rest = s.rest, away = ss(0.12, 0.8, rest), limp = 1 - live, tilt = (b.rock + b.list * live) * (1 - rest);
      b.inner.rotation.z = tilt;
      /* the soft parts: the head draws in a little on each squeeze, and for good as the animal comes to rest (the stone keeps only the shell) */
      const back = 0.018 * b.jet + 0.16 * away + 0.03 * limp;
      b.soft.position.set(-TH[0] * back, -TH[1] * back, 0); b.soft.visible = away < 0.99;
      b.fun.scale.set(0.062 * (1 + 0.2 * b.jet), AR * 0.24 * (1 - 0.3 * b.jet), AR * 0.24 * (1 - 0.3 * b.jet));
      /* arms: a follow-chain in the shell's frame. They gather and stream ahead on the jet (it travels shell first), open and
         curl in the glide, hear of a turn or a rock late toward the tips, hang when it dies and trail upward as it sinks */
      const ap = b.arms.geometry.attributes.position.array, an = b.arms.geometry.attributes.normal.array; let q = 0;
      const jet = b.jet, open = (1 - 0.7 * jet) * (0.35 + 0.65 * live), fall = Math.sin(PI * s.sink) * (1 - rest);
      const cx = AC[0] + TH[0] * 0.135, cy = AC[1] + TH[1] * 0.135;
      for (let j = 0; j < NARM; j++) {
        const A = ARM[j], rx = A.c * U1[0], ry = A.c * U1[1], rz = A.s, tx = -A.s * U1[0], ty = -A.s * U1[1], tz = A.c, sl = A.len / NSEG * (1 - 0.3 * away);
        let px = cx + 0.034 * rx, py = cy + 0.034 * ry, pz = 0.034 * rz, dx = TH[0], dy = TH[1], dz = 0;
        for (let i = 0; i <= NSEG; i++) {
          const u = i / NSEG;
          if (i) {
            const rk = lerp(b.rk1, b.rk2, u) - tilt, fx = Math.cos(rk), fy = Math.sin(rk);                 // the way the water streams past, in the rocking frame
            const wv = Math.sin(b.wph - 2.6 * u + A.ph) * 0.26 * u * live, wt = Math.sin(b.wph * 0.7 - 2.1 * u + A.ph * 1.7) * 0.2 * u * live;
            const kr = open * (0.85 - 1.7 * u * u) + wv, kf = (0.2 + 1.5 * jet + 0.5 * Math.min(1, s.u)) * u * live, kd = -(0.12 + 1.5 * limp) * u * (1 - fall) + 1.6 * fall * u, kz = -lerp(b.tf, b.ts, u) * 1.4 * u;
            dx = TH[0] * (1 - 0.5 * u) + rx * kr + tx * wt + fx * kf; dy = TH[1] * (1 - 0.5 * u) + ry * kr + ty * wt + fy * kf + kd; dz = rz * kr + tz * wt + kz;
            const l = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz); dx *= l; dy *= l; dz *= l; px += dx * sl; py += dy * sl; pz += dz * sl;
          }
          /* a ring about the arm's own direction */
          let e1x = tx, e1y = ty, e1z = tz; const dt1 = e1x * dx + e1y * dy + e1z * dz; e1x -= dt1 * dx; e1y -= dt1 * dy; e1z -= dt1 * dz;
          const l1 = 1 / Math.max(1e-5, Math.sqrt(e1x * e1x + e1y * e1y + e1z * e1z)); e1x *= l1; e1y *= l1; e1z *= l1;
          const e2x = dy * e1z - dz * e1y, e2y = dz * e1x - dx * e1z, e2z = dx * e1y - dy * e1x, w = 0.0015 + 0.0135 * Math.pow(1 - u, 1.25);
          for (let k = 0; k < NAR; k++, q += 3) {
            const c = RC[k], sn = RS[k], nx = c * e1x + sn * e2x, ny = c * e1y + sn * e2y, nz = c * e1z + sn * e2z;
            ap[q] = px + nx * w; ap[q + 1] = py + ny * w; ap[q + 2] = pz + nz * w; an[q] = nx; an[q + 1] = ny; an[q + 2] = nz;
          }
        }
      }
      b.arms.geometry.attributes.normal.needsUpdate = true;
      b.arms.geometry.attributes.position.needsUpdate = true;
      /* light. Tint has just set every material to its base times s.k: trim the dense sets by size on screen, and let the soft
         parts and the chambers go as it comes to rest, so that what lies on the bed is the imprint */
      const big = ss(36, 170, s.px), gone = 1 - away;
      b.linesA.material.opacity *= 0.5 + 0.5 * big;
      b.linesB.visible = s.px > 52; b.linesB.material.opacity *= big;
      b.septa.visible = s.px > 44 && rest < 0.98; b.septa.material.opacity *= (0.4 + 0.6 * big) * (1 - rest);
      b.shell.material.uniforms.uI.value *= (0.7 + 0.3 * big) * (1 - 0.25 * rest);
      b.flesh.visible = gone > 0.02; b.flesh.material.uniforms.uI.value *= gone * (0.75 + 0.25 * jet);
      b.head.material.uniforms.uI.value *= gone; b.fun.material.uniforms.uI.value *= gone; b.eyes.material.opacity *= gone * (0.4 + 0.6 * big); b.arms.material.uniforms.uI.value *= gone;
    },

    /* the imprint: the ribbed spiral seen flat. By seed it is crisp, or crushed to a broken film, or whole inside the outline of a round
       nodule. The framework passes no seed to fossil(): a fourth argument is used if given, else one is read from where the imprint is
       being drawn in the section (see NOTES-fauna-d.md); with neither, the classic. */
    fossil(g, T, index, seed) {
      const w = g.lineWidth, a0 = g.globalAlpha, px = 1 / w;
      if (seed === undefined && g.canvas && g.canvas.id === 'rock' && g.getTransform) seed = Math.round(g.getTransform().e / (T.dpr || 1));
      const u = seed === undefined ? 0.9 : hash(seed * 3 + 1), kind = u < 0.2 ? 2 : u < 0.5 ? 1 : 0, rnd = mulberry((seed | 0) + 77);   // 0 crisp, 1 crushed film, 2 in a nodule
      const whorls = kind === 1 ? 3.6 : px > 90 ? WH_ALL : 4.5, gapA = rnd() * TAU, gapW = 0.25 + 0.3 * rnd(), c1 = gapA + 1.3 + rnd() * 1.5, c2 = c1 + 1.6 + rnd() * 1.6;
      const outer = a => TA - ((((TA - a) % TAU) + TAU) % TAU);                                         // the outer whorl's coil angle at a polar angle
      const flaked = th => kind === 1 && th > TA - TAU && Math.abs(((th - gapA) % TAU + TAU + PI) % TAU - PI) < gapW;   // a stretch of the last whorl has flaked away
      const pt = (th, r) => { O[0] = r * Math.cos(th) - CX; O[1] = -(r * Math.sin(th) - CY); };
      /* the spiral: the rim of each whorl is the seam of the next */
      g.globalAlpha = a0 * (kind === 1 ? 0.6 : 0.95); g.lineWidth = w * (kind === 1 ? 0.9 : 1.2);
      { const n = Math.round(whorls * 60); let pen = false; g.beginPath();
        for (let i = 0; i <= n; i++) { const th = TA - i / 60 * TAU; if (flaked(th) && i % 3 === 0) pen = false; pt(th, rv(th)); if (pen) g.lineTo(O[0], O[1]); else { g.moveTo(O[0], O[1]); pen = true; } }
        g.stroke(); }
      g.beginPath(); pt(TA, rv(TA) * 1.012); g.moveTo(O[0], O[1]); pt(TA + 0.03, rv(TA) * (KC + 0.2 * KA)); g.lineTo(O[0], O[1]); pt(TA, rv(TA) * OVL / W); g.lineTo(O[0], O[1]); g.stroke();   // the aperture
      /* ribs: the same paths as the body's, flattened */
      const far = px < 46 ? 1.05 : px < 90 ? 2.1 : WH_RIB, step = px < 30 ? 3 : px < 60 ? 2 : 1;
      g.lineWidth = w * (kind === 1 ? 0.7 : 0.85);
      for (let k = 0; k < ribs.length; k += step) {
        const rb = ribs[k]; if (rb.wi > far || rb.wi > whorls - 0.4) break; if (flaked(rb.th) || (kind === 1 && rnd() < 0.1)) continue;
        const fork = rb.fork && px >= 60 && rb.wi < 2.2;
        g.globalAlpha = a0 * (kind === 1 ? 0.5 : 0.8) * (1 - 0.14 * rb.wi); g.beginPath();
        for (let i = 0; i <= 4; i++) { const psi = lerp(PSI0, fork ? PSIF : 0, i / 4), th = ribTh(rb, psi, 0); pt(th, rv(th) * (KC + KA * Math.cos(psi))); if (i) g.lineTo(O[0], O[1]); else g.moveTo(O[0], O[1]); }
        if (fork) { const fx = O[0], fy = O[1]; for (let br = -1; br <= 1; br += 2) { g.moveTo(fx, fy); for (let i = 1; i <= 2; i++) { const psi = lerp(PSIF, 0, i / 2), th = ribTh(rb, psi, br); pt(th, rv(th) * (KC + KA * Math.cos(psi))); g.lineTo(O[0], O[1]); } } }
        g.stroke();
      }
      if (kind === 1 && px > 50) {   // crushed: two cracks run out across the film, and the centre has gone to flecks
        g.globalAlpha = a0 * 0.42; g.lineWidth = w * 0.7; g.beginPath();
        for (let c = 0; c < 2; c++) { const a = c ? c2 : c1, R = rv(outer(a)) * 1.01; for (let i = 0; i <= 5; i++) { const u = i / 5; pt(a + 0.07 * (rnd() - 0.5) * (i > 0 && i < 5 ? 1 : 0.3), lerp(0.16 * RA, R, u)); if (i) g.lineTo(O[0], O[1]); else g.moveTo(O[0], O[1]); } }
        for (let c = 0; c < 9; c++) { const th = rnd() * TAU, r1 = RA * 0.12 * Math.sqrt(rnd()); pt(th, r1); g.moveTo(O[0], O[1]); pt(th + 0.5, r1 * 1.15); g.lineTo(O[0], O[1]); }
        g.stroke();
      }
      if (kind === 2) {   // the nodule that kept it whole: a rounded, slightly lumpy outline about the shell, and a parting in the mud to either side
        g.globalAlpha = a0 * 0.42; g.lineWidth = w * 0.9; g.beginPath();
        const p1 = rnd() * TAU, p2 = rnd() * TAU, n = 72;
        for (let i = 0; i <= n; i++) { const a = i / n * TAU, k = 1 + 0.022 * Math.sin(3 * a + p1) + 0.012 * Math.sin(5 * a + p2), x = (WD / 2 + 0.036) * k * Math.cos(a), y = (HT / 2 + 0.03) * k * Math.sin(a); if (i) g.lineTo(x, y); else g.moveTo(x, y); }
        g.stroke();
      }
      g.globalAlpha = a0; g.lineWidth = w;
    }
  };
})();
T.defineSpecies(AMM);

/* a smooth open polyline through 2D points (Catmull-Rom), n pieces a span */
function smooth(p, n) {
  const m = p.length / 2, o = [];
  for (let i = 0; i < m - 1; i++) {
    const i0 = Math.max(0, i - 1), i3 = Math.min(m - 1, i + 2);
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      for (let c = 0; c < 2; c++) { const a = p[i0 * 2 + c], b = p[i * 2 + c], d = p[(i + 1) * 2 + c], e = p[i3 * 2 + c]; o.push(0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t2 + (3 * b - a - 3 * d + e) * t3)); }
    }
  }
  o.push(p[m * 2 - 2], p[m * 2 - 1]); return o;
}
/* a line-set under construction: 3D segments with light, a station and a kind per vertex; and the same outlines for the imprint */
function LineSet() { this.v = []; }
LineSet.prototype.seg = function (a, b, la, lb, kind) { this.v.push(a[0], a[1], a[2], a[3] || 0, la, kind || 0, b[0], b[1], b[2], b[3] || 0, lb === undefined ? la : lb, kind || 0); };
LineSet.prototype.bake = function () { const v = this.v, n = v.length / 6, o = { n, P: new Float32Array(n * 4), C: new Float32Array(n * 3), K: new Uint8Array(n) }; for (let i = 0; i < n; i++) { o.P[i * 4] = v[i * 6]; o.P[i * 4 + 1] = v[i * 6 + 1]; o.P[i * 4 + 2] = v[i * 6 + 2]; o.P[i * 4 + 3] = v[i * 6 + 3]; o.C[i * 3] = o.C[i * 3 + 1] = o.C[i * 3 + 2] = v[i * 6 + 4]; o.K[i] = v[i * 6 + 5]; } this.v = null; return o; };
function drawF(g, F, px, a0, w) {   // imprint polylines { p, a, w, lo, hi, c }: drawn when lo <= px < hi
  for (let i = 0; i < F.length; i++) { const f = F[i]; if (px < f.lo || px >= f.hi) continue; g.globalAlpha = a0 * f.a; g.lineWidth = w * f.w; strokePoly(g, f.p, f.c); }
  g.globalAlpha = a0; g.lineWidth = w;
}

/* =====================================================================================================
   ICHTHYOSAUR (after Stenopterygius). A tuna-shaped reptile drawn as an X-ray: a faint glass body, and inside it
   the skeleton in fine line: the long toothed beak, the great eye with its ring of plates, the column of disc
   vertebrae that kinks DOWN into the lower lobe of the crescent tail, the rib basket, the pebble mosaics of the
   flippers. The trunk is stiff; the rear third and the tail sweep from side to side (in z), the flippers steer.
   Body and imprint coincide (the Holzmaden slab): every line is entered once, for the 3D sets and for the imprint.
   ===================================================================================================== */
const ICH = (function () {
  const PXS = [-0.385, -0.34, -0.28, -0.2, -0.1, 0.0, 0.1, 0.18, 0.25, 0.29, 0.325, 0.36, 0.40, 0.45, 0.5];
  const fT = curve(PXS, [0.016, 0.026, 0.044, 0.066, 0.088, 0.100, 0.104, 0.100, 0.090, 0.079, 0.064, 0.041, 0.019, 0.006, -0.008]);      // back
  const fB = curve(PXS, [-0.014, -0.022, -0.038, -0.058, -0.080, -0.094, -0.098, -0.092, -0.076, -0.060, -0.046, -0.036, -0.027, -0.019, -0.012]);   // belly
  const fW = curve(PXS, [0.008, 0.013, 0.024, 0.040, 0.058, 0.070, 0.074, 0.070, 0.058, 0.048, 0.040, 0.026, 0.018, 0.011, 0.004]);      // half-width
  const fS = curve([-0.385, -0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.29], [0.001, 0.012, 0.024, 0.034, 0.040, 0.042, 0.038, 0.030]);              // the backbone in the trunk
  const fM = curve([0.297, 0.33, 0.36, 0.42, 0.5], [-0.030, -0.016, -0.009, -0.006, -0.0098]);                                             // the line of the mouth
  const KX = -0.385, TIPX = -0.497, TIPY = -0.146, EXP = 0.86;
  /* the backbone, head to tail tip, as one path: t 0..TB along the trunk, TB..1 down the lower lobe */
  const TB = 0.8;
  function col(t, o) { if (t <= TB) { const x = lerp(0.287, KX, t / TB); o[0] = x; o[1] = fS(x); } else { const u = (t - TB) / (1 - TB), a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u; o[0] = a * KX + b * -0.418 + c * TIPX; o[1] = a * 0.001 + b * -0.026 + c * TIPY; } }
  const wall = (x, y) => { const yc = (fT(x) + fB(x)) / 2, hh = (fT(x) - fB(x)) / 2, t = Math.min(1, Math.abs((y - yc) / hh)); return fW(x) * Math.pow(Math.max(0, 1 - Math.pow(t, 2 / EXP)), EXP / 2); };
  /* flippers: pivot, size, the two rest sweeps (as the slab keeps them: one a little ahead of the other), the living pose */
  const FL = [
    { x: 0.215, y: -0.062, k: 1, side: 1, rest: 0.98, live: 0.8, splay: 0.62 }, { x: 0.215, y: -0.062, k: 1, side: -1, rest: 0.62, live: 0.8, splay: 0.62 },
    { x: -0.135, y: -0.064, k: 0.43, side: 1, rest: 1.15, live: 1.0, splay: 0.6 }, { x: -0.135, y: -0.064, k: 0.43, side: -1, rest: 0.75, live: 1.0, splay: 0.6 }
  ];
  const SMAX = 1.3, NST = 72;
  let tpl = null;
  function template(THREE) {
    if (tpl) return tpl;
    const sets = [new LineSet(), new LineSet(), new LineSet()], F = [], O = [0, 0];   // 0 skeleton, 1 fine detail, 2 the soft outline
    const fos = (p, a, w, lo, hi, c) => { F.push({ p, a, w: w || 1, lo: lo || 0, hi: hi || 1e9, c: !!c }); };
    const tipL = x => x > 0.42 ? 1 - 0.6 * (x - 0.42) / 0.08 : 1;   // six lines meet at the tip of the beak: let them thin out
    const sOf = (x, y, lag) => 0.5 - x + (lag ? 0.9 * Math.abs(y) * ss(-0.38, -0.45, x) : 0);
    /* a polyline in the side view. z: number | function(x, y); mirror: also at -z. f: imprint { a, w, lo, hi } or null */
    function pl(set, p, lum, z, mirror, f, close, lag) {
      const L = sets[set], n = p.length / 2;
      for (let sd = 1; sd >= (mirror ? -1 : 1); sd -= 2) for (let i = 0; i < (close ? n : n - 1); i++) {
        const j = (i + 1) % n, x0 = p[i * 2], y0 = p[i * 2 + 1], x1 = p[j * 2], y1 = p[j * 2 + 1], z0 = typeof z === 'function' ? z(x0, y0) : z || 0, z1 = typeof z === 'function' ? z(x1, y1) : z || 0;
        L.seg([x0, y0, sd * z0, sOf(x0, y0, lag)], [x1, y1, sd * z1, sOf(x1, y1, lag)], lum * tipL(x0), lum * tipL(x1), 0);
      }
      if (f) fos(p, f.a, f.w, f.lo, f.hi, close);
    }
    /* the same for a flipper pair: p in the flipper's own frame (root at the origin, pointing down -y); pair 0 fore, 1 hind */
    function fl(set, pair, p, lum, f, close) {
      const L = sets[set], n = p.length / 2;
      for (let q = 0; q < 2; q++) {
        const D = FL[pair * 2 + q], kind = pair * 2 + q + 1, c = Math.cos(D.rest), s = Math.sin(D.rest), fp = [];
        for (let i = 0; i < n; i++) { const lx = p[i * 2] * D.k, ly = p[i * 2 + 1] * D.k; fp.push(D.x + lx * c + ly * s, D.y - lx * s + ly * c); }
        for (let i = 0; i < (close ? n : n - 1); i++) { const j = (i + 1) % n; L.seg([p[i * 2] * D.k, p[i * 2 + 1] * D.k, 0], [p[j * 2] * D.k, p[j * 2 + 1] * D.k, 0], lum, lum, kind); }
        if (f) fos(fp, f.a, f.w, f.lo, f.hi, close);
      }
    }
    const circle = (cx, cy, r, n, ry) => { const p = []; for (let i = 0; i < n; i++) { const a = i / n * TAU; p.push(cx + r * Math.cos(a), cy + (ry || r) * Math.sin(a)); } return p; };
    const side = x => 0.82 * fW(x);

    /* ---- the soft outline: back, belly, dorsal fin, the crescent tail (no bone in the fin or the upper lobe) ---- */
    { const top = [], bot = []; for (let i = 0; i <= 44; i++) { const x = lerp(0.5, -0.372, i / 44); top.push(x, fT(x)); bot.push(x, fB(x)); }
      pl(2, top, 0.8, 0, false, { a: 0.3, w: 0.9 }); pl(2, bot, 0.8, 0, false, { a: 0.3, w: 0.9 }); }
    const DORS = smooth([0.05, 0.1025, 0.02, 0.128, -0.02, 0.156, -0.058, 0.178, -0.064, 0.15, -0.072, 0.118, -0.09, 0.0905], 5);
    pl(2, DORS, 0.9, 0, false, { a: 0.34, w: 0.9 });
    const TAIL = smooth([-0.368, 0.0195, -0.4, 0.036, -0.435, 0.071, -0.47, 0.106, -0.5, 0.136, -0.477, 0.094, -0.455, 0.05, -0.444, 0.008, -0.447, -0.034, -0.461, -0.082, -0.48, -0.122, -0.5, -0.152, -0.468, -0.117, -0.431, -0.071, -0.4, -0.036, -0.368, -0.0165], 5);
    pl(2, TAIL, 0.9, 0, false, { a: 0.34, w: 0.9 }, false, true);

    /* ---- the skull: a long slim beak, the roof rising to the cranium, the lower jaw; drawn on both sides of the head ---- */
    const ROOF = smooth([0.499, -0.0085, 0.45, 0.0035, 0.40, 0.0155, 0.372, 0.029, 0.352, 0.046, 0.33, 0.058, 0.31, 0.0655, 0.296, 0.065, 0.289, 0.046, 0.2885, 0.012, 0.297, -0.03], 4);
    pl(0, ROOF, 0.95, (x) => side(x), true, { a: 0.95, w: 1.1 });
    { const m = []; for (let i = 0; i <= 20; i++) { const x = lerp(0.4995, 0.297, i / 20); m.push(x, fM(x)); } pl(0, m, 0.85, (x) => side(x) * 0.9, true, { a: 0.8, w: 0.9 }); }
    pl(0, smooth([0.4995, -0.0125, 0.45, -0.0175, 0.40, -0.0245, 0.35, -0.0335, 0.312, -0.043, 0.289, -0.0465, 0.2835, -0.036, 0.297, -0.03], 4), 0.95, (x) => side(x) * 0.95, true, { a: 0.95, w: 1.1 });
    pl(0, [0.482, -0.0045, 0.43, 0.0005, 0.385, 0.0055], 0.4, (x) => side(x), true, { a: 0.4, w: 0.7, lo: 150 });                       // the groove along the snout
    pl(0, [0.39, 0.011, 0.381, 0.0145, 0.373, 0.0165], 0.7, (x) => side(x), true, { a: 0.6, w: 0.8, lo: 110 });                         // the nostril, just before the eye
    pl(0, circle(0.303, 0.044, 0.006, 10, 0.0095), 0.5, 0.036, true, { a: 0.45, w: 0.7, lo: 150 }, true);                              // the opening behind the eye
    /* the eye: a very large orbit, and within it the ring of bony plates */
    const EX = 0.3335, EY = 0.0165, EZ = 0.037;
    pl(0, circle(EX, EY, 0.0305, 36), 0.8, EZ * 0.97, true, { a: 0.6, w: 0.8, lo: 70 }, true);
    pl(0, circle(EX, EY, 0.0262, 32), 1, EZ, true, { a: 1, w: 1.1 }, true);
    pl(0, circle(EX, EY, 0.0122, 22), 1, EZ * 1.04, true, { a: 1, w: 1 }, true);
    for (let i = 0; i < 14; i++) { const a = (i + 0.3) / 14 * TAU, c = Math.cos(a), sn = Math.sin(a); pl(i % 2 ? 1 : 0, [EX + 0.0128 * c, EY + 0.0128 * sn, EX + 0.0256 * Math.cos(a + 0.05), EY + 0.0256 * Math.sin(a + 0.05)], 0.75, EZ * 1.02, true, { a: 0.7, w: 0.7, lo: i % 2 ? 190 : 110 }); }
    /* teeth: many, small, conical, interlocking along both jaws */
    for (let i = 0; i < 31; i++) {
      const x = 0.494 - i * 0.0049, y = fM(x), x2 = x - 0.00245, y2 = fM(x2), f = i % 2 ? { a: 0.6, w: 0.6, lo: 300 } : { a: 0.6, w: 0.6, lo: 210 }, k = 0.6 + 0.4 * Math.sin(PI * Math.min(1, (i + 2) / 22));
      pl(1, [x, y + 0.0012, x - 0.0012, y - 0.0068 * k], 0.8, (xx) => side(xx) * 0.9, true, f);
      pl(1, [x2, y2 - 0.0085 * k, x2 - 0.001, y2 + 0.0006], 0.8, (xx) => side(xx) * 0.86, true, f);
    }

    /* ---- the backbone: about 120 disc vertebrae, shrinking down the kinked tail; neural spines above, chevrons below the tail ---- */
    const NV = 122, vt = []; { let t = 0.004, d = 0.0128; for (let i = 0; i < NV; i++) { vt.push(t); t += d * (t < TB ? 1 - 0.38 * t / TB : 0.62 * (1 - 0.55 * (t - TB) / (1 - TB))); } const k = 0.996 / vt[NV - 1]; for (let i = 0; i < NV; i++) vt[i] *= k; }
    const cH = t => t < TB ? lerp(0.0135, 0.0185, ss(0, 0.3, t / TB)) * lerp(1, 0.47, ss(0.45, 1, t / TB)) : lerp(0.0087, 0.0016, Math.pow((t - TB) / (1 - TB), 0.8));
    const up = [], dn = [], A = [0, 0], B = [0, 0];
    for (let i = 0; i <= 120; i++) { const t = i / 120; col(t, A); col(Math.min(1, t + 0.004), B); const dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1, h = cH(t) / 2; up.push(A[0] - dy / l * h * -1 * -1, A[1] + Math.abs(dx / l) * h); dn.push(A[0] + dy / l * h * -1 * -1, A[1] - Math.abs(dx / l) * h); }
    pl(0, up, 0.85, 0, false, { a: 0.9, w: 1 }, false, true); pl(0, dn, 0.85, 0, false, { a: 0.9, w: 1 }, false, true);
    for (let i = 0; i < NV; i++) {
      const t = vt[i]; col(t, A); col(Math.min(1, t + 0.004), B); let dx = B[0] - A[0], dy = B[1] - A[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
      const h = cH(t) / 2, nx = -dy, ny = dx, sgn = ny < 0 ? -1 : 1, jx = A[0], jy = A[1];
      pl(i % 3 ? 1 : 0, [jx + nx * h, jy + ny * h, jx - nx * h, jy - ny * h], 0.7, 0, false, { a: 0.75, w: 0.7, lo: i % 3 ? 230 : 110 }, false, true);          // the joint between two discs
      if (t < TB * 0.99 && i > 0) {   // neural spine: up and back from the disc
        const k = lerp(0.03, 0.011, ss(0.3, 1, t / TB)) * (0.6 + 0.4 * ss(0, 0.12, t / TB)), ux = sgn * nx, uy = sgn * ny;
        pl(i % 2 ? 1 : 0, [jx + ux * h * 1.2, jy + uy * h * 1.2, jx + ux * (h + k) - 0.35 * k, jy + uy * (h + k)], 0.5, 0.004, false, { a: 0.45, w: 0.7, lo: i % 2 ? 260 : 150 });
      }
      if (t > 0.5 * TB && t < TB * 0.98 && i % 2 === 0) { const k = 0.012; pl(1, [jx - sgn * nx * h * 1.2, jy - sgn * ny * h * 1.2, jx - sgn * nx * (h + k) - 0.5 * k, jy - sgn * ny * (h + k)], 0.45, 0.003, false, { a: 0.4, w: 0.7, lo: 220 }); }
    }
    /* ---- the rib basket: long thin ribs sweeping down and back around the body wall, shorter at the neck and toward the hips ---- */
    { let n = 0;
      for (let i = 2; i < NV; i++) {
        const t = vt[i]; if (t > TB * 0.63) break; col(t, A);
        const u = t / (TB * 0.63), len = lerp(0.5, 1, ss(0, 0.22, u)) * lerp(1, 0.36, ss(0.55, 1, u)), x0 = A[0], y0 = A[1] - cH(t) * 0.4, y1 = lerp(y0, fB(x0 - 0.03) * 0.9, len), sw = 0.05 * len + 0.012, p = [];
        for (let k = 0; k <= 8; k++) { const q = k / 8; p.push(x0 - sw * Math.pow(q, 1.7) + 0.016 * len * Math.sin(PI * Math.pow(q, 0.8)), lerp(y0, y1, Math.pow(q, 0.9))); }
        const zf = (x, y) => 0.9 * wall(x, y) * ss(0, 0.26, (y0 - y) / Math.max(1e-4, y0 - y1)) + 0.004;
        pl(n % 2 ? 1 : 0, p, 0.62, zf, true, { a: 0.62, w: 0.75, lo: n % 2 ? 200 : n % 4 ? 100 : 0 }); n++;
      } }
    /* ---- girdles ---- */
    pl(0, smooth([0.213, -0.058, 0.204, -0.04, 0.197, -0.018], 3), 0.6, (x, y) => 0.92 * wall(x, y), true, { a: 0.6, w: 0.9, lo: 90 });                        // shoulder blade
    pl(0, circle(0.236, -0.071, 0.019, 12, 0.012), 0.55, 0.03, true, { a: 0.55, w: 0.8, lo: 110 }, true);                                                   // coracoid
    pl(0, smooth([-0.133, -0.06, -0.124, -0.044, -0.118, -0.03], 3), 0.5, (x, y) => 0.9 * wall(x, y), true, { a: 0.5, w: 0.8, lo: 110 });                       // hip bone

    /* ---- flippers: the upper arm bone, two forearm bones, then a tight mosaic of pebble bones in rows down the paddle ---- */
    const LEAD = smooth([0.012, 0.004, 0.0245, -0.03, 0.027, -0.06, 0.02, -0.1, 0.005, -0.13, -0.012, -0.148], 5), TRAIL = smooth([-0.012, -0.148, -0.0225, -0.12, -0.027, -0.085, -0.025, -0.05, -0.019, -0.02, -0.012, 0.004], 5);
    const edge = (E, y) => { for (let i = 0; i < E.length - 2; i += 2) { const y0 = E[i + 1], y1 = E[i + 3]; if ((y - y0) * (y - y1) <= 0 && y0 !== y1) return lerp(E[i], E[i + 2], (y - y0) / (y1 - y0)); } return E[0]; };
    for (let pair = 0; pair < 2; pair++) {
      fl(2, pair, LEAD.concat(TRAIL), 0.7, { a: 0.4, w: 0.8 }, false);
      fl(0, pair, [-0.0105, 0.002, 0.0105, 0.002, 0.0085, -0.012, 0.0145, -0.029, -0.015, -0.029, -0.0085, -0.012], 0.9, { a: 0.9, w: 0.9, lo: 70 }, true);                 // humerus (femur)
      fl(0, pair, [0.001, -0.031, 0.014, -0.031, 0.016, -0.043, 0.002, -0.044], 0.75, { a: 0.75, w: 0.8, lo: 110 }, true);
      fl(0, pair, [-0.001, -0.031, -0.0145, -0.031, -0.016, -0.043, -0.002, -0.044], 0.75, { a: 0.75, w: 0.8, lo: 110 }, true);
      /* rows of pebbles; the columns are the digits. Drawn small they become the digits' lines */
      const cols = [[], [], [], [], []], rnd = mulberry(7 + pair);
      let y = -0.0505, r = 0;
      while (y > -0.143) {
        const u = (y + 0.05) / -0.093, sz = lerp(0.0098, 0.0042, Math.pow(u, 0.8)), a = edge(TRAIL, y) + 0.0035, b = edge(LEAD, y) - 0.0035, n = Math.max(1, Math.min(5, Math.round((b - a) / sz)));
        for (let c = 0; c < n; c++) {
          const cx = n === 1 ? (a + b) / 2 : lerp(a + sz * 0.45, b - sz * 0.45, c / (n - 1)), rr = sz * 0.46, rot = rnd() * 1.0, hex = [];
          for (let q = 0; q < 6; q++) hex.push(cx + rr * Math.cos(rot + q / 6 * TAU), y + rr * 0.92 * Math.sin(rot + q / 6 * TAU));
          if (pair === 0 || r % 2 === 0) fl(1, pair, hex, 0.8, { a: 0.7, w: 0.6, lo: pair ? 420 : 230 }, true);
          cols[Math.round(n === 1 ? 2 : c * 4 / (n - 1))].push(cx, y);
        }
        y -= sz * 0.98; r++;
      }
      for (let c = 0; c < 5; c++) if (cols[c].length >= 4) fl(0, pair, cols[c], 0.34, { a: 0.6, w: 0.8, hi: pair ? 420 : 230, lo: pair ? 120 : 0 }, false);
    }

    /* ---- the glass: the body, as rings of a rounded section along the trunk ---- */
    const NBS = 36, NBR = 16, nb = NBS * NBR, BP = new Float32Array(nb * 4), BN = new Float32Array(nb * 3), BI = new Uint16Array((NBS - 1) * NBR * 6);
    for (let i = 0; i < NBS; i++) {
      const u = i / (NBS - 1), x = lerp(0.5, -0.385, Math.pow(u, 1.12)), yc = (fT(x) + fB(x)) / 2, hh = (fT(x) - fB(x)) / 2, hw = fW(x);
      for (let j = 0; j < NBR; j++) {
        const be = j / NBR * TAU, c = Math.cos(be), sn = Math.sin(be), q = i * NBR + j, pc = Math.sign(c) * Math.pow(Math.abs(c), EXP), ps = Math.sign(sn) * Math.pow(Math.abs(sn), EXP);
        BP[q * 4] = x; BP[q * 4 + 1] = yc + hh * ps; BP[q * 4 + 2] = hw * pc; BP[q * 4 + 3] = 0.5 - x;
        const nz = c / hw, ny = sn / hh, l = Math.hypot(nz, ny) || 1; BN[q * 3] = i === 0 ? 0.5 : 0; BN[q * 3 + 1] = ny / l; BN[q * 3 + 2] = nz / l;
      }
    }
    { let q = 0; for (let i = 0; i < NBS - 1; i++) for (let j = 0; j < NBR; j++) { const a = i * NBR + j, b = i * NBR + (j + 1) % NBR, c = a + NBR, d = b + NBR; BI[q++] = a; BI[q++] = c; BI[q++] = b; BI[q++] = b; BI[q++] = c; BI[q++] = d; } }
    /* the fins that hold no bone: dorsal fin and tail crescent, as flat films */
    const FP = [], FI = [];
    if (THREE) [DORS, TAIL].forEach((poly, w) => {
      const base = FP.length / 4, pts = []; for (let i = 0; i < poly.length; i += 2) pts.push(new THREE.Vector2(poly[i], poly[i + 1]));
      const tri = THREE.ShapeUtils.triangulateShape(pts, []);
      for (let i = 0; i < pts.length; i++) FP.push(pts[i].x, pts[i].y, 0, sOf(pts[i].x, pts[i].y, w === 1));
      tri.forEach(f => FI.push(base + f[0], base + f[1], base + f[2]));
    });
    tpl = { sets: sets.map(s => s.bake()), F, BP, BN, BI, nb, FP: new Float32Array(FP), FI: new Uint16Array(FI), nf: FP.length / 4 };
    return tpl;
  }
  /* per-frame scratch, shared by every ichthyosaur (animate is never re-entered) */
  const ZD = new Float32Array(NST + 1), SA = new Float32Array(NST + 1), CA = new Float32Array(NST + 1), XS = new Float32Array(NST + 1), FM = new Float32Array(4 * 7);
  let sagK = 0;
  function writeLines(obj, S) {
    const out = obj.geometry.attributes.position.array, P = S.P, K = S.K;
    for (let i = 0, n = S.n; i < n; i++) {
      const k = K[i], x = P[i * 4], y = P[i * 4 + 1], z = P[i * 4 + 2];
      if (k === 0) {
        const f = Math.min(NST - 0.001, P[i * 4 + 3] * (NST / SMAX)), i0 = f | 0, fr = f - i0, sa = SA[i0];
        out[i * 3] = x + XS[i0] - z * sa; out[i * 3 + 1] = y + sagK * (4 * x * x - 0.3); out[i * 3 + 2] = ZD[i0] + (ZD[i0 + 1] - ZD[i0]) * fr + z * CA[i0];
      } else {
        const m = (k - 1) * 7, ax = x * FM[m + 3] + y * FM[m + 4], ay = -x * FM[m + 4] + y * FM[m + 3];
        out[i * 3] = FM[m] + ax; out[i * 3 + 1] = FM[m + 1] + ay * FM[m + 5]; out[i * 3 + 2] = FM[m + 2] + ay * FM[m + 6];
      }
    }
    obj.geometry.attributes.position.needsUpdate = true;
  }

  return {
    id: 'ichthyosaur', ages: ['mesozoic'], habit: 'swimmer', len: 3.0, count: [1, 2], life: [55, 90], speed: 0.85, zone: [1.0, 4.2],
    restView: 'side', fossilAspect: 0.37, thick: 0.15, stride: 0.62, idle: 0.3, agility: 0.42, bank: 0.9,

    build(T) {
      const THREE = T.THREE, t = template(THREE), bone = T.palette.bone, object = new THREE.Group();
      const mk = (S, op) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', dynAttr(THREE, S.n, 3)); g.setAttribute('color', new THREE.BufferAttribute(S.C.slice(), 3)); const o = new THREE.LineSegments(g, vline(T, op)); o.frustumCulled = false; return o; };
      const bones = mk(t.sets[0], 0.6), fine = mk(t.sets[1], 0.46), soft = mk(t.sets[2], 0.36);
      const bg = new THREE.BufferGeometry(); bg.setAttribute('position', dynAttr(THREE, t.nb, 3)); bg.setAttribute('normal', dynAttr(THREE, t.nb, 3)); bg.setIndex(new THREE.BufferAttribute(t.BI.slice(), 1));
      const skin = new THREE.Mesh(bg, T.glass(bone, 0.3)); skin.material.uniforms.uP.value = 2.4; skin.material.uniforms.uF.value = 0.012; skin.frustumCulled = false;
      const fg = new THREE.BufferGeometry(); fg.setAttribute('position', dynAttr(THREE, t.nf, 3)); fg.setAttribute('normal', dynAttr(THREE, t.nf, 3)); fg.setIndex(new THREE.BufferAttribute(t.FI.slice(), 1));
      const fins = new THREE.Mesh(fg, T.glass(bone, 0.3)); fins.material.uniforms.uP.value = 1.6; fins.material.uniforms.uF.value = 0.045; fins.frustumCulled = false;
      object.add(skin, fins, soft, bones, fine);
      return { object, bones, fine, soft, skin, fins, tf: 0, ts: 0, cl: 0, trim: 0 };
    },
    reset(b, seed) { b.tf = b.ts = b.cl = 0; b.trim = hash(seed) * TAU; },

    animate(b, s, dt, T) {
      b.tf += (s.turn - b.tf) * clamp(dt * 3.5); b.ts += (s.turn - b.ts) * clamp(dt * 1.2); b.cl += (s.climb - b.cl) * clamp(dt * 2);
      b.trim += dt * 0.5 * (0.2 + 0.8 * s.vital);
      if (!T.drawing) return;
      const t = template(T.THREE), rest = s.rest, live = (1 - rest), alive = s.vital * live;
      /* the sweep: nothing ahead of the shoulders but a small recoil; the rear third and the tail carry a wave from side to side */
      const A = 0.1 * (0.3 + 0.7 * Math.min(1, s.u)) * alive, ph = s.phase, ds = SMAX / NST;
      for (let i = 0; i <= NST; i++) {
        const sx = i * ds, env = Math.pow(ss(0.3, 1, sx), 1.45) * (sx > 1 ? 1 + 1.4 * (sx - 1) : 1), lag = lerp(b.tf, b.ts, Math.min(1, sx));
        ZD[i] = A * env * Math.sin(ph - 2.5 * sx) - A * 0.09 * Math.max(0, 1 - sx / 0.32) * Math.sin(ph - 0.6) + 0.2 * lag * sx * sx * live;
      }
      let xs = 0;
      for (let i = 0; i <= NST; i++) { const d = (ZD[Math.min(NST, i + 1)] - ZD[Math.max(0, i - 1)]) / (ds * (i === 0 || i === NST ? 1 : 2)), l = 1 / Math.sqrt(1 + d * d); SA[i] = -d * l; CA[i] = l; XS[i] = xs; xs += (1 - l) * ds; }
      sagK = Math.sin(PI * s.sink) * live * 0.03;
      /* flippers: held out and back, trimming slowly; the inner one drops into a turn, both answer a climb; they fold flat as it comes to rest */
      const limp = 1 - s.vital;
      for (let k = 0; k < 4; k++) {
        const D = FL[k], fore = k < 2, m = k * 7, f = Math.min(NST - 1, (0.5 - D.x) * (NST / SMAX)) | 0;
        const sw = lerp((D.live + (fore ? 0.1 : 0.06) * Math.sin(b.trim + k * 1.7) - (fore ? 0.5 : 0.2) * b.cl + D.side * b.tf * 0.35) * (1 - 0.55 * limp) + 0.1 * limp, D.rest, rest);
        const sp = lerp(D.splay + D.side * b.tf * 0.5 + 0.07 * Math.sin(b.trim * 0.8 + k), 0.25, limp) * live;
        FM[m] = D.x + XS[f]; FM[m + 1] = D.y + sagK * (4 * D.x * D.x - 0.3); FM[m + 2] = ZD[f] + D.side * 0.86 * fW(D.x) * (fore ? 0.8 : 0.7);
        FM[m + 3] = Math.cos(sw); FM[m + 4] = Math.sin(sw); FM[m + 5] = Math.cos(sp); FM[m + 6] = -D.side * Math.sin(sp);
      }
      writeLines(b.bones, t.sets[0]); writeLines(b.soft, t.sets[2]);
      const big = s.px > 150; b.fine.visible = big; if (big) writeLines(b.fine, t.sets[1]);
      /* glass */
      const bp = b.skin.geometry.attributes.position.array, bn = b.skin.geometry.attributes.normal.array, BP = t.BP, BN = t.BN;
      for (let i = 0, n = t.nb; i < n; i++) {
        const x = BP[i * 4], z = BP[i * 4 + 2], f = Math.min(NST - 0.001, BP[i * 4 + 3] * (NST / SMAX)), i0 = f | 0, sa = SA[i0], ca = CA[i0];
        bp[i * 3] = x + XS[i0] - z * sa; bp[i * 3 + 1] = BP[i * 4 + 1] + sagK * (4 * x * x - 0.3); bp[i * 3 + 2] = ZD[i0] + (ZD[i0 + 1] - ZD[i0]) * (f - i0) + z * ca;
        const nx = BN[i * 3], nz = BN[i * 3 + 2]; bn[i * 3] = nx * ca - nz * sa; bn[i * 3 + 1] = BN[i * 3 + 1]; bn[i * 3 + 2] = nz * ca + nx * sa;
      }
      b.skin.geometry.attributes.position.needsUpdate = true; b.skin.geometry.attributes.normal.needsUpdate = true;
      const fp = b.fins.geometry.attributes.position.array, fn = b.fins.geometry.attributes.normal.array, FP = t.FP;
      for (let i = 0, n = t.nf; i < n; i++) {
        const x = FP[i * 4], f = Math.min(NST - 0.001, FP[i * 4 + 3] * (NST / SMAX)), i0 = f | 0;
        fp[i * 3] = x + XS[i0]; fp[i * 3 + 1] = FP[i * 4 + 1] + sagK * (4 * x * x - 0.3); fp[i * 3 + 2] = ZD[i0] + (ZD[i0 + 1] - ZD[i0]) * (f - i0);
        fn[i * 3] = -SA[i0]; fn[i * 3 + 1] = 0; fn[i * 3 + 2] = CA[i0];
      }
      b.fins.geometry.attributes.position.needsUpdate = true; b.fins.geometry.attributes.normal.needsUpdate = true;
      /* light: an X-ray. The film stays faint and the skeleton fine; small or far, the dense sets are held back */
      const sz = ss(60, 300, s.px);
      b.bones.material.opacity *= 0.55 + 0.45 * sz; b.fine.material.opacity *= ss(150, 330, s.px);
      b.soft.material.opacity *= 0.7 + 0.3 * sz;
      b.skin.material.uniforms.uI.value *= 1 - 0.45 * rest; b.fins.material.uniforms.uI.value *= 1 - 0.3 * rest;
    },

    fossil(g) { const t = tpl || template(T.THREE), w = g.lineWidth; drawF(g, t.F, 1 / w, g.globalAlpha, w); }
  };
})();
T.defineSpecies(ICH);

/* =====================================================================================================
   WHALE: a slender rorqual of fin-whale build. A vast soft-glass body dissolving at its edge, and on it long fine
   contours: thirty throat grooves from chin to navel, the line of the jaw, the flank, the ridge of the back. Narrow
   flippers, a small hooked dorsal fin two thirds back, broad HORIZONTAL flukes that beat slowly up and down with
   a flex travelling along the tail stock, then a long glide. Now and then a slow lunge: the mouth gapes, the
   grooved throat balloons and empties. Within, the faintest hint of skull, bowed jaw bones, spine, ribs.
   The stone keeps only a whale fall: as silt covers the body the flesh fades and the skeleton settles out of the
   animal into the plan of the fall (skull, two jaw bones lying apart like brackets, a line of spool vertebrae,
   ribs fallen aside, flipper bones), which is the imprint. Every bone is entered once, for both.
   ===================================================================================================== */
const WHA = (function () {
  const XS_ = [-0.5, -0.485, -0.45, -0.40, -0.33, -0.25, -0.15, -0.05, 0.05, 0.15, 0.22, 0.28, 0.34, 0.40, 0.46, 0.5];
  const fT = curve(XS_, [0.003, 0.006, 0.014, 0.024, 0.036, 0.050, 0.064, 0.072, 0.074, 0.070, 0.063, 0.053, 0.037, 0.023, 0.011, 0.0005]);
  const fB = curve(XS_, [-0.003, -0.005, -0.012, -0.020, -0.030, -0.042, -0.056, -0.068, -0.076, -0.078, -0.074, -0.068, -0.058, -0.045, -0.030, -0.011]);
  const fW = curve(XS_, [0.002, 0.004, 0.007, 0.011, 0.020, 0.034, 0.050, 0.062, 0.068, 0.070, 0.068, 0.062, 0.052, 0.038, 0.022, 0.004]);
  const fMid = curve([-0.5, 0.1, 0.2, 0.26, 0.285, 0.31, 0.35, 0.42, 0.5], [0, -0.002, -0.006, -0.02, -0.025, -0.016, -0.006, 0.0, -0.005]);   // the widest level: along the head it is the line of the mouth
  const fSp = curve([-0.49, -0.4, -0.25, -0.1, 0.05, 0.2, 0.28], [0, 0.003, 0.012, 0.024, 0.03, 0.027, 0.02]);                                  // the backbone
  const fU = x => lerp(1, 0.66, ss(0.25, 0.36, x));                                                                                           // the flat upper jaw is narrower than the bowed lower jaws
  const JX = 0.285, JY = -0.024, EXP = 0.9, SMAX = 1.12, NST = 64;
  const bal = x => Math.pow(Math.sin(PI * clamp((0.485 - x) / 0.55)), 1.3);
  const SP = [0, 0, 0, 0, 0, 0];
  function surfPt(x, be, lowForce, k) {   // a point on the skin: x, y, z, and how far it follows the dropping jaw, the ballooning throat (down, and out)
    const c = Math.cos(be), sn = Math.sin(be), ym = fMid(x), wl = fW(x), hw = lerp(wl, wl * fU(x), ss(-0.1, 0.4, sn));
    const pc = Math.sign(c) * Math.pow(Math.abs(c), EXP), ps = Math.sign(sn) * Math.pow(Math.abs(sn), EXP), low = lowForce === undefined ? ss(0.05, -0.25, sn) : lowForce, b = bal(x);
    SP[0] = x; SP[1] = ym + (sn >= 0 ? fT(x) - ym : ym - fB(x)) * ps * (k || 1); SP[2] = hw * pc * (k || 1);
    SP[3] = low * ss(0.21, 0.32, x); SP[4] = -0.07 * b * Math.max(0, -ps) * low; SP[5] = 0.34 * b * low;
  }
  const FLP = [{ x: 0.2, y: -0.046, side: 1, live: 0.95, splay: 1.0, fx: 0.236, fy: 0.05, fsw: 1.3, fth: -PI }, { x: 0.2, y: -0.046, side: -1, live: 0.95, splay: 1.0, fx: 0.228, fy: -0.052, fsw: 1.22, fth: 0 }];
  let tpl = null;
  function template(THREE) {
    if (tpl) return tpl;
    const F = [], FS = [[], [], [], []], fos = (p, a, w, lo, hi, c, piece) => { (piece ? FS[piece] : F).push({ p, a, w: w || 1, lo: lo || 0, hi: hi || 1e9, c: !!c }); };
    /* ---------- flesh: lines on the skin. Per vertex: x, y, z, station, jaw, balloon-down, balloon-out, kind (0 skin, 1 2 flippers) ---------- */
    const FV = [];
    const sv = (lum, kind, st) => { FV.push(SP[0], SP[1], SP[2], st === undefined ? 0.5 - SP[0] : st, SP[3], SP[4], SP[5], lum, kind || 0); };
    function onSkin(pts, lum, lowForce, k, mirror) {   // pts: [x, beta, ...]; lum number or function(i/n)
      const n = pts.length / 2;
      for (let sd = 1; sd >= (mirror ? -1 : 1); sd -= 2) for (let i = 0; i < n - 1; i++) for (let e = 0; e < 2; e++) { const j = i + e, be = pts[j * 2 + 1]; surfPt(pts[j * 2], sd > 0 ? be : PI - be, lowForce, k); sv(typeof lum === 'function' ? lum(j / (n - 1)) : lum); }
    }
    function flat(p, lum, zf, mirror, lag) {   // a polyline given in x, y (z from zf); or, with lag, in x, z on the fluke plane
      const n = p.length / 2;
      for (let sd = 1; sd >= (mirror ? -1 : 1); sd -= 2) for (let i = 0; i < n - 1; i++) for (let e = 0; e < 2; e++) {
        const j = i + e, x = p[j * 2], q = p[j * 2 + 1];
        if (lag) { SP[0] = x; SP[1] = 0; SP[2] = sd * q; SP[3] = SP[4] = SP[5] = 0; sv(lum, 0, 0.5 - x + 0.4 * Math.abs(q)); }
        else { SP[0] = x; SP[1] = q; SP[2] = sd * (typeof zf === 'function' ? zf(x, q) : zf || 0); SP[3] = SP[4] = SP[5] = 0; sv(lum, 0); }
      }
    }
    function onFlip(p, lum) { const n = p.length / 2; for (let k = 1; k <= 2; k++) for (let i = 0; i < n - 1; i++) for (let e = 0; e < 2; e++) { const j = i + e; SP[0] = p[j * 2]; SP[1] = p[j * 2 + 1]; SP[2] = SP[3] = SP[4] = SP[5] = 0; sv(lum, k, 0); } }
    /* throat grooves: long pleats from the chin to the navel, fanning over the whole underside */
    for (let k = -15; k <= 15; k++) {
      const be = -PI / 2 + k * 0.07, a = Math.abs(k) / 15, x1 = lerp(-0.05, 0.075, Math.pow(a, 1.4)), x0 = 0.489 - 0.012 * a, p = [];
      for (let i = 0; i <= 40; i++) p.push(lerp(x0, x1, i / 40), be);
      onSkin(p, u => (0.1 + 0.6 * Math.pow(a, 1.3)) * ss(0, 0.14, u) * (1 - ss(0.72, 1, u)) * (k % 2 ? 0.7 : 1), undefined, 1.004);
    }
    /* the line of the jaw: the rim of the flat upper jaw, and the lip of the lower jaw that drops away from it */
    { const up = [], lo = [], fl = [], dr = [], vk = [];
      for (let i = 0; i <= 30; i++) { const x = lerp(0.4985, 0.287, i / 30); up.push(x, 0.05); lo.push(x, -0.03); }
      onSkin(up, 0.95, 0, 1.004, true); onSkin(lo, 0.9, 1, 1.006, true);
      for (let i = 0; i <= 44; i++) { const x = lerp(0.262, -0.47, i / 44); fl.push(x, 0.0); }
      onSkin(fl, u => 0.5 * Math.pow(Math.sin(PI * u), 0.6), 0, 1.003, true);                                   // the flank
      for (let i = 0; i <= 50; i++) { const x = lerp(0.47, -0.495, i / 50); dr.push(x, PI / 2); }
      onSkin(dr, u => 0.55 * Math.pow(Math.sin(PI * Math.min(1, u * 1.1)), 0.5), 0, 1.002, false);              // the ridge of the back
      for (let i = 0; i <= 24; i++) { const x = lerp(-0.06, -0.495, i / 24); vk.push(x, -PI / 2); }
      onSkin(vk, u => 0.5 * Math.pow(Math.sin(PI * u), 0.6), 0, 1.002, false); }                                // the keel under the tail stock
    /* the eye, small, just above the corner of the mouth; the paired blowholes behind a low splash guard */
    for (let q = 0; q < 2; q++) { const p = [], r = q ? 0.0016 : 0.0042; for (let i = 0; i <= 14; i++) { const a = i / 14 * TAU; p.push(0.266 + r * Math.cos(a), -0.011 + r * 0.8 * Math.sin(a)); } flat(p, q ? 0.6 : 0.55, () => fW(0.266) * 0.985, true); }
    flat([0.318, 0.004, 0.304, 0.006, 0.296, 0.0035], 0.7, 0, false); { const n = FV.length / 9; for (let i = n - 4; i < n; i++) { FV[i * 9 + 2] = FV[i * 9 + 1]; FV[i * 9 + 1] = fT(FV[i * 9]) + 0.001; } }
    { const a = [0.318, 0.004, 0.304, 0.006, 0.296, 0.0035]; for (let i = 0; i < 2; i++) for (let e = 0; e < 2; e++) { const j = i + e; SP[0] = a[j * 2]; SP[1] = fT(a[j * 2]) + 0.001; SP[2] = -a[j * 2 + 1]; SP[3] = SP[4] = SP[5] = 0; sv(0.7, 0); } }
    { const p = []; for (let i = 0; i <= 8; i++) { const a = -1.1 + i / 8 * 2.2; p.push(0.326 + 0.012 * Math.cos(a) - 0.012, PI / 2 + 0 * a); } const n0 = FV.length / 9; onSkin(p, 0.4, 0, 1.0, false); for (let i = n0; i < FV.length / 9; i++) { const j = ((i - n0 + 1) >> 1), a = -1.1 + j / 8 * 2.2; FV[i * 9] = 0.316 + 0.012 * Math.cos(a); FV[i * 9 + 2] = 0.012 * Math.sin(a); FV[i * 9 + 1] = fT(FV[i * 9]) + 0.0008; FV[i * 9 + 3] = 0.5 - FV[i * 9]; } }
    /* baleen: a fringe of fine plates hanging from the rim of the upper jaw, seen when the mouth opens */
    for (let i = 0; i < 56; i++) for (let sd = -1; sd <= 1; sd += 2) {
      const x = 0.468 - i * 0.00315, len = 0.03 * Math.sin(PI * Math.pow((i + 1) / 58, 0.55));
      surfPt(x, sd > 0 ? 0.04 : PI - 0.04, 0, 0.99); const y0 = SP[1], z0 = SP[2] * 0.96; SP[1] = y0; SP[2] = z0; sv(0.5);
      SP[0] = x - 0.004; SP[1] = y0 - len; SP[2] = z0 * 0.86; SP[3] = SP[4] = SP[5] = 0; sv(0.12);
    }
    /* fins that hold no bone: the small hooked dorsal fin, the flukes; and the narrow flipper blades */
    const DORS = smooth([-0.143, 0.0632, -0.163, 0.0745, -0.183, 0.086, -0.199, 0.0895, -0.1965, 0.0805, -0.1925, 0.069, -0.203, 0.0562], 5);
    flat(DORS, 0.8, 0, false);
    const FLK = smooth([-0.436, 0.006, -0.447, 0.03, -0.462, 0.062, -0.48, 0.095, -0.4985, 0.124, -0.5, 0.108, -0.4975, 0.08, -0.4965, 0.05, -0.4975, 0.022, -0.4895, 0.0], 5);
    flat(FLK, 0.85, 0, true, true);
    const BLADE = smooth([0.008, 0.002, 0.0165, -0.03, 0.0155, -0.065, 0.0065, -0.1, -0.004, -0.118, -0.0125, -0.09, -0.0145, -0.055, -0.0125, -0.02, -0.008, 0.002], 5);
    onFlip(BLADE, 0.75);
    const nfv = FV.length / 9, FLV = new Float32Array(FV), FLC = new Float32Array(nfv * 3); for (let i = 0; i < nfv; i++) FLC[i * 3] = FLC[i * 3 + 1] = FLC[i * 3 + 2] = FV[i * 9 + 7];

    /* ---------- the skeleton: rigid parts. Each has an alive pivot and attitude and a fallen place and angle; vertices are local (u, v) ---------- */
    const parts = [], KV = [];   // KV: u, v, part, lum
    /* type 0: alive = pivot A, Rx or Ry(phi) * Rz(psiA); fallen = B, Rz(psiB).  type 1: a vertebra (alive on the flexing spine).  type 2: flipper bones */
    const part = o => { parts.push(Object.assign({ type: 0, A: [0, 0, 0], B: [0, 0], axis: 0, phi: 0, psiA: 0, psiB: 0, jaw: 0, pitch: 0, post: 0 }, o)); return parts.length - 1; };
    function bone(pi, p, lum, f, close, piece) {
      const P = parts[pi], n = p.length / 2;
      for (let i = 0; i < (close ? n : n - 1); i++) { const j = (i + 1) % n; KV.push(p[i * 2], p[i * 2 + 1], pi, lum, p[j * 2], p[j * 2 + 1], pi, lum); }
      if (f) { const q = [], c = Math.cos(P.psiB), s = Math.sin(P.psiB), th = P.type === 2 ? Math.cos(P.fth) : 1;
        if (P.type === 2) { const cs = Math.cos(P.fsw), sn = Math.sin(P.fsw); for (let i = 0; i < n; i++) { const ax = p[i * 2] * cs + p[i * 2 + 1] * sn, ay = -p[i * 2] * sn + p[i * 2 + 1] * cs; q.push(P.B[0] + ax, P.B[1] + ay * th); } }
        else for (let i = 0; i < n; i++) q.push(P.B[0] + p[i * 2] * c - p[i * 2 + 1] * s, P.B[1] + p[i * 2] * s + p[i * 2 + 1] * c);
        fos(q, f.a, f.w, f.lo, f.hi, close, piece); }
    }
    const mir = p => { const q = p.slice(); for (let i = 1; i < q.length; i += 2) q[i] = -q[i]; return q; };
    /* the skull from above: a long triangular beak, the broad shelves over the eyes, the small braincase behind */
    { const sk = part({ A: [0.283, 0.022, 0], B: [0.283, 0.001], axis: 0, phi: PI / 2, psiB: 0.015, post: -0.12 });
      const half = smooth([0.212, 0.0006, 0.17, 0.0085, 0.12, 0.0175, 0.078, 0.027, 0.054, 0.035, 0.047, 0.05, 0.031, 0.056, 0.013, 0.05, 0.001, 0.035, -0.006, 0.017, -0.0075, 0], 4);
      bone(sk, half, 1, { a: 1, w: 1.2 }); bone(sk, mir(half), 1, { a: 1, w: 1.2 });
      const pm = [0.208, 0.001, 0.15, 0.0042, 0.09, 0.0062, 0.058, 0.0046, 0.05, 0.0005]; bone(sk, pm, 0.6, { a: 0.6, w: 0.8, lo: 110 }); bone(sk, mir(pm), 0.6, { a: 0.6, w: 0.8, lo: 110 });
      const mx = smooth([0.185, 0.0045, 0.13, 0.011, 0.08, 0.019, 0.056, 0.028], 3); bone(sk, mx, 0.4, { a: 0.4, w: 0.7, lo: 220 }); bone(sk, mir(mx), 0.4, { a: 0.4, w: 0.7, lo: 220 });
      const vx = smooth([0.048, 0.006, 0.04, 0.02, 0.022, 0.024, 0.006, 0.02, -0.002, 0.008], 3); bone(sk, vx, 0.6, { a: 0.6, w: 0.8, lo: 150 }); bone(sk, mir(vx), 0.6, { a: 0.6, w: 0.8, lo: 150 });
      bone(sk, smooth([0.047, 0.05, 0.04, 0.038, 0.045, 0.03], 3), 0.45, { a: 0.45, w: 0.7, lo: 220 }); bone(sk, mir(smooth([0.047, 0.05, 0.04, 0.038, 0.045, 0.03], 3)), 0.45, { a: 0.45, w: 0.7, lo: 220 }); }
    /* the two lower jaw bones: long, bowed outward, not joined at the chin. In the fall they lie apart like brackets */
    for (let sd = 1; sd >= -1; sd -= 2) {
      const mp = part({ A: [JX, -0.03, 0], B: sd > 0 ? [0.272, 0.011] : [0.262, -0.011], axis: 0, phi: PI / 2, psiB: sd > 0 ? 0.06 : -0.1, jaw: 1, pitch: 0.1 });
      const out = [], inn = [];
      for (let i = 0; i <= 22; i++) {
        const mv = q => 0.045 + 0.019 * Math.sin(PI * Math.pow(q, 0.9)) - 0.045 * Math.pow(q, 2.6), t = i / 22, u = 0.214 * t, v = mv(t), t2 = Math.min(1, t + 0.01), du = 0.214 * (t2 - t), dv = mv(t2) - v, l = Math.hypot(du, dv) || 1, th = 0.0044 * (1 - 0.55 * t) * (1 + 0.5 * Math.exp(-t * 30));
        out.push(u - dv / l * th, sd * (v + du / l * th)); inn.unshift(u + dv / l * th, sd * (v - du / l * th));
      }
      bone(mp, out.concat(inn), 1, { a: 1, w: 1.1 }, true);
    }
    /* the backbone: sixty-odd spools, short in the neck, largest in the loins, dwindling to the fluke notch; each with its wings */
    const NVT = 61, vx = [], vd = []; { let x = 0.2765; for (let i = 0; i < NVT; i++) { const d = i < 7 ? 0.0042 : i < 22 ? 0.0118 : i < 36 ? 0.0146 : 0.0146 * (1 - 0.74 * (i - 36) / (NVT - 36)); x -= d / 2; vx.push(x); vd.push(d); x -= d / 2; } }
    const yFall = x => -0.005 + 0.007 * Math.sin(3.1 * (x - 0.1)) + (x < -0.2 ? 0.3 * Math.pow(-0.2 - x, 1.6) : 0);
    const vparts = [];
    for (let i = 0; i < NVT; i++) {
      const x = vx[i], d = vd[i], hl = 0.4 * d, hh = (i < 7 ? 0.0095 : i < 22 ? 0.0105 : i < 36 ? 0.013 : 0.013 * (1 - 0.8 * Math.pow((i - 36) / (NVT - 36), 0.9))), lost = i === 33 || i === 34 || i === 47 || i === 21;
      const slope = Math.atan2(yFall(x + 0.004) - yFall(x - 0.004), 0.008);
      const vp = part({ type: 1, A: [x, fSp(x), 0], B: [x + (lost ? 0.007 : 0), yFall(x) + (i === 33 ? -0.021 : i === 34 ? -0.014 : i === 47 ? 0.017 : i === 21 ? 0.012 : 0)], psiB: slope + (i === 33 ? 0.7 : i === 34 ? -0.5 : i === 47 ? 1.2 : i === 21 ? -0.4 : 0) });
      vparts.push(vp);
      const lo = i % 3 === 1 ? 0 : i % 3 === 2 ? 100 : 170;
      bone(vp, [-hl, -hh, -hl, hh, -hl * 0.3, hh * 0.8, hl * 0.3, hh * 0.8, hl, hh, hl, -hh, hl * 0.3, -hh * 0.8, -hl * 0.3, -hh * 0.8], 0.85, { a: 0.85, w: 0.85, lo }, true);
      if (i >= 7 && i < 46) { const k = (i < 22 ? 1.5 : i < 36 ? 2.0 : 2.0 * (1 - (i - 36) / 11)) * hh; bone(vp, [0, hh * 0.9, -hl * 0.5, hh + k], 0.6, { a: 0.6, w: 0.7, lo: Math.max(lo, 130) }); bone(vp, [0, -hh * 0.9, -hl * 0.5, -hh - k * 0.9], 0.6, { a: 0.6, w: 0.7, lo: Math.max(lo, 130) }); }
    }
    fos((() => { const p = []; for (let i = 0; i < NVT; i++) { if (i === 33 || i === 34 || i === 47 || i === 21) continue; p.push(parts[vparts[i]].B[0], parts[vparts[i]].B[1]); } return p; })(), 0.7, 1, 0, 100);   // drawn small, the column is one line
    /* ribs: alive they hang round the chest; fallen they lie aside, swept back, some flat along the column */
    const rnd = mulberry(20261202);
    for (let r = 0; r < 12; r++) for (let sd = 1; sd >= -1; sd -= 2) {
      const vi = 8 + r, V = parts[vparts[vi]], q = r / 11, Lr = 0.08 * (0.55 + 0.45 * Math.sin(PI * Math.pow(q, 0.6))) * (1 - 0.22 * q), sg = sd > 0 ? -1 : 1, odd = rnd();
      const th = (sd > 0 ? -PI + 0.95 : -0.95) + (rnd() - 0.5) * 0.16 + (odd < 0.16 ? (sd > 0 ? 0.55 : -0.55) : 0) + sd * 0.22 * (q - 0.5);   // the canonical rib hangs down -y, bowed along x: this turns it to where it fell
      const rp = part({ A: [V.A[0] - 0.002, V.A[1] - 0.006, sd * 0.008], B: [V.B[0] + (rnd() - 0.5) * 0.005, V.B[1] + sd * (0.012 + 0.004 * rnd())], axis: 1, phi: PI / 2, psiA: 0, psiB: th, post: -0.3 - 0.3 * q });
      const o1 = [], o2 = [];
      for (let i = 0; i <= 10; i++) { const t = i / 10, a = sg * 0.22 * Lr * Math.sin(PI * Math.pow(t, 0.72)) * (1 - 0.25 * t), bb = -Lr * t, w = 0.0013 * (1 - 0.8 * t); o1.push(a + sg * w, bb); o2.unshift(a - sg * w, bb); }
      bone(rp, o1.concat(o2), 0.8, { a: 0.8, w: 0.8, lo: (r % 2) ? 120 : 0 }, false);
    }
    /* shoulder blades: broad fans; and the flipper bones: a short upper arm, two forearm bones, the long fingers */
    for (let sd = 1; sd >= -1; sd -= 2) {
      const fan = smooth([0.005, 0, 0.016, sd * 0.02, 0.008, sd * 0.032, -0.009, sd * 0.031, -0.018, sd * 0.02, -0.006, 0], 4);
      const sp = part({ A: [0.203, -0.03, sd * 0.057], B: sd > 0 ? [0.25, 0.022] : [0.243, -0.026], axis: 0, phi: sd > 0 ? 0 : PI, psiA: sd > 0 ? -0.2 : 0.2, psiB: sd > 0 ? 0.7 : -0.55 });
      bone(sp, fan, 0.75, { a: 0.75, w: 0.85, lo: 90 }, true); bone(sp, [0.0, 0, 0.001, sd * 0.028], 0.4, { a: 0.4, w: 0.7, lo: 220 });
    }
    for (let k = 0; k < 2; k++) {
      const D = FLP[k], fp = part({ type: 2, flip: k, B: [D.fx, D.fy], fsw: D.fsw, fth: D.fth });
      bone(fp, [-0.0058, 0.001, 0.0058, 0.001, 0.0048, -0.009, 0.0078, -0.021, -0.0078, -0.021, -0.0048, -0.009], 0.9, { a: 0.9, w: 0.9, lo: 70 }, true);
      bone(fp, [0.0012, -0.023, 0.0082, -0.023, 0.0092, -0.049, 0.002, -0.05], 0.8, { a: 0.8, w: 0.8, lo: 110 }, true);
      bone(fp, [-0.0012, -0.023, -0.0082, -0.023, -0.0098, -0.047, -0.0022, -0.05], 0.8, { a: 0.8, w: 0.8, lo: 110 }, true);
      const DL = [0.03, 0.05, 0.046, 0.024];
      for (let d = 0; d < 4; d++) {
        const x0 = lerp(0.0068, -0.0072, d / 3), n = Math.round(DL[d] / 0.0085); let px = x0, py = -0.055; const all = [px, py];
        for (let j = 0; j < n; j++) { const a = -0.1 - 0.2 * (d / 3 - 0.3) - 0.05 * j, l = 0.0085 * (1 - 0.06 * j), nx = px + Math.sin(a) * l, ny = py - Math.cos(a) * l; bone(fp, [lerp(px, nx, 0.12), lerp(py, ny, 0.12), lerp(px, nx, 0.9), lerp(py, ny, 0.9)], 0.75, { a: 0.75, w: 1, lo: 200 }); px = nx; py = ny; all.push(px, py); }
        fos((() => { const P = parts[fp], cs = Math.cos(P.fsw), sn = Math.sin(P.fsw), th = Math.cos(P.fth), q = []; for (let i = 0; i < all.length; i += 2) { const ax = all[i] * cs + all[i + 1] * sn, ay = -all[i] * sn + all[i + 1] * cs; q.push(P.B[0] + ax, P.B[1] + ay * th); } return q; })(), 0.6, 0.8, 0, 200);
      }
    }
    const nkv = KV.length / 4, KU = new Float32Array(nkv * 2), KP = new Uint8Array(nkv), KC = new Float32Array(nkv * 3);
    for (let i = 0; i < nkv; i++) { KU[i * 2] = KV[i * 4]; KU[i * 2 + 1] = KV[i * 4 + 1]; KP[i] = KV[i * 4 + 2]; KC[i * 3] = KC[i * 3 + 1] = KC[i * 3 + 2] = KV[i * 4 + 3]; }
    /* loose bones for the scattered imprints (BRIEF 7): pieces 1..3, drawn about the origin */
    { const rib = (x, y, rot, L, sg) => { const p = [], c = Math.cos(rot), s = Math.sin(rot); for (let i = 0; i <= 10; i++) { const t = i / 10, a = sg * 0.3 * L * Math.sin(PI * Math.pow(t, 0.72)) * (1 - 0.25 * t), bb = -L * (t - 0.5); p.push(x + a * c - bb * s, y + a * s + bb * c); } return p; };
      const spool = (x, y, rot, d, hh) => { const hl = 0.4 * d, q = [-hl, -hh, -hl, hh, -hl * 0.3, hh * 0.8, hl * 0.3, hh * 0.8, hl, hh, hl, -hh, hl * 0.3, -hh * 0.8, -hl * 0.3, -hh * 0.8], p = [], c = Math.cos(rot), s = Math.sin(rot); for (let i = 0; i < q.length; i += 2) p.push(x + q[i] * c - q[i + 1] * s, y + q[i] * s + q[i + 1] * c); return p; };
      fos(rib(0, 0.06, 1.35, 0.075, 1), 0.8, 0.9, 0, 1e9, false, 1);
      fos(spool(-0.012, -0.064, 0.3, 0.0146, 0.013), 0.85, 0.85, 0, 1e9, true, 2); fos(spool(0.012, -0.07, -0.5, 0.0146, 0.0125), 0.85, 0.85, 0, 1e9, true, 2);
      fos(rib(-0.008, 0.066, 1.75, 0.07, -1), 0.8, 0.9, 0, 1e9, false, 3); fos(spool(0.03, 0.072, 1.1, 0.013, 0.011), 0.85, 0.85, 0, 1e9, true, 3); }

    /* ---------- the glass: the body as rings; flat films for dorsal fin, flukes and flipper blades ---------- */
    const NBS = 48, NBR = 24, nb = NBS * NBR, BV = new Float32Array(nb * 7), BN = new Float32Array(nb * 3), BI = new Uint16Array((NBS - 1) * NBR * 6);
    for (let i = 0; i < NBS; i++) {
      const x = lerp(0.4995, -0.4995, i / (NBS - 1));
      for (let j = 0; j < NBR; j++) {
        const be = (j + 0.5) / NBR * TAU, q = i * NBR + j; surfPt(x, be);
        for (let c = 0; c < 6; c++) BV[q * 7 + c] = SP[c]; BV[q * 7 + 6] = 0.5 - x;
        const hw = Math.max(1e-4, fW(x)), hy = Math.max(1e-4, Math.sin(be) >= 0 ? fT(x) - fMid(x) : fMid(x) - fB(x)), nz = Math.cos(be) / hw, ny = Math.sin(be) / hy, l = Math.hypot(nz, ny) || 1;
        BN[q * 3] = i === 0 ? 0.6 : i === NBS - 1 ? -0.6 : 0; BN[q * 3 + 1] = ny / l; BN[q * 3 + 2] = nz / l;
      }
    }
    { let q = 0; for (let i = 0; i < NBS - 1; i++) for (let j = 0; j < NBR; j++) { const a = i * NBR + j, b = i * NBR + (j + 1) % NBR, c = a + NBR, d = b + NBR; BI[q++] = a; BI[q++] = c; BI[q++] = b; BI[q++] = b; BI[q++] = c; BI[q++] = d; } }
    const PV = [], PI_ = [];   // films: x, y, z, station, kind (0 dorsal fin: normal z; 3 fluke: normal y; 1 2 flipper blades)
    const film = (poly, kind, map) => { const base = PV.length / 5, pts = [], m = poly.length - (poly[0] === poly[poly.length - 2] && poly[1] === poly[poly.length - 1] ? 2 : 0); for (let i = 0; i < m; i += 2) pts.push(new THREE.Vector2(poly[i], poly[i + 1])); const tri = THREE.ShapeUtils.triangulateShape(pts, []); pts.forEach(p => map(p.x, p.y)); tri.forEach(f => PI_.push(base + f[0], base + f[1], base + f[2])); void kind; };
    if (THREE) film(DORS, 0, (x, y) => PV.push(x, y, 0, 0.5 - x, 0));
    if (THREE) { const full = FLK.slice(); for (let i = FLK.length - 4; i >= 0; i -= 2) full.push(FLK[i], -FLK[i + 1]); full.push(full[0], full[1]); film(full, 3, (x, z) => PV.push(x, 0, z, 0.5 - x + 0.4 * Math.abs(z), 3)); }
    if (THREE) for (let k = 1; k <= 2; k++) film(BLADE, k, (x, y) => PV.push(x, y, 0, 0, k));
    tpl = { F, FS, FLV, FLC, nfv, parts, KU, KP, KC, nkv, vparts, BV, BN, BI, nb, PV: new Float32Array(PV), PI: new Uint16Array(PI_), np: PV.length / 5 };
    return tpl;
  }
  /* per-frame scratch */
  const YD = new Float32Array(NST + 1), SA = new Float32Array(NST + 1), CA = new Float32Array(NST + 1), XS = new Float32Array(NST + 1), ZT = new Float32Array(NST + 1);
  const FM = new Float32Array(2 * 9), PM = new Float32Array(160 * 9);
  /* The framework gives every side-resting body a tilt of up to 0.1 rad and a fall of 3.5 to 9 s. On a body this long the tilt leaves
     one end of the carcass (and of its imprint) most of a unit above the bed, and the fall is brisk for something vast; so as the sink
     begins the whale adjusts its own record: tilt, target attitude, rest height, fall time; and, once at rest, the time the silt takes.
     This touches life.js internals (the records in Tank.life.list), so every field is checked; without them nothing happens. See
     NOTES-fauna-d.md. */
  let EUL = null;
  function level(b, T, stage) {
    const L = T.life && T.life.list; if (!L) return;
    for (let i = 0; i < L.length; i++) {
      const m = L[i]; if (m.body !== b) continue;
      if (typeof m.td !== 'number' || typeof m.tt !== 'number' || m.tt > 0.6) return;
      if (stage === 1) { if (T.life.stateOf && T.life.stateOf(m) === 'resting') m.td *= 1.5; return; }           // the fall of the bones is given time
      if (typeof m.tilt !== 'number' || !m.q1 || !m.p1 || typeof m.L !== 'number' || !m.q1.setFromEuler) return;
      const old = m.tilt, a = m.def.fossilAspect, y0 = m.L * (0.5 * a * Math.abs(Math.cos(old)) + 0.5 * Math.abs(Math.sin(old))) * 0.92;
      if (Math.abs(m.p1.y - y0) > 1e-3) return;                              // not the rest target we know: leave it alone
      m.tilt = old * 0.18; EUL = EUL || new T.THREE.Euler(); EUL.set(0, m.flip ? PI : 0, m.tilt, 'ZYX'); m.q1.setFromEuler(EUL);
      m.p1.y = m.L * (0.5 * a * Math.abs(Math.cos(m.tilt)) + 0.5 * Math.abs(Math.sin(m.tilt))) * 0.92;
      m.td = Math.min(13, m.td * 1.7);                                       // and it sinks slowly
      return;
    }
  }
  const beat = w => w <= 0 || w >= 1 ? 0 : Math.sin(TAU * w) * Math.sin(PI * w);     // one slow stroke, up then down, at rest at both ends
  const sm5 = x => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); };

  return {
    id: 'whale', ages: ['cenozoic'], habit: 'swimmer', len: 7.5, count: [1, 1], life: [100, 130], speed: 0.42, zone: [1.5, 3.5],
    restView: 'side', fossilAspect: 0.18, thick: 0.13, stride: 0.62, idle: 0.07, agility: 0.16, bank: 0.5, stroke: 0.2,
    scatter: { n: 4, spread: 0.42 },
    debugFall: undefined,   // tests: set 0..1 to hold the skeleton part-way into the fall

    build(T) {
      const THREE = T.THREE, t = template(THREE), bone = T.palette.bone, inner = new THREE.Group(), object = new THREE.Group();
      const lines = (n, col, op) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', dynAttr(THREE, n, 3)); g.setAttribute('color', new THREE.BufferAttribute(col.slice(), 3)); const o = new THREE.LineSegments(g, vline(T, op)); o.frustumCulled = false; return o; };
      const flesh = lines(t.nfv, t.FLC, 0.46), bones = lines(t.nkv, t.KC, 0.7);
      const bg = new THREE.BufferGeometry(); bg.setAttribute('position', dynAttr(THREE, t.nb, 3)); bg.setAttribute('normal', dynAttr(THREE, t.nb, 3)); bg.setIndex(new THREE.BufferAttribute(t.BI.slice(), 1));
      const skin = new THREE.Mesh(bg, T.softGlass(bone, 0.4)); skin.frustumCulled = false;
      const fg = new THREE.BufferGeometry(); fg.setAttribute('position', dynAttr(THREE, t.np, 3)); fg.setAttribute('normal', dynAttr(THREE, t.np, 3)); fg.setIndex(new THREE.BufferAttribute(t.PI.slice(), 1));
      const fins = new THREE.Mesh(fg, T.glass(bone, 0.16)); fins.material.uniforms.uP.value = 1.8; fins.material.uniforms.uF.value = 0.08; fins.frustumCulled = false;
      inner.add(skin, fins, flesh, bones); object.add(inner);
      return { object, inner, flesh, bones, skin, fins, tf: 0, ts: 0, cl: 0, trim: 0, lt: 20, lu: -1, dir: 1, seed: 1, lev: false, lev2: false };
    },
    reset(b, seed) { b.tf = b.ts = b.cl = 0; b.trim = hash(seed) * TAU; b.lt = 9 + 26 * hash(seed + 3); b.lu = -1; b.dir = hash(seed + 7) < 0.5 ? -1 : 1; b.seed = seed; b.lev = b.lev2 = false; },

    animate(b, s, dt, T) {
      b.tf += (s.turn - b.tf) * clamp(dt * 1.6); b.ts += (s.turn - b.ts) * clamp(dt * 0.5); b.cl += (s.climb - b.cl) * clamp(dt * 1.2);
      b.trim += dt * 0.28 * (0.2 + 0.8 * s.vital);
      if (s.sink > 0 && !b.lev && s.ghost <= 0) { b.lev = true; level(b, T, 0); }
      if (s.cover > 0 && !b.lev2 && s.ghost <= 0) { b.lev2 = true; level(b, T, 1); }
      /* once in a long while, a slow lunge */
      if (b.lu < 0) { if (s.vital >= 1 && s.rest <= 0 && s.grow > 0.85) { b.lt -= dt; if (b.lt < 0) b.lu = 0; } }
      else { b.lu += dt / 12; if (b.lu >= 1) { b.lu = -1; b.lt = 32 + 30 * hash(b.seed + ((s.t * 7) | 0)); } }
      if (!T.drawing) return;
      const t = template(T.THREE), rest = s.rest, limp = 1 - s.vital, isG = Math.min(1, s.ghost * 4);
      /* the fall: how far the skeleton has settled out of the body into the plan the stone keeps */
      const dbg = T.species.whale.debugFall, fall = dbg !== undefined ? dbg : lerp(ss(0.02, 0.9, s.cover), ss(0.5, 1, rest), isG), af = 1 - fall, live = 1 - rest, alive = s.vital * live;
      /* dying, it rolls once, slowly, about its own length as it sinks; a ghost unwinds the same roll as it lifts */
      b.inner.rotation.x = b.dir * TAU * sm5(Math.max(0.12 * limp + 0.88 * s.sink, rest));
      const lu = b.lu < 0 ? 0 : b.lu, gape = (0.44 * ss(0.03, 0.2, lu) * (1 - ss(0.4, 0.6, lu)) + 0.09 * limp * live) * af, B = ss(0.1, 0.42, lu) * (1 - ss(0.55, 1, lu)) * live, cg = Math.cos(gape), sg = Math.sin(gape);
      /* the stroke: nothing ahead of the dorsal fin but a slow nod; the tail stock carries a wave, the flukes follow last */
      let c = (s.phase % TAU) / TAU; if (c < 0) c += 1;
      const A = 0.085 * (0.4 + 0.6 * Math.min(1, s.u)) * alive, ds = SMAX / NST, WB = 0.56, nod = beat(c / WB);
      for (let i = 0; i <= NST; i++) {
        const sx = i * ds, u = clamp((sx - 0.42) / 0.58, 0, 1.2), lag = lerp(b.tf, b.ts, Math.min(1, sx));
        YD[i] = A * Math.pow(u, 1.8) * beat((c - 0.3 * u) / WB) - A * 0.16 * (0.42 - sx) * nod * 2 + 0.5 * b.cl * u * u * 0.1 * alive - 0.02 * limp * live * u * u;
        ZT[i] = 0.35 * lag * sx * sx * live;
      }
      let xs = 0;
      for (let i = 0; i <= NST; i++) { const d = -(YD[Math.min(NST, i + 1)] - YD[Math.max(0, i - 1)]) / (ds * (i === 0 || i === NST ? 1 : 2)), l = 1 / Math.sqrt(1 + d * d); SA[i] = d * l; CA[i] = l; XS[i] = xs; xs += (1 - l) * ds; }
      /* flippers: narrow blades held out and back, trimming; in the fall one folds under and one swings over */
      for (let k = 0; k < 2; k++) {
        const D = FLP[k], m = k * 9, f = Math.min(NST - 1, (0.5 - D.x) * (NST / SMAX)) | 0;
        const swL = (D.live + 0.1 * Math.sin(b.trim + k * 2.1) - 0.6 * b.cl + D.side * b.tf * 0.5) * (1 - 0.5 * limp) + 0.15 * limp, thL = -D.side * lerp(D.splay + D.side * b.tf * 0.8 + 0.08 * Math.sin(b.trim * 0.7 + k), 0.35, limp);
        const sw = lerp(D.fsw, swL, af), th = lerp(D.fth, thL, af);
        FM[m] = lerp(D.fx, D.x + XS[f], af); FM[m + 1] = lerp(D.fy, D.y + YD[f], af); FM[m + 2] = (ZT[f] + D.side * 0.93 * fW(D.x)) * af;
        FM[m + 3] = Math.cos(sw); FM[m + 4] = Math.sin(sw); FM[m + 5] = Math.cos(th); FM[m + 6] = Math.sin(th);
      }
      /* flesh lines */
      { const out = b.flesh.geometry.attributes.position.array, V = t.FLV;
        for (let i = 0, n = t.nfv; i < n; i++) {
          const o = i * 9, k = V[o + 8];
          if (k === 0) {
            let x = V[o], y = V[o + 1] + B * V[o + 5]; const z = V[o + 2] * (1 + B * V[o + 6]), gw = V[o + 4];
            if (gw > 0) { const dx = x - JX, dy = y - JY; x += (JX + dx * cg + dy * sg - x) * gw; y += (JY - dx * sg + dy * cg - y) * gw; }
            const f = Math.min(NST - 0.001, V[o + 3] * (NST / SMAX)), i0 = f | 0, fr = f - i0;
            out[i * 3] = x + XS[i0] - y * SA[i0]; out[i * 3 + 1] = YD[i0] + (YD[i0 + 1] - YD[i0]) * fr + y * CA[i0]; out[i * 3 + 2] = z + ZT[i0];
          } else {
            const m = (k - 1) * 9, ax = V[o] * FM[m + 3] + V[o + 1] * FM[m + 4], ay = -V[o] * FM[m + 4] + V[o + 1] * FM[m + 3];
            out[i * 3] = FM[m] + ax; out[i * 3 + 1] = FM[m + 1] + ay * FM[m + 5]; out[i * 3 + 2] = FM[m + 2] + ay * FM[m + 6];
          }
        }
        b.flesh.geometry.attributes.position.needsUpdate = true; }
      /* the skeleton: each part's pivot and its two axes */
      { const P = t.parts;
        for (let p = 0, n = P.length; p < n; p++) {
          const D = P[p], m = p * 9;
          if (D.type === 2) { const q = D.flip * 9; PM[m] = FM[q]; PM[m + 1] = FM[q + 1]; PM[m + 2] = FM[q + 2]; PM[m + 3] = FM[q + 3]; PM[m + 4] = -FM[q + 4] * FM[q + 5]; PM[m + 5] = -FM[q + 4] * FM[q + 6]; PM[m + 6] = FM[q + 4]; PM[m + 7] = FM[q + 3] * FM[q + 5]; PM[m + 8] = FM[q + 3] * FM[q + 6]; continue; }
          let ax = D.A[0], ay = D.A[1], az = D.A[2], psi = D.psiA * af + D.psiB * fall; const phi = D.phi * af;
          const f = Math.min(NST - 1, (0.5 - ax) * (NST / SMAX)) | 0;
          if (D.type === 1) { psi = Math.atan2(-SA[f], CA[f]) * -1 * af + D.psiB * fall; const y0 = ay; ax = ax + XS[f] - y0 * SA[f]; ay = YD[f] + y0 * CA[f]; az = ZT[f]; }
          let ux, uy, uz, vx, vy, vz; const cp = Math.cos(psi), sp = Math.sin(psi), cf = Math.cos(phi), sf = Math.sin(phi);
          if (D.axis === 0) { ux = cp; uy = sp * cf; uz = sp * sf; vx = -sp; vy = cp * cf; vz = cp * sf; } else { ux = cp * cf; uy = sp; uz = -cp * sf; vx = -sp * cf; vy = cp; vz = sp * sf; }
          if (D.post) { const g = D.post * af, c2 = Math.cos(g), s2 = Math.sin(g); let q = ux; ux = q * c2 - uy * s2; uy = q * s2 + uy * c2; q = vx; vx = q * c2 - vy * s2; vy = q * s2 + vy * c2; }   // a rib slants back from its head
          if (D.jaw) {   // a lower jaw bone: pitched along the jaw line, and dropping with the gape about the joint
            const g = D.pitch * af - gape, c2 = Math.cos(g), s2 = Math.sin(g), dx = ax - JX, dy = ay - JY;
            ax = JX + dx * c2 - dy * s2; ay = JY + dx * s2 + dy * c2; let q = ux; ux = q * c2 - uy * s2; uy = q * s2 + uy * c2; q = vx; vx = q * c2 - vy * s2; vy = q * s2 + vy * c2;
          }
          PM[m] = lerp(D.B[0], ax, af); PM[m + 1] = lerp(D.B[1], ay, af); PM[m + 2] = az * af;
          PM[m + 3] = ux; PM[m + 4] = uy; PM[m + 5] = uz; PM[m + 6] = vx; PM[m + 7] = vy; PM[m + 8] = vz;
        }
        const out = b.bones.geometry.attributes.position.array, U = t.KU, KP = t.KP;
        for (let i = 0, n = t.nkv; i < n; i++) { const m = KP[i] * 9, u = U[i * 2], v = U[i * 2 + 1]; out[i * 3] = PM[m] + PM[m + 3] * u + PM[m + 6] * v; out[i * 3 + 1] = PM[m + 1] + PM[m + 4] * u + PM[m + 7] * v; out[i * 3 + 2] = PM[m + 2] + PM[m + 5] * u + PM[m + 8] * v; }
        b.bones.geometry.attributes.position.needsUpdate = true; }
      /* glass body */
      { const bp = b.skin.geometry.attributes.position.array, bn = b.skin.geometry.attributes.normal.array, V = t.BV, N = t.BN;
        for (let i = 0, n = t.nb; i < n; i++) {
          const o = i * 7; let x = V[o], y = V[o + 1] + B * V[o + 4]; const z = V[o + 2] * (1 + B * V[o + 5]), gw = V[o + 3];
          if (gw > 0) { const dx = x - JX, dy = y - JY; x += (JX + dx * cg + dy * sg - x) * gw; y += (JY - dx * sg + dy * cg - y) * gw; }
          const f = Math.min(NST - 0.001, V[o + 6] * (NST / SMAX)), i0 = f | 0, sa = SA[i0], ca = CA[i0];
          bp[i * 3] = x + XS[i0] - y * sa; bp[i * 3 + 1] = YD[i0] + (YD[i0 + 1] - YD[i0]) * (f - i0) + y * ca; bp[i * 3 + 2] = z + ZT[i0];
          const nx = N[i * 3], ny = N[i * 3 + 1]; bn[i * 3] = nx * ca - ny * sa; bn[i * 3 + 1] = ny * ca + nx * sa; bn[i * 3 + 2] = N[i * 3 + 2];
        }
        b.skin.geometry.attributes.position.needsUpdate = true; b.skin.geometry.attributes.normal.needsUpdate = true; }
      { const fp = b.fins.geometry.attributes.position.array, fn = b.fins.geometry.attributes.normal.array, V = t.PV;
        for (let i = 0, n = t.np; i < n; i++) {
          const o = i * 5, k = V[o + 4];
          if (k === 0 || k === 3) {
            const x = V[o], y = V[o + 1], f = Math.min(NST - 0.001, V[o + 3] * (NST / SMAX)), i0 = f | 0, sa = SA[i0], ca = CA[i0];
            fp[i * 3] = x + XS[i0] - y * sa; fp[i * 3 + 1] = YD[i0] + (YD[i0 + 1] - YD[i0]) * (f - i0) + y * ca; fp[i * 3 + 2] = V[o + 2] + ZT[i0];
            if (k === 3) { fn[i * 3] = -sa; fn[i * 3 + 1] = ca; fn[i * 3 + 2] = 0; } else { fn[i * 3] = 0; fn[i * 3 + 1] = 0; fn[i * 3 + 2] = 1; }
          } else {
            const m = (k - 1) * 9, ax = V[o] * FM[m + 3] + V[o + 1] * FM[m + 4], ay = -V[o] * FM[m + 4] + V[o + 1] * FM[m + 3];
            fp[i * 3] = FM[m] + ax; fp[i * 3 + 1] = FM[m + 1] + ay * FM[m + 5]; fp[i * 3 + 2] = FM[m + 2] + ay * FM[m + 6];
            fn[i * 3] = 0; fn[i * 3 + 1] = -FM[m + 6]; fn[i * 3 + 2] = FM[m + 5];
          }
        }
        b.fins.geometry.attributes.position.needsUpdate = true; b.fins.geometry.attributes.normal.needsUpdate = true; }
      /* light: a luminous outline with volume, never a slab. As the fall goes on the flesh leaves and the bones stand out */
      const gone = 1 - ss(0.08, 0.8, fall), held = 1 + 0.6 * limp * (1 - isG);      // the framework dims the dead by half: the carcass keeps a little more, it is the set piece
      b.skin.visible = b.fins.visible = b.flesh.visible = gone > 0.01;
      b.skin.material.uniforms.uI.value *= gone * held; b.fins.material.uniforms.uI.value *= gone * held; b.flesh.material.opacity *= gone * held * (0.8 + 0.2 * ss(200, 600, s.px));
      b.bones.material.opacity *= lerp(0.13, 1, ss(0.15, 0.9, fall)) * lerp(1, 1.35, fall * (1 - isG));
    },

    /* the whale fall, from above, as the bed keeps it; pieces 1..3 are loose bones lying apart */
    fossil(g, T, index) { const t = tpl || template(T.THREE), w = g.lineWidth; drawF(g, index ? t.FS[Math.min(3, index)] : t.F, 1 / w, g.globalAlpha, w); }
  };
})();
T.defineSpecies(WHA);

})();
