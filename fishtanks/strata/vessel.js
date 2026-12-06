/* Strata vessel: the riven slate plinth and the tank glass (#frame, static 2D); and in the water (#fac, additive):
   the seabed surface receding from the glass, the silt that falls through everything, the low haze where it gathers
   and the small puffs where it lands. One module, see API.md. Nothing here writes depth or is brighter than about 0.24
   over an area, so nothing blooms but the odd mote. */
(function () {
'use strict';
const TAU = Math.PI * 2;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
function rng32(seed) { return function () { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function canvas(w, h) { const cv = document.createElement('canvas'); cv.width = Math.max(2, Math.round(w)); cv.height = Math.max(2, Math.round(h)); return cv; }

/* ================= slate: the plinth face as a function of position ================= */
/* A seeded lattice, so the stone is the same stone at every size: it is laid out from the centre of the screen in units
   of the band's own height, and a resize only crops or scales it. */
const NT = new Float32Array(65536); { const R = rng32(41977); for (let i = 0; i < 65536; i++) NT[i] = R(); }
function vn(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const r0 = (yi & 255) << 8, r1 = ((yi + 1) & 255) << 8, c0 = xi & 255, c1 = (xi + 1) & 255, a = NT[r0 | c0], b = NT[r0 | c1], c = NT[r1 | c0], d = NT[r1 | c1];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const nt = i => NT[i & 65535];

/* pale mineral streaks (quartz, calcite): thin lines that cross the cleavage at a low angle. In band units from the
   centre; none behind the nameplate. Seeded once, far wider than any screen. */
const STREAKS = (() => {
  const R = rng32(7331), out = [];
  for (let side = -1; side <= 1; side += 2) {
    let u = 1.8 + R() * .5;
    for (let k = 0; k < 8; k++) {
      const fine = R() < .55, len = fine ? .6 + R() * 1.5 : 1.6 + R() * 2.4, slope = (R() < .5 ? -1 : 1) * (fine ? .07 + R() * .15 : .03 + R() * .08);
      out.push({ u: side * (u + len * .5), v: .3 + R() * .5, len, slope, w: fine ? .5 + R() * .5 : 2.2 + R() * 2.6, a: fine ? .26 + R() * .3 : .09 + R() * .09, k: R() * 50, fine });
      u += len * (.6 + R() * .5) + .8 + R() * 2.2;
    }
  }
  return out;
})();

const TILT = -.05, LEVELS = 3.5, LX = -.44, LY = -.898;   // the lie of the cleavage; sheets across the band; the raking light (toward it, canvas axes)
/* Riven slate, w x h device px, centre column cxp. The stone is a stack of thin sheets: a slow field t whose whole
   numbers are the sheets, so its level lines are the long cleft edges; many sheets carry one or two thin leaves just
   inside their edge. Each edge is drawn at a constant width however steep the field (distance = fraction / gradient): a lit
   riser where it faces the light, a fine bright arris, a short cast shadow where it faces away. Each sheet has its own
   tone and lies a little differently to the light; over all of it runs the fine lineation of the cleavage, and grain.
   Built as a job so a large face can be finished in idle slices (see frame). */
function slateJob(w, h, cxp, calmW, d, plCss) {
  const cv = canvas(w, h), c = cv.getContext('2d'), img = c.createImageData(w, h), D = img.data, n = w * h;
  const tf = new Float32Array(n), af = new Float32Array(n), bf = new Float32Array(n);
  const inv = 1 / h, ca = Math.cos(TILT), sa = Math.sin(TILT);
  /* per column: how calm the stone is (behind the nameplate), and which streaks can pass through it */
  const cmA = new Float32Array(w), sk = new Int8Array(w * 3).fill(-1);
  for (let i = 0; i < w; i++) {
    const cx = (i - cxp) / calmW, u = (i - cxp) * inv; cmA[i] = 1 - .78 * Math.exp(-cx * cx);
    for (let k = 0, m = 0; k < STREAKS.length && m < 3; k++) if (Math.abs(u - STREAKS[k].u) < STREAKS[k].len * .5) sk[i * 3 + m++] = k;
  }
  const R = rng32(1203), wa = .7 * d, wl = 1.1 * d, ws = 5 * d, fy1 = plCss / 2.6, fy2 = plCss / 1.3;
  /* one cleft edge seen from signed distance sd (device px; positive: standing on the upper sheet): light and shade */
  let hi = 0, lo = 0;
  const edge = (sd, S, f) => {
    if (sd >= 0) { hi += S * (.16 + .5 * (f > 0 ? f : 0)) * Math.exp(-sd * sd / (wa * wa)); return; }
    if (f > 0) hi += S * f * (.9 * Math.exp(-sd * sd / (wl * wl)) + .14 * Math.exp(sd / (4.5 * d)));
    else lo += S * Math.min(1, -f * 1.8) * Math.exp(sd / (ws * (.3 + S) * (.35 - f)));
  };
  const field = j => {
    const v = j * inv; let q = j * w;
    for (let i = 0; i < w; i++, q++) {
      const u = (i - cxp) * inv, ur = u * ca + v * sa, vr = v * ca - u * sa;
      const a = ur + (vn(ur * .45 + 31.7, vr * .8 + 4.2) - .5) * .7, b = vr + (vn(ur * .4 + 9.1, vr * .7 + 17.3) - .5) * .34;
      const s = vn(a * .3 + 3.3, b * 1.25 + 7.7) + .5 * vn(a * .72 + 13.1, b * 2.9 + 1.9) + .17 * vn(a * 1.9 + 5.5, b * 6.8 + 9.1);
      const m = Math.abs(vn(a * 4.2 + 2.2, b * 12 + 8.8) - .5) * 2 - .5, m2 = Math.abs(vn(a * 13 + 7.4, b * 30 + 3.6) - .5) * 2 - .5;   // flaked, chipped edges
      tf[q] = (s * 1.25 + b * .55 + m * .06 + m2 * .03) * LEVELS; af[q] = a; bf[q] = b;
    }
  };
  const shade = j => {
    const v = j * inv, jm = j > 0 ? -w : 0, jp = j < h - 1 ? w : 0; let q = j * w;
    for (let i = 0; i < w; i++, q++) {
      const t = tf[q], a = af[q], b = bf[q], u = (i - cxp) * inv, cm = cmA[i];
      const gx = (tf[q + (i < w - 1 ? 1 : 0)] - tf[q - (i > 0 ? 1 : 0)]) * (i > 0 && i < w - 1 ? .5 : 1), gy = (tf[q + jp] - tf[q + jm]) * (jm && jp ? .5 : 1), g = Math.sqrt(gx * gx + gy * gy) + 1e-6;
      const lev = Math.floor(t), r = t - lev, f = -(gx * LX + gy * LY) / g;
      const k0 = nt(lev * 97 + 1013), k1 = nt(lev * 97 + 1110), along = clamp(.2 + 1.2 * vn(a * .7 + lev * 5.17, lev * 1.31), 0, 1), along1 = clamp(.2 + 1.2 * vn(a * .7 + (lev + 1) * 5.17, (lev + 1) * 1.31), 0, 1);
      hi = 0; lo = 0;
      edge(r / g, (.2 + .8 * k0 * k0) * along * cm, f);                                  // the sheet we stand on
      edge((r - 1) / g, (.2 + .8 * k1 * k1) * along1 * cm, f);                           // the sheet above
      const lv = nt(lev * 211 + 77), up = r / g;                                          // thin leaves lying on this sheet, a few px in from its edge
      let sub = 0;
      if (lv > .3) { const o1 = (2.2 + 3.4 * nt(lev * 23 + 5)) * d, s1 = (.3 + .5 * nt(lev * 29 + 3)) * along * cm; edge(up - o1, s1, f); if (up > o1) sub = 1;
        if (lv > .62) { const o2 = o1 + (1.8 + 3.6 * nt(lev * 31 + 9)) * d; edge(up - o2, s1 * .8, f); if (up > o2) sub = 2; } }
      const tk = .45 + .55 * cm, tone = 1 + (nt(lev * 393 + 7) - .5) * .34 * tk + (sub ? (nt((lev * 3 + sub) * 131 + 7) - .5) * .2 * tk : 0), hue = (nt(lev * 57 + 91) - .5) * (.4 + .6 * cm);
      const lus = (vn(a * .5 + lev * 3.7, b * .7 + lev * .9) - .5) * .2 + (r - .5) * .08 * (f > 0 ? 1 : -1) * cm;   // each sheet lies a little differently to the light
      const fo = (vn(a * .6 + 1.1 + lev * 7.3, b * fy1) - .5) * .24 + (vn(a * 2.2 + 7.1, b * fy2 + lev * 3.1) - .5) * .15;   // lineation: fine lines along the cleavage
      let pale = 0;
      for (let m = 0; m < 3; m++) {
        const k = sk[i * 3 + m]; if (k < 0) break;
        const s = STREAKS[k], du = (u - s.u) / (s.len * .5);
        const dv = (v - (s.v + s.slope * (u - s.u) + (lev + sub * .4) * .02 + (vn(u * 2.1 + s.k, s.k) - .5) * .07)) * h / (s.w * d);   // displaced a little at each sheet
        if (dv > 3 || dv < -3) continue;
        const env = (1 - du * du) * (1 - du * du) * clamp(-.3 + 1.9 * vn(u * (s.fine ? 4.6 : 2.1) + s.k * 3, 1.7 + s.k), 0, 1);
        pale += s.a * env * Math.exp(-dv * dv * (s.fine ? 1.6 : .5));
      }
      pale *= cm * cm;
      const L = tone * (1 + lus + fo + (R() - .5) * .06) * (1 - .66 * (lo > 1 ? 1 : lo)), H = (hi > 1.2 ? 1.2 : hi) * .42, o = q * 4;
      D[o] = 31 * L * (1 - .1 * hue) + 118 * H + 104 * pale;
      D[o + 1] = 39 * L * (1 + .02 * hue) + 138 * H + 112 * pale;
      D[o + 2] = 54 * L * (1 + .09 * hue) + 172 * H + 118 * pale;
      D[o + 3] = 255;
    }
  };
  let j1 = 0, j2 = 0;
  return {
    cv,
    /* work for about ms milliseconds (no argument: to the end); true when the stone is finished */
    run(ms) {
      const t0 = performance.now();
      while (j1 < h) { field(j1++); if (ms !== undefined && (j1 & 3) === 0 && performance.now() - t0 > ms) return false; }
      while (j2 < h) { shade(j2++); if (ms !== undefined && (j2 & 3) === 0 && performance.now() - t0 > ms) return false; }
      c.putImageData(img, 0, 0); return true;
    }
  };
}

/* ================= shaders ================= */
const NOISE = [
  'float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*0.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}',
  'float vn(vec2 p){vec2 i=floor(p);vec2 f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),f.x),mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),f.x),f.y);}'
].join('\n');
/* the bed: a silt plain at y = 0. vP is world (x, z). Shading only: low drifts and ripple marks under a soft light from
   above and beyond, slow pools of brighter water, the sediment's own colour, warm at the glass and cold with distance,
   gone before bounds.zFar. uS: screen rows from the glass (0) to the far limit (1) are linear in d / (D + d). */
const BED_VS = 'varying vec2 vP;void main(){vec4 w=modelMatrix*vec4(position,1.0);vP=w.xz;gl_Position=projectionMatrix*viewMatrix*w;}';
const BED_FS = [
  'uniform vec3 uC;uniform vec3 uCf;uniform vec2 uS;uniform float uT;uniform float uL;varying vec2 vP;',
  NOISE,
  'float drift(vec2 p){return vn(p*vec2(0.19,0.42)+vec2(3.1,7.7))*0.62+vn(p*vec2(0.47,0.98)+vec2(11.3,2.9))*0.38;}',
  'void main(){',
  ' vec2 p=vP;float d=max(-p.y,0.0);float s=clamp(d/(uS.x+d)*uS.y,0.0,1.0);',
  ' float h0=drift(p);vec2 g=vec2(drift(p+vec2(0.16,0.0))-h0,drift(p+vec2(0.0,0.16))-h0)*(0.62/0.16);',   // low drifts
  /* ripple marks: long crests lying obliquely to the glass, wandering and forking, present in patches, fading where they would alias */
  ' vec2 w=vec2(vn(p*0.31+vec2(5.2,1.3)),vn(p*0.27+vec2(8.7,4.4)))-0.5;',
  ' vec2 dir=vec2(0.5,0.866);float ph=dot(p+w*2.6,dir)*10.4+(vn(p*vec2(0.8,0.55)+2.2)-0.5)*3.0;',
  ' float amp=(0.12+0.88*smoothstep(0.3,0.68,vn(p*vec2(0.13,0.2)+vec2(9.4,6.1))))*(1.0-smoothstep(0.7,1.9,fwidth(ph)));',
  ' float sn=sin(ph);g+=dir*(0.21*cos(ph)*(0.5+0.5*sn)*amp);',
  ' vec3 N=normalize(vec3(-g.x,1.0,-g.y));float lam=max(dot(N,vec3(-0.3,0.58,-0.757)),0.0)/0.58;',
  ' float pool=vn(p*vec2(0.12,0.22)+vec2(uT*0.011+1.7,uT*0.004+5.5));',
  ' float l=lam*(0.62+0.7*pool)*(0.9+0.2*h0+0.06*sn*amp);',
  ' float fade=1.0-smoothstep(0.2,1.0,s);fade=mix(fade,sqrt(fade),0.45)*(0.86+0.14*exp(-d*1.2));',
  ' vec3 col=mix(uC,uCf,smoothstep(0.0,0.85,s))*l*fade*uL;',
  ' float lm=dot(col,vec3(0.2126,0.7152,0.0722));float ov=max(lm-0.17,0.0);col*=(lm-ov+ov/(1.0+ov*13.0))/max(lm,1e-4);',   // a shoulder: never above about 0.24
  ' col+=(hash(gl_FragCoord.xy)-0.5)/255.0*step(0.002,lm);',
  ' gl_FragColor=vec4(col,1.0);}'
].join('\n');
/* the low haze: an upright sheet at one depth, a band of hanging silt that thins upward and dissolves on the bed */
const HAZE_VS = 'varying vec2 vP;void main(){vec4 w=modelMatrix*vec4(position,1.0);vP=w.xy;gl_Position=projectionMatrix*viewMatrix*w;}';
const HAZE_FS = [
  'uniform vec3 uC;uniform float uI;uniform float uT;uniform float uO;uniform float uH;uniform float uW;varying vec2 vP;',
  NOISE,
  'void main(){float y=vP.y;',
  ' float n=vn(vec2(vP.x*0.2+uT*0.016+uO,y*1.2-uT*0.004+uO*1.7))*0.62+vn(vec2(vP.x*0.57-uT*0.011+uO*2.3,y*2.3+uO))*0.38;',
  ' float e=y/uH;float a=e*exp(1.0-e)*smoothstep(4.6,2.6,e)*mix(1.0,0.06+1.9*n*n*n,uW);',
  ' gl_FragColor=vec4(uC*(uI*a)+(hash(gl_FragCoord.xy+uO)-0.5)/255.0*step(0.003,a),1.0);}'
].join('\n');
/* silt: aA = world size, brightness, twinkle rate, twinkle phase; aB = rank (for density), warmth, softness (near the glass).
   uRay: the backdrop's light shafts in screen space (x at the top, lean, width, strength): dust shows the beam it crosses. */
const SILT_VS = [
  'attribute vec4 aA;attribute vec3 aB;uniform float uScale;uniform float uTw;uniform float uDen;uniform float uI;uniform vec3 uC;uniform vec3 uW;',
  'uniform vec4 uRay[6];uniform vec2 uSb;uniform float uSt;uniform float uHu;varying vec3 vC;varying float vS;',
  'void main(){vec4 mv=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*mv;',
  ' float px=aA.x*uScale/max(1.0,-mv.z);float k=min(1.0,px*px/2.6);px=max(px,1.6)*(1.0+0.4*uHu);gl_PointSize=px*(1.0+uSt);',
  ' vec2 sc=vec2(gl_Position.x/gl_Position.w*0.5+0.5,0.5-gl_Position.y/gl_Position.w*0.5);float sh=0.0;',
  ' for(int i=0;i<6;i++){vec4 r=uRay[i];float dx=(sc.x-r.x+r.y*(sc.y+uSb.y))/r.z;sh+=r.w*exp(-dx*dx);}',
  ' float fall=clamp(1.0-sc.y/uSb.x,0.0,1.0);sh*=fall*sqrt(fall);',
  ' float tw=0.64+0.36*sin(uTw*aA.z+aA.w);',
  ' float vis=1.0-smoothstep(uDen-0.1,uDen,aB.x);',
  ' float bed=smoothstep(0.0,0.42,position.y);',
  ' vC=mix(uC,uW,aB.y)*(aA.y*uI*k*tw*vis*bed*(0.5+1.4*sh)*exp(position.z*0.04)/(1.0+0.5*uSt));vS=max(aB.z,0.7*uHu);}'
].join('\n');
const SILT_FS = 'uniform float uSt;varying vec3 vC;varying float vS;void main(){vec2 q=(gl_PointCoord-0.5)*2.0;q.x*=1.0+uSt;float d=length(q);float a=max(1.0-d,0.0);a=a*a*(3.0-2.0*a);gl_FragColor=vec4(vC*mix(a*(0.4+0.6*a),smoothstep(0.0,0.6,a)*0.5,vS),1.0);}';
/* settling: a puff is a low, wide breath of silt on the bed. aP = size, strength */
const PUFF_VS = 'attribute vec2 aP;uniform float uScale;uniform vec3 uC;varying vec3 vC;void main(){vec4 mv=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*mv;gl_PointSize=max(aP.x*uScale/max(1.0,-mv.z),2.0);vC=uC*aP.y;}';
const PUFF_FS = 'varying vec3 vC;void main(){vec2 q=(gl_PointCoord-vec2(0.5,0.62))*vec2(2.0,4.6);float a=max(1.0-length(q),0.0);gl_FragColor=vec4(vC*a*a*(3.0-2.0*a),1.0);}';

/* the backdrop's shafts (core.js RAYS: x, width, strength as fractions). Core keeps their slow sway private, so these
   stand at the mean places and are drawn a little wide (see NOTES-vessel) */
const RAYS = [[.07, .16, .7], [.23, .08, 1], [.38, .2, .7], [.56, .07, 1], [.69, .17, .8], [.9, .2, .75]];
const HAZE_I = [.05, .06, .075];
const lum = c => .2126 * c.r + .7152 * c.g + .0722 * c.b;

Tank.register({
  name: 'vessel',

  init(T) {
    this.bake = 0; this.nShow = 0; this.nPuff = 0;
    const THREE = T.THREE; if (!THREE || !T.scene) { this.flat = true; return; }   // no WebGL: the plinth and the glass still draw
    const ADD = THREE.AdditiveBlending, self = this;
    this.g = new THREE.Group(); T.scene.add(this.g);
    /* the sediment of each age: the bed is tinted by its rock, the falling silt by its silt */
    this.ages = T.ages.map(a => ({ base: new THREE.Color(a.rock.base), light: new THREE.Color(a.rock.bands[0]), silt: new THREE.Color(a.rock.silt) }));
    this.cBed = new THREE.Color(); this.cSilt = new THREE.Color(); this.tBed = new THREE.Color(); this.tSilt = new THREE.Color(); this.cTmp = new THREE.Color(); this.cTmp2 = new THREE.Color();
    this.cAsh = new THREE.Color(.5, .49, .5); this.cAmber = new THREE.Color(T.palette.amber); this.cCold = new THREE.Color(.5, .66, .95);
    this.aim(T, true);
    T.on('age', e => { if (e && e.jump) self.aim(T, true); });
    this.ct = Math.random() * 60; this.tw = Math.random() * 60; this.c1 = Math.random() * TAU; this.c2 = Math.random() * TAU; this.dull = T.gloom || 0;

    /* ---- the bed ---- */
    const bg = this.bedG = new THREE.BufferGeometry(); this.bedP = new Float32Array(12);
    bg.setAttribute('position', new THREE.BufferAttribute(this.bedP, 3)); bg.setIndex([0, 1, 2, 2, 1, 3]);
    this.bedM = new THREE.ShaderMaterial({
      uniforms: { uC: { value: new THREE.Color() }, uCf: { value: new THREE.Color() }, uS: { value: new THREE.Vector2(20, 3) }, uT: { value: 0 }, uL: { value: 1 } },
      vertexShader: BED_VS, fragmentShader: BED_FS, transparent: true, depthWrite: false, depthTest: false, blending: ADD, extensions: { derivatives: true }
    });
    this.bed = new THREE.Mesh(bg, this.bedM); this.bed.frustumCulled = false; this.bed.renderOrder = -3; this.g.add(this.bed);

    /* ---- the haze over it: upright sheets at a few depths ---- */
    this.hazes = [];
    const hg = this.hazeG = new THREE.PlaneGeometry(2, 1); hg.translate(0, .5, 0);
    for (let i = 0; i < 3; i++) {
      const m = new THREE.ShaderMaterial({
        uniforms: { uC: { value: new THREE.Color() }, uI: { value: .05 }, uT: { value: 0 }, uO: { value: 3.7 + i * 11.3 }, uH: { value: .6 }, uW: { value: [1, .85, .5][i] } },
        vertexShader: HAZE_VS, fragmentShader: HAZE_FS, transparent: true, depthWrite: false, depthTest: false, blending: ADD
      });
      const h = new THREE.Mesh(hg, m); h.frustumCulled = false; h.renderOrder = -2; this.g.add(h); this.hazes.push(h);
    }

    /* ---- falling silt: one cloud, laid out in the view's own frustum so every mote is on screen ---- */
    const N = this.NMAX = 900, R = rng32(5150); this.N = N;   // 900 on a wide screen, the first 500 of them on a narrow one (resize)
    this.un = new Float32Array(N); this.yn = new Float32Array(N); this.zf = new Float32Array(N); this.zz = new Float32Array(N);
    this.bx = new Float32Array(N); this.by = new Float32Array(N); this.vy = new Float32Array(N); this.wp = new Float32Array(N); this.wf = new Float32Array(N); this.rank = new Float32Array(N);
    this.sp = new Float32Array(N * 3); this.sa = new Float32Array(N * 4); this.sb = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const big = R(), sz = .017 + .034 * big * big, zf = Math.pow(R(), 1.15), near = 1 - sstep(.03, .17, zf);   // the nearest few are out of focus: larger, softer, fainter
      this.un[i] = R() * 2 - 1; this.yn[i] = R(); this.zf[i] = zf; this.rank[i] = R();
      this.vy[i] = (.085 + .13 * big * big) * (.75 + .5 * R()); this.wp[i] = R() * TAU; this.wf[i] = .25 + R() * .5;
      const br = R();
      this.sa[i * 4] = sz * (1 + 2.6 * near); this.sa[i * 4 + 1] = (.36 + .64 * br * br * br) * (.75 + .5 * big) / (1 + 2.6 * near); this.sa[i * 4 + 2] = .35 + R() * .8; this.sa[i * 4 + 3] = R() * TAU;
      this.sb[i * 3] = this.rank[i]; this.sb[i * 3 + 1] = R() * R(); this.sb[i * 3 + 2] = near;
    }
    const sg = this.siltG = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(this.sp, 3)); sg.setAttribute('aA', new THREE.BufferAttribute(this.sa, 4)); sg.setAttribute('aB', new THREE.BufferAttribute(this.sb, 3));
    this.rays = new Float32Array(24);
    this.siltM = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 1000 }, uTw: { value: 0 }, uDen: { value: .7 }, uI: { value: .6 }, uC: { value: new THREE.Color() }, uW: { value: new THREE.Color() }, uRay: { value: this.rays }, uSb: { value: new THREE.Vector2(.5, .03) }, uSt: { value: 1 }, uHu: { value: 0 } },
      vertexShader: SILT_VS, fragmentShader: SILT_FS, transparent: true, depthWrite: false, depthTest: false, blending: ADD
    });
    this.silt = new THREE.Points(sg, this.siltM); this.silt.frustumCulled = false; this.silt.renderOrder = 2; this.g.add(this.silt);

    /* ---- settling: a small pool of puffs ---- */
    const P = this.P = 26;
    this.pp = new Float32Array(P * 3); this.pa = new Float32Array(P * 2); this.pAge = new Float32Array(P).fill(9); this.pLife = new Float32Array(P).fill(1); this.pSize = new Float32Array(P); this.pK = new Float32Array(P);
    const pg = this.puffG = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(this.pp, 3)); pg.setAttribute('aP', new THREE.BufferAttribute(this.pa, 2));
    this.puffM = new THREE.ShaderMaterial({ uniforms: { uScale: { value: 1000 }, uC: { value: new THREE.Color() } }, vertexShader: PUFF_VS, fragmentShader: PUFF_FS, transparent: true, depthWrite: false, depthTest: false, blending: ADD });
    this.puffs = new THREE.Points(pg, this.puffM); this.puffs.frustumCulled = false; this.puffs.renderOrder = -1; this.g.add(this.puffs);
    this.pNext = 0; this.hazeK = 1;
    T.debug.vessel = this;                                      // studies: Tank.debug.vessel.hazeK = 4, and so on
  },

  /* where the colours are heading: the bed takes its hue from the age's rock and a little of its silt, held to a
     luminance the bloom ignores (black shale about 0.10, pale chalk about 0.21); the motes take the age's silt */
  aim(T, snap) {
    const A = this.ages[T.age.i] || this.ages[0], c = this.tBed.copy(A.base).lerp(A.silt, .3), lt = clamp(.03 + .56 * lum(A.base), .095, .215);
    const m = (c.r + c.g + c.b) / 3; c.r = m + (c.r - m) * 1.5; c.g = m + (c.g - m) * 1.5; c.b = m + (c.b - m) * 1.5;   // a dim colour on black reads grey: more chroma
    c.multiplyScalar(lt / (lum(c) || 1)); this.tSilt.copy(A.silt); this.at = T.age.i;
    if (snap) { this.cBed.copy(c); this.cSilt.copy(A.silt); }
  },

  resize(T) {
    if (this.flat) return;
    const B = T.bounds, V = T.view, far = -B.zFar, pr = T.renderer.getPixelRatio();
    /* the bed: from a little in front of the glass (hidden by the section) back past zFar, wider than the view all the way */
    const xw = (B.xMax(B.zFar) / .97 + 1) * 1.08, zb = B.zFar * 1.04, p = this.bedP;
    p[0] = -xw; p[1] = 0; p[2] = .6; p[3] = xw; p[4] = 0; p[5] = .6; p[6] = -xw; p[7] = 0; p[8] = zb; p[9] = xw; p[10] = 0; p[11] = zb;
    this.bedG.attributes.position.needsUpdate = true;
    this.bedM.uniforms.uS.value.set(V.dist, (V.dist + far) / far);
    /* haze sheets: one close behind the glass, one in the middle water, one far */
    const hz = [-1.1, Math.min(-2.6, B.zBack * .5), Math.min(-4.6, B.zBack * 1.05)], hh = [.2, .3, .42];
    for (let i = 0; i < 3; i++) { const h = this.hazes[i], z = hz[i]; h.position.set(0, 0, z); h.scale.set(B.xMax(z) / .97 + 1.2, hh[i] * 4.8, 1); h.material.uniforms.uH.value = hh[i]; }
    /* silt: depth from just behind the glass to beyond the living water; each mote's own slice of the frustum */
    const z0 = -.12, z1 = Math.max(B.zFar * .8, B.zBack * 1.3);
    this.N = T.narrow ? 500 : this.NMAX; this.siltG.setDrawRange(0, this.N);
    for (let i = 0; i < this.N; i++) { const z = z0 + (z1 - z0) * this.zf[i]; this.zz[i] = z; this.bx[i] = B.xMax(z) / .97 + .3; this.by[i] = B.topAt(z) + .75; }
    this.place();
    const scale = T.pxPerUnit(0) * V.dist * pr;
    this.siltM.uniforms.uScale.value = scale; this.puffM.uniforms.uScale.value = scale;
    /* the shafts, as fractions of the screen: x at the top, lean per screen height, width, strength */
    for (let i = 0; i < 6; i++) {
      const r = RAYS[i], a = .15 - (r[0] - .5) * .14, w = Math.max(90, T.W * r[1]) / T.W;
      this.rays[i * 4] = r[0]; this.rays[i * 4 + 1] = Math.tan(a) * T.H / T.W; this.rays[i * 4 + 2] = w * .27 + .028; this.rays[i * 4 + 3] = r[2];
    }
    this.siltM.uniforms.uSb.value.set(T.seabedPx / T.H, 24 / T.H);
  },

  place() {
    const sp = this.sp;
    for (let i = 0, q = 0; i < this.N; i++, q += 3) { sp[q] = this.un[i] * this.bx[i]; sp[q + 1] = this.yn[i] * this.by[i]; sp[q + 2] = this.zz[i]; }
    this.siltG.attributes.position.needsUpdate = true;
  },

  /* a mote has reached the bed at (x, z): now and then the silt it joins lifts in a small breath */
  land(x, z, big) {
    const i = this.pNext; if (this.pAge[i] < this.pLife[i]) return;
    this.pNext = (i + 1) % this.P;
    this.pAge[i] = 0; this.pLife[i] = 2.6 + Math.random() * 2.2; this.pSize[i] = (.1 + .16 * Math.random()) * (.8 + .5 * big); this.pK[i] = .07 + .08 * Math.random();
    this.pp[i * 3] = x; this.pp[i * 3 + 1] = .02; this.pp[i * 3 + 2] = z;
  },

  update(dt, T) {
    if (this.flat) return;
    const m = T.ddt, gl = T.gloom, red = T.reduce, draw = T.drawing;
    /* colours ease toward the age's sediment over many seconds of deep time */
    if (T.age.i !== this.at) this.aim(T, false);
    const ke = 1 - Math.exp(-m / 7); this.cBed.lerp(this.tBed, ke); this.cSilt.lerp(this.tSilt, ke);
    this.dull += (gl - this.dull) * (1 - Math.exp(-dt / 1.5));
    if (!red) { this.ct += dt * (.25 + .75 * T.flow); this.tw += dt * (.3 + .7 * T.flow); this.c1 += m * .13; this.c2 += m * .083; }

    /* ---- silt: fall on deep time (so it almost hangs while the stone remembers), a slow shared current, wrap at the edges ---- */
    const N = this.N, un = this.un, yn = this.yn, bx = this.bx, by = this.by, vy = this.vy, zz = this.zz, wp = this.wp, wf = this.wf, sp = this.sp;
    const den = .76 + .24 * gl, fk = m * (1 + .35 * gl), c1 = this.c1, c2 = this.c2, puff = (T.narrow ? .08 : .12) * (1 + gl);
    for (let i = 0; i < N; i++) {
      let y = yn[i], u = un[i]; const h = by[i];
      if (red) y -= vy[i] * fk / h;
      else {
        const w = wp[i] += m * wf[i], Y = y * h;
        y -= vy[i] * fk * (1 + .22 * Math.sin(w)) / h;                                            // a grain flutters as it falls
        u += (.034 * Math.sin(c1 + Y * .8 + zz[i] * .4) + .02 * Math.sin(c2 - Y * 1.7 + u * 2.6) + .013 * Math.cos(w * .7)) * m / bx[i];
        if (u > 1) u -= 2; else if (u < -1) u += 2;
        un[i] = u;
      }
      if (y < 0) { y += 1; if (zz[i] > -6.5 && this.rank[i] < den && Math.random() < puff) this.land(u * bx[i], zz[i], this.sa[i * 4 + 1]); }
      yn[i] = y;
      if (draw) { const q = i * 3; sp[q] = u * bx[i]; sp[q + 1] = y * h; }
    }
    /* ---- puffs ---- */
    const P = this.P, pa = this.pa, pAge = this.pAge, pLife = this.pLife, pk = dt * (.3 + .7 * T.flow); let np = 0;
    for (let i = 0; i < P; i++) {
      if (pAge[i] >= pLife[i]) { if (draw) pa[i * 2 + 1] = 0; continue; }
      const a = pAge[i] += pk, k = a / pLife[i]; np++;
      if (!draw) continue;
      const e = 1 - (1 - k) * (1 - k);
      pa[i * 2] = this.pSize[i] * (.35 + 1.5 * e); pa[i * 2 + 1] = k >= 1 ? 0 : this.pK[i] * sstep(0, .14, k) * (1 - k) * (1 - k);
      this.pp[i * 3 + 1] = .02 + .07 * e;
    }
    this.nPuff = np;
    if (!draw) return;
    this.siltG.attributes.position.needsUpdate = true; this.puffG.attributes.position.needsUpdate = true; this.puffG.attributes.aP.needsUpdate = true;
    this.nShow = Math.round(N * den);

    /* ---- colours and light ---- */
    const du = this.dull, rm = T.remembering, bedU = this.bedM.uniforms, c = this.cTmp, c2c = this.cTmp2;
    c.copy(this.cBed); let g = lum(c); c.r += (g - c.r) * .35 * du; c.g += (g - c.g) * .35 * du; c.b += (g - c.b) * .35 * du;   // an ending: the bed dulls a little
    bedU.uC.value.setRGB(c.r * 1.07, c.g, c.b * .9);                                                  // warmer at the glass
    c2c.copy(this.cCold).multiplyScalar(g * .92); bedU.uCf.value.copy(c).lerp(c2c, .42);              // colder with distance
    bedU.uL.value = 1 - .26 * du; bedU.uT.value = this.ct;
    /* the silt: the age's own, greyer and dimmer through an ending, a breath of amber while the stone remembers */
    c.copy(this.cSilt); g = lum(c); c2c.copy(this.cAsh).multiplyScalar(g * 1.5); c.lerp(c2c, .55 * du).lerp(this.cAmber, .36 * rm);
    const su = this.siltM.uniforms; su.uC.value.setRGB(c.r * 1.08, c.g * .93, c.b * .72); su.uW.value.setRGB(c.r * 1.16, c.g * .84, c.b * .52);   // the grain's own colour in warm light
    su.uHu.value = rm; su.uSt.value = red ? 0 : 1.1 * sstep(.15, 1, T.flow) * (1 + .3 * gl);                           // a short streak of its fall, gone when time is hushed
    su.uI.value = 1.9 * (1 - .24 * du) * (1 + .12 * rm); su.uDen.value = den; su.uTw.value = this.tw;
    this.puffM.uniforms.uC.value.copy(su.uC.value);
    for (let i = 0; i < 3; i++) { const hu = this.hazes[i].material.uniforms; hu.uC.value.copy(c); hu.uI.value = HAZE_I[i] * (1 + .4 * du) * this.hazeK; hu.uT.value = this.ct; }
  },

  /* ================= the plinth and the glass (#frame, static, css px) ================= */
  frame(x, W, H, T) {
    const pl = T.plinth, top = H - pl, k = pl / 77, cx = W * .5, sb = T.seabedPx;
    /* the contact shadow: the dark gathered at the foot of the tank, where the oldest rock passes out of sight */
    const shh = Math.round(58 * k), sh = x.createLinearGradient(0, top - shh, 0, top);
    sh.addColorStop(0, 'rgba(2,3,6,0)'); sh.addColorStop(.55, 'rgba(2,3,6,.16)'); sh.addColorStop(.86, 'rgba(2,3,6,.4)'); sh.addColorStop(1, 'rgba(2,3,6,.62)');
    x.fillStyle = sh; x.fillRect(0, top - shh, W, shh);

    /* ---- riven slate ---- */
    x.save(); x.beginPath(); x.rect(0, top, W, pl); x.clip();
    const d = clamp(x.canvas.width / W, 1, 2), key = Math.round(W * d) + 'x' + Math.round(pl * d), calm = Math.min(104 * k + 28, W * .25);
    if (this.key !== key) {
      /* a first stone at once (at most about 150 000 px), then the full-resolution one in idle slices, then repaint */
      const t0 = performance.now(), dq = Math.min(d, Math.max(1, Math.sqrt((this.quickPx || 1.5e5) / (W * pl)))), self = this, id = this.jobId = (this.jobId || 0) + 1;
      try { const job = slateJob(Math.round(W * dq), Math.round(pl * dq), W * dq * .5, calm * dq, dq, pl); job.run(); this.stone = job.cv; this.key = key; this.fine = dq >= d; }
      catch (err) { this.stone = null; this.key = key; this.fine = true; }
      this.bake = Math.round(performance.now() - t0);
      if (!this.fine) {
        const idle = window.requestIdleCallback; let job = null;
        const tick = dl => {
          if (self.jobId !== id) return;                       // the screen changed size meanwhile
          try { if (!job) job = slateJob(Math.round(W * d), Math.round(pl * d), W * d * .5, calm * d, d, pl); if (!job.run(dl && dl.timeRemaining ? clamp(dl.timeRemaining() - 1, 5, 12) : 6)) { if (idle) idle(tick, { timeout: 300 }); else setTimeout(tick, 40); return; } }
          catch (err) { return; }
          self.stone = job.cv; self.fine = true; T.redraw();
        };
        setTimeout(tick, 700);
      }
    }
    if (this.stone) { x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(this.stone, 0, top, W, pl); }
    else { x.fillStyle = '#141922'; x.fillRect(0, top, W, pl); }
    /* a night-lit room: the tank's own glow rakes down the face from above, the room falls dark below and to the sides */
    const fall = x.createLinearGradient(0, top, 0, H); fall.addColorStop(0, 'rgba(3,5,9,0)'); fall.addColorStop(.45, 'rgba(3,5,9,.12)'); fall.addColorStop(1, 'rgba(3,5,9,.42)');
    x.fillStyle = fall; x.fillRect(0, top, W, pl);
    const side = x.createLinearGradient(0, 0, W, 0); side.addColorStop(0, 'rgba(2,4,8,.5)'); side.addColorStop(.18, 'rgba(2,4,8,.12)'); side.addColorStop(.5, 'rgba(2,4,8,0)'); side.addColorStop(.82, 'rgba(2,4,8,.12)'); side.addColorStop(1, 'rgba(2,4,8,.5)');
    x.fillStyle = side; x.fillRect(0, top, W, pl);
    /* satin: a broad soft sheen, strongest high on the face (painted through a mask so it has no lower edge) */
    { const sw = Math.max(2, Math.round(W / 4)), shn = canvas(sw, 32), q = shn.getContext('2d');
      const sn = q.createLinearGradient(0, 0, sw, 0); sn.addColorStop(0, 'rgba(126,152,196,0)'); sn.addColorStop(.27, 'rgba(126,152,196,.1)'); sn.addColorStop(.47, 'rgba(126,152,196,.025)'); sn.addColorStop(.71, 'rgba(126,152,196,.075)'); sn.addColorStop(1, 'rgba(126,152,196,0)');
      q.fillStyle = sn; q.fillRect(0, 0, sw, 32); q.globalCompositeOperation = 'destination-in';
      const sv = q.createLinearGradient(0, 0, 0, 32); sv.addColorStop(0, 'rgba(0,0,0,1)'); sv.addColorStop(.5, 'rgba(0,0,0,.5)'); sv.addColorStop(1, 'rgba(0,0,0,.12)'); q.fillStyle = sv; q.fillRect(0, 0, sw, 32);
      x.globalCompositeOperation = 'screen'; x.drawImage(shn, 0, top, W, pl); x.globalCompositeOperation = 'source-over'; }
    /* the honed top arris: a narrow smooth bevel that takes the light, then the shade it throws on the cleft face */
    const bv = Math.max(3, Math.round(4 * k));
    const bev = x.createLinearGradient(0, top, 0, top + bv); bev.addColorStop(0, '#4d596c'); bev.addColorStop(.3, '#374253'); bev.addColorStop(1, '#262e3b');
    x.fillStyle = bev; x.fillRect(0, top, W, bv);
    const bl = x.createLinearGradient(0, 0, W, 0); bl.addColorStop(0, 'rgba(2,4,8,.62)'); bl.addColorStop(.26, 'rgba(2,4,8,0)'); bl.addColorStop(.5, 'rgba(2,4,8,.24)'); bl.addColorStop(.7, 'rgba(2,4,8,.04)'); bl.addColorStop(1, 'rgba(2,4,8,.62)');
    x.fillStyle = bl; x.fillRect(0, top, W, bv);
    x.fillStyle = 'rgba(196,212,236,.42)'; x.fillRect(0, top, W, 1);
    const un = x.createLinearGradient(0, top + bv, 0, top + bv + 9 * k); un.addColorStop(0, 'rgba(1,2,4,.6)'); un.addColorStop(.22, 'rgba(1,2,4,.26)'); un.addColorStop(1, 'rgba(1,2,4,0)');
    x.fillStyle = un; x.fillRect(0, top + bv, W, 9 * k);
    /* one thin line of brass let into the stone under the arris */
    const by = top + bv + Math.round(5 * k), bt = Math.max(1.5, Math.round(2 * k * d) / d);
    x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(0, by - 1 / d, W, bt + 2 / d);                         // the groove it sits in
    const br = x.createLinearGradient(0, by, 0, by + bt); br.addColorStop(0, '#8a6c3c'); br.addColorStop(.38, '#c9a466'); br.addColorStop(1, '#5e4826');
    x.fillStyle = br; x.fillRect(0, by, W, bt);
    const bs = x.createLinearGradient(0, 0, W, 0); bs.addColorStop(0, 'rgba(4,4,6,.78)'); bs.addColorStop(.2, 'rgba(4,4,6,.3)'); bs.addColorStop(.3, 'rgba(4,4,6,0)'); bs.addColorStop(.5, 'rgba(4,4,6,.36)'); bs.addColorStop(.68, 'rgba(4,4,6,.08)'); bs.addColorStop(.82, 'rgba(4,4,6,.34)'); bs.addColorStop(1, 'rgba(4,4,6,.78)');
    x.fillStyle = bs; x.fillRect(0, by, W, bt);
    x.globalCompositeOperation = 'lighter';
    const bg = x.createLinearGradient(0, 0, W, 0); bg.addColorStop(.18, 'rgba(255,226,170,0)'); bg.addColorStop(.29, 'rgba(255,226,170,.3)'); bg.addColorStop(.4, 'rgba(255,226,170,0)'); bg.addColorStop(.6, 'rgba(255,226,170,0)'); bg.addColorStop(.69, 'rgba(255,226,170,.2)'); bg.addColorStop(.78, 'rgba(255,226,170,0)');
    x.fillStyle = bg; x.fillRect(0, by, W, Math.max(1 / d, bt * .5));
    const warm = x.createLinearGradient(0, by + bt, 0, by + bt + 10 * k); warm.addColorStop(0, 'rgba(190,140,70,.07)'); warm.addColorStop(1, 'rgba(190,140,70,0)');   // its warmth on the stone below
    x.fillStyle = warm; x.fillRect(0, by + bt, W, 10 * k);
    x.globalCompositeOperation = 'source-over';
    x.restore();

    /* ---- the glass ---- */
    /* where it stands on the stone: a thin dark seam, the pale line of its ground edge, a breath of green in its thickness */
    x.fillStyle = 'rgba(0,1,3,.62)'; x.fillRect(0, top - 1, W, 1);
    x.fillStyle = 'rgba(176,214,214,.17)'; x.fillRect(0, top - 2.5, W, 1);
    const lip = x.createLinearGradient(0, top - 15, 0, top - 2); lip.addColorStop(0, 'rgba(110,176,170,0)'); lip.addColorStop(1, 'rgba(110,176,170,.085)');
    x.fillStyle = lip; x.fillRect(0, top - 15, W, 13);
    /* its edges: thin highlights down both sides, green where the pane is seen through its own thickness */
    for (let s = 0; s < 2; s++) {
      const ex = s ? W : 0, dir = s ? -1 : 1, g = x.createLinearGradient(ex, 0, ex + dir * 26, 0);
      g.addColorStop(0, 'rgba(92,186,156,.12)'); g.addColorStop(.25, 'rgba(196,220,236,.045)'); g.addColorStop(1, 'rgba(196,220,236,0)');
      x.fillStyle = g; x.fillRect(s ? W - 26 : 0, 0, 26, top);
      const e = x.createLinearGradient(0, 0, 0, top); e.addColorStop(0, 'rgba(214,228,244,.17)'); e.addColorStop(.5, 'rgba(214,228,244,.13)'); e.addColorStop(1, 'rgba(214,228,244,.07)');
      x.fillStyle = e; x.fillRect(s ? W - 6 : 5, 0, 1, top - 2);
    }
    /* the meniscus of the section: where the bed meets the front pane, the faintest line of light, gone toward the sides */
    const mn = x.createLinearGradient(0, 0, W, 0); mn.addColorStop(0, 'rgba(232,222,200,0)'); mn.addColorStop(.2, 'rgba(232,222,200,.07)'); mn.addColorStop(.5, 'rgba(232,222,200,.09)'); mn.addColorStop(.8, 'rgba(232,222,200,.07)'); mn.addColorStop(1, 'rgba(232,222,200,0)');
    x.fillStyle = mn; x.fillRect(0, sb - 1, W, 1);
    x.globalAlpha = .3; x.fillRect(0, sb - 2, W, 1); x.globalAlpha = 1;
    /* one long, quiet diagonal reflection on the front pane, with a thin companion */
    x.save(); x.beginPath(); x.rect(0, 0, W, top - 2); x.clip();
    x.translate(W * .7, 0); x.rotate(.32); const rw = Math.max(70, W * .08), rf = x.createLinearGradient(-rw, 0, rw, 0);
    rf.addColorStop(0, 'rgba(226,236,250,0)'); rf.addColorStop(.42, 'rgba(226,236,250,.028)'); rf.addColorStop(.5, 'rgba(226,236,250,.016)'); rf.addColorStop(.62, 'rgba(226,236,250,.024)'); rf.addColorStop(1, 'rgba(226,236,250,0)');
    x.fillStyle = rf; x.fillRect(-rw, -H, rw * 2, H * 3);
    const r2 = x.createLinearGradient(rw * 1.5, 0, rw * 1.85, 0); r2.addColorStop(0, 'rgba(226,236,250,0)'); r2.addColorStop(.5, 'rgba(226,236,250,.016)'); r2.addColorStop(1, 'rgba(226,236,250,0)');
    x.fillStyle = r2; x.fillRect(rw * 1.5, -H, rw * .35, H * 3); x.restore();
  },

  stats() { return this.flat ? 'flat' : 'silt ' + this.nShow + '/' + this.N + ' puffs ' + this.nPuff + ' slate ' + this.bake + ' ms'; }
});
})();
