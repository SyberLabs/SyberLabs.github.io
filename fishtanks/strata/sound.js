/* ================= sound: the deep, falling silt, stone, remembering =================
   The room: a quiet private office at night; behind glass, an ancient sea laying down stone.
   Mode: B Dorian, tuned as one chain of pure fifths D A E B F# C# G# (every fifth and fourth beatless, the
   thirds left dark and narrow, as old modal tunings had them). Centre B1 (62 Hz), a tritone from both Elan's D
   and Turritopsis's A-flat. The bed always holds B and F#; each of the seven ages adds its own two or three
   tones of the mode and its own brightness (see AGES_V), so the era is half-heard to turn.
   Synthesis is `make(ctx, destination, options)`: it runs on any BaseAudioContext, which is how
   scratch/sound/offline.html measures it. The Tank module at the bottom only feeds it real time, the
   engine's state (flow, gloom, remembering, age) and the events. */
(function () {
'use strict';
const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const num = (x, d) => (typeof x === 'number' && x === x && isFinite(x) ? x : d);
const cosUp = u => .5 - .5 * Math.cos(Math.PI * u);
const B2 = 123.471, B3 = B2 * 2, B4 = B2 * 4;                    // B below the bass staff (A4 = 440)
const R = { B: 1, Cs: 9 / 8, D: 32 / 27, E: 4 / 3, Fs: 3 / 2, Gs: 27 / 16, A: 16 / 9 };

const MIXDEF = { bed: .18, air: 1, silt: .016, grains: 1, rem: .1, stone: .075, swell: .036, small: 1 };
/* least real seconds between two sounds of one class */
const GAP = { age: 5, dying: 14, bright: 30, wake: 5, home: 1.4, bury: 7 };
/* the small sounds (wake, home, bury) also share one purse: it refills at RATE a second up to FULL */
const COST = { wake: 1, home: .8, bury: .7 }, RATE = .4, FULL = 2.2;
const VOICES_OF = { age: 3, dying: 1, bright: 1, wake: 5, home: 1, bury: 1 };
const MAXV = 12, MAXGRAIN = 12, AGE_TAU = 6.5;

/* ---------- the seven ages ---------- */
/* The bed. ratio to B2, timbre (0 rich, 1 soft, 2 sine), level, pan, stereo spread, depth of drift, share sent to the
   "bright" bus, then its weight in each age: Ediacaran, Cambrian, Ordovician, Devonian, Permian, Mesozoic, Cenozoic. */
const VOICES = [
  [.5,            0, .125, 0,    0,   .16, 0,   [1, 1, .9, 1.12, 1.1, .9, .85]],     // B1   62  the floor
  [.75,           1, .100, 0,    .2,  .22, 0,   [1, 1, 1, 1, 1, 1, 1]],              // F#2  93
  [1,             0, .170, 0,    .3,  .25, 0,   [1, 1, 1, 1, 1, 1, 1]],              // B2  123
  [1.5,           1, .210, -.3,  .3,  .35, .15, [1, .8, .9, .9, .55, .8, .8]],       // F#3 185
  [2,             1, .180, .3,   .3,  .4,  .3,  [1, .7, 1, .6, .9, .7, .8]],         // B3  247
  [R.D,           1, .120, .15,  .2,  .35, 0,   [0, 0, 0, .8, 0, 0, 0]],             // D3  146  the low minor third: black shale
  [R.E,           1, .130, -.15, .2,  .35, 0,   [0, 0, 0, 0, .8, 0, 0]],             // E3  165  the fourth: massive limestone
  [R.A,           1, .150, .4,   .3,  .45, .3,  [0, .9, 0, .7, .7, .35, 0]],         // A3  219  the soft minor seventh
  [R.Cs * 2,      2, .115, -.45, .3,  .5,  .6,  [0, 0, .9, 0, 0, 0, .8]],            // C#4 278  the ninth
  [R.D * 2,       2, .115, -.4,  .3,  .5,  .6,  [0, 0, 0, 0, 0, .9, 0]],             // D4  293  the third, high and sweet
  [R.E * 2,       2, .100, .5,   .3,  .55, .7,  [0, .7, 0, 0, .6, 0, .45]],          // E4  329
  [3,             2, .085, .2,   .35, .6,  .8,  [.5, 0, .7, 0, 0, .7, .3]],          // F#4 370
  [R.Gs * 2,      2, .072, .45,  .35, .6,  .9,  [0, 0, 0, 0, 0, 0, .7]],             // G#4 417  the Dorian sixth: chalk
  [R.A * 2,       2, .058, -.5,  .35, .65, 1,   [0, 0, 0, 0, 0, .5, 0]],             // A4  439
  [4,             2, .046, -.2,  .4,  .7,  1,   [.25, 0, .3, 0, 0, 0, .4]]           // B4  494
];
const BRIGHT = [.4, .3, .62, .12, .45, .7, .85];                 // how open the bed is in each age: it follows the paleness of the rock
/* the struck stones that open each age, as ratios to B3: always tones of that age's own voicing */
const STONE = [
  [1, 1.5, 2],                        // Ediacaran  B3 F#4 B4: bare
  [R.E, 1.5, R.A],                    // Cambrian   E4 F#4 A4
  [1.5, 2, R.Cs * 2],                 // Ordovician F#4 B4 C#5
  [1, R.D, 1.5],                      // Devonian   B3 D4 F#4: the minor triad, low
  [1, R.E, R.A],                      // Permian    B3 E4 A4: fourths
  [1.5, R.A, R.D * 2],                // Mesozoic   F#4 A4 D5
  [R.Gs, 2, R.Cs * 2]                 // Cenozoic   G#4 B4 C#5
];
const ORDERS = [[0, 1, 2], [2, 1, 0], [1, 0, 2], [0, 2, 1], [1, 2, 0], [2, 0, 1]];
/* remembering: the bowed tone's pitch by depth in the section, youngest (top) to oldest (bottom), and the tone that joins
   it in a long hold. Only B, E, F# and the low A: no tone of any age's voicing lies a semitone from these. */
const LADDER = [[B2 * 3, B4], [B2 * R.E * 2, B4], [B3, B2 * 3], [B2 * R.A, B2 * R.E * 2], [B2 * 1.5, B3], [B2 * R.E, B3]];
const PENT = [R.B, R.Cs, R.E, R.Fs, R.A];                        // no semitones: for the small sounds
const HOME = [B2 * 1.5, B2 * R.A, B3, B2 * R.E * 2, B2 * 3];     // F#3 A3 B3 E4 F#4

function make(ctx, out, opt) {
  opt = opt || {};
  const rnd = opt.rnd || Math.random, sr = ctx.sampleRate;
  const MIX = Object.assign({}, MIXDEF, opt.mix || {});
  const S = { made: 0, done: 0, live: 0, grMade: 0, grDone: 0, grLive: 0, dropped: 0 };
  const L = { bed: 0, bright: 0, silt: 0, rem: 0, second: 0, flow: 1, gloom: 0, still: 0, age: -1, note: 0 };
  const now0 = ctx.currentTime;

  /* ---------- small builders ---------- */
  const gain = v => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const biq = (type, f, q) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  const panner = v => { if (!ctx.createStereoPanner) return gain(1); const p = ctx.createStereoPanner(); p.pan.value = clamp(v, -1, 1); return p; };
  const osc = (type, f, t0, t1) => {
    const o = ctx.createOscillator();
    if (typeof type === 'string') o.type = type; else o.setPeriodicWave(type);
    o.frequency.value = f; o.start(t0 || 0); if (t1) o.stop(t1); return o;
  };
  /* a curve as short linear ramps: the only automation every engine agrees on */
  const shape = (p, t0, dur, v0, v1, fn, n) => { for (let i = 1; i <= n; i++) { const u = i / n; p.linearRampToValueAtTime(v0 + (v1 - v0) * fn(u), t0 + dur * u); } };
  const wave = h => { const re = new Float32Array(h.length + 1), im = new Float32Array(h.length + 1); for (let i = 0; i < h.length; i++) im[i + 1] = h[i]; return ctx.createPeriodicWave(re, im); };
  /* a slow sine with its own starting phase, so no two visits begin in the same place */
  const phases = [];                                               // eight starting phases, dealt out from a random place (a wave table is costly to make)
  { const p0 = rnd(); for (let i = 0; i < 8; i++) { const ph = (p0 + i * .618034) * TAU; phases.push(ctx.createPeriodicWave(new Float32Array([0, Math.sin(ph)]), new Float32Array([0, Math.cos(ph)]))); } }
  let dealt = Math.floor(rnd() * 8);
  const lfo = (period, depth, target) => {
    const o = ctx.createOscillator(), g = gain(depth);
    o.setPeriodicWave(phases[dealt++ % 8]);
    o.frequency.value = 1 / period; o.connect(g); g.connect(target); o.start(); return o;
  };
  /* seamless loops: the tail is cross-faded into the head, the mean removed, unit RMS */
  const loopBuf = (seconds, fill) => {
    const n = Math.floor(sr * seconds), f = Math.floor(sr * .3), tmp = new Float32Array(n + f); fill(tmp);
    let m = 0; for (let i = 0; i < n + f; i++) m += tmp[i]; m /= n + f;
    const b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0); let e = 0;
    for (let i = 0; i < n; i++) { let v = tmp[i] - m; if (i < f) { const u = i / f; v = v * Math.sqrt(u) + (tmp[n + i] - m) * Math.sqrt(1 - u); } d[i] = v; e += v * v; }
    const k = 1 / Math.sqrt(e / n || 1); for (let i = 0; i < n; i++) d[i] *= k;
    return b;
  };
  const pinkBuf = loopBuf(4.7, d => {                              // Paul Kellet's pink filter
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < d.length; i++) {
      const w = rnd() * 2 - 1;
      b0 = .99886 * b0 + w * .0555179; b1 = .99332 * b1 + w * .0750759; b2 = .969 * b2 + w * .153852; b3 = .8665 * b3 + w * .3104856;
      b4 = .55 * b4 + w * .5329522; b5 = -.7616 * b5 - w * .016898; d[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * .5362; b6 = w * .115926;
    }
  });
  /* sand: white noise under an envelope of thousands of tiny grains a second (each a sudden small swell that dies in a
     millisecond), so it is fine and granular, not a smooth hiss */
  const sandBuf = seconds => loopBuf(seconds, d => {
    const n = d.length, p = 2600 / sr, a1 = Math.exp(-1 / (sr * .0007)), a2 = 1 - Math.exp(-1 / (sr * .00025));
    let e1 = 0, e2 = 0;
    for (let i = 0; i < n; i++) {
      const u = rnd(); if (u < p) e1 += Math.pow(u / p, 1.6);
      e1 *= a1; e2 += (e1 - e2) * a2;
      d[i] = (rnd() * 2 - 1) * (.3 + 1.55 * e2);
    }
  });
  const sandA = sandBuf(3.7), sandB = sandBuf(4.9);
  const slowBuf = loopBuf(5.3, d => {                              // a wandering control signal (about 5 Hz): the hair of the bow
    let a = 0, b = 0; const k = 1 - Math.exp(-TAU * 5 / sr);
    for (let i = 0; i < d.length; i++) { a += ((rnd() * 2 - 1) - a) * k; b += (a - b) * k; d[i] = b; }
  });
  const grainBufs = [];                                            // single grains: a few milliseconds of brightened noise under a bell window
  for (let j = 0; j < 8; j++) {
    const n = Math.floor(sr * (.0025 + .0045 * rnd())), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0); let prev = 0;
    for (let i = 0; i < n; i++) { const w = rnd() * 2 - 1; d[i] = (w - .6 * prev) * (.5 - .5 * Math.cos(TAU * i / (n - 1))); prev = w; }
    grainBufs.push(b);
  }
  const loop = (buf, rate, off) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.start(0, (off || 0) % buf.duration); return s; };

  /* ---------- output ---------- */
  const mix = gain(1); mix.connect(out);
  const evBus = gain(MIX.small); evBus.connect(mix);
  const wetSend = gain(1); if (opt.reverb) wetSend.connect(opt.reverb);        // extra room for the stones, the bright line and the bow
  const nP = loop(pinkBuf, 1, 0);

  /* ---------- 1. the deep: B and F# always, and each age's own tones, every voice drifting by itself ---------- */
  /* no fifth harmonic anywhere: it is a major third, and this mode's third is minor */
  const rich = wave([1, .34, .17, .08, 0, .02]), soft = wave([1, .12, .04]), TIMBRE = [rich, soft, 'sine'];
  const bedLo = gain(1), bedHi = gain(.5), bedLP = biq('lowpass', 800, .5), bedG = gain(0);
  bedLo.connect(bedLP); bedHi.connect(bedLP); bedLP.connect(bedG); bedG.connect(mix);
  const P1 = [47.9, 23.3, 31.7, 41.3, 53.9, 37.1, 43.1, 59.3, 33.7, 29.9, 61.1, 35.3, 44.3, 51.7, 39.1];
  const bed = VOICES.map((v, i) => {
    const f = B2 * v[0], tim = TIMBRE[v[1]], dg = gain(1), ag = gain(0), jit = () => .9 + .2 * rnd();
    let dst = dg;
    if (v[1] === 0) {                               // the low reedy voices breathe through their own slow filter
      const lp = biq('lowpass', f * 4.2, .4); lp.connect(dg); dst = lp;
      lfo((29.9 + 7.7 * i) * jit(), f * 2, lp.frequency);
    }
    if (v[4] && i < 5) {                            // partners a fraction of a hertz either side, left and right: slow phasing that never lines up
      const pm = panner(v[3]); osc(tim, f).connect(pm); pm.connect(dst);
      [[-(.045 + .04 * rnd()), -1, .36], [.075 + .05 * rnd(), 1, .28]].forEach(c => { const o = osc(tim, f + c[0]), g = gain(c[2]), p = panner(v[3] + c[1] * v[4]); o.connect(g); g.connect(p); p.connect(dst); });
    } else if (v[4]) {                              // the ages' tones: one fainter partner across the room, a slow shimmer of a few decibels
      [[0, -1, .8], [.06 + .06 * rnd(), 1, .36]].forEach(c => { const o = osc(tim, f + c[0]), g = gain(c[2]), p = panner(v[3] + c[1] * v[4]); o.connect(g); g.connect(p); p.connect(dst); });
    } else osc(tim, f).connect(dst);
    lfo(P1[i] * jit(), v[5] * .7, dg.gain);         // two slow swells of unrelated period: the sum never comes round
    lfo(P1[(i + 7) % P1.length] * 2.618 * jit(), v[5] * .45, dg.gain);
    dg.connect(ag);
    if (v[6] < 1) { const g = gain(1 - v[6]); ag.connect(g); g.connect(bedLo); }
    if (v[6] > 0) { const g = gain(v[6]); ag.connect(g); g.connect(bedHi); }
    return { ag, level: v[2], w: v[7] };
  });
  { /* a little air: a low breath of noise that moves with the bed */
    const hp = biq('highpass', 170, .5), bp = biq('bandpass', 430, .7), lp = biq('lowpass', 800, .5), dg = gain(1), g = gain(.09 * MIX.air);
    nP.connect(hp); hp.connect(bp); bp.connect(lp); lp.connect(dg); dg.connect(g); g.connect(bedG);   // kept under 1 kHz: the hiss belongs to the silt alone
    lfo(19.3, .3, dg.gain); lfo(71.9, .25, dg.gain); lfo(27.1, 120, bp.frequency);
  }

  /* ---------- 2. falling silt: sand through an hourglass, far off ---------- */
  const siltHP = biq('highpass', 1500, .5), siltLP = biq('lowpass', 4700, .5), siltDG = gain(1), siltG = gain(0);
  siltHP.connect(siltLP); siltLP.connect(siltDG); siltDG.connect(siltG); siltG.connect(mix);
  const sA = loop(sandA, 1, 0), sB = loop(sandB, 1.07, 1.9);
  { const pa = panner(-.6), pb = panner(.6); sA.connect(pa); sB.connect(pb); pa.connect(siltHP); pb.connect(siltHP); }
  lfo(13.7, .13, siltDG.gain); lfo(37.9, .1, siltDG.gain);
  const bodyBP = biq('bandpass', 1150, .7), bodyG = gain(.2);       // the darker body that comes with thick silt
  nP.connect(bodyBP); bodyBP.connect(bodyG); bodyG.connect(siltDG);
  const grBus = gain(1.5 * MIX.grains), grPan = [panner(-.7), panner(-.1), panner(.6)];
  grPan.forEach(p => p.connect(grBus)); grBus.connect(siltHP);
  function grain(t, k) {
    if (S.grLive >= MAXGRAIN) return;
    const s = ctx.createBufferSource(), g = gain(.6 + 4 * rnd() * rnd() * rnd());
    s.buffer = grainBufs[(rnd() * grainBufs.length) | 0]; s.playbackRate.value = (.5 + .9 * rnd()) * (.6 + .4 * k);
    s.connect(g); g.connect(grPan[(rnd() * 3) | 0]); s.start(t);
    S.grMade++; S.grLive++;
    s.onended = function () { S.grDone++; S.grLive--; s.onended = null; try { s.disconnect(); g.disconnect(); } catch (e) {} };
  }

  /* ---------- 5. remembering: a bowed glass that stays while the stone glows ---------- */
  const glassW = wave([1, .2, .09, .02, 0, .02]);
  const remLP = biq('lowpass', 400, .6), remG = gain(0), remPan = panner(0), remWet = gain(.4);
  remLP.connect(remG); remG.connect(remPan); remPan.connect(mix); remG.connect(remWet); remWet.connect(wetSend);
  const bowG = gain(1); bowG.connect(remLP);
  { const s = loop(slowBuf, .83, 3.1), d = gain(.12); s.connect(d); d.connect(bowG.gain); }      // the bow never draws evenly
  const rv = [];                                                   // [oscillator, ratio to the voice's pitch, offset in Hz, which voice]
  const v1 = gain(1), v2 = gain(0); v1.connect(bowG); v2.connect(bowG);
  [[glassW, 1, 0, 0, 0, 1], [glassW, 1, -.31, 0, -.5, .24], [glassW, 1, .47, 0, .5, .24], [soft, 1, 0, 1, .3, .6], [soft, 1, .37, 1, -.3, .25]].forEach(c => {
    const o = osc(c[0], 200), g = gain(c[5]), p = panner(c[4]); o.connect(g); g.connect(p); p.connect(c[3] ? v2 : v1); rv.push([o, c[1], c[2], c[3]]);
  });
  const shG = gain(0); shG.connect(remG);                           // the glass itself: a twelfth and a double octave above, each swelling to its own slow time
  [[3, .9, 4.3, -.5, 1], [4, -1.3, 6.1, .5, .6]].forEach(c => {
    const o = osc('sine', 600), g = gain(.5 * c[4]), p = panner(c[3]); o.connect(g); g.connect(p); p.connect(shG);
    lfo(c[2], .42 * c[4], g.gain); rv.push([o, c[0], c[1], 0]);
  });
  const brHP = biq('highpass', 300, .7), brBP = biq('bandpass', 400, 7), brG = gain(0);     // and the breath of the bow across it
  nP.connect(brHP); brHP.connect(brBP); brBP.connect(brG); brG.connect(remG);
  let remNote = -1, remOn = false, heldFor = 0, remF = [B3, B2 * 3];

  /* ---------- voices that end ---------- */
  function track(src, nodes) {
    S.made++; S.live++;
    src.onended = function () {
      S.done++; S.live--; src.onended = null;
      for (let i = 0; i < nodes.length; i++) { try { nodes[i].disconnect(); } catch (e) {} }
    };
  }
  const lastPick = {};
  function pick(key, n) { let d = Math.floor(rnd() * n); if (d === lastPick[key]) d = (d + 1 + Math.floor(rnd() * (n - 1))) % n; lastPick[key] = d; return d; }

  /* ---------- 3. the turn of an age: struck stone ---------- */
  /* a slab of stone under a soft mallet: a fundamental with a slow twin (the stone is never quite one pitch), the bar's
     second and third modes dying quickly, and the dull knock of the mallet itself */
  function stone(t, f, vel, pan) {
    const att = .02, dec = 3.7 * Math.pow(300 / f, .3), tp = t + att, te = tp + dec, end = te + .08;
    const g = gain(0), g1b = gain(.36), g2 = gain(0), g3 = gain(0), lp = biq('lowpass', Math.min(f * 7, 5200), .5), p = panner(pan), w = gain(.55);
    const o1 = osc('sine', f * .9995, t, end), o1b = osc('sine', f * (1.0008 + .0008 * rnd()), t, end), o2 = osc('sine', f * 2.756, t, end), o3 = osc('sine', f * 5.404, t, end);
    g.gain.setValueAtTime(0, t); shape(g.gain, t, att, 0, vel, cosUp, 6);
    g.gain.exponentialRampToValueAtTime(vel * .22, tp + dec * .28); g.gain.exponentialRampToValueAtTime(vel * .001, te); g.gain.linearRampToValueAtTime(0, te + .06);
    g2.gain.setValueAtTime(.2, t); g2.gain.exponentialRampToValueAtTime(.004, tp + .55); g2.gain.linearRampToValueAtTime(0, tp + .7);
    g3.gain.setValueAtTime(.06, t); g3.gain.exponentialRampToValueAtTime(.001, tp + .1); g3.gain.linearRampToValueAtTime(0, tp + .14);
    o1.connect(lp); o1b.connect(g1b); g1b.connect(lp); o2.connect(g2); g2.connect(lp); o3.connect(g3); g3.connect(lp);
    const kn = ctx.createBufferSource(), kb = biq('bandpass', Math.min(f * 3.1, 2400), 1.2), kg = gain(0);
    kn.buffer = pinkBuf; kn.start(t, rnd() * 4, .08);
    kg.gain.setValueAtTime(0, t); shape(kg.gain, t, .009, 0, .4, cosUp, 4); kg.gain.exponentialRampToValueAtTime(.002, t + .05); kg.gain.linearRampToValueAtTime(0, t + .065);
    kn.connect(kb); kb.connect(kg); kg.connect(lp);
    lp.connect(g); g.connect(p); p.connect(mix); g.connect(w); w.connect(wetSend);
    track(o1, [o1, o1b, o2, o3, g, g1b, g2, g3, lp, p, w, kn, kb, kg]);
  }
  function turn(t, i, k) {
    const pool = STONE[((i | 0) % 7 + 7) % 7], three = rnd() < .62, ord = ORDERS[pick('order', 6)], vels = [.82, 1, .7];
    let tt = t + .5;
    for (let j = 0; j < (three ? 3 : 2); j++) {
      stone(tt, B3 * pool[ord[j]], MIX.stone * vels[j] * k * (.9 + .2 * rnd()), (j - 1) * .3 + (rnd() - .5) * .2);
      tt += 1.05 + .75 * rnd() + (j ? .5 : 0);
    }
    return three ? 3 : 2;
  }

  /* ---------- 4. endings ---------- */
  /* a low soft swell that falls away: the bed's own B and F#, a hair off its tuning so the two never cancel */
  function swell(t, sev, k) {
    const s = clamp(sev, .2, 1), up = 2.4 + 2.2 * s, dec = 4 + 4.5 * s, tp = t + up, te = tp + dec, end = te + .1, pk = MIX.swell * (.3 + .7 * s) * k, nodes = [];
    const drift = 1 + (rnd() < .5 ? -1 : 1) * (.0011 + .0008 * rnd());
    const lowLP = biq('lowpass', 340 + 260 * s, .5), g = gain(0), w = gain(.5);
    [[.5, 'sine', .35 + .35 * s], [.75, 'sine', .5], [1, rich, .9], [1.5, 'sine', .42]].forEach(c => {
      const o = osc(c[1], B2 * c[0] * drift, t, end), og = gain(c[2]); o.connect(og); og.connect(lowLP); nodes.push(o, og);
    });
    lowLP.frequency.setValueAtTime(340 + 260 * s, tp); lowLP.frequency.exponentialRampToValueAtTime(140, te);
    g.gain.setValueAtTime(0, t); shape(g.gain, t, up, 0, pk, cosUp, 16);
    g.gain.exponentialRampToValueAtTime(pk * .003, te); g.gain.linearRampToValueAtTime(0, te + .08);
    lowLP.connect(g); g.connect(mix); g.connect(w); w.connect(wetSend);
    {                                                  // and the water closing over it: a dark breath on the same curve
      const src = ctx.createBufferSource(), lp = biq('lowpass', 520, .5), hp = biq('highpass', 120, .5), ng = gain(0), npk = pk * .05;
      src.buffer = pinkBuf; src.loop = true; src.start(t, rnd() * 4); src.stop(end);
      lp.frequency.setValueAtTime(520, tp); lp.frequency.exponentialRampToValueAtTime(190, te);
      ng.gain.setValueAtTime(0, t); shape(ng.gain, t, up, 0, npk, cosUp, 12); shape(ng.gain, tp, dec, npk, 0, cosUp, 12);
      src.connect(hp); hp.connect(lp); lp.connect(ng); ng.connect(mix); nodes.push(src, hp, lp, ng);
    }
    nodes.push(lowLP, g, w);
    track(nodes[0], nodes);
  }
  /* the bright line: one very small, high, pure tone, mostly room */
  function bright(t, k) {
    const up = 1.8, hold = 1.2, dec = 7, tp = t + up, th = tp + hold, te = th + dec, end = te + .1, pk = .0065 * k;
    const g = gain(0), d = gain(.3), w = gain(1.4), o = osc('sine', B2 * 16, t, end), o2 = osc('sine', B2 * 16 + .55, t, end), g2 = gain(.6);
    g.gain.setValueAtTime(0, t); shape(g.gain, t, up, 0, pk, cosUp, 12); g.gain.setValueAtTime(pk, th);
    g.gain.exponentialRampToValueAtTime(pk * .003, te); g.gain.linearRampToValueAtTime(0, te + .08);
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(d); d.connect(mix); g.connect(w); w.connect(wetSend);
    track(o, [o, o2, g2, g, d, w]);
  }

  /* ---------- 5b. the ghosts ---------- */
  /* a small glass note: fundamental and a faint octave, slow to speak */
  function mote(t, f, vel, pan, att, dec) {
    const tp = t + att, te = tp + dec, end = te + .06, g = gain(0), g2 = gain(.14), p = panner(pan), w = gain(.5);
    const o1 = osc('sine', f, t, end), o2 = osc('sine', f * 2.003, t, end);
    g.gain.setValueAtTime(0, t); shape(g.gain, t, att, 0, vel, cosUp, 6);
    g.gain.exponentialRampToValueAtTime(vel * .001, te); g.gain.linearRampToValueAtTime(0, te + .04);
    o1.connect(g); o2.connect(g2); g2.connect(g); g.connect(p); p.connect(evBus); g.connect(w); w.connect(wetSend);
    track(o1, [o1, o2, g, g2, p, w]);
  }
  /* wake: a very soft cluster climbing the pentatonic, one voice for each ghost that rises */
  function wake(t, n, pan, k) {
    const d0 = pick('wake', 3);
    for (let j = 0; j < n; j++) {
      const d = d0 + j, o = Math.floor(d / 5);
      mote(t + .45 + j * (.2 + .05 * rnd()), B4 * PENT[d - o * 5] * Math.pow(2, o), .017 * k * (1 - .09 * j), clamp(pan + (j - (n - 1) / 2) * .16, -.85, .85), .07, 1.5 + .2 * j);
    }
  }
  /* home: a tiny warm note that falls a tone into place */
  function home(t, pan, k) {
    const f = HOME[pick('home', HOME.length)], vel = .034 * k, att = .045, dec = 1.05, tp = t + att, te = tp + dec, end = te + .06;
    const g = gain(0), g2 = gain(.12), p = panner(pan * .7), o1 = osc('sine', f * 1.125, t, end), o2 = osc('sine', f * 2.25, t, end);
    o1.frequency.setValueAtTime(f * 1.125, t); o1.frequency.exponentialRampToValueAtTime(f, t + .24);
    o2.frequency.setValueAtTime(f * 2.25, t); o2.frequency.exponentialRampToValueAtTime(f * 2, t + .24);
    g.gain.setValueAtTime(0, t); shape(g.gain, t, att, 0, vel, cosUp, 6);
    g.gain.exponentialRampToValueAtTime(vel * .001, te); g.gain.linearRampToValueAtTime(0, te + .04);
    o1.connect(g); o2.connect(g2); g2.connect(g); g.connect(p); p.connect(evBus);
    track(o1, [o1, o2, g, g2, p]);
  }
  /* ---------- 6. the record: an almost inaudible tick of stone on stone ---------- */
  function tick(t, pan, k) {
    const f = 620 + 700 * rnd(), vel = .0075 * k, att = .004, dec = .07, tp = t + att, te = tp + dec, end = te + .03;
    const g = gain(0), p = panner(pan), o = osc('sine', f * 1.3, t, end), kn = ctx.createBufferSource(), kb = biq('bandpass', 1500 + 900 * rnd(), 1.5), kg = gain(.9);
    o.frequency.setValueAtTime(f * 1.3, t); o.frequency.exponentialRampToValueAtTime(f, t + .03);
    kn.buffer = pinkBuf; kn.start(t, rnd() * 4, .05);
    g.gain.setValueAtTime(0, t); shape(g.gain, t, att, 0, vel, cosUp, 4);
    g.gain.exponentialRampToValueAtTime(vel * .003, te); g.gain.linearRampToValueAtTime(0, te + .02);
    o.connect(g); kn.connect(kb); kb.connect(kg); kg.connect(g); g.connect(p); p.connect(evBus);
    track(o, [o, kn, kb, kg, g, p]);
  }

  /* ---------- 7. manners ---------- */
  const last = { age: -99, dying: -99, bright: -99, wake: -99, home: -99, bury: -99 };
  let lastStart = 0, purse = FULL, purseT = 0, buryGap = GAP.bury;
  /* name: one of GAP; d: the event data (anything may be missing); rt: real seconds; speed: 1 or 10;
     pan: -1..1; force: skip the throttles (debug). Returns true if something was scheduled. */
  function event(name, d, rt, speed, pan, force) {
    if (!(name in GAP)) return false;
    d = d || {}; rt = num(rt, 0); pan = clamp(num(pan, 0), -.85, .85);
    const fast = speed > 1, small = name in COST, nowT = ctx.currentTime;
    if (!force) {
      if (fast && name !== 'age') { S.dropped++; return false; }    // at 10x only the stones remain, and few of them
      const gap = fast ? 20 : name === 'bury' ? buryGap : GAP[name];
      if (rt - last[name] < gap) { S.dropped++; return false; }
      if (S.live + VOICES_OF[name] > MAXV) { S.dropped++; return false; }
      if (name === 'bury' && rnd() > .5) return false;                // not the first body after the gap: a random one
      if (small) {
        purse = Math.min(FULL, purse + Math.max(0, rt - purseT) * RATE); purseT = rt;
        if (purse < COST[name]) { S.dropped++; return false; }
        purse -= COST[name];
      }
    }
    let t = nowT + .04;
    if (small) { t = Math.max(t, lastStart + .22); if (t - nowT > .8 && !force) { S.dropped++; return false; } lastStart = t; }
    last[name] = rt;
    const k = (fast ? .45 : 1) * (d.auto ? .55 : 1);
    if (name === 'age') turn(t, num(d.i, L.age < 0 ? 0 : L.age), k);
    else if (name === 'dying') swell(t, num(d.severity, .5), k);
    else if (name === 'bright') bright(t + 1.2, k);
    else if (name === 'wake') wake(t, clamp(Math.round(num(d.n, 2)), 1, 5), pan, k);
    else if (name === 'home') home(t, pan, k);
    else { tick(t, pan, k); buryGap = GAP.bury + 9 * rnd(); }
    return true;
  }

  /* s: { flow 0.15..1, gloom 0..1, rem 0..1 (T.remembering), on (between remember and release), hold (the finger is down, or the tank
     holds by itself), depth 0..1 (0 the seabed line, 1 the plinth), x -1..1, auto, age 0..6, quiet (the quiet phase), speed, grains }.
     dt: real seconds since the last call (used for the first call only; after that the audio clock is the measure). Call about 20 times a second. */
  const AIM = {};
  function aim(key, p, v, tau, now) { const l = AIM[key]; if (l !== undefined && Math.abs(v - l) <= 1e-5 + .012 * Math.abs(l)) return; AIM[key] = v; p.setTargetAtTime(v, now, tau); }
  let still = 0, brightE = -1, cents = -500, lastNow = -1;
  function control(rt, dt, s) {
    s = s || {};
    const now = ctx.currentTime, d = lastNow < 0 ? clamp(num(dt, .05), 0, .25) : clamp(now - lastNow, 0, .25);   // the audio clock: true even when frames are slow
    lastNow = now;
    const flow = clamp(num(s.flow, 1), 0, 1), k = clamp((flow - .15) / .85, 0, 1), gl = clamp(num(s.gloom, 0), 0, 1), r = clamp(num(s.rem, 0), 0, 1);
    const fast = s.speed > 1, ai = ((Math.round(num(s.age, 0)) % 7) + 7) % 7;
    still += ((s.quiet ? 1 : 0) - still) * (1 - Math.exp(-d / (s.quiet ? 2.4 : 5)));
    if (ai !== L.age) {                                             // the era has turned: ease to its voicing over many seconds
      const tau = L.age < 0 ? .3 : AGE_TAU; L.age = ai;
      for (let i = 0; i < bed.length; i++) bed[i].ag.gain.setTargetAtTime(bed[i].level * bed[i].w[ai], now, tau);
    }
    brightE = brightE < 0 ? BRIGHT[ai] : brightE + (BRIGHT[ai] - brightE) * (1 - Math.exp(-d / AGE_TAU));
    /* the deep: darker and thinner through an ending, almost gone through the quiet, and it holds its breath a little while the stone remembers */
    L.gloom = gl; L.still = still; L.flow = flow;
    L.bright = brightE * (1 - .75 * gl) * (1 - .5 * still) * (1 - .25 * r);
    L.bed = MIX.bed * (1 - .42 * gl) * (1 - .8 * still) * (1 - .18 * r);
    aim('bed', bedG.gain, L.bed, 1.4, now); aim('hi', bedHi.gain, .25 + 1.5 * L.bright, 1.5, now);
    aim('blp', bedLP.frequency, 260 + 2000 * Math.pow(L.bright, 1.2), 1.2, now);
    /* the silt: thinner, slower and darker as time hushes; thicker and darker in the gloom */
    L.silt = MIX.silt * (.11 + .89 * Math.pow(k, 1.6)) * (1 + .25 * gl) * (1 - .5 * still);
    aim('si', siltG.gain, L.silt, .22, now);
    const rate = .55 + .45 * k;
    aim('ra', sA.playbackRate, rate, .3, now); aim('rb', sB.playbackRate, rate * 1.07, .3, now);
    aim('slp', siltLP.frequency, (2200 + 2500 * k) * (1 - .28 * gl), .3, now);
    aim('shp', siltHP.frequency, 1000 + 500 * k - 300 * gl, .3, now);
    aim('bo', bodyG.gain, .15 + .55 * gl, 1, now);
    if (s.grains !== false) {
      let p = (.2 + 5.5 * k * k * (1 + .8 * gl)) * d, n = 0;
      while (p > 0 && n < 3) { if (rnd() < p) grain(now + .01 + rnd() * .05, k); p -= 1; n++; }
    }
    /* remembering */
    const on = !!s.on;
    if (on && !remOn) heldFor = 0;
    remOn = on;
    heldFor = on && s.hold ? heldFor + d : on ? heldFor : 0;
    if (r > .002 || on) {
      const dep = clamp(num(s.depth, .3), 0, .999) * LADDER.length;
      let ni = Math.floor(dep);
      if (remNote >= 0 && r > .05 && Math.abs(dep - (remNote + .5)) < .68) ni = remNote;     // do not flutter at a boundary
      if (ni !== remNote) {
        const tau = remNote < 0 || r < .05 ? .02 : .3; remNote = ni; remF = LADDER[ni]; L.note = Math.round(remF[0]);
        for (let i = 0; i < rv.length; i++) rv[i][0].frequency.setTargetAtTime(remF[rv[i][3]] * rv[i][1] + rv[i][2], now, tau);
      }
      /* it speaks slowly, as a bowed glass does, still rising toward its pitch (from a fourth below) as it swells; it sags only a little as it leaves */
      cents = on ? -500 * Math.pow(1 - r, .9) : Math.max(cents, -150) + (-150 * (1 - r) - Math.max(cents, -150)) * Math.min(1, d / .4);
      const bend = Math.pow(2, cents / 1200);
      for (let i = 0; i < rv.length; i++) aim('rd' + i, rv[i][0].detune, cents, .08, now);
      L.rem = MIX.rem * Math.pow(r, on ? 2.2 : 1.3) * (s.auto ? .55 : 1) * (fast ? .4 : 1);
      aim('rm', remG.gain, L.rem, .12, now);
      aim('rlp', remLP.frequency, remF[0] * (1.5 + 5 * r * r), .2, now);
      aim('rsh', shG.gain, .075 * r * r * r, .3, now);
      aim('rbf', brBP.frequency, remF[0] * 2 * bend, .1, now); aim('rbr', brG.gain, .05 * r * r, .2, now);
      L.second = heldFor > 7.5 ? 1 : 0;
      aim('rv2', v2.gain, .6 * L.second, L.second ? 2.4 : 1.2, now);
      aim('rpn', remPan.pan || remPan.gain, remPan.pan ? clamp(num(s.x, 0), -1, 1) * .3 : 1, .5, now);
    } else if (remNote >= 0) {                                      // gone: rest, ready for the next
      remNote = -1; cents = -500; L.rem = 0; L.second = 0;
      aim('rm', remG.gain, 0, .1, now); aim('rv2', v2.gain, 0, .2, now); aim('rsh', shG.gain, 0, .1, now); aim('rbr', brG.gain, 0, .1, now);
    }
  }

  return {
    control, event, stats: S, mix: MIX, born: now0,
    levels() { return { age: L.age, bed: +L.bed.toFixed(4), bright: +L.bright.toFixed(3), still: +L.still.toFixed(2), gloom: +L.gloom.toFixed(2), flow: +L.flow.toFixed(2), silt: +L.silt.toFixed(4), remember: +L.rem.toFixed(4), note: L.rem ? L.note : 0, second: L.second, stone: MIX.stone, swell: MIX.swell, voices: S.live, grains: S.grLive }; }
  };
}

/* ================= the Tank module ================= */
const EVENTS = ['age', 'dying', 'bright', 'wake', 'home', 'bury'];
Tank.register({
  name: 'sound',
  make, R, B2,                                                     // exposed for the offline measurements
  init(T) {
    const me = this; me.T = T; me.sy = null; me.lastC = -1; me.on = false; me.auto = false; me.y = null; me.x = 0; me.test = null; me.tr = 0; me.tf = 1;
    me.st = { flow: 1, gloom: 0, rem: 0, on: false, hold: false, depth: .3, x: 0, auto: false, age: 0, quiet: false, speed: 1, grains: true };
    const build = a => {
      if (me.sy || !a || !a.ctx || !a.bus) return;
      try { me.sy = make(a.ctx, a.bus, { reverb: a.reverb || null }); me.ctx = a.ctx; }
      catch (err) { me.sy = null; me.failed = true; if (window.console) console.warn('sound: could not start', err); }
    };
    if (T.audio) build(T.audio); else T.on('audio', build);
    T.on('age', e => me.play('age', { i: num(e && e.i, T.age ? T.age.i : 0) }, 0));
    T.on('dying', e => me.play('dying', { severity: num(e && e.severity, T.age ? num(T.age.severity, .5) : .5) }, 0));
    T.on('quiet', () => { if (T.age && T.age.id === 'mesozoic') me.play('bright', {}, 0); });   // the thin bright line in the rock
    T.on('remember', e => { me.on = true; me.auto = !!(e && e.auto); me.y = num(e && e.y, null); me.x = me.panOf(e && e.x); });
    T.on('release', () => { me.on = false; });
    T.on('wake', e => me.play('wake', { n: e && e.fossils && e.fossils.length ? e.fossils.length : 2, auto: me.auto }, me.x));
    T.on('home', () => me.play('home', { auto: me.auto }, me.x + (Math.random() - .5) * .8));
    T.on('bury', e => me.play('bury', {}, me.panOf(e && e.x)));
    if (T.debug) T.debug.sound = {
      /* audition one sound: age (or age0..age6), dying, permian, bright, wake, home, bury, remember (10 s, with the hush),
         long (18 s: the second voice joins), lobby (the quieter one). Needs audio to have started. */
      test(name, arg) {
        if (!me.sy) return 'no audio yet: press the glass first';
        name = String(name);
        if (name === 'remember' || name === 'long' || name === 'lobby') { me.test = { until: me.ctx.currentTime + (name === 'long' ? 18 : 10), auto: name === 'lobby', depth: num(arg, .3) }; return name; }
        const m = /^age(\d)?$/.exec(name), d = m ? { i: m[1] === undefined ? num(arg, T.age.i) : +m[1] } : name === 'dying' ? { severity: num(arg, .6) } : name === 'permian' ? { severity: 1 } : name === 'wake' ? { n: num(arg, 4) } : {};
        const ev = m ? 'age' : name === 'permian' ? 'dying' : name;
        return me.sy.event(ev, d, T.rt, 1, (Math.random() - .5) * .6, true) ? name : 'unknown: ' + name;
      },
      levels() { return me.sy ? me.sy.levels() : null; },
      counts() { return me.sy ? Object.assign({}, me.sy.stats) : null; }
    };
  },
  panOf(x) { const T = this.T; return typeof x === 'number' && x === x && T.W > 0 ? clamp((x / T.W - .5) * 1.5, -.8, .8) : 0; },
  play(name, d, pan, force) {
    const T = this.T, sy = this.sy;
    if (!sy || !T.audio) return false;
    if (!force && (T.soundOn === false || (this.ctx.state && this.ctx.state !== 'running'))) return false;
    try { return sy.event(name, d, T.rt, T.speed, pan, force); } catch (err) { return false; }
  },
  update(dt, T) {
    const sy = this.sy; if (!sy) return;
    const rt = T.rt, el = rt - this.lastC;
    if (el < .05 && el >= 0) return;                               // real time, about 20 Hz, however fast the sim runs
    this.lastC = rt;
    if (this.ctx.state && this.ctx.state !== 'running') return;
    const st = this.st, h = T.hold || st, age = T.age || st, step = el > 0 && el < .25 ? el : .05, tst = this.test;
    if (h.on && typeof h.y === 'number') { this.y = h.y; this.x = this.panOf(h.x); }        // the tone follows the finger down the section
    st.flow = num(T.flow, 1); st.gloom = num(T.gloom, 0); st.rem = num(T.remembering, 0); st.on = this.on; st.hold = !!h.on; st.auto = this.auto;
    st.depth = this.y === null || !(T.sectionH > 0) ? .3 : (this.y - num(T.seabedPx, 0)) / T.sectionH;
    st.x = this.x; st.age = num(age.i, 0); st.quiet = age.phase === 'quiet'; st.speed = T.speed; st.grains = T.soundOn !== false;
    if (tst || this.tr > 0) {                                      // debug audition: remember without touching the tank
      const go = tst && this.ctx.currentTime < tst.until; if (tst && !go) this.test = null;
      this.tr += ((go ? 1 : 0) - this.tr) * (1 - Math.exp(-step / (go ? .8 : 1.6))); this.tf += ((go ? .15 : 1) - this.tf) * (1 - Math.exp(-step / (go ? .9 : 2.4)));
      if (!go && this.tr < .001) { this.tr = 0; this.tf = 1; }
      if (this.tr > st.rem) { st.rem = this.tr; st.on = st.on || !!go; st.hold = st.hold || !!go; if (tst) { st.auto = tst.auto; st.depth = tst.depth; st.x = 0; } }
      st.flow = Math.min(st.flow, this.tf);
    }
    sy.control(rt, step, st);
  },
  stats() {
    const T = this.T, sy = this.sy;
    if (!sy) return this.failed ? 'sound failed' : 'sound waiting';
    return 'sound ' + (T.soundOn === false ? 'off' : 'on') + ', ' + sy.stats.live + ' voice' + (sy.stats.live === 1 ? '' : 's');
  }
});
})();
