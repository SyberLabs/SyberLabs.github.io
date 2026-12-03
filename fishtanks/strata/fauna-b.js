/* Strata fauna B: the Ordovician sea. ORTHOCONE (a straight-shelled nautiloid that jets point first), CRINOID
   (a sea lily: holdfast, jointed stem, plated cup, a crown of feathered arms) and EURYPTERID (a sea scorpion of the
   Eurypterus build that walks the bed and now and then rows up off it on its paddles).
   Each is glass and fine line built in the life framework's unit frame (head or crown at x +0.5). Wherever the stone
   keeps what the water shows, body and imprint come from ONE table, so the rest pose is the fossil.
   Contract: BRIEF.md 4.4 and 7, API.md. Notes for the integrator: NOTES-fauna-b.md. */
(function () {
'use strict';
const T = window.Tank; if (!T || !T.defineSpecies) return;

const PI = Math.PI, TAU = PI * 2, rnd = Math.random;
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const lerp = (a, b, k) => a + (b - a) * k;
const ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const frac = x => x - Math.floor(x);
const hash = n => { n = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b); n ^= n >>> 13; n = Math.imul(n, 0xc2b2ae35); n ^= n >>> 16; return (n >>> 0) / 4294967296; };
/* a specimen's seed, when the caller of fossil() offers one (see NOTES: the framework does not pass it) */
const seedOf = g => (g && typeof g.seed === 'number') ? g.seed : (typeof T.fossilSeed === 'number' ? T.fossilSeed : null);
const seeded = () => !!(T.strata && T.strata.seeded);

/* ================= shared materials and small geometry tools ================= */
let THREE = null, BASE = null;
function base() {
  if (BASE) return BASE;
  THREE = T.THREE;
  const ADD = THREE.AdditiveBlending;
  BASE = {
    /* fine line with its light per vertex (aL; a value above 1 marks fine detail, drawn at (aL - 1) * uK so it can be held back when small).
       uCut fades everything on the -x side of a plane: a shell tip that the stone does not keep */
    line: new THREE.ShaderMaterial({
      uniforms: { uC: { value: new THREE.Color(T.palette.bone) }, uI: { value: 1 }, uCut: { value: -9 }, uSoft: { value: 0.03 }, uK: { value: 1 } },
      transparent: true, depthWrite: false, blending: ADD,
      vertexShader: 'attribute float aL;uniform float uCut;uniform float uSoft;uniform float uK;varying float vL;void main(){float l=aL>1.0?(aL-1.0)*uK:aL;vL=l*smoothstep(uCut-uSoft,uCut+uSoft,position.x);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: 'uniform vec3 uC;uniform float uI;varying float vL;void main(){gl_FragColor=vec4(uC*(uI*vL),1.0);}'
    }),
    /* the core's crisp glass, plus the same cut */
    glass: new THREE.ShaderMaterial({
      uniforms: { uC: { value: new THREE.Color(T.palette.bone) }, uI: { value: 1 }, uP: { value: 2.6 }, uF: { value: 0 }, uCut: { value: -9 }, uSoft: { value: 0.03 } },
      transparent: true, depthWrite: false, blending: ADD, side: THREE.DoubleSide,
      vertexShader: 'varying vec3 vN;varying vec3 vV;varying float vX;void main(){vN=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(position,1.0);vV=normalize(-mv.xyz);vX=position.x;gl_Position=projectionMatrix*mv;}',
      fragmentShader: 'uniform vec3 uC;uniform float uI;uniform float uP;uniform float uF;uniform float uCut;uniform float uSoft;varying vec3 vN;varying vec3 vV;varying float vX;void main(){float f=pow(1.0-abs(dot(normalize(vN),normalize(vV))),uP)+uF;gl_FragColor=vec4(uC*(f*uI*smoothstep(uCut-uSoft,uCut+uSoft,vX)),1.0);}'
    })
  };
  return BASE;
}
const lineM = I => { const m = base().line.clone(); m.uniforms.uI.value = I; return m; };
const cutGlass = (I, P, F) => { const m = base().glass.clone(); m.uniforms.uI.value = I; if (P) m.uniforms.uP.value = P; if (F) m.uniforms.uF.value = F; return m; };
const shared = g => { g.userData.shared = true; return g; };
const dynAttr = (n, k) => { const a = new THREE.BufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };

/* an accumulator of line segments: x, y, z and light per vertex */
function Segs() { this.a = []; }
Segs.prototype.seg = function (x0, y0, z0, x1, y1, z1, l0, l1) { this.a.push(x0, y0, z0, l0, x1, y1, z1, l1 === undefined ? l0 : l1); };
Segs.prototype.poly = function (p, l) { for (let i = 0; i + 5 < p.length; i += 3) this.seg(p[i], p[i + 1], p[i + 2], p[i + 3], p[i + 4], p[i + 5], l); };
Segs.prototype.ring = function (x, r, n, l, cy, cz) {   // a circle in the plane x = const
  cy = cy || 0; cz = cz || 0;
  for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU; this.seg(x, cy + r * Math.cos(a), cz + r * Math.sin(a), x, cy + r * Math.cos(b), cz + r * Math.sin(b), l); }
};
Segs.prototype.geo = function () {
  const n = this.a.length / 4, p = new Float32Array(n * 3), l = new Float32Array(n);
  for (let i = 0; i < n; i++) { p[i * 3] = this.a[i * 4]; p[i * 3 + 1] = this.a[i * 4 + 1]; p[i * 3 + 2] = this.a[i * 4 + 2]; l[i] = this.a[i * 4 + 3]; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aL', new THREE.BufferAttribute(l, 1));
  return shared(g);
};
function lathe(profile, seg) {   // profile: [x, r, ...] along the animal's long axis; a surface of revolution about x
  const pts = []; for (let i = 0; i < profile.length; i += 2) pts.push(new THREE.Vector2(Math.max(1e-4, profile[i + 1]), profile[i]));
  const g = new THREE.LatheGeometry(pts, seg); g.rotateZ(-PI / 2); return shared(g);
}
const noCull = o => { o.frustumCulled = false; return o; };

/* =====================================================================================================
   ORTHOCONE. A long straight cone of glass, a few degrees of taper, divided by evenly spaced septa, each a
   dish hollow toward the living end, and threaded by one fine tube, the siphuncle. The animal sits in the
   WIDE end (x +): mantle in the body chamber, a head with an eye each side, ten arms, a funnel below.
   It travels point first (`back: true`), by jets: the framework surges its speed just after s.phase passes
   0; here the same instant squeezes the mantle and funnel, draws the head in and sweeps the arms shut.
   They open again through the long coast, root first and tips last.
   The stone keeps the shell only: cone, ladder, tube, the tip broken away.
   ===================================================================================================== */
const ORTHO = (function () {
  const X0 = -0.5, XA = 0.17, XB = -0.02, R = 0.066, NSEP = 24;               // apex, aperture, back wall of the body chamber, aperture radius, septa
  const SX0 = X0 + 0.04;                                                       // the first septum
  const rad = x => 0.0016 + (R - 0.0016) * (x - X0) / (XA - X0);
  const sepX = i => SX0 + (XB - SX0) * i / (NSEP - 1);
  const dish = r => 0.34 * r + 0.0015;                                         // how far a septum bows toward the apex
  const siY = x => -0.2 * rad(x), siR = x => 0.1 * rad(x) + 0.0007;            // the siphuncle: a little below the axis
  const breakAt = seed => X0 + (XA - X0) * (seed === null ? 0.15 : 0.06 + 0.22 * hash(seed + 71));   // where the tip is broken off
  const NARM = 10, NAN = 9, ARM_X = 0.262, ARM_R = 0.024, FLOOR = -0.056, AW = 0.012;
  const NAV = NARM * (NAN - 1) * 6;
  let S = null;

  function sharedParts() {
    if (S) return S;
    base(); S = {};
    { const p = []; for (let i = 0; i <= 14; i++) { const x = lerp(X0, XA, i / 14); p.push(x, rad(x)); } S.shell = lathe(p, 32); }
    /* line set A: the aperture, faint growth rings on the body chamber, every other septum, the siphuncle. Set B: the septa between (dropped when small) */
    const A = new Segs(), B = new Segs();
    A.ring(XA, R, 40, 0.85); A.ring(XA - 0.004, rad(XA - 0.004), 40, 0.3);
    for (let i = 1; i <= 5; i++) { const x = XA - i * 0.033; A.ring(x, rad(x), 32, 0.11); }
    for (let i = 0; i < NSEP; i++) {
      const x = sepX(i), r = rad(x), d = dish(r), G = i % 2 ? B : A, n = r > 0.03 ? 28 : r > 0.014 ? 20 : 12, m = 8;
      const lk = clamp(r / 0.034, 0.3, 1); G.ring(x, r, n, 0.34 * lk);
      for (let k = 0; k < m; k++) {      // the dish, drawn in two planes so it reads from the side and from above
        const s0 = -1 + 2 * k / m, s1 = -1 + 2 * (k + 1) / m, x0 = x - d * (1 - s0 * s0), x1 = x - d * (1 - s1 * s1);
        G.seg(x0, r * s0, 0, x1, r * s1, 0, 0.3 * lk); G.seg(x0, 0, r * s0, x1, 0, r * s1, 0.16 * lk);
      }
    }
    for (let i = -1; i < NSEP - 1; i++) {   // the siphuncle swells a little in each chamber and narrows through each wall
      const xa = i < 0 ? X0 + 0.012 : sepX(i), xb = sepX(i + 1), xm = (xa + xb) / 2;
      for (let q = 0; q < 4; q++) {
        const cy = q < 2 ? (q ? 1 : -1) : 0, cz = q < 2 ? 0 : (q === 2 ? 1 : -1), l = (q < 2 ? 0.6 : 0.28) * clamp(rad(xm) / 0.03, 0.4, 1);
        const pa = siR(xa) * 0.8, pm = siR(xm) * 1.1, pb = siR(xb) * 0.8;
        A.seg(xa - dish(rad(xa)) * (i < 0 ? 0 : 0.96), siY(xa) + cy * pa, cz * pa, xm - dish(rad(xm)) * 0.96, siY(xm) + cy * pm, cz * pm, l);
        A.seg(xm - dish(rad(xm)) * 0.96, siY(xm) + cy * pm, cz * pm, xb - dish(rad(xb)) * 0.96, siY(xb) + cy * pb, cz * pb, l);
      }
    }
    S.setA = A.geo(); S.setB = B.geo();
    /* the animal: mantle in the body chamber, head, funnel */
    { const p = []; for (let i = 0; i <= 12; i++) { const u = i / 12, x = lerp(XB + 0.006, XA + 0.004, u); p.push(x, 0.86 * rad(x) * Math.pow(Math.sin(PI / 2 * Math.min(1, u * 2.2 + 0.01)), 0.5)); } S.mantle = lathe(p, 24); }
    { const p = []; for (let i = 0; i <= 12; i++) { const u = i / 12, x = lerp(XA - 0.02, 0.282, u); p.push(x, 0.05 * Math.pow(Math.max(0, 1 - Math.pow(u, 2.6)), 0.5) * (0.88 + 0.12 * Math.sin(PI * Math.min(1, u * 1.8)))); } S.head = lathe(p, 24); }
    { const p = []; for (let i = 0; i <= 8; i++) { const u = i / 8; p.push(0.09 * u, lerp(0.0215, 0.0105, Math.pow(u, 0.8)) + 0.002 * ss(0.85, 1, u)); } S.funnel = lathe(p, 16); }
    /* an eye each side: a ring, its lens, and the slit of the pupil */
    const E = new Segs();
    for (let sd = -1; sd <= 1; sd += 2) {
      const ex = 0.222, ey = 0.008, ez = sd * 0.0495;
      for (let i = 0; i < 20; i++) { const a = i / 20 * TAU, b = (i + 1) / 20 * TAU; E.seg(ex + 0.0165 * Math.cos(a), ey + 0.0155 * Math.sin(a), ez, ex + 0.0165 * Math.cos(b), ey + 0.0155 * Math.sin(b), ez, 0.9); E.seg(ex + 0.009 * Math.cos(a), ey + 0.0085 * Math.sin(a), ez * 1.02, ex + 0.009 * Math.cos(b), ey + 0.0085 * Math.sin(b), ez * 1.02, 0.5); }
      E.seg(ex - 0.0075, ey + 0.001, ez * 1.03, ex + 0.0075, ey + 0.001, ez * 1.03, 0.8);
    }
    E.ring(XA + 0.008, 0.0515, 28, 0.2);                                      // the mantle's edge at the mouth of the shell
    S.eyes = E.geo();
    /* the arms' own light: bright at the root, dissolving to the tip (the same for every animal) */
    S.armL = new Float32Array(NAV);
    { let k = 0; for (let i = 0; i < NARM; i++) for (let j = 1; j < NAN; j++) { const a = 0.66 - 0.54 * (j - 1) / (NAN - 1), b = 0.66 - 0.54 * j / (NAN - 1); S.armL[k++] = a; S.armL[k++] = b; S.armL[k++] = a; S.armL[k++] = b; S.armL[k++] = a * 0.45; S.armL[k++] = b * 0.45; } }
    S.armTh = new Float32Array(NARM); S.armLen = new Float32Array(NARM);
    for (let i = 0; i < NARM; i++) { S.armTh[i] = (i + 0.5) / NARM * TAU; S.armLen[i] = 0.195 + 0.04 * hash(i * 13 + 5); }
    return S;
  }

  return {
    id: 'orthocone', ages: ['ordovician', { id: 'devonian', count: [1, 2] }], habit: 'swimmer',
    len: 2.6, count: [2, 3], life: [55, 90], speed: 0.3, zone: [0.9, 3.4],
    restView: 'side', fossilAspect: 0.14, thick: 0.13,
    stroke: 0.7, back: true, stride: 0.5, idle: 0.19, agility: 0.22, bank: 0.25,

    build(T) {
      const s = sharedParts(), G = THREE.Group;
      const shell = noCull(new THREE.Mesh(s.shell, cutGlass(0.4, 3.0, 0.01)));
      const setA = noCull(new THREE.LineSegments(s.setA, lineM(0.7))), setB = noCull(new THREE.LineSegments(s.setB, lineM(0.7)));
      const shellG = new G(); shellG.add(shell, setA, setB);
      const mantle = noCull(new THREE.Mesh(s.mantle, T.softGlass(T.palette.bone, 0.15)));
      const head = noCull(new THREE.Mesh(s.head, T.glass(T.palette.bone, 0.42))); head.material.uniforms.uP.value = 2.2;
      const eyes = noCull(new THREE.LineSegments(s.eyes, lineM(0.75)));
      const headG = new G(); headG.add(head, eyes);
      const funnel = noCull(new THREE.Mesh(s.funnel, T.glass(T.palette.bone, 0.4))); funnel.position.set(XA - 0.02, -0.043, 0); funnel.rotation.z = -0.16;
      const ag = new THREE.BufferGeometry(); ag.setAttribute('position', dynAttr(NAV, 3)); ag.setAttribute('aL', new THREE.BufferAttribute(s.armL.slice(), 1));
      const arms = noCull(new THREE.LineSegments(ag, lineM(0.62)));
      const inner = new G(); inner.add(shellG, mantle, headG, funnel, arms);
      const object = new G(); object.add(inner);
      return { object, inner, shellG, shell, setA, setB, mantle, headG, head, eyes, funnel, arms,
        ay: new Float32Array(NARM * NAN), az: new Float32Array(NARM * NAN), tl: 0, w: rnd() * TAU, fresh: true };
    },
    reset(b) { b.tl = 0; b.fresh = true; },

    animate(b, s, dt, T) {
      const S_ = S, limp = 1 - s.vital, live = 1 - s.rest;
      b.tl += (s.turn - b.tl) * clamp(dt * 1.5);
      b.w += dt * (0.45 + 0.35 * Math.min(1, s.u)) * (0.15 + 0.85 * s.vital);
      /* the jet, in step with the framework's surge: a quick squeeze, a slow refill */
      const c = frac(s.phase / TAU), p = (c < 0.18 ? Math.sin(c / 0.18 * PI / 2) : Math.pow((1 - c) / 0.82, 1.6)) * s.vital;
      /* the arms: every node leans toward its place in the flare, stiff at the root and slow at the tip, so a pulse runs out along them */
      const flare = lerp(1 - p, 0.42, limp) * (0.55 + 0.45 * Math.min(1, 0.4 + s.u)), wr = (1 - 0.85 * limp) * live;
      const droop = -(0.05 + 1.1 * limp * (1 - 0.6 * s.rest)), sway = -0.9 * b.tl * s.vital, snap = b.fresh || dt <= 0;
      for (let i = 0; i < NARM; i++) {
        const th = S_.armTh[i], ct = Math.cos(th), st = Math.sin(th), o = i * NAN;
        for (let j = 1; j < NAN; j++) {
          const u = j / (NAN - 1), q = 4 * u * (1 - u);
          const phi = 0.05 + flare * 0.6 * Math.pow(q, 0.7) * (1 - 0.3 * u) * (1 + 0.25 * ct) + 0.16 * u * wr * Math.sin(b.w * 0.6 + i * 1.3 - 2 * u);
          const psi = 0.2 * u * wr * Math.sin(b.w * 0.9 + i * 2.1 - 2.5 * u), sp = Math.sin(phi);
          const ty = sp * ct - st * psi + droop * u, tz = sp * st + ct * psi + sway * u;
          const k = snap ? 1 : 1 - Math.exp(-dt * lerp(6.5, 1.5, u));
          b.ay[o + j] += (ty - b.ay[o + j]) * k; b.az[o + j] += (tz - b.az[o + j]) * k;
        }
      }
      b.fresh = false;
      if (!T.drawing) return;
      /* attitude: a little head-down while alive; when buoyancy fails the heavy end tips and leads the fall, and it levels as it lands */
      b.inner.rotation.z = -(0.05 * s.vital + 0.26 * limp + 0.34 * ss(0, 0.3, s.sink) + 0.02 * (p - 0.4)) * Math.pow(live, 1.2);
      const sx = lerp(0.6, 1, s.grow); b.shellG.scale.x = sx; b.shellG.position.x = XA * (1 - sx);   // the young shell is short: it lengthens from the aperture
      const draw = -0.014 * p, hx = draw + 0.006 * limp;
      b.headG.position.x = hx;
      b.mantle.scale.set(1, 1 - 0.1 * p, 1 - 0.1 * p);
      b.funnel.scale.set(1 + 0.08 * p, 1 - 0.36 * p, 1 - 0.36 * p); b.funnel.position.x = XA - 0.02 + hx * 0.5;
      const A = b.arms.geometry.attributes.position.array, floor = lerp(-9, FLOOR, ss(0.5, 1, s.rest)), ag = lerp(0.82, 1, s.grow);
      let k = 0;
      for (let i = 0; i < NARM; i++) {
        const th = S_.armTh[i], ct = Math.cos(th), st = Math.sin(th), o = i * NAN, seg = S_.armLen[i] * ag / (NAN - 1);
        let x = ARM_X + hx, y = ARM_R * ct, z = ARM_R * st, w = AW;
        let lx = x, ly = y - st * w, lz = z + ct * w, rx = x, ry = y + st * w, rz = z - ct * w, mx = x, my = y + ct * w * 0.8, mz = z + st * w * 0.8;
        for (let j = 1; j < NAN; j++) {
          const sy = b.ay[o + j], sz = b.az[o + j], inv = seg / Math.sqrt(1 + sy * sy + sz * sz), u = j / (NAN - 1);
          x += inv; y += sy * inv; z += sz * inv; if (y < floor) y = floor;
          w = AW * Math.pow(1 - u, 0.8);
          const ax = x, ay = y - st * w, az = z + ct * w, bx = x, by = y + st * w, bz = z - ct * w;
          A[k++] = lx; A[k++] = ly; A[k++] = lz; A[k++] = ax; A[k++] = ay; A[k++] = az;
          A[k++] = rx; A[k++] = ry; A[k++] = rz; A[k++] = bx; A[k++] = by; A[k++] = bz;
          const cx = x, cy = y + ct * w * 0.8, cz = z + st * w * 0.8;                 // the arm's outer keel: three lines make a tapering blade of glass
          A[k++] = mx; A[k++] = my; A[k++] = mz; A[k++] = cx; A[k++] = cy; A[k++] = cz;
          lx = ax; ly = ay; lz = az; rx = bx; ry = by; rz = bz; mx = cx; my = cy; mz = cz;
        }
      }
      b.arms.geometry.attributes.position.needsUpdate = true;
      /* light (tint ran just before and set every material to its base times s.k). Small on screen the ladder crowds: every
         other septum drops out and the rest are held back. Under silt the animal fades and the shell loses its tip: what is left is the imprint */
      const fine = 0.55 + 0.45 * ss(70, 260, s.px), soft = 1 - ss(0.05, 0.8, s.cover);
      const cut = lerp(X0 - 0.06, breakAt(seeded() ? s.seed : null), ss(0, 0.85, s.cover));
      let u = b.shell.material.uniforms; u.uCut.value = cut; u.uI.value *= 0.75 + 0.25 * fine;
      u = b.setA.material.uniforms; u.uCut.value = cut; u.uI.value *= fine;
      u = b.setB.material.uniforms; u.uCut.value = cut; u.uI.value *= fine * ss(95, 170, s.px);
      b.mantle.material.uniforms.uI.value *= soft * (1 + 0.5 * p);
      b.head.material.uniforms.uI.value *= soft; b.eyes.material.uniforms.uI.value *= soft * ss(40, 110, s.px);
      b.funnel.material.uniforms.uI.value *= soft * (1 + 0.6 * p);
      b.arms.material.uniforms.uI.value *= soft * (0.6 + 0.4 * fine) * (0.72 + 0.28 * flare);
    },

    /* the imprint: the shell in long section. g spans x -0.5..0.5 with y down; the shell keeps the place it had in the body */
    fossil(g) {
      const w = g.lineWidth, a0 = g.globalAlpha, px = 1 / w, xb = breakAt(seedOf(g)), rb = rad(xb);
      g.lineWidth = w * 1.25;
      g.beginPath(); g.moveTo(xb, -rb); g.lineTo(XA, -R); g.quadraticCurveTo(XA + 0.014, 0, XA, R); g.lineTo(xb, rb);
      g.lineTo(xb + rb * 0.5, rb * 0.35); g.lineTo(xb - rb * 0.2, -rb * 0.1); g.lineTo(xb + rb * 0.4, -rb * 0.55); g.lineTo(xb, -rb); g.stroke();   // the broken end
      const step = px > 110 ? 1 : px > 56 ? 2 : 3;
      g.lineWidth = w * 0.85; g.globalAlpha = a0 * 0.7; g.beginPath();
      for (let i = NSEP - 1; i >= 0; i -= step) { const x = sepX(i), r = rad(x); if (x < xb + 0.012) break; g.moveTo(x, -r); if (px > 70) g.quadraticCurveTo(x - 2 * dish(r), 0, x, r); else g.lineTo(x, r); }
      g.stroke();
      g.lineWidth = w; g.globalAlpha = a0 * 0.85; g.beginPath();
      if (px > 130) { for (let sd = -1; sd <= 1; sd += 2) { g.moveTo(xb + 0.01, -siY(xb) + sd * siR(xb)); g.lineTo(XB - dish(rad(XB)), -siY(XB) + sd * siR(XB)); } }
      else { g.moveTo(xb + 0.01, -siY(xb)); g.lineTo(XB - dish(rad(XB)), -siY(XB)); }
      g.stroke();
      g.lineWidth = w; g.globalAlpha = a0;
    }
  };
})();
T.defineSpecies(ORTHO);

/* =====================================================================================================
   CRINOID. A sea lily: an animal, five-fold. A root-like holdfast; a tall stem that is a stack of coin-like
   plates (every sixth a little wider, a few of them carrying a whorl of fine tendrils); a small cup of two
   rings of five plates; and a crown of five rays, each forking at once into two arms: ten feathers of fine
   pinnules. Unit frame: holdfast at x -0.5, crown tips near +0.5 (the framework stands it up).
   It only sways: the stem bows with the water from the holdfast up (s.turn is the framework's sway rate),
   the arms open into a bowl, curl and fold, each in its own time, and the pinnules tremble along them.
   When it fails the crown closes like a tulip; it topples, and lies as a gently arched stem with the tulip
   drooped to the bed. That pose, and the imprint, are one and the same call of the pose code with rest = 1.
   ===================================================================================================== */
const CRIN = (function () {
  const NS = 73, SL = 0.6, RS = 0.0105, CUP = 0.042, RCUP = 0.027;          // stem nodes, stem length and radius, the cup
  const NARM = 10, NAN = 13, AL = 0.345, XARM = CUP + 0.028, RARM = 0.03, DTH = 0.2, PL = 0.06, AW0 = 0.0058;
  const WH = [9, 21, 33], NCIR = 5, NCS = 4, NROOT = 6, RSEG = 6;
  const R0 = 0.34, R1 = 0.5, RCY = R0 - R1 - 0.05;                           // the arch of the fallen stem, and the droop of its crown
  const E_ED = 0, E_DI = 4 * (NS - 1), E_CI = E_DI + 2 * NS, E_RT = E_CI + WH.length * NCIR * NCS, NSS = E_RT + NROOT * RSEG;   // stem buffer: segment offsets
  const NAS = NARM * (NAN - 1) * 2, NPS = NARM * (NAN - 1) * 4;             // arm segments; pinnules: two stations to a segment, one each side
  const CO = [0, 0.4, 0.72, 0.9, 0.94], CD = [0, -0.04, -0.2, -0.44, -0.7];   // a tendril: out, then hooking down
  const RO = [0, 0.014, 0.034, 0.054, 0.07], RU = [0.034, 0.024, 0.01, 0.002, -0.002];   // a root: out and down to the bed
  const TH = new Float32Array(NARM), CT = new Float32Array(NARM), ST = new Float32Array(NARM), SG = new Float32Array(NARM), HR = new Float32Array(NARM);
  for (let i = 0; i < NARM; i++) { const sg = i & 1 ? 1 : -1; TH[i] = (i >> 1) * TAU / 5 + sg * DTH; CT[i] = Math.cos(TH[i]); ST[i] = Math.sin(TH[i]); SG[i] = sg; HR[i] = hash(i * 7 + 3); }
  const RK = new Float32Array(NS);
  for (let j = 0; j < NS; j++) RK[j] = RS * (j % 6 === 3 ? 1.36 : j % 2 ? 0.84 : 1) * lerp(1.18, 0.9, j / (NS - 1));
  /* the pose: parameters in, node tables out (shared scratch: animate is never re-entered) */
  const P = { rest: 0, live: 1, bowY: 0, bowZ: 0, wave: 0, wamp: 0, tilt: 0, w: 0, tr: 0, v1: 0, v2: 0, z1: 0, arm: 1, pin: 1, cx: 0, cy: 0, cz: 0, ang: 0, angZ: 0 };
  const OPEN = new Float32Array(NARM), CURL = new Float32Array(NARM), RB = { x: -0.5, y: 0 };
  const SX = new Float32Array(NS), SY = new Float32Array(NS), SZ = new Float32Array(NS), DX = new Float32Array(NS), DY = new Float32Array(NS), DZ = new Float32Array(NS),
    N1X = new Float32Array(NS), N1Y = new Float32Array(NS), N2X = new Float32Array(NS), N2Y = new Float32Array(NS), N2Z = new Float32Array(NS);
  let tpl = null, S = null;

  function stemPose() {
    const r = P.rest, lv = 1 - r, seg = SL / (NS - 1);
    let x = lerp(-0.5, RB.x, r), y = RB.y * r, z = 0, ay = 0, az = 0;
    for (let j = 0; j < NS; j++) {
      const u = j / (NS - 1), up = Math.pow(u, 1.4);
      ay = lv * (P.bowY * up + P.wamp * Math.sin(P.wave - 3 * u) * u) + r * (R0 - R1 * Math.pow(u, 1.3));
      az = lv * (P.bowZ * up + P.wamp * 0.7 * Math.sin(P.wave * 0.83 - 2.6 * u + 1.7) * u);
      const ca = Math.cos(ay), sa = Math.sin(ay), cz = Math.cos(az), sz = Math.sin(az);
      SX[j] = x; SY[j] = y; SZ[j] = z; DX[j] = ca * cz; DY[j] = sa * cz; DZ[j] = sz;
      N1X[j] = -sa; N1Y[j] = ca; N2X[j] = -ca * sz; N2Y[j] = -sa * sz; N2Z[j] = cz;
      x += ca * cz * seg; y += sa * cz * seg; z += sz * seg;
    }
    P.cx = SX[NS - 1]; P.cy = SY[NS - 1]; P.cz = SZ[NS - 1];
    P.ang = lv * (ay * 0.5 + P.tilt) + r * RCY; P.angZ = lv * az * 0.5;      // the crown rides the end of the stem, holding itself more upright than the stem is
  }
  function writeStem(A) {
    let k = 0;
    for (let e = 0; e < 4; e++) {                    // four edges: two make the silhouette, two run down the middle from most views
      const a = e === 0 ? 1 : e === 1 ? -1 : 0, c = e === 2 ? 1 : e === 3 ? -1 : 0;
      let px = 0, py = 0, pz = 0;
      for (let j = 0; j < NS; j++) {
        const r = RK[j], x = SX[j] + (N1X[j] * a + N2X[j] * c) * r, y = SY[j] + (N1Y[j] * a + N2Y[j] * c) * r, z = SZ[j] + N2Z[j] * c * r;
        if (j) { A[k++] = px; A[k++] = py; A[k++] = pz; A[k++] = x; A[k++] = y; A[k++] = z; }
        px = x; py = y; pz = z;
      }
    }
    for (let j = 0; j < NS; j++) {                   // every plate: a line across, in both planes
      const r = RK[j];
      A[k++] = SX[j] - N1X[j] * r; A[k++] = SY[j] - N1Y[j] * r; A[k++] = SZ[j]; A[k++] = SX[j] + N1X[j] * r; A[k++] = SY[j] + N1Y[j] * r; A[k++] = SZ[j];
      A[k++] = SX[j] - N2X[j] * r; A[k++] = SY[j] - N2Y[j] * r; A[k++] = SZ[j] - N2Z[j] * r; A[k++] = SX[j] + N2X[j] * r; A[k++] = SY[j] + N2Y[j] * r; A[k++] = SZ[j] + N2Z[j] * r;
    }
    for (let wi = 0; wi < WH.length; wi++) {         // whorls of tendrils
      const j = WH[wi], r = RK[j], len = 0.05 * (1 - 0.12 * wi);
      for (let c = 0; c < NCIR; c++) {
        const g = c / NCIR * TAU + wi * 0.7, cg = Math.cos(g), sg = Math.sin(g), ex = N1X[j] * cg + N2X[j] * sg, ey = N1Y[j] * cg + N2Y[j] * sg, ez = N2Z[j] * sg;
        const wob = P.live * 0.16 * Math.sin(P.w * 1.3 + wi * 2 + c * 1.7);
        let px = 0, py = 0, pz = 0;
        for (let m = 0; m <= NCS; m++) {
          const o = r + CO[m] * len, d = (CD[m] + wob * m / NCS) * len, x = SX[j] + ex * o + DX[j] * d, y = SY[j] + ey * o + DY[j] * d, z = SZ[j] + ez * o + DZ[j] * d;
          if (m) { A[k++] = px; A[k++] = py; A[k++] = pz; A[k++] = x; A[k++] = y; A[k++] = z; }
          px = x; py = y; pz = z;
        }
      }
    }
    for (let q = 0; q < NROOT; q++) {                // the holdfast: roots arching out and down from a little way up the stem, each forking once
      const g = q / NROOT * TAU + 0.3, g2 = g + 0.6, cg = Math.cos(g), sg = Math.sin(g), c2 = Math.cos(g2), s2 = Math.sin(g2), sc = 0.85 + 0.3 * hash(q + 40);
      const ex = N1X[0] * cg + N2X[0] * sg, ey = N1Y[0] * cg + N2Y[0] * sg, ez = N2Z[0] * sg, fx = N1X[0] * c2 + N2X[0] * s2, fy = N1Y[0] * c2 + N2Y[0] * s2, fz = N2Z[0] * s2;
      let px = 0, py = 0, pz = 0, mx = 0, my = 0, mz = 0;
      for (let m = 0; m <= 4; m++) {
        const o = RS + RO[m] * sc, x = SX[0] + ex * o + DX[0] * RU[m], y = SY[0] + ey * o + DY[0] * RU[m], z = SZ[0] + ez * o + DZ[0] * RU[m];
        if (m) { A[k++] = px; A[k++] = py; A[k++] = pz; A[k++] = x; A[k++] = y; A[k++] = z; }
        if (m === 2) { mx = x; my = y; mz = z; }
        px = x; py = y; pz = z;
      }
      for (let m = 3; m <= 4; m++) {
        const o = RS + RO[m] * sc * 0.9, x = SX[0] + fx * o + DX[0] * RU[m], y = SY[0] + fy * o + DY[0] * RU[m], z = SZ[0] + fz * o + DZ[0] * RU[m];
        A[k++] = mx; A[k++] = my; A[k++] = mz; A[k++] = x; A[k++] = y; A[k++] = z; mx = x; my = y; mz = z;
      }
    }
  }
  function stemLum(L) {
    let k = 0; const put = (a, b) => { L[k++] = a; L[k++] = b; };
    for (let e = 0; e < 4; e++) for (let j = 1; j < NS; j++) put(e < 2 ? 0.8 : 1.3, e < 2 ? 0.8 : 1.3);
    for (let j = 0; j < NS; j++) { const l = j % 6 === 3 ? 0.85 : 1.34; put(l, l); put(j % 6 === 3 ? 0.4 : 1.16, j % 6 === 3 ? 0.4 : 1.16); }
    for (let i = 0; i < WH.length * NCIR; i++) for (let m = 1; m <= NCS; m++) put(0.6 - 0.5 * (m - 1) / NCS, 0.6 - 0.5 * m / NCS);
    for (let q = 0; q < NROOT; q++) { for (let m = 1; m <= 4; m++) put(0.7 - 0.55 * (m - 1) / 4, 0.7 - 0.55 * m / 4); put(0.42, 0.25); put(0.25, 0.12); }
  }
  /* the crown, in the cup's own frame (axis +x from the top of the stem). A: arm edges; B: pinnules (or null) */
  function writeArms(A, B) {
    const seg = AL / (NAN - 1) * P.arm, lv = P.live; let k = 0, q = 0;
    for (let i = 0; i < NARM; i++) {
      const ct = CT[i], st = ST[i], o = OPEN[i], c = CURL[i];
      let x = XARM, y = RARM * ct, z = RARM * st, w = AW0;
      let lx = x, ly = y - st * w, lz = z + ct * w, rx = x, ry = y + st * w, rz = z - ct * w;
      for (let j = 1; j < NAN; j++) {
        const u = (j - 0.5) / (NAN - 1), uu = j / (NAN - 1);
        const phi = lerp(0.3 - 0.73 * u, 0.5 + 0.6 * Math.sin(PI * 0.85 * Math.pow(u, 0.9)) - 0.1 * u, o) + c * 0.85 * u * u * o + lv * 0.07 * Math.sin(P.w * 0.8 - 2.2 * u + i * 1.9) * u * (0.3 + 0.7 * o);
        const psi = SG[i] * 0.13 * (1 - 0.7 * u) * o + lv * 0.06 * Math.sin(P.w * 0.6 - 1.7 * u + i * 2.7) * u;
        const lag = -(P.v1 * u + (P.v2 - P.v1) * u * u) * lv, cp = Math.cos(phi), sp = Math.sin(phi);
        let dx = cp, dy = sp * ct - psi * st + lag, dz = sp * st + psi * ct + P.z1 * u * lv;
        const inv = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz); dx *= inv; dy *= inv; dz *= inv;
        x += dx * seg; y += dy * seg; z += dz * seg; w = AW0 * (1 - 0.8 * uu);
        const ax = x, ay = y - st * w, az = z + ct * w, bx = x, by = y + st * w, bz = z - ct * w;
        A[k++] = lx; A[k++] = ly; A[k++] = lz; A[k++] = ax; A[k++] = ay; A[k++] = az;
        A[k++] = rx; A[k++] = ry; A[k++] = rz; A[k++] = bx; A[k++] = by; A[k++] = bz;
        lx = ax; ly = ay; lz = az; rx = bx; ry = by; rz = bz;
        if (B) {
          /* pinnules, two stations to a segment and one each side: out along the fan and a little inward, leaning toward the tip; folded along the arm when the crown is shut */
          const a = lerp(0.26, 1.0, o) + lv * 0.11 * Math.sin(P.tr - 4.5 * uu + i * 1.3), ca = Math.cos(a), sa = Math.sin(a), dl = lv * 0.07 * Math.sin(P.tr * 1.31 - 3 * uu + i * 0.7);
          const nx = dy * ct + dz * st, ny = -dx * ct, nz = -dx * st;
          for (let h = 0; h < 2; h++) {
            const uh = uu - (h ? 0 : 0.5 / (NAN - 1)), pl = PL * (0.3 + 0.7 * Math.sin(PI * Math.pow(uh, 0.8))) * (1 - 0.3 * uh) * P.pin;
            const bx2 = h ? x : x - dx * seg * 0.5, by2 = h ? y : y - dy * seg * 0.5, bz2 = h ? z : z - dz * seg * 0.5;
            for (let sd = -1; sd <= 1; sd += 2) {
              const c2 = ca - sa * dl * sd, s2 = sa + ca * dl * sd;
              B[q++] = bx2; B[q++] = by2; B[q++] = bz2;
              B[q++] = bx2 + (dx * c2 + nx * 0.36 * s2) * pl; B[q++] = by2 + (dy * c2 + (-st * sd * 0.93 + ny * 0.36) * s2) * pl; B[q++] = bz2 + (dz * c2 + (ct * sd * 0.93 + nz * 0.36) * s2) * pl;
            }
          }
        }
      }
    }
  }
  const cupR = x => RS * 0.9 + (RCUP - RS * 0.9) * Math.pow(Math.sin(PI / 2 * clamp(x / CUP)), 0.75);
  function cupSegs() {       // two circlets of five plates: basals between the rays, radials on them; and the first, forking plates of each ray
    const C = new Segs(), on = (x, th, k) => [x, cupR(x) * (k || 1.01) * Math.cos(th), cupR(x) * (k || 1.01) * Math.sin(th)];
    C.ring(CUP, RCUP * 1.01, 30, 0.75); C.ring(0.002, cupR(0.002) * 1.02, 16, 0.45);
    for (let r = 0; r < 5; r++) {
      const th = r * TAU / 5, tm = th + TAU / 10, tn = th + TAU / 5, lo = 0.36 * CUP, hi = 0.54 * CUP;
      for (let m = 0; m < 4; m++) { const a = on(lerp(0, lo, m / 4), th), b = on(lerp(0, lo, (m + 1) / 4), th); C.seg(a[0], a[1], a[2], b[0], b[1], b[2], 0.42); const c = on(lerp(hi, CUP, m / 4), tm), d = on(lerp(hi, CUP, (m + 1) / 4), tm); C.seg(c[0], c[1], c[2], d[0], d[1], d[2], 0.42); }
      for (let m = 0; m < 4; m++) { const a = on(lerp(lo, hi, m / 4), lerp(th, tm, m / 4)), b = on(lerp(lo, hi, (m + 1) / 4), lerp(th, tm, (m + 1) / 4)); C.seg(a[0], a[1], a[2], b[0], b[1], b[2], 0.5); const c = on(lerp(hi, lo, m / 4), lerp(tm, tn, m / 4)), d = on(lerp(hi, lo, (m + 1) / 4), lerp(tm, tn, (m + 1) / 4)); C.seg(c[0], c[1], c[2], d[0], d[1], d[2], 0.5); }
      for (let sd = -1; sd <= 1; sd += 2) for (let e = -1; e <= 1; e += 2) {      // the ray leaves the rim and forks into its two arms
        const t0 = th + e * 0.16, t1 = th + sd * DTH + e * AW0 / RARM, xm = CUP + 0.012, rm = RCUP + 0.002;
        C.seg(CUP, RCUP * Math.cos(t0), RCUP * Math.sin(t0), xm, rm * Math.cos(th + e * 0.12 + sd * 0.07), rm * Math.sin(th + e * 0.12 + sd * 0.07), 0.6);
        C.seg(xm, rm * Math.cos(th + e * 0.12 + sd * 0.07), rm * Math.sin(th + e * 0.12 + sd * 0.07), XARM, RARM * Math.cos(t1), RARM * Math.sin(t1), 0.7);
      }
    }
    return C;
  }
  /* the imprint is the rest pose itself: run the pose with rest = 1, keep the near half (the far half mirrors it), flatten */
  function template() {
    if (tpl) return tpl;
    const A = new Float32Array(NSS * 6), B = new Float32Array(NAS * 6), C = new Float32Array(NPS * 6), L = new Float32Array(NSS * 2);
    P.rest = 1; P.live = 0; P.arm = 1; P.pin = 1; P.bowY = P.bowZ = P.wamp = P.tilt = P.v1 = P.v2 = P.z1 = 0; OPEN.fill(0); CURL.fill(0);
    const F = { edge: [], joint: [], nodal: [], cirri: [], root: [], cup: [], arm: [], pin: [] };
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    const run = pass => {
      stemPose(); writeStem(A); writeArms(B, C); stemLum(L);
      const ca = Math.cos(P.ang), sa = Math.sin(P.ang);
      const add = (list, ax, ay, bx, by) => { if (pass) list.push(ax, -ay, bx, -by); else { x0 = Math.min(x0, ax, bx); x1 = Math.max(x1, ax, bx); y0 = Math.min(y0, ay, by); y1 = Math.max(y1, ay, by); } };
      const crown = (list, V, i) => add(list, P.cx + V[i] * ca - V[i + 1] * sa, P.cy + V[i] * sa + V[i + 1] * ca, P.cx + V[i + 3] * ca - V[i + 4] * sa, P.cy + V[i + 3] * sa + V[i + 4] * ca);
      for (let s = 0; s < NSS; s++) {
        const i = s * 6;
        if (s < E_DI) { if (s < 2 * (NS - 1)) add(F.edge, A[i], A[i + 1], A[i + 3], A[i + 4]); }
        else if (s < E_CI) { const n = s - E_DI; if (n % 2 === 0) add((n >> 1) % 6 === 3 ? F.nodal : F.joint, A[i], A[i + 1], A[i + 3], A[i + 4]); }
        else if (Math.hypot(A[i] - A[i + 3], A[i + 1] - A[i + 4]) > 0.0015) add(s < E_RT ? F.cirri : F.root, A[i], A[i + 1], A[i + 3], A[i + 4]);
      }
      for (let i = 0; i < NARM; i++) {
        if (ST[i] < -0.02 || (i >> 1 === 0 && SG[i] < 0)) continue;                    // the far arms lie exactly behind the near ones
        for (let s = 0; s < (NAN - 1) * 2; s++) crown(F.arm, B, (i * (NAN - 1) * 2 + s) * 6);
        for (let s = 0; s < (NAN - 1) * 4; s++) crown(F.pin, C, (i * (NAN - 1) * 4 + s) * 6);
      }
      const cs = cupSegs().a;
      for (let i = 0; i < cs.length; i += 8) if (cs[i + 2] > -0.004 && cs[i + 6] > -0.004) crown(F.cup, [cs[i], cs[i + 1], 0, cs[i + 4], cs[i + 5], 0], 0);
      for (let m = 0; m < 10; m++) { const xa = CUP * m / 10, xb = CUP * (m + 1) / 10; for (let sd = -1; sd <= 1; sd += 2) crown(F.cup, [xa, sd * cupR(xa), 0, xb, sd * cupR(xb), 0], 0); }   // the cup's own outline
    };
    RB.x = 0; RB.y = 0; run(0);
    RB.x = -(x0 + x1) / 2; RB.y = -(y0 + y1) / 2; run(1);
    for (const k in F) F[k] = new Float32Array(F[k]);
    tpl = { F, aspect: y1 - y0, span: x1 - x0 };
    return tpl;
  }
  function sharedParts() {
    if (S) return S;
    base(); S = {};
    { const p = []; for (let i = 0; i <= 10; i++) { const x = CUP * i / 10; p.push(x, cupR(x)); } S.cup = lathe(p, 20); }
    S.cupL = cupSegs().geo();
    S.stemL = new Float32Array(NSS * 2); stemLum(S.stemL);
    S.armL = new Float32Array(NAS * 2); S.pinL = new Float32Array(NPS * 2);
    { let k = 0, q = 0; for (let i = 0; i < NARM; i++) for (let j = 1; j < NAN; j++) {
      const a = 0.9 - 0.6 * (j - 1) / (NAN - 1), b = 0.9 - 0.6 * j / (NAN - 1); S.armL[k++] = a; S.armL[k++] = b; S.armL[k++] = a; S.armL[k++] = b;
      for (let h = 0; h < 4; h++) { S.pinL[q++] = 0.6; S.pinL[q++] = 0.1; }
    } }
    return S;
  }
  const strokeSegs = (g, a, step, from) => { g.beginPath(); for (let i = from || 0; i < a.length; i += 4 * (step || 1)) { g.moveTo(a[i], a[i + 1]); g.lineTo(a[i + 2], a[i + 3]); } g.stroke(); };
  /* a loose stem plate, face on: a ring, its central canal, and (when there is room) the five-rayed pattern of its face */
  function disc(g, x, y, r, px, tilt) {
    g.beginPath(); g.ellipse(x, y, r, r * (tilt || 1), 0, 0, TAU); g.stroke();
    if (r * px < 1.6) return;
    g.beginPath(); g.ellipse(x, y, r * 0.26, r * 0.26 * (tilt || 1), 0, 0, TAU); g.stroke();
    if (r * px < 5 || tilt) return;
    g.beginPath(); for (let k = 0; k < 5; k++) { const a = k * TAU / 5 + x * 40; g.moveTo(x + Math.cos(a) * r * 0.4, y + Math.sin(a) * r * 0.4); g.lineTo(x + Math.cos(a) * r * 0.86, y + Math.sin(a) * r * 0.86); } g.stroke();
  }
  /* a short run of plates still stacked, on its side: the "screw thread" of crinoidal limestone */
  function stack(g, x, y, n, r, ang, px) {
    const t = r * 0.62, c = Math.cos(ang), s = Math.sin(ang), L = n * t;
    g.beginPath();
    g.moveTo(x - c * L / 2 + s * r, y - s * L / 2 - c * r); g.lineTo(x + c * L / 2 + s * r, y + s * L / 2 - c * r);
    g.moveTo(x - c * L / 2 - s * r, y - s * L / 2 + c * r); g.lineTo(x + c * L / 2 - s * r, y + s * L / 2 + c * r);
    const st = r * px < 2.2 ? 2 : 1;
    for (let i = 0; i <= n; i += st) { const d = -L / 2 + i * t; g.moveTo(x + c * d + s * r, y + s * d - c * r); g.lineTo(x + c * d - s * r, y + s * d + c * r); }
    g.stroke();
  }

  const def = {
    id: 'crinoid', ages: ['ordovician', { id: 'devonian', count: [1, 2] }, { id: 'permian', count: [2, 3] }], habit: 'sessile',
    len: 2.2, count: [3, 4], life: [60, 95], speed: 0, zone: [0, 0],
    restView: 'side', fossilAspect: 0.2, thick: 0.1, idle: 0.11, scatter: { n: 4, spread: 0.42 },

    build(T) {
      const s = sharedParts(), G = THREE.Group;
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', dynAttr(NSS * 2, 3)); sg.setAttribute('aL', new THREE.BufferAttribute(s.stemL.slice(), 1));
      const stem = noCull(new THREE.LineSegments(sg, lineM(0.6)));
      const cup = noCull(new THREE.Mesh(s.cup, T.glass(T.palette.bone, 0.5))); cup.material.uniforms.uP.value = 2.2; cup.material.uniforms.uF.value = 0.03;
      const cupL = noCull(new THREE.LineSegments(s.cupL, lineM(0.6)));
      const ag = new THREE.BufferGeometry(); ag.setAttribute('position', dynAttr(NAS * 2, 3)); ag.setAttribute('aL', new THREE.BufferAttribute(s.armL.slice(), 1));
      const arms = noCull(new THREE.LineSegments(ag, lineM(0.54)));
      const pg = new THREE.BufferGeometry(); pg.setAttribute('position', dynAttr(NPS * 2, 3)); pg.setAttribute('aL', new THREE.BufferAttribute(s.pinL.slice(), 1));
      const pinn = noCull(new THREE.LineSegments(pg, lineM(0.36)));
      const crown = new G(); crown.add(cup, cupL, arms, pinn);
      const object = new G(); object.add(stem, crown);
      return { object, stem, crown, cup, cupL, arms, pinn, op: new Float32Array(NARM),
        lean: 0, bowY: 0, bowZ: 0, v1: 0, v2: 0, z1: 0, cb: 0, ob: 1, f1: rnd() * TAU, f2: rnd() * TAU, w: rnd() * TAU, tr: rnd() * TAU, o1: rnd() * TAU, o2: rnd() * TAU };
    },
    reset(b, seed) { b.op.fill(0); b.lean = b.bowY = b.bowZ = b.v1 = b.v2 = b.z1 = 0; b.cb = (hash(seed + 11) - 0.45) * 0.9; b.ob = 0.86 + 0.16 * hash(seed + 23); },

    animate(b, s, dt, T) {
      const tn = clamp(s.turn, -0.4, 0.4), v = s.vital;
      b.lean = clamp(b.lean + (tn - 0.05 * b.lean) * dt, -0.36, 0.36);                 // the framework's lean, recovered from its rate
      b.f1 += dt * 0.31; b.f2 += dt * 0.19; b.w += dt * 0.62 * (0.3 + 0.7 * v); b.tr += dt * 2.2 * (0.25 + 0.75 * v); b.o1 += dt * 0.21 * v; b.o2 += dt * 0.13 * v;
      const bowT = 2.3 * b.lean + (0.1 * Math.sin(b.f1) + 0.05 * Math.sin(b.f2 * 1.7 + 1)) * v, bowZT = (0.13 * Math.sin(b.f2) + 0.06 * Math.sin(b.f1 * 1.3 + 2)) * v;
      const ry = (bowT - b.bowY) * 0.9, rz = (bowZT - b.bowZ) * 0.9;                   // the stem bows after the water, and the arms hear of it later still
      b.bowY += ry * Math.min(1, dt) ; b.bowZ += rz * Math.min(1, dt);
      b.v1 += (tn * 1.1 + ry * 0.8 - b.v1) * clamp(dt * 2); b.v2 += (b.v1 - b.v2) * clamp(dt * 0.7); b.z1 += (-rz * 1.2 - b.z1) * clamp(dt * 1.2);
      const want = v * ss(0.12, 0.7, s.grow) * (1 - 0.65 * clamp(T.gloom || 0));       // shut in the bud, shut in the dark, shut in death
      for (let i = 0; i < NARM; i++) {
        const tg = (0.84 + 0.13 * Math.sin(b.o1 + i * 0.9) + 0.06 * Math.sin(b.o2 * 1.7 + i * 2.3)) * want * b.ob;
        b.op[i] += (tg - b.op[i]) * clamp(dt * (tg < b.op[i] ? 0.45 + 0.5 * HR[i] : 0.25 + 0.25 * HR[i]));
      }
      if (!T.drawing) return;
      const rb = ss(0, 1, s.rest), lv = 1 - rb;
      P.rest = rb; P.live = lv; P.bowY = b.bowY; P.bowZ = b.bowZ; P.wave = b.w; P.wamp = 0.035 * v; P.tilt = 0.06 * Math.sin(b.f1 * 0.7 + 1) * v;
      P.w = b.w; P.tr = b.tr; P.v1 = b.v1 * 1.5; P.v2 = b.v2 * 2.4; P.z1 = b.z1; P.arm = lerp(0.5, 1, s.grow); P.pin = lerp(0.45, 1, s.grow);
      for (let i = 0; i < NARM; i++) { OPEN[i] = b.op[i] * lv; CURL[i] = (b.cb + 0.45 * Math.sin(b.o2 * 1.3 + i * 1.4) + 0.3 * Math.sin(b.o1 * 0.7 + i * 0.5)) * lv; }
      stemPose();
      writeStem(b.stem.geometry.attributes.position.array); b.stem.geometry.attributes.position.needsUpdate = true;
      b.crown.position.set(P.cx, P.cy, P.cz); b.crown.rotation.set(lv * 0.3 * Math.sin(b.f2 * 0.6), -P.angZ, P.ang, 'ZYX');
      const feather = ss(42, 110, s.px);
      b.pinn.visible = feather > 0.01;
      writeArms(b.arms.geometry.attributes.position.array, b.pinn.visible ? b.pinn.geometry.attributes.position.array : null);
      b.arms.geometry.attributes.position.needsUpdate = true; if (b.pinn.visible) b.pinn.geometry.attributes.position.needsUpdate = true;
      /* light: fine things are held back when the animal is small on screen; a shut crown stacks its lines, so it is dimmed as it closes */
      const fine = 0.5 + 0.5 * ss(60, 240, s.px); let shut = 0; for (let i = 0; i < NARM; i++) shut += OPEN[i]; shut = 1 - clamp(shut / (NARM * 0.5));
      b.stem.material.uniforms.uI.value *= fine * Math.pow(Math.min(1, s.px / 90), 0.7); b.stem.material.uniforms.uK.value = ss(150, 520, s.px);
      b.cupL.material.uniforms.uI.value *= fine * ss(50, 130, s.px);
      b.arms.material.uniforms.uI.value *= (0.45 + 0.55 * ss(120, 600, s.px)) * (1 - 0.3 * shut);
      b.pinn.material.uniforms.uI.value *= feather * (0.5 + 0.5 * ss(120, 600, s.px)) * (1 - 0.45 * shut) * (1 - 0.5 * s.cover);
    },

    /* index 0: the whole animal, as it lay. 1..3: loose plates of other stems, singly and in short stacks */
    fossil(g, T, index) {
      const w = g.lineWidth, a0 = g.globalAlpha, px = 1 / w;
      if (index > 0) {
        const r = 0.021;
        g.lineWidth = w; g.globalAlpha = a0 * 0.9;
        if (index === 1) { disc(g, -0.06, 0.01, r, px); disc(g, 0.02, -0.035, r * 0.85, px); disc(g, 0.075, 0.03, r * 0.95, px, 0.5); stack(g, -0.015, 0.05, 4, r * 0.8, 0.3, px); }
        else if (index === 2) { stack(g, 0, 0, 9, r * 0.9, -0.12, px); disc(g, 0.11, 0.035, r, px); disc(g, -0.11, -0.03, r * 0.8, px, 0.45); }
        else { disc(g, 0.03, 0.02, r * 1.1, px); disc(g, -0.05, -0.02, r * 0.8, px); stack(g, 0.1, -0.03, 5, r * 0.85, 1.1, px); disc(g, -0.1, 0.04, r * 0.7, px, 0.6); }
        g.lineWidth = w; g.globalAlpha = a0; return;
      }
      const F = template().F;
      g.lineWidth = w * 1.15; strokeSegs(g, F.edge);
      g.lineWidth = w; g.globalAlpha = a0 * 0.9; strokeSegs(g, F.nodal);
      g.lineWidth = w * 0.8; g.globalAlpha = a0 * 0.6; if (px > 60) strokeSegs(g, F.joint, px > 260 ? 1 : px > 120 ? 2 : 3);
      g.lineWidth = w * 0.9; g.globalAlpha = a0 * 0.75; strokeSegs(g, F.root); if (px > 70) strokeSegs(g, F.cirri);
      g.lineWidth = w; g.globalAlpha = a0 * 0.9; strokeSegs(g, F.cup, px > 110 ? 1 : 2);
      g.lineWidth = w * 1.1; g.globalAlpha = a0; strokeSegs(g, F.arm);
      if (px > 150) { g.lineWidth = w * 0.7; g.globalAlpha = a0 * 0.5; strokeSegs(g, F.pin); }
      g.lineWidth = w; g.globalAlpha = a0;
    }
  };
  def.fossilAspect = Math.ceil(template().aspect * 100) / 100;
  return def;
})();
T.defineSpecies(CRIN);


/* =====================================================================================================
   EURYPTERID. A sea scorpion of the Eurypterus build, seen as the stone will keep it: from above. A rounded
   head shield with two kidney eyes and two tiny central ones; twelve banded segments, seven broad then five
   narrow with small backward corners; a spike tail a fifth of the length, never curled. All six limb pairs
   sit under the head: tiny pincers, three spiny walking pairs, a longer plain pair, and the broad paddles.
   It walks the bed on its legs in a travelling wave (s.phase is the framework's gait, so feet do not slide),
   body stiff, tail trailing, paddles held out and rowing slowly; now and then it rows up off the bed for a
   few seconds and settles again. One template feeds the glass, the lines and the imprint; the limbs' rest
   pose is written by the same code that walks them, so body and fossil agree by construction.
   ===================================================================================================== */
const EURY = (function () {
  const XC = 0.335, CL = 0.165, WC = 0.128, NPRE = 7, SA = 0.043, XM = XC - NPRE * SA, NPOST = 5, SB = 0.0638, XT = XM - NPOST * SB, XE = -0.5;
  const NP = 2 + NPRE + NPOST, TEL = NP - 1, STAND = 0.05, STEP = 0.05, STANCE = 0.62, DELTA = 1.3, NLS = 6, NB = 7;
  const EX = XC + 0.084, EZ = 0.054;
  const LEG = [   // hip under the head, foot when standing, foot as the stone keeps it, spines, half-width at the hip
    { hx: 0.45, hz: 0.03, fx: 0.474, fz: 0.142, rx: 0.482, rz: 0.134, sp: 1, w: 0.0075, bow: 0.022 },
    { hx: 0.426, hz: 0.034, fx: 0.432, fz: 0.172, rx: 0.45, rz: 0.17, sp: 1, w: 0.008, bow: 0.026 },
    { hx: 0.402, hz: 0.038, fx: 0.384, fz: 0.198, rx: 0.404, rz: 0.202, sp: 1, w: 0.0085, bow: 0.028 },
    { hx: 0.38, hz: 0.042, fx: 0.318, fz: 0.214, rx: 0.3, rz: 0.222, sp: 0, w: 0.0075, bow: -0.016 }
  ];
  const PHX = 0.36, PHZ = 0.046, LS = 0.165, LB = 0.16;                     // the paddle: hip, stalk, blade
  const NLEGSEG = 3 * (2 * NLS + 1 + 4) + (2 * NLS + 1), NPADSEG = 8 + 2 * NB + 2, NCHSEG = 4, NLIMB = 2 * (NLEGSEG + NPADSEG + NCHSEG);
  let tpl = null;
  const cephFront = v => XC + CL * Math.pow(1 - Math.pow(Math.abs(v), 2.6), 0.62);
  function halfW(x) {
    if (x >= XC) { const q = clamp((x - XC) / CL); return WC * Math.pow(Math.max(0, 1 - Math.pow(q, 1 / 0.62)), 1 / 2.6); }
    if (x >= XM) { const q = (XC - x) / (XC - XM); return lerp(WC, 0.098, q) + 0.034 * Math.sin(PI * Math.pow(q, 0.8)); }
    if (x >= XT) return lerp(0.088, 0.046, (XM - x) / (XM - XT));
    return 0.034 * Math.pow(clamp(1 - (XT - x) / (XT - XE)), 0.85);
  }
  function hgt(x) {
    if (x >= XC) { const q = (x - XC) / CL; return 0.056 * (1 - 0.55 * q * q * q); }
    if (x >= XM) return 0.053;
    if (x >= XT) return lerp(0.05, 0.036, (XM - x) / (XM - XT));
    return lerp(0.026, 0.003, clamp((XT - x) / (XT - XE)));
  }
  function Y(x, z) { const W = halfW(x), t = Math.abs(z) / Math.max(W, 1e-5); return t >= 1 ? 0 : hgt(x) * Math.pow(1 - Math.pow(t, 2.3), 0.85); }
  const pivotX = p => p === 0 ? XC : p <= NPRE ? XC - (p - 1) * SA : p < TEL ? XM - (p - 1 - NPRE) * SB : XT;

  /* ---- limbs: one writer for the walking animal, the rowing animal and the imprint. Q is the pose; A positions, L light (or null) ---- */
  const Q = { phase: 0, rest: 0, limp: 0, row: 0, amp: 0.2, swim: 0, nib: 0, u: 0 };
  let WK = 0, WA = null, WL = null;
  function seg(x0, y0, z0, x1, y1, z1, l0, l1) { const A = WA, k = WK * 6; A[k] = x0; A[k + 1] = y0; A[k + 2] = z0; A[k + 3] = x1; A[k + 4] = y1; A[k + 5] = z1; if (WL) { WL[WK * 2] = l0; WL[WK * 2 + 1] = l1; } WK++; }
  function writeLimbs(A, L) {
    WA = A; WL = L; WK = 0;
    const e = ss(0, 0.45, Q.rest), lv = 1 - e, sw = Q.swim * lv, gy = -STAND;
    for (let sd = -1; sd <= 1; sd += 2) {
      /* walking legs II to V: hip, a raised knee, a foot on the bed; left and right step in turn and a wave runs forward along each side */
      for (let n = 0; n < 4; n++) {
        const g = LEG[n];
        let c = frac((Q.phase + (3 - n) * DELTA + (sd > 0 ? PI : 0)) / TAU), sx, lift;
        if (c < STANCE) { sx = 1 - 2 * c / STANCE; lift = 0; } else { const w = (c - STANCE) / (1 - STANCE), q = w * w * (3 - 2 * w); sx = -1 + 2 * q; lift = Math.sin(PI * w); }
        const go = (1 - 0.6 * Q.limp) * (1 - sw);
        let fx = g.fx + STEP * sx * go, fy = gy + lift * 0.026 * go + 0.012 * Q.limp, fz = g.fz;
        fx = lerp(fx, g.hx - 0.075 - 0.02 * n, sw); fy = lerp(fy, -0.012 - 0.006 * Math.sin(Q.row * 2 + n), sw); fz = lerp(fz, g.hz + 0.075 + 0.016 * n, sw);   // rowing: legs tucked back under the body
        fx = lerp(fx, g.rx, e); fy = lerp(fy, 0, e); fz = lerp(fz, g.rz, e);
        const kx = lerp(g.hx, fx, 0.4) + g.bow, kz = lerp(g.hz, fz, 0.62) + 0.022 * lv, ky = lerp(0.052 + lift * 0.014 - 0.03 * sw, 0, e);
        let px = g.hx, py = 0.004 * lv, pz = g.hz, w0 = g.w, tx = kx - g.hx, tz = kz - g.hz, tl = Math.hypot(tx, tz) || 1, nx = -tz / tl, nz = tx / tl;
        let ax = px + nx * w0, az = pz + nz * w0, bx = px - nx * w0, bz = pz - nz * w0, ay = py, pw = w0 * 0.75 * lv;   // the two edges also part vertically, so a leg has body from the side
        for (let i = 1; i <= NLS; i++) {
          const t = i / NLS, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), cc = t * t;
          const x = a * g.hx + b * kx + cc * fx, y = a * 0.004 * lv + b * ky + cc * fy, z = a * g.hz + b * kz + cc * fz, w = g.w * (1 - 0.62 * t);
          tx = x - px; tz = z - pz; tl = Math.hypot(tx, tz) || 1; nx = -tz / tl; nz = tx / tl;
          const cx = x + nx * w, cz = z + nz * w, dx = x - nx * w, dz = z - nz * w, l0 = 0.85 - 0.5 * (i - 1) / NLS, l1 = 0.85 - 0.5 * i / NLS;
          const vw = w * 0.75 * lv; seg(ax, ay + pw, sd * az, cx, y + vw, sd * cz, l0, l1); seg(bx, ay - pw, sd * bz, dx, y - vw, sd * dz, l0, l1);
          if (g.sp && i >= 2 && i <= 5) { const sl = 0.014 * (1 - 0.08 * i); seg(cx, y, sd * cz, cx + nx * sl * 0.8 + tx / tl * sl * 0.6, y - sl * 0.7 * lv, sd * (cz + nz * sl * 0.8 + tz / tl * sl * 0.6), 0.6, 0.25); }   // a spine at each joint, on the leading edge
          if (i === NLS) seg(cx, y + vw, sd * cz, dx, y - vw, sd * dz, l1, l1);
          px = x; py = y; pz = z; ax = cx; az = cz; bx = dx; bz = dz; ay = y; pw = vw;
        }
      }
      /* the paddle: a jointed stalk out from under the head, then the broad oval blade. It sweeps fore and aft, flat on the way forward and on edge on the way back */
      {
        const A0 = lerp(0.42 + Q.amp * Math.sin(Q.row), 0.5, e), el = lerp(0.24 * (1 - Q.limp) + 0.08 * sw + (0.07 + 0.16 * sw) * Math.sin(Q.row + 1.4) - 0.06 * Q.limp, 0, e), f = lerp(0.45 + (0.4 + 0.25 * sw) * Math.cos(Q.row), 0, e);
        const sa = Math.sin(A0), ca = Math.cos(A0), ce = Math.cos(el), se = Math.sin(el), sx = -sa * ce, sz = ca * ce;
        const mx = PHX + sx * LS * 0.5 + 0.012 * ca, my = se * LS * 0.5 + 0.008 * lv, mz = PHZ + sz * LS * 0.5 + 0.012 * sa;              // the elbow, a little forward of the line
        const wx = PHX + sx * LS, wy = se * LS, wz = PHZ + sz * LS;
        const B0 = A0 + 0.42, sb = Math.sin(B0), cb = Math.cos(B0), dx = -sb * ce, dy = se * 0.6, dz = cb * ce;                             // the blade turns back from the wrist
        const hx = cb, hz = sb, cf = Math.cos(f), sf = Math.sin(f);                                                                            // across the blade: level, or feathered up on edge
        let n1x = -(mz - PHZ), n1z = mx - PHX, nl = Math.hypot(n1x, n1z) || 1; n1x /= nl; n1z /= nl;
        let n2x = -(wz - mz), n2z = wx - mx; nl = Math.hypot(n2x, n2z) || 1; n2x /= nl; n2z /= nl;
        const w0 = 0.0095, w1 = 0.011, w2 = 0.0095;
        const vs = 0.007 * lv; seg(PHX + n1x * w0, vs, sd * (PHZ + n1z * w0), mx + n1x * w1, my + vs, sd * (mz + n1z * w1), 0.5, 0.8); seg(PHX - n1x * w0, -vs, sd * (PHZ - n1z * w0), mx - n1x * w1, my - vs, sd * (mz - n1z * w1), 0.5, 0.8);
        seg(mx + n1x * w1, my + vs, sd * (mz + n1z * w1), wx + hx * w2 * cf, wy + w2 * sf, sd * (wz + hz * w2 * cf), 0.8, 0.9); seg(mx - n1x * w1, my - vs, sd * (mz - n1z * w1), wx - hx * w2 * cf, wy - w2 * sf, sd * (wz - hz * w2 * cf), 0.8, 0.9);
        seg(mx + n1x * w1, my + vs, sd * (mz + n1z * w1), mx - n1x * w1, my - vs, sd * (mz - n1z * w1), 0.45, 0.45);
        { const qx = lerp(mx, wx, 0.55), qy = lerp(my, wy, 0.55), qz = lerp(mz, wz, 0.55); seg(qx + n2x * w1, qy, sd * (qz + n2z * w1), qx - n2x * w1, qy, sd * (qz - n2z * w1), 0.4, 0.4); }
        seg(wx + hx * w2 * cf, wy + w2 * sf, sd * (wz + hz * w2 * cf), wx - hx * w2 * cf, wy - w2 * sf, sd * (wz - hz * w2 * cf), 0.5, 0.5);
        { const qx = lerp(PHX, mx, 0.5), qz = lerp(PHZ, mz, 0.5); seg(qx + n1x * w0, my * 0.5, sd * (qz + n1z * w0), qx - n1x * w0, my * 0.5, sd * (qz - n1z * w0), 0.3, 0.3); }
        let pax = wx + hx * w2 * cf, pay = wy + w2 * sf, paz = wz + hz * w2 * cf, pbx = wx - hx * w2 * cf, pby = wy - w2 * sf, pbz = wz - hz * w2 * cf;
        for (let i = 1; i <= NB; i++) {
          const t = i / NB, wb = 0.0095 * (1 - t) + 0.043 * Math.pow(Math.sin(PI * Math.pow(t, 0.72)), 0.85), cx = wx + dx * LB * t, cy = wy + dy * LB * t, cz = wz + dz * LB * t;
          const qax = cx + hx * wb * cf, qay = cy + wb * sf, qaz = cz + hz * wb * cf, qbx = cx - hx * wb * cf, qby = cy - wb * sf, qbz = cz - hz * wb * cf;
          seg(pax, pay, sd * paz, qax, qay, sd * qaz, 0.95, 0.95); seg(pbx, pby, sd * pbz, qbx, qby, sd * qbz, 0.95, 0.95);
          if (i === 4) seg(qax, qay, sd * qaz, qbx, qby, sd * qbz, 0.4, 0.4);                                                               // the joint across the blade
          if (i === NB - 1) seg(qax, qay, sd * qaz, cx + dx * LB * 0.06, cy, sd * (cz + dz * LB * 0.06), 0.35, 0.35);                      // the small last plate at its tip
          pax = qax; pay = qay; paz = qaz; pbx = qbx; pby = qby; pbz = qbz;
        }
      }
      /* the pincers: tiny, under the front of the head, working a little */
      {
        const o = (0.3 + 0.25 * Math.sin(Q.nib + sd)) * lv + 0.2 * e, x0 = 0.462, z0 = 0.013, x1 = 0.484, z1 = 0.016, y1 = -0.012 * lv;
        seg(x0, 0, sd * z0, x1, y1, sd * z1, 0.4, 0.6); seg(x1, y1, sd * z1, x1 + 0.014, y1 - 0.003 * lv, sd * (z1 + 0.007 * o), 0.6, 0.4); seg(x1, y1, sd * z1, x1 + 0.014, y1 - 0.003 * lv, sd * (z1 - 0.007 * o), 0.6, 0.4); seg(x0, 0, sd * (z0 - 0.006), x1, y1, sd * (z1 - 0.005), 0.3, 0.45);
      }
    }
  }

  function template() {
    if (tpl) return tpl;
    const L = [], F = [];   // 3D line vertices [x, y, z, part, lum]; fossil polylines { p: [x, z, ...], a }
    function pl(part, lum, pts, fos) {
      for (let i = 0; i + 3 < pts.length; i += 2) L.push(pts[i], Y(pts[i], pts[i + 1]) + 0.0025, pts[i + 1], part, lum, pts[i + 2], Y(pts[i + 2], pts[i + 3]) + 0.0025, pts[i + 3], part, lum);
      if (fos !== false) F.push({ p: pts, a: lum });
    }
    const both = (part, lum, f, fos) => { pl(part, lum, f(1), fos); pl(part, lum, f(-1), fos); };
    /* head shield: rounded and broad, a narrow rim, the kidney eyes with their convex side outward, two ocelli on the midline between them */
    { const a = []; for (let i = 0; i <= 36; i++) { const v = -1 + i / 18; a.push(cephFront(v), WC * v); } pl(0, 1, a); }
    { const a = []; for (let i = 0; i <= 12; i++) { const v = -1 + i / 6; a.push(XC + 0.004 * (1 - v * v), WC * v); } pl(0, 0.78, a); }
    { const a = []; for (let i = 0; i <= 30; i++) { const v = (-1 + i / 15) * 0.97; a.push(XC + 0.006 + (cephFront(v) - XC) * 0.9, WC * v * 0.9); } pl(0, 0.3, a); }
    both(0, 1, s => { const a = []; for (let i = 0; i <= 12; i++) { const t = -1.3 + i / 12 * 2.6; a.push(EX + 0.03 * Math.sin(t), s * (EZ + 0.017 * Math.cos(t))); } for (let i = 12; i >= 0; i--) { const t = -1.3 + i / 12 * 2.6; a.push(EX + 0.03 * Math.sin(t), s * (EZ + 0.017 * Math.cos(1.3) + 0.0065 * (Math.cos(t) - Math.cos(1.3)))); } return a; });
    both(0, 0.8, s => { const a = []; for (let i = 0; i <= 8; i++) { const t = i / 8 * TAU; a.push(XC + 0.086 + 0.0055 * Math.cos(t), s * (0.0105 + 0.0055 * Math.sin(t))); } return a; });
    both(0, 0.24, s => [EX - 0.03, s * (EZ + 0.006), XC + 0.012, s * (EZ + 0.022)], false);
    /* seven broad tergites: each a band with a gently swept back edge */
    for (let i = 0; i < NPRE; i++) {
      const part = i + 1, xf = XC - i * SA, xb = xf - SA, Wf = halfW(xf - 1e-4), Wb = halfW(xb + 1e-4), xm = (xf + xb) / 2;
      { const a = []; for (let k = 0; k <= 20; k++) { const v = -1 + k / 10; a.push(xb - 0.009 * Math.pow(Math.abs(v), 2.5), Wb * v); } pl(part, 0.8, a); }
      both(part, 1, s => [xf - 0.009, s * Wf, xm - 0.005, s * (halfW(xm) + 0.002), xb - 0.009, s * Wb]);
      { const a = []; for (let k = 0; k <= 12; k++) { const v = (-1 + k / 6) * 0.93; a.push(xf - 0.3 * SA - 0.008 * Math.pow(Math.abs(v), 2.5), halfW(xf - 0.3 * SA) * v); } pl(part, 0.2, a); }
    }
    /* five narrow ring segments, each with small backward corners, the last pair the longest */
    for (let i = 0; i < NPOST; i++) {
      const part = NPRE + 1 + i, xf = XM - i * SB, xb = xf - SB, Wf = halfW(xf - 1e-4), Wb = halfW(xb + 1e-4), ep = i === NPOST - 1 ? 0.03 : 0.009 + 0.003 * i;
      pl(part, 0.8, [xb, -Wb, xb, Wb]);
      both(part, 1, s => [xf, s * Wf, xb + 0.014, s * (Wb + 0.002), xb - ep, s * (Wb + ep * 0.42), xb, s * Wb * 0.86]);
      pl(part, 0.2, [xf - 0.3 * SB, -halfW(xf - 0.3 * SB) * 0.9, xf - 0.3 * SB, halfW(xf - 0.3 * SB) * 0.9]);
    }
    /* the tail spike, keeled */
    both(TEL, 1, s => { const a = []; for (let k = 0; k <= 10; k++) { const x = lerp(XT, XE, k / 10); a.push(x, s * halfW(x - (k ? 0 : 1e-4))); } return a; });
    pl(TEL, 0.4, [XT - 0.01, 0, XE, 0]);
    /* the glass: a grid per part */
    const NVC = 15, SV = [], SI = [];
    function grid(part, rows) {
      const b0 = SV.length / 4;
      for (let r = 0; r < rows.length; r++) for (let c = 0; c < NVC; c++) {
        const R = rows[r], v = -1 + 2 * c / (NVC - 1), z = R.W * v, x = R.fx ? R.fx(v) : R.x - (R.sw || 0) * Math.pow(Math.abs(v), 2.5);
        SV.push(x, Y(R.yx === undefined ? x : R.yx, z * 0.999) * (R.k || 1) + (R.lift || 0), z, part);
      }
      for (let r = 0; r < rows.length - 1; r++) for (let c = 0; c < NVC - 1; c++) { const a = b0 + r * NVC + c, b = a + 1, d = a + NVC, e = d + 1; SI.push(a, d, b, b, d, e); }
    }
    { const rows = []; for (let r = 0; r <= 8; r++) { const u = r / 8, uu = 1 - Math.pow(1 - u, 1.6); rows.push({ W: WC, fx: v => XC + (cephFront(v) - XC) * uu }); } grid(0, rows); }
    for (let i = 0; i < NPRE; i++) { const xf = XC - i * SA, xb = xf - SA, xm = (xf + xb) / 2; grid(i + 1, [{ x: xf - 0.004, W: halfW(xf - 1e-4), sw: 0.009, k: 0.93 }, { x: xm, W: halfW(xm), sw: 0.009 }, { x: xb, W: halfW(xb + 1e-4), sw: 0.009, yx: xb + 1e-4, lift: 0.005 }]); }
    for (let i = 0; i < NPOST; i++) { const xf = XM - i * SB, xb = xf - SB, xm = (xf + xb) / 2; grid(NPRE + 1 + i, [{ x: xf - 0.004, W: halfW(xf - 1e-4), k: 0.93 }, { x: xm, W: halfW(xm) }, { x: xb, W: halfW(xb + 1e-4), yx: xb + 1e-4, lift: 0.004 }]); }
    { const rows = []; for (let r = 0; r <= 6; r++) { const x = lerp(XT - 0.002, XE + 0.004, r / 6); rows.push({ x, W: halfW(x) }); } grid(TEL, rows); }
    const nl = L.length / 5, LT = new Float32Array(nl * 3), LP = new Uint8Array(nl), LL = new Float32Array(nl);
    for (let i = 0; i < nl; i++) { const p = L[i * 5 + 3]; LT[i * 3] = L[i * 5] - pivotX(p); LT[i * 3 + 1] = L[i * 5 + 1]; LT[i * 3 + 2] = L[i * 5 + 2]; LP[i] = p; LL[i] = L[i * 5 + 4]; }
    const ns = SV.length / 4, ST = new Float32Array(ns * 3), SPt = new Uint8Array(ns), flat = new Float32Array(ns * 3), SN = new Float32Array(ns * 3);
    for (let i = 0; i < ns; i++) { const p = SV[i * 4 + 3]; flat[i * 3] = SV[i * 4]; flat[i * 3 + 1] = SV[i * 4 + 1]; flat[i * 3 + 2] = SV[i * 4 + 2]; ST[i * 3] = SV[i * 4] - pivotX(p); ST[i * 3 + 1] = SV[i * 4 + 1]; ST[i * 3 + 2] = SV[i * 4 + 2]; SPt[i] = p; }
    for (let i = 0; i < SI.length; i += 3) {   // vertex normals (no three.js needed: the template also serves the imprint)
      const a = SI[i] * 3, b = SI[i + 1] * 3, c = SI[i + 2] * 3, ux = flat[b] - flat[a], uy = flat[b + 1] - flat[a + 1], uz = flat[b + 2] - flat[a + 2], vx = flat[c] - flat[a], vy = flat[c + 1] - flat[a + 1], vz = flat[c + 2] - flat[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const j of [a, b, c]) { SN[j] += nx; SN[j + 1] += ny; SN[j + 2] += nz; }
    }
    for (let i = 0; i < ns; i++) { const l = Math.hypot(SN[i * 3], SN[i * 3 + 1], SN[i * 3 + 2]) || 1; SN[i * 3] /= l; SN[i * 3 + 1] /= l; SN[i * 3 + 2] /= l; }
    /* the limbs as the stone keeps them: the walker's own code, at rest */
    const RA = new Float32Array(NLIMB * 6), RL = new Float32Array(NLIMB * 2);
    Q.phase = 0; Q.rest = 1; Q.limp = 1; Q.row = 0; Q.amp = 0; Q.swim = 0; Q.nib = 0; writeLimbs(RA, RL);
    let zmax = 0; for (let i = 0; i < NLIMB * 2; i++) zmax = Math.max(zmax, Math.abs(RA[i * 3 + 2]));
    tpl = { nl, LT, LP, LL, ns, ST, SPt, SN, SI: new Uint16Array(SI), F, RA, RL, aspect: 2 * zmax };
    return tpl;
  }

  const under = (x, z) => x < 0.5 && Math.abs(z) < halfW(x) * 0.97;       // beneath the body, seen from above
  const Px = new Float32Array(NP), Py = new Float32Array(NP), Pz = new Float32Array(NP), Cf = new Float32Array(NP), Sf = new Float32Array(NP), Cp = new Float32Array(NP), Sp = new Float32Array(NP), O = [0, 0, 0];
  function xf(i, dx, dy, dz) { const x1 = dx * Cp[i] - dy * Sp[i]; O[0] = Px[i] + x1 * Cf[i] - dz * Sf[i]; O[1] = Py[i] + dy * Cp[i] + dx * Sp[i]; O[2] = Pz[i] + x1 * Sf[i] + dz * Cf[i]; }

  const def = {
    id: 'eurypterid', ages: ['ordovician'], habit: 'crawler',
    len: 1.3, count: [2, 3], life: [45, 80], speed: 0.21, zone: [0, 0],
    restView: 'dorsal', fossilAspect: 0.6, thick: 0.1, stand: STAND, stride: 2 * STEP / STANCE, pause: [2, 6], agility: 0.45,

    build(T) {
      const t = template(); base();
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', dynAttr(t.nl, 3)); lg.setAttribute('aL', new THREE.BufferAttribute(t.LL.slice(), 1));
      const lines = noCull(new THREE.LineSegments(lg, lineM(0.7)));
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', dynAttr(t.ns, 3)); sg.setAttribute('normal', dynAttr(t.ns, 3)); sg.setIndex(new THREE.BufferAttribute(t.SI.slice(), 1));
      const sm = T.glass(T.palette.bone, 0.5); sm.uniforms.uP.value = 2.3; sm.uniforms.uF.value = 0.02;
      const shell = noCull(new THREE.Mesh(sg, sm));
      const dg = new THREE.BufferGeometry(); dg.setAttribute('position', dynAttr(NLIMB * 2, 3)); dg.setAttribute('aL', new THREE.BufferAttribute(t.RL.slice(), 1));
      const limbs = noCull(new THREE.LineSegments(dg, lineM(0.72)));
      const inner = new THREE.Group(); inner.add(shell, lines, limbs);
      const object = new THREE.Group(); object.add(inner);
      return { object, inner, lines, shell, limbs, tf: 0, ts: 0, row: rnd() * TAU, nib: rnd() * TAU, sw: 0, swOn: false, swT: 6 + rnd() * 20, bob: 0 };
    },
    reset(b) { b.tf = b.ts = 0; b.sw = 0; b.swOn = false; b.swT = 6 + rnd() * 20; },

    animate(b, s, dt, T) {
      b.tf += (s.turn - b.tf) * clamp(dt * 3.5); b.ts += (s.turn - b.ts) * clamp(dt * 0.9);          // the tail hears of a turn later than the head
      /* now and then, when it is under way, it rows up off the bed for a few seconds and settles again */
      const can = s.vital >= 1 && s.rest <= 0 && s.grow > 0.7 && s.u > 0.45;
      b.swT -= dt;
      if (b.swOn) { if (b.swT < 0 || !can) { b.swOn = false; b.swT = 14 + rnd() * 22; } }
      else if (b.swT < 0) { if (can) { b.swOn = true; b.swT = 5 + rnd() * 5; } else b.swT = 1 + rnd() * 2; }
      b.sw += ((b.swOn ? 1 : 0) - b.sw) * clamp(dt * (b.swOn ? 0.8 : 0.55));
      b.row += dt * (0.85 + 2.3 * b.sw) * s.vital; b.nib += dt * 1.7 * s.vital;
      if (!T.drawing) return;
      const t = template(), live = 1 - ss(0, 0.5, s.rest), limp = 1 - s.vital, sw = b.sw * b.sw * (3 - 2 * b.sw) * s.vital * live;
      b.inner.position.y = sw * (0.3 + 0.022 * Math.sin(b.row + 2.6)) - STAND * 0.85 * Math.sin(PI * clamp(s.rest));   // up on the paddles; or belly on the bed before it is tipped to face us
      b.inner.rotation.z = 0.1 * sw;
      /* the chain of parts: head shield, twelve segments, tail. Stiff in front, a little give toward the tail */
      Px[0] = XC; Py[0] = 0; Pz[0] = 0; Cf[0] = 1; Sf[0] = 0; Cp[0] = 1; Sp[0] = 0;
      let px = XC, py = 0, pz = 0, fi = 0, ps = 0; const curl = Math.sin(PI * s.sink) * live * 0.05;
      for (let i = 1; i < NP; i++) {
        const u = i / (NP - 1), post = i > NPRE, len = i <= NPRE ? SA : SB;
        fi += clamp(-(post ? 0.2 : 0.045) * lerp(b.tf, b.ts, u), -0.09, 0.09) * live;
        ps += (post ? 1 : 0.25) * (curl + 0.03 * sw * Math.sin(b.row - i * 0.55) - (i === TEL ? 0.05 * (1 - sw) * live * s.vital : 0)) + 0.006 * Math.sin(s.phase * 2 - i * 0.8) * live * Math.min(1, s.u) * (post ? 1 : 0);
        Px[i] = px; Py[i] = py; Pz[i] = pz; Cf[i] = Math.cos(fi); Sf[i] = Math.sin(fi); Cp[i] = Math.cos(ps); Sp[i] = Math.sin(ps);
        const x1 = -len * Cp[i]; px += x1 * Cf[i]; py += -len * Sp[i]; pz += x1 * Sf[i];
      }
      const lp = b.lines.geometry.attributes.position.array, LT = t.LT, LP = t.LP;
      for (let i = 0, n = t.nl; i < n; i++) { const k = i * 3; xf(LP[i], LT[k], LT[k + 1], LT[k + 2]); lp[k] = O[0]; lp[k + 1] = O[1]; lp[k + 2] = O[2]; }
      b.lines.geometry.attributes.position.needsUpdate = true;
      const sp = b.shell.geometry.attributes.position.array, sn = b.shell.geometry.attributes.normal.array, ST = t.ST, SN = t.SN, SPt = t.SPt;
      for (let i = 0, n = t.ns; i < n; i++) {
        const k = i * 3, p = SPt[i]; xf(p, ST[k], ST[k + 1], ST[k + 2]); sp[k] = O[0]; sp[k + 1] = O[1]; sp[k + 2] = O[2];
        const nx = SN[k], ny = SN[k + 1], nz = SN[k + 2], x1 = nx * Cp[p] - ny * Sp[p];
        sn[k] = x1 * Cf[p] - nz * Sf[p]; sn[k + 1] = ny * Cp[p] + nx * Sp[p]; sn[k + 2] = x1 * Sf[p] + nz * Cf[p];
      }
      b.shell.geometry.attributes.position.needsUpdate = true; b.shell.geometry.attributes.normal.needsUpdate = true;
      Q.phase = s.phase; Q.rest = s.rest; Q.limp = limp; Q.row = b.row; Q.amp = lerp(0.2, 0.5, sw) * s.vital; Q.swim = sw; Q.nib = b.nib; Q.u = s.u;
      writeLimbs(b.limbs.geometry.attributes.position.array, null); b.limbs.geometry.attributes.position.needsUpdate = true;
      /* light, after the framework's tint: side-on the flat shield stacks into a thin band, so its lines are held back; face-on (at rest) they open out */
      const q = b.object.quaternion, face = Math.abs(2 * (q.y * q.z + q.w * q.x));
      const fine = (0.62 + 0.38 * ss(60, 420, s.px)) * Math.pow(Math.min(1, s.px / 80), 0.8);
      b.lines.material.uniforms.uI.value *= lerp(0.42, 1, face * face) * fine;
      b.limbs.material.uniforms.uI.value *= fine;
      b.shell.material.uniforms.uI.value *= (1 - 0.4 * s.rest) * (0.6 + 0.4 * fine) * (0.62 + 0.38 * Math.max(face, ss(110, 320, s.px)));
    },

    /* the classic slab: back up, paddles splayed. g spans x -0.5..0.5, y down is the animal's right */
    fossil(g) {
      const t = template(), F = t.F, px = 1 / g.lineWidth, w = g.lineWidth, a0 = g.globalAlpha;
      for (let i = 0; i < F.length; i++) {
        const f = F[i]; if (f.a < 0.45 && px < 70) continue;
        g.globalAlpha = a0 * (0.35 + 0.65 * f.a); g.lineWidth = w * (f.a > 0.85 ? 1.25 : f.a > 0.5 ? 1 : 0.8);
        g.beginPath(); g.moveTo(f.p[0], f.p[1]); for (let k = 2; k < f.p.length; k += 2) g.lineTo(f.p[k], f.p[k + 1]); g.stroke();
      }
      const A = t.RA, L = t.RL;
      for (let pass = 0; pass < 2; pass++) {       // limbs: the strong outlines, then the fine joints and spines
        if (pass && px < 56) break;
        g.globalAlpha = a0 * (pass ? 0.55 : 0.9); g.lineWidth = w * (pass ? 0.8 : 1.05); g.beginPath();
        for (let i = 0; i < NLIMB; i++) { const strong = L[i * 2] + L[i * 2 + 1] > 1.0; if (strong === !pass && !(under(A[i * 6], A[i * 6 + 2]) && under(A[i * 6 + 3], A[i * 6 + 5]))) { g.moveTo(A[i * 6], A[i * 6 + 2]); g.lineTo(A[i * 6 + 3], A[i * 6 + 5]); } }
        g.stroke();
      }
      g.globalAlpha = a0; g.lineWidth = w;
    }
  };
  def.fossilAspect = Math.ceil(template().aspect * 100) / 100;
  return def;
})();
T.defineSpecies(EURY);

})();
