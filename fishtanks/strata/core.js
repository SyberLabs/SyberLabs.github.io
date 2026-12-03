/* Strata core engine. Defines window.Tank (see API.md). Owns: the 2D water backdrop (#eco), the three.js scene,
   the static shift-lens camera and bloom (#fac), the sizing of #rock (drawn by strata.js) and of the overlay (#frame,
   drawn by modules), the deep clock and its seven ages, the one gesture (remembering) and lobby mode, the audio
   bootstrap, stage words, developer mode and the loop. */
(function () {
'use strict';
const $ = id => document.getElementById(id);
const TAU = Math.PI * 2, rnd = Math.random;
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const lerp = (a, b, k) => a + (b - a) * k;
const sstep = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const hash = (location.hash || '').toLowerCase();

/* ================= constants (all documented in API.md) ================= */
const FOV = 26, ELEV = 7.5;                       // lens, and the angle at which the eye looks down on the seabed's front edge
const FRONT_MIN = 6.4, WATER_H = 5.1;             // the glass shows at least this many world units across and this many of water above the bed
const FAR_K = 0.54;                               // the bed has dissolved into darkness at z = -FAR_K * camera distance (a band 10% of the height)
const SECTION_WIDE = 0.44, SECTION_TALL = 0.49;   // share of the height above the plinth taken by the section (desktop, tall phone)
const SWAY_X = 0.12, SWAY_Y = 0.04;               // the barely perceptible sway of the eye, world units
const BLOOM = { strength: 0.8, radius: 0.7, threshold: 0.3, knee: 0.3 };
const FLOW_HUSH = 0.15, FLOW_DOWN = 0.9, FLOW_UP = 2.4;      // deep time while remembering; seconds to ease there and back
const HOLD_AFTER = 0.25, MIN_HOLD = 6, LINGER = 4, AUTO_HOLD = 12, LOBBY_AFTER = 20, MASTER = 0.6;
const T_BLOOM = 16, T_DYING = 10, T_QUIET = 10, T_AGE = 120, T_LONG_QUIET = 30, AWAKE_AGE = 'mesozoic', AWAKE_AT = 40;

/* the seven ages (BRIEF section 7). rock and boundary are first-pass descriptors for strata.js: colours as #rrggbb;
   grain 0 fine .. 1 coarse; compact 0..1 how readily the rock thins under load (mud most, early-cemented limestone least);
   boundary.weight 0..1 how heavy the line its ending leaves, color2 a second lamina where the ending leaves two */
const AGES = [
  { id: 'ediacaran', name: 'Ediacaran', severity: 0.6,
    rock: { name: 'pale ochre rippled siltstone', base: '#5a4a30', bands: ['#6e5c3c', '#4a3d28', '#7a6846'], accent: '#2f281b', grain: 0.35, compact: 0.6, silt: '#d9b98a',
      bedding: 'thin flat to wavy beds with wave ripples, paper-thin dark mat films between them, no burrows at all' },
    boundary: { color: '#2a2418', color2: null, weight: 0.5, bright: false, style: 'a thin dark organic film, slightly wavy' } },
  { id: 'cambrian', name: 'Cambrian', severity: 0.3,
    rock: { name: 'dark grey-green shale', base: '#323a31', bands: ['#3f493f', '#262d27', '#4a5447'], accent: '#aab0a8', grain: 0.15, compact: 1.0, silt: '#b9c2a8',
      bedding: 'fine graded laminae, millimetre thin, very flat and even; fossils lie in it as silvery films' },
    boundary: { color: '#1b211d', color2: null, weight: 0.25, bright: false, style: 'a hairline dark parting (a gentle turnover, not a catastrophe)' } },
  { id: 'ordovician', name: 'Ordovician', severity: 0.7,
    rock: { name: 'pale wavy to nodular limestone', base: '#55564f', bands: ['#6a6b61', '#44453f', '#74736a'], accent: '#3a4038', grain: 0.45, compact: 0.45, silt: '#d6d3c2',
      bedding: 'wavy to nodular beds, lenses of shell hash, thin grey-green shale partings, dark jagged pressure seams' },
    boundary: { color: '#1c1f1e', color2: '#8b8a7c', weight: 0.6, bright: false, style: 'a pale gritty seam with a few dropstones, then a thin dark shale (ice, then anoxia)' } },
  { id: 'devonian', name: 'Devonian', severity: 0.7,
    rock: { name: 'black pyritic shale', base: '#1f2126', bands: ['#2a2c31', '#15161a', '#4a2f22'], accent: '#b89a4e', grain: 0.2, compact: 1.0, silt: '#9a968c',
      bedding: 'flaky rippled laminae, thin rust-red partings, pyrite bands and glints, small nodules' },
    boundary: { color: '#0b0b0d', color2: '#5a3a28', weight: 0.7, bright: false, style: 'two black bands a little apart, sharp at the base, a rusty parting between (two crises)' } },
  { id: 'permian', name: 'Permian', severity: 1.0,
    rock: { name: 'pale grey-buff massive limestone', base: '#54524b', bands: ['#656258', '#45433e', '#6f6b5e'], accent: '#3b3934', grain: 0.5, compact: 0.4, silt: '#cfc9b8',
      bedding: 'massive and mottled, almost unbedded, faint pressure seams' },
    boundary: { color: '#0d0c0c', color2: '#a9aaa6', weight: 1.0, bright: false, style: 'the heaviest line in the section: a thin pale ash clay, then a thick black clay; nothing burrows above it' } },
  { id: 'mesozoic', name: 'Mesozoic', severity: 0.85,
    rock: { name: 'blue-grey marl', base: '#3c4652', bands: ['#6a7480', '#2a313a', '#56606c'], accent: '#8f8a6a', grain: 0.25, compact: 0.75, silt: '#c3cbd2',
      bedding: 'a rhythm of pale limestone beds and dark shale, even and repeated, bands of nodules, a little pyrite' },
    boundary: { color: '#17181b', color2: '#ddd6c2', weight: 0.3, bright: true, style: 'one pale bright hairline under a thin dark clay' } },
  { id: 'cenozoic', name: 'Cenozoic', severity: 0.5,
    rock: { name: 'cream diatomite and ooze', base: '#625d50', bands: ['#777262', '#4e4a40', '#807a69'], accent: '#2e2b28', grain: 0.2, compact: 0.85, silt: '#e2d9c0',
      bedding: 'finely laminated and soft, with thin dark chert bands' },
    boundary: { color: '#35312b', color2: null, weight: 0.5, bright: false, style: 'a soft dark ooze fading upward, thick and structureless (the long quiet)' } }
];
AGES.forEach((a, i) => { a.i = i; a.bloom = T_BLOOM; a.dying = T_DYING; a.quiet = i === AGES.length - 1 ? T_LONG_QUIET : T_QUIET; a.duration = T_AGE - T_QUIET + a.quiet; });

/* ================= the Tank ================= */
const mods = [], handlers = {}, said = new Set();
const T = {
  THREE: window.THREE || null, scene: null, camera: null, renderer: null, composer: null, bloom: null, tex: null,
  t: 0, rt: 0, speed: 1, drawing: true,
  W: 300, H: 300, dpr: 1, plinth: 64, seabedPx: 150, sectionH: 100, front: 16, narrow: false,
  flow: 1, ddt: 0, clock: 0, pass: 0, ages: AGES,
  age: { i: 0, id: '', name: '', t: 0, time: 0, duration: T_AGE, phase: 'bloom', severity: 0, rock: null, boundary: null, next: '' },
  remembering: 0, gloom: 0, hold: { on: false, x: 0, y: 0, auto: false }, lobby: false,
  bounds: { xMax: z => 8, topAt: z => 4.8, top: 4.8, zBack: -7.5, zNear: -0.5, zFar: -11.6 },
  view: { fov: FOV, elev: ELEV, dist: 21.6, eye: 2.84, ppu0: 90, focal: 1944, eyePx: 200, horizonPx: 370, cx: 0, cy: 2.84, px: 150, py: 200 },
  pointer: { on: false, down: false, x: 0, y: 0, origin: null, dir: null },
  awake: hash.includes('awake'), dev: false, reduce,
  audio: null, soundOn: true,
  palette: { bone: 0xf1ead9, amber: 0xf0c27a, fossil: 0xd9b98a, silt: 0xe6c79a, glass: 0xdfe6ee, slate: 0x10141c, water: 0x070b12, umber: 0x2a1d12 },
  modules: mods, debug: {},
  on(ev, fn) { (handlers[ev] || (handlers[ev] = [])).push(fn); return () => { const a = handlers[ev], i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); }; },
  emit(ev, data) {
    const a = handlers[ev]; if (!a) return;
    for (let i = 0; i < a.length; i++) { try { a[i](data); } catch (err) { if (!a[i].__logged) { a[i].__logged = true; console.error('[Tank] a listener for "' + ev + '" failed:', err); } } }
  },
  register(m) {
    if (!m || !m.name) throw new Error('Tank.register needs { name }');
    m.__errs = 0; m.__run = 0; m.__dead = false; mods.push(m);
    if (started) { call(m, 'init', T); if (m.__errs) m.__dead = true; call(m, 'resize', T); redraw(); }
    return m;
  },
  say, sayOnce, start, redraw,
  /* remove an object from the scene and free its GPU resources; geometry or material marked userData.shared is kept */
  dispose(obj) {
    if (!obj) return; if (obj.parent) obj.parent.remove(obj);
    obj.traverse(o => {
      if (o.geometry && !o.isSprite && !(o.geometry.userData && o.geometry.userData.shared)) o.geometry.dispose();   // sprites share one built-in quad
      const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach(k => { if (!(k.userData && k.userData.shared)) k.dispose(); });
    });
  },
  /* css px per world unit at depth z (z = 0 is the front glass, negative is into the tank) */
  pxPerUnit(z) { const V = T.view; return V.focal / (V.dist - (z || 0)) * zoom.k; },
  /* world point to css px: out.x, out.y, and out.s = css px per world unit at that depth */
  project(v, out) {
    out = out || {}; const V = T.view, s = V.focal / (V.dist - v.z);
    out.x = (V.px + (v.x - V.cx) * s - zoom.x) * zoom.k; out.y = (V.py - (v.y - V.cy) * s - zoom.y) * zoom.k; out.s = s * zoom.k; out.z = v.z;
    return out;
  },
  /* the world point at depth z under a screen point (css px) */
  unproject(xPx, yPx, z, out) {
    out = out || {}; const V = T.view, s = (V.dist - z) / V.focal;
    out.x = V.cx + (xPx / zoom.k + zoom.x - V.px) * s; out.y = V.cy - (yPx / zoom.k + zoom.y - V.py) * s; out.z = z;
    return out;
  }
};
window.Tank = window.__tank = T;
let started = false;
const zoom = { k: 1, x: 0, y: 0 };   // debug close-up (see debug.zoom); identity in normal running

function call(m, hook, a, b, c, d) {
  const f = m[hook]; if (!f || m.__dead) return;
  try { const r = f.call(m, a, b, c, d); if (hook === 'update') m.__run = 0; return r; }
  catch (err) {
    if (!m.__errs++) console.error('[Tank] module "' + m.name + '" failed in ' + hook + '():', err);
    m.__where = hook;
    if (hook === 'init' || (hook === 'update' && ++m.__run > 30)) m.__dead = true;   // stop paying for a module that cannot run
  }
}

/* ================= stage words ================= */
const eraEl = $('era'), hintEl = $('hint');
const SAY_HOLD = 5200, SAY_HURRY = 2400, SAY_FADE = reduce ? 300 : 3100;
const sayQ = []; let sayBusy = false, sayFading = false, sayAt = 0, sayK = 0, sayK2 = 0;
function fadeWord() { sayFading = true; eraEl.style.opacity = 0; sayK2 = setTimeout(() => { sayBusy = false; if (sayQ.length) showWord(sayQ.shift(), sayQ.length ? SAY_HURRY : SAY_HOLD); }, SAY_FADE); }
function showWord(w, hold) {
  sayBusy = true; sayFading = false; sayAt = performance.now(); eraEl.textContent = w; eraEl.style.opacity = .8;
  clearTimeout(sayK); clearTimeout(sayK2);
  sayK = setTimeout(fadeWord, hold);
}
/* words never pile up: when another is waiting, the one on show makes way sooner, and at most two wait */
function say(word) {
  if (!word) return; word = String(word);
  if (!sayBusy) { showWord(word, SAY_HOLD); return; }
  if (sayQ.length >= 2) sayQ.shift(); sayQ.push(word);
  if (!sayFading) { clearTimeout(sayK); sayK = setTimeout(fadeWord, Math.max(0, SAY_HURRY - (performance.now() - sayAt))); }
}
function sayOnce(key, word) { if (said.has(key)) return false; said.add(key); say(word === undefined ? key : word); return true; }
function note(text) { sayQ.length = 0; showWord(text, 1800); }
function hush() { sayQ.length = 0; clearTimeout(sayK); clearTimeout(sayK2); sayBusy = false; sayFading = false; eraEl.style.opacity = 0; }
let hinted = false;
function hintDone() { if (hinted) return; hinted = true; hintEl.style.opacity = 0; }
setTimeout(hintDone, 24000);

/* ================= chrome: idle fade, full screen ================= */
const sceneEl = $('scene');
let near = true;   // somebody is at the glass (chrome and cursor fade when not)
function wake() { near = true; document.body.classList.remove('idle'); clearTimeout(wake.k); wake.k = setTimeout(() => { near = false; document.body.classList.add('idle'); }, 4200); }
const fsb = $('fs');
if (!document.documentElement.requestFullscreen) fsb.style.display = 'none';
fsb.addEventListener('click', () => { try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); } catch (err) {} });
document.addEventListener('fullscreenchange', () => { fsb.textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen'; });
addEventListener('pointermove', wake, { passive: true });
addEventListener('keydown', wake);

/* ================= audio bootstrap (no musical content here; sound.js builds on Tank.audio) ================= */
let ac = null, master = null;
function startAudio() {
  if (!T.soundOn) return;
  if (ac) { if (ac.state === 'suspended') ac.resume().catch(() => {}); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  try {
    ac = new AC(); const n = ac.currentTime, sr = ac.sampleRate;
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -12; lim.knee.value = 12; lim.ratio.value = 4; lim.attack.value = .02; lim.release.value = .5; lim.connect(ac.destination);
    master = ac.createGain(); master.gain.setValueAtTime(0, n); master.gain.linearRampToValueAtTime(MASTER, n + 4); master.connect(lim);
    /* a long, dark room: noise whose tail loses its highs as it decays */
    const conv = ac.createConvolver(), len = Math.floor(sr * 6), ir = ac.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { const k = i / len, a = .5 - .44 * k; lp += ((rnd() * 2 - 1) - lp) * a; d[i] = lp * Math.pow(1 - k, 3) * 1.6; } }
    conv.buffer = ir;
    const wet = ac.createGain(); wet.gain.value = .55; const dry = ac.createGain(); dry.gain.value = .6;
    conv.connect(wet); wet.connect(master); dry.connect(master);
    const bus = ac.createGain(); bus.connect(conv); bus.connect(dry);
    T.audio = { ctx: ac, bus, master, reverb: conv, wet, dry, level: MASTER };
    T.emit('audio', T.audio);
  } catch (err) { ac = null; master = null; T.audio = null; }
}
const sndB = $('snd');
sndB.addEventListener('click', () => {
  T.soundOn = !T.soundOn; sndB.textContent = T.soundOn ? 'Sound on' : 'Sound off'; sndB.setAttribute('aria-pressed', T.soundOn);
  if (T.soundOn) { startAudio(); if (master) master.gain.setTargetAtTime(MASTER, ac.currentTime, .5); }
  else if (master) master.gain.setTargetAtTime(0, ac.currentTime, .3);
  T.emit('sound', { on: T.soundOn });
});
document.addEventListener('visibilitychange', () => { if (!ac) return; try { if (document.hidden) ac.suspend(); else if (T.soundOn) ac.resume(); } catch (err) {} });

/* ================= the deep clock: seven ages, then the wheel turns ================= */
let cur = 0, ageStart = 0;
function enterAge(i, at, jump) {
  const A = AGES[i], a = T.age; cur = i;
  a.i = i; a.id = A.id; a.name = A.name; a.duration = A.duration; a.severity = A.severity; a.rock = A.rock; a.boundary = A.boundary; a.next = AGES[(i + 1) % AGES.length].id;
  a.time = at; a.t = at / A.duration; a.phase = phaseAt(A, at);
  if (started) { T.emit('age', { i, id: A.id, name: A.name, jump: !!jump }); say(A.name); }
}
function phaseAt(A, s) { return s < A.bloom ? 'bloom' : s < A.duration - A.dying - A.quiet ? 'life' : s < A.duration - A.quiet ? 'dying' : 'quiet'; }
function setClock(i, at, jump) { ageStart = 0; for (let k = 0; k < i; k++) ageStart += AGES[k].duration; T.clock = ageStart + at; enterAge(i, at, jump); }
function stepClock(ddt) {
  T.clock += ddt;
  let A = AGES[cur], s = T.clock - ageStart;
  if (s >= A.duration) {
    ageStart += A.duration; s -= A.duration;
    let n = cur + 1;
    if (n >= AGES.length) { n = 0; T.pass++; T.clock -= ageStart; ageStart = 0; T.emit('turn', { pass: T.pass }); }
    enterAge(n, s, false); A = AGES[n];
  }
  const a = T.age, ph = phaseAt(A, s);
  a.time = s; a.t = s / A.duration;
  if (ph !== a.phase) { a.phase = ph; if (ph === 'dying') T.emit('dying', { severity: A.severity }); else if (ph === 'quiet') T.emit('quiet', {}); }
  /* the water dims a little through an ending and clears as the next fauna grows in */
  const g = ph === 'dying' ? A.severity : ph === 'quiet' ? A.severity * .8 : 0;
  T.gloom += (g - T.gloom) * clamp(ddt / (g > T.gloom ? 3 : 7));
}
function nextAge() { const A = AGES[cur], s0 = A.duration - A.dying - A.quiet; if (T.age.time < s0) T.clock = ageStart + s0; else T.clock = ageStart + A.duration; idleT = 0; }
{ /* opening: the first age, or mid-history with #awake; an age id in the hash chooses the age (for example #awake-permian) */
  let i = AGES.findIndex(a => hash.includes(a.id)); const named = i >= 0;
  if (i < 0) i = T.awake ? AGES.findIndex(a => a.id === AWAKE_AGE) : 0;
  setClock(i, T.awake ? AWAKE_AT : 0, false); T.opening = { jump: T.awake || named };
}

/* ================= the one gesture: press and hold to remember ================= */
let pressT = 0, pressing = false, holdPtr = null, keyDown = false, idleT = 0;
const rem = { on: false, down: false, min: 0, releaseIn: 0 }, auto = { next: 12 };
let lobbyOn = true;
const ptr = T.pointer, hold = T.hold;
function midSection(out) { out.x = ptr.on ? ptr.x : T.W * .5; out.y = ptr.on ? ptr.y : T.seabedPx + T.sectionH * .3; return out; }
function beginRemember(x, y, isAuto, seconds) {
  if (rem.on) T.emit('release', {});              // strict alternation: every remember is answered by one release
  rem.on = true; rem.down = false; rem.min = isAuto ? 0 : MIN_HOLD; rem.releaseIn = isAuto ? (seconds || AUTO_HOLD) : MIN_HOLD + LINGER;
  hold.on = true; hold.x = x; hold.y = y; hold.auto = !!isAuto;
  T.emit('remember', { x, y, auto: !!isAuto });
}
function endRemember() { if (!rem.on) return; rem.on = false; rem.down = false; hold.on = false; auto.next = 50 + rnd() * 30; T.emit('release', {}); }
function press(x, y) { if (pressing) return; pressing = true; pressT = performance.now(); hold.x = x; hold.y = y; idleT = 0; startAudio(); wake(); }
function pressed() { if (!pressing || rem.down) return; beginRemember(hold.x, hold.y, false); rem.down = true; hintDone(); }   // the press has lasted: remembering begins
function lift() {
  if (!pressing) return; pressing = false; idleT = 0; startAudio();
  if (!rem.down) { beginRemember(hold.x, hold.y, false); hintDone(); }     // a quick tap counts, and is held for it
  rem.down = false; rem.releaseIn = Math.max(0, rem.min) + LINGER;
}
sceneEl.addEventListener('pointerdown', e => {
  ptr.x = e.clientX; ptr.y = e.clientY; ptr.on = true;
  if (holdPtr !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
  holdPtr = e.pointerId; ptr.down = true; try { sceneEl.setPointerCapture(e.pointerId); } catch (err) {}
  press(e.clientX, e.clientY);
});
sceneEl.addEventListener('pointermove', e => { ptr.x = e.clientX; ptr.y = e.clientY; if (e.pointerType === 'mouse' || holdPtr === e.pointerId) ptr.on = true; if (holdPtr === e.pointerId && pressing) { hold.x = e.clientX; hold.y = e.clientY; } });
const up = e => { if (e.pointerId !== holdPtr) return; holdPtr = null; ptr.down = false; if (e.pointerType !== 'mouse') ptr.on = false; if (!keyDown) lift(); };
sceneEl.addEventListener('pointerup', up); sceneEl.addEventListener('pointercancel', up);
sceneEl.addEventListener('pointerleave', e => { if (holdPtr === null) ptr.on = false; });
sceneEl.addEventListener('contextmenu', e => e.preventDefault());
const isCtl = el => el && (el.tagName === 'BUTTON' || el.tagName === 'INPUT' || el.tagName === 'A');
const kp = { x: 0, y: 0 };
addEventListener('keydown', e => {
  if ((e.key === ' ' || e.key === 'Enter') && !isCtl(e.target)) { e.preventDefault(); if (!e.repeat && !keyDown) { keyDown = true; midSection(kp); press(kp.x, kp.y); } }
});
addEventListener('keyup', e => { if ((e.key === ' ' || e.key === 'Enter') && keyDown) { keyDown = false; if (holdPtr === null) lift(); } });
addEventListener('blur', () => { if (keyDown) { keyDown = false; if (holdPtr === null) lift(); } });
function stepRemember(dt) {
  if (rem.on) {
    rem.min -= dt;
    if (!rem.down && (rem.releaseIn -= dt) <= 0) endRemember();
    else hold.on = rem.down || hold.auto || rem.releaseIn > LINGER;       // false through the linger: the finger has gone, the ghosts have not
  }
  /* lobby mode: left alone, now and then one stratum remembers by itself */
  T.lobby = lobbyOn && idleT > LOBBY_AFTER && !pressing;
  if (T.lobby && !rem.on) { if ((auto.next -= dt) <= 0) beginRemember(T.W * (.2 + .6 * rnd()), T.seabedPx + T.sectionH * (.06 + .8 * rnd()), true); }
  else if (!T.lobby && auto.next > 18) auto.next = 8 + rnd() * 10;
  const f = rem.on ? FLOW_HUSH : 1;
  T.flow += (f - T.flow) * (1 - Math.exp(-dt / (f < T.flow ? FLOW_DOWN : FLOW_UP)));
  T.remembering += ((rem.on ? 1 : 0) - T.remembering) * (1 - Math.exp(-dt / (rem.on ? .8 : 1.6)));
  if (T.remembering < 1e-4 && !rem.on) T.remembering = 0;
}

/* ================= the water (2D backdrop on #eco): an ancient sea at dusk ================= */
const ec = $('eco'), ex = ec.getContext('2d');
const grain = document.createElement('canvas'); grain.width = grain.height = 128;
const gx = grain.getContext('2d'), gimg = gx.createImageData(128, 128); let gpat = null, gframe = 0;
const rayC = document.createElement('canvas'); rayC.width = 96; rayC.height = 384;
{ /* one soft shaft of light: cool where it enters, warming and thinning as it falls, gone before the bed */
  const q = rayC.getContext('2d'), v = q.createLinearGradient(0, 0, 0, 384);
  v.addColorStop(0, 'rgba(176,196,226,.9)'); v.addColorStop(.3, 'rgba(178,190,208,.5)'); v.addColorStop(.66, 'rgba(206,186,150,.16)'); v.addColorStop(1, 'rgba(214,180,136,0)');
  q.fillStyle = v; q.fillRect(0, 0, 96, 384); q.globalCompositeOperation = 'destination-in';
  const h = q.createLinearGradient(0, 0, 96, 0); h.addColorStop(0, 'rgba(0,0,0,0)'); h.addColorStop(.3, 'rgba(0,0,0,.45)'); h.addColorStop(.5, 'rgba(0,0,0,1)'); h.addColorStop(.7, 'rgba(0,0,0,.45)'); h.addColorStop(1, 'rgba(0,0,0,0)');
  q.fillStyle = h; q.fillRect(0, 0, 96, 384);
}
const RAYS = [{ x: .07, w: .16, ph: 0, a: .7 }, { x: .23, w: .08, ph: 2.1, a: 1 }, { x: .38, w: .2, ph: 5.2, a: .7 }, { x: .56, w: .07, ph: 4.2, a: 1 }, { x: .69, w: .17, ph: 1.2, a: .8 }, { x: .9, w: .2, ph: 3.3, a: .75 }];
let wt = rnd() * 100, W = 300, H = 300, dpr = 1;
function drawWater() {
  const x = ex, sb = T.seabedPx, hz = T.view.horizonPx, gl = T.gloom, rm = T.remembering;
  x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
  const g = x.createLinearGradient(0, 0, 0, sb);
  g.addColorStop(0, '#05080e'); g.addColorStop(.3, '#09101b'); g.addColorStop(.66, '#0c121b'); g.addColorStop(Math.min(.97, hz / sb), '#0d0f12'); g.addColorStop(1, '#080706');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  /* dusk light pooling down from above: slate-blue, wide and soft */
  const R0 = Math.max(W * .75, sb * 1.25), rg = x.createRadialGradient(W * .5, -sb * .22, 0, W * .5, -sb * .22, R0);
  rg.addColorStop(0, 'rgba(66,92,134,.42)'); rg.addColorStop(.45, 'rgba(40,58,88,.24)'); rg.addColorStop(1, 'rgba(20,30,50,0)');
  x.fillStyle = rg; x.fillRect(0, 0, W, sb);
  /* the umber haze: stirred silt hanging over the bed, warmest a little above the far edge, never a line */
  const hh = sb * .5, h0 = hz - hh, ug = x.createLinearGradient(0, h0, 0, sb);
  const u1 = (hz - sb * .07 - h0) / (sb - h0), u2 = (hz - h0) / (sb - h0);
  ug.addColorStop(0, 'rgba(120,82,46,0)'); ug.addColorStop(u1 * .55, 'rgba(120,82,46,.07)'); ug.addColorStop(u1, 'rgba(142,98,56,.17)'); ug.addColorStop(u2, 'rgba(96,66,40,.1)'); ug.addColorStop(1, 'rgba(40,28,18,0)');
  x.fillStyle = ug; x.fillRect(0, h0, W, sb - h0);
  { const hx = W * (.5 + .06 * Math.sin(wt * .017)), hr = Math.max(W * .55, sb * .9);
    x.save(); x.translate(hx, hz - sb * .05); x.scale(1, .3);
    const wg = x.createRadialGradient(0, 0, 0, 0, 0, hr); wg.addColorStop(0, 'rgba(170,118,66,.13)'); wg.addColorStop(.5, 'rgba(140,96,54,.05)'); wg.addColorStop(1, 'rgba(120,82,46,0)');
    x.fillStyle = wg; x.fillRect(-hr, -hr, hr * 2, hr * 2); x.restore(); }
  /* slow shafts of light */
  x.globalCompositeOperation = 'lighter';
  for (let i = 0; i < RAYS.length; i++) {
    const r = RAYS[i], w = Math.max(90, W * r.w), a = .085 * r.a * (.6 + .4 * Math.sin(wt * .09 + r.ph)) * (1 - .55 * gl);
    x.save(); x.translate(W * r.x + Math.sin(wt * .04 + r.ph) * W * .04, -24); x.rotate(.15 + (r.x - .5) * -.14 + Math.sin(wt * .031 + r.ph) * .035);
    x.globalAlpha = a; x.drawImage(rayC, -w / 2, 0, w, sb * (.9 + .12 * Math.sin(r.ph * 3))); x.restore();
  }
  x.globalAlpha = 1;
  /* remembering: the water warms by a breath, and the hand on the glass glows amber */
  if (rm > .003) { x.fillStyle = `rgba(240,194,122,${.022 * rm})`; x.fillRect(0, 0, W, sb); }
  if ((ptr.on && near) || rem.on) {
    const px = rem.on ? hold.x : ptr.x, py = Math.min(rem.on ? hold.y : ptr.y, sb + 40), r = 60 + 60 * rm, a = (ptr.down ? .05 : .028) + .07 * rm * (hold.on ? 1 : .5);
    const gg = x.createRadialGradient(px, py, 0, px, py, r); gg.addColorStop(0, `rgba(240,200,140,${a})`); gg.addColorStop(1, 'rgba(240,194,122,0)'); x.fillStyle = gg; x.fillRect(px - r, py - r, r * 2, r * 2);
  }
  x.globalCompositeOperation = 'source-over';
  /* the bed recedes into darkness: the backdrop keeps it dark so the seabed surface (3D) owns its light */
  const dg = x.createLinearGradient(0, hz - sb * .02, 0, sb); dg.addColorStop(0, 'rgba(5,4,4,0)'); dg.addColorStop(.5, 'rgba(5,4,4,.5)'); dg.addColorStop(1, 'rgba(5,4,4,.72)');
  x.fillStyle = dg; x.fillRect(0, hz - sb * .02, W, sb - hz + sb * .02);
  /* an ending: the water dims a little */
  if (gl > .003) { x.fillStyle = `rgba(3,4,7,${.34 * gl})`; x.fillRect(0, 0, W, sb); }
  /* fine film grain */
  if (!gpat || (!reduce && gframe % 4 === 0)) { const d = gimg.data; for (let i = 0; i < d.length; i += 4) { const v = rnd() * 255; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; } gx.putImageData(gimg, 0, 0); gpat = x.createPattern(grain, 'repeat'); }
  gframe++;
  if (gpat) { x.globalCompositeOperation = 'screen'; x.globalAlpha = .03; x.fillStyle = gpat; x.fillRect(0, 0, W, sb + 2); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; }
}

/* ================= the 3D world (#fac): scene, camera, bloom, shared materials ================= */
const THREE = T.THREE, fcv = $('fac');
let glassM = null, softM = null, hpU = null;
function initThree() {
  const R = new THREE.WebGLRenderer({ canvas: fcv, antialias: true, alpha: false, powerPreference: 'high-performance' });
  R.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); R.setClearColor(0x000000, 1);
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(FOV, 1, 1, 200), ADD = THREE.AdditiveBlending;
  const c2 = document.createElement('canvas'); c2.width = c2.height = 64; const q = c2.getContext('2d'), gr = q.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = gr; q.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c2);
  const vs = 'varying vec3 vN;varying vec3 vV;void main(){vN=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(position,1.0);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}';
  /* crisp shell: light gathers at the silhouette; uF adds a faint face-on film for broad flat shells */
  glassM = new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color(T.palette.bone) }, uI: { value: 1 }, uP: { value: 2.6 }, uF: { value: 0 } }, transparent: true, depthWrite: false, blending: ADD, side: THREE.DoubleSide, vertexShader: vs,
    fragmentShader: 'uniform vec3 uC;uniform float uI;uniform float uP;uniform float uF;varying vec3 vN;varying vec3 vV;void main(){float f=pow(1.0-abs(dot(normalize(vN),normalize(vV))),uP)+uF;gl_FragColor=vec4(uC*f*uI,1.0);}' });
  /* soft shell: brightens toward the rim, then dissolves at the very edge (large luminous bodies) */
  softM = new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color(T.palette.bone) }, uI: { value: .5 } }, transparent: true, depthWrite: false, blending: ADD, side: THREE.DoubleSide, vertexShader: vs,
    fragmentShader: 'uniform vec3 uC;uniform float uI;varying vec3 vN;varying vec3 vV;void main(){float x=1.0-abs(dot(normalize(vN),normalize(vV)));float f=pow(x,2.4)*pow(max(1.0-x,0.0),0.7)*3.2;gl_FragColor=vec4(uC*f*uI,1.0);}' });
  const mk = (base, c, I) => { const m = base.clone(); m.uniforms.uC.value = new THREE.Color(c === undefined ? T.palette.bone : c); m.uniforms.uI.value = I === undefined ? 1 : I; return m; };
  T.glass = (c, I) => mk(glassM, c, I);
  T.softGlass = (c, I) => mk(softM, c, I === undefined ? .5 : I);
  T.line = (c, o) => new THREE.LineBasicMaterial({ color: c === undefined ? T.palette.bone : c, transparent: true, opacity: o === undefined ? .6 : o, blending: ADD, depthWrite: false });
  T.sprite = (c, o) => new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: c === undefined ? T.palette.bone : c, transparent: true, opacity: o === undefined ? .6 : o, blending: ADD, depthWrite: false }));
  T.points = (c, size, o) => new THREE.PointsMaterial({ map: tex, color: c === undefined ? T.palette.bone : c, size: size || .08, transparent: true, opacity: o === undefined ? 1 : o, blending: ADD, depthWrite: false });
  let comp = null, bloom = null;
  try {
    if (THREE.EffectComposer && THREE.UnrealBloomPass) {
      comp = new THREE.EffectComposer(R); comp.addPass(new THREE.RenderPass(sc, cam));
      bloom = new THREE.UnrealBloomPass(new THREE.Vector2(256, 256), BLOOM.strength, BLOOM.radius, BLOOM.threshold); comp.addPass(bloom);
      hpU = bloom.highPassUniforms || null; if (hpU && hpU.smoothWidth) hpU.smoothWidth.value = BLOOM.knee;   // soft knee: nothing under threshold blooms, full bloom from threshold + knee
    }
  } catch (err) { comp = null; bloom = null; }
  T.scene = sc; T.camera = cam; T.renderer = R; T.composer = comp; T.bloom = bloom; T.tex = tex;
  ptr.origin = new THREE.Vector3(); ptr.dir = new THREE.Vector3(0, 0, -1);
}
let threeOK = false;
if (THREE) { try { initThree(); threeOK = true; } catch (err) { console.error('[Tank] WebGL is not available:', err); } }
if (!threeOK) { ptr.origin = { x: 0, y: 0, z: 0 }; ptr.dir = { x: 0, y: 0, z: -1 }; }
if (!threeOK) hintEl.textContent = 'The water is dark: this browser could not light the tank. Reloading may help.';   // never a blank page: water, stone and an honest line

/* framing. The eye is level and looks straight at the glass (a shift lens: verticals stay vertical, and the plane of the
   front glass, z = 0, has one scale everywhere). It stands a little above the bed, so the bed's front edge (y 0, z 0) is seen
   from ELEV degrees above and falls on the row seabedPx; the bed recedes above that row, the section lies below it. */
function layout() {
  const V = T.view, B = T.bounds, tn = Math.tan(FOV * Math.PI / 360);
  const ppu0 = Math.min(W / FRONT_MIN, T.seabedPx / WATER_H), D = H / (2 * tn * ppu0), eye = D * Math.tan(ELEV * Math.PI / 180);
  V.ppu0 = ppu0; V.dist = D; V.eye = eye; V.focal = ppu0 * D; V.eyePx = T.seabedPx - eye * ppu0;
  V.horizonPx = T.seabedPx - eye * ppu0 * FAR_K / (1 + FAR_K);
  T.front = W / ppu0; T.narrow = T.front < 9;
  B.zFar = -FAR_K * D; B.zNear = -0.5; B.zBack = -clamp(.47 * T.front, 4.5, 7.5);
  B.top = T.seabedPx / ppu0 - .3;
}
T.bounds.xMax = z => .485 * T.W * (T.view.dist - (z || 0)) / T.view.focal;                       // half the visible width at depth z, less a small margin
T.bounds.topAt = z => T.view.eye + (T.view.eyePx / T.view.focal) * (T.view.dist - (z || 0)) - .3;    // the highest visible y at depth z, less a small margin
let swaying = !reduce;
function updateCamera() {
  const V = T.view;
  V.cx = swaying ? SWAY_X * Math.sin(T.rt * .07) : 0; V.cy = V.eye + (swaying ? SWAY_Y * Math.sin(T.rt * .05 + 1.3) : 0);
  V.px = W * .5 + V.cx * V.ppu0; V.py = T.seabedPx - V.cy * V.ppu0;       // the principal point: chosen so the plane z = 0 never moves on screen
  if (threeOK) {
    const cam = T.camera; cam.position.set(V.cx, V.cy, V.dist);
    cam.setViewOffset(W, H, W * .5 - V.px + zoom.x, H * .5 - V.py + zoom.y, W / zoom.k, H / zoom.k);
    cam.updateMatrixWorld();
  }
  if (ptr.on) { const o = ptr.origin, d = ptr.dir; o.x = V.cx; o.y = V.cy; o.z = V.dist; T.unproject(ptr.x, ptr.y, 0, d); d.x -= o.x; d.y -= o.y; d.z -= o.z; const l = Math.hypot(d.x, d.y, d.z) || 1; d.x /= l; d.y /= l; d.z /= l; }
}

/* ================= #rock (strata.js draws the section) and #frame (the vessel overlay) ================= */
const rkc = $('rock'), rkx = rkc.getContext('2d'), frc = $('frame'), frx = frc.getContext('2d');
function standIn() {   // no strata.js yet: a plain dark section in the ages' first-pass colours, so the layout can be judged
  if (T.strata) return;
  const x = rkx, sb = T.seabedPx, h = T.sectionH; x.clearRect(0, 0, W, H);
  let y = sb, th = h * .3;
  for (let k = 0; k < 14 && y < sb + h; k++) {
    const A = AGES[((cur - k) % AGES.length + AGES.length) % AGES.length], y1 = Math.min(sb + h, k === 13 ? sb + h : y + th);
    const g = x.createLinearGradient(0, y, 0, y1); g.addColorStop(0, A.rock.base); g.addColorStop(1, A.rock.bands[1]); x.fillStyle = g; x.fillRect(0, y, W, y1 - y + 1);
    x.fillStyle = A.boundary.color; x.globalAlpha = .7; if (k) x.fillRect(0, y, W, Math.max(1, A.boundary.weight * 2)); x.globalAlpha = 1;
    y = y1; th *= .72;
  }
  const sh = x.createLinearGradient(0, sb, 0, sb + h); sh.addColorStop(0, 'rgba(4,5,8,.34)'); sh.addColorStop(1, 'rgba(4,5,8,.62)'); x.fillStyle = sh; x.fillRect(0, sb, W, h + 1);
  x.fillStyle = 'rgba(230,214,186,.2)'; x.fillRect(0, sb, W, 1);
}
function redraw() {
  frc.width = Math.round(W * dpr); frc.height = Math.round(H * dpr); frx.setTransform(dpr, 0, 0, dpr, 0, 0); frx.clearRect(0, 0, W, H);
  let drawn = 0;
  for (let i = 0; i < mods.length; i++) if (mods[i].frame && !mods[i].__dead) { frx.save(); call(mods[i], 'frame', frx, W, H, T); frx.restore(); drawn++; }
  if (!drawn) {   // no vessel yet: a plain slate band where the plinth will stand
    const top = H - T.plinth, sh = frx.createLinearGradient(0, top - 40, 0, top); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.5)'); frx.fillStyle = sh; frx.fillRect(0, top - 40, W, 40);
    const b = frx.createLinearGradient(0, top, 0, H); b.addColorStop(0, '#1a2029'); b.addColorStop(.1, '#141920'); b.addColorStop(1, '#090c11'); frx.fillStyle = b; frx.fillRect(0, top, W, T.plinth);
    frx.fillStyle = 'rgba(190,206,228,.16)'; frx.fillRect(0, top, W, 1);
  }
  standIn();
}

/* ================= size ================= */
function size() {
  const w = sceneEl.clientWidth || 1, h = sceneEl.clientHeight || 1, d = Math.min(devicePixelRatio || 1, 2);
  if (w === W && h === H && d === dpr && started) return;
  W = T.W = w; H = T.H = h; dpr = T.dpr = d;
  ec.width = Math.round(W * d); ec.height = Math.round(H * d); ex.setTransform(d, 0, 0, d, 0, 0); gpat = null;
  rkc.width = Math.round(W * d); rkc.height = Math.round(H * d); rkx.setTransform(d, 0, 0, d, 0, 0);    // cleared by the resize: strata repaints in its resize()
  T.plinth = Math.round(clamp(H * .085, 52, 104)); document.documentElement.style.setProperty('--pl', T.plinth + 'px');
  const Hs = H - T.plinth, frac = lerp(SECTION_TALL, SECTION_WIDE, sstep(.62, 1.4, W / H));
  T.sectionH = Math.round(Hs * frac); T.seabedPx = Hs - T.sectionH;
  layout();
  if (threeOK) {
    T.renderer.setPixelRatio(d); T.renderer.setSize(W, H, false);
    if (T.composer) { T.composer.setPixelRatio(d); T.composer.setSize(W, H); }
    T.camera.aspect = W / H;
  }
  updateCamera();
  if (started) { for (let i = 0; i < mods.length; i++) call(mods[i], 'resize', T); redraw(); }
}

/* ================= simulation step (once per sub-step) ================= */
function step(dt) {
  T.t += dt;
  stepRemember(dt);
  T.ddt = dt * T.flow;
  const was = cur;
  stepClock(T.ddt);
  for (let i = 0; i < mods.length; i++) if (mods[i].update) call(mods[i], 'update', dt, T);
  if (was !== cur && !T.strata) standIn();
}

/* ================= developer mode ================= */
let fpsN = 0, fpsT = 0, fps = 0, devT = 0, taps = [];
const devEl = $('dev'), spB = $('dspeed'), readEl = $('dread');
function setSpeed(v) { T.speed = v; spB.textContent = v === 1 ? 'Play at 10x' : 'Back to 1x'; spB.setAttribute('aria-pressed', v > 1); }
function setDev(on, announce) {
  T.dev = on; devEl.hidden = !on; if (!on) setSpeed(1);
  try { localStorage.setItem('strataDev', on ? '1' : '0'); } catch (err) {}
  if (announce) note(on ? 'Developer mode on' : 'Developer mode off');
  T.emit('dev', { on });
}
function devRemember() { idleT = 0; beginRemember(T.W * .5, T.seabedPx + T.sectionH * .5, true, 10); }
spB.addEventListener('click', () => setSpeed(T.speed === 1 ? 10 : 1));
$('dnext').addEventListener('click', nextAge);
$('drem').addEventListener('click', devRemember);
addEventListener('keydown', e => {
  if (!T.dev || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === 't' || e.key === 'T') setSpeed(T.speed === 1 ? 10 : 1); else if (e.key === 'n' || e.key === 'N') nextAge(); else if (e.key === 'r' || e.key === 'R') devRemember();
});
$('mark').addEventListener('pointerdown', e => { e.stopPropagation(); const n = performance.now(); taps = taps.filter(x => n - x < 1800); taps.push(n); if (taps.length >= 3) { taps = []; setDev(!T.dev, true); } wake(); });
function devRead() {
  const a = T.age;
  let s = `${T.speed}x · flow ${T.flow.toFixed(2)} · ${a.name} ${a.phase} ${Math.floor(a.time)}/${a.duration} s · turn ${T.pass + 1} · ${fps} fps${rem.on ? ' · remembering' : ''}${T.lobby ? ' · lobby' : ''}`;
  for (let i = 0; i < mods.length; i++) {
    const m = mods[i]; let st = '';
    if (m.__errs) st = 'error in ' + m.__where + (m.__dead ? ' (stopped)' : ''); else if (m.stats) { try { st = m.stats(); } catch (err) { st = 'stats failed'; } }
    if (st !== '' && st != null) s += ` · ${m.name}: ${st}`;
  }
  readEl.textContent = s;
}

/* ================= loop ================= */
let last = 0;
function frame(now) {
  const real = Math.max(0, (now - last) / 1000), rdt = Math.min(.05, real); last = now; T.rt += rdt; idleT += real; wt += rdt;
  if (pressing && !rem.down && now - pressT >= HOLD_AFTER * 1000) pressed();   // wall clock, so a hold is a hold at any frame rate
  updateCamera();
  for (let i = 0, n = T.speed; i < n; i++) { T.drawing = i === n - 1; step(rdt); }
  drawWater();
  if (threeOK) { if (T.composer) T.composer.render(); else T.renderer.render(T.scene, T.camera); }
  fpsN++; fpsT += real; if (fpsT >= 1) { fps = Math.round(fpsN / fpsT); fpsN = 0; fpsT = 0; }
  if (T.dev && (devT -= rdt) <= 0) { devT = .25; devRead(); }
  requestAnimationFrame(frame);
}
function start() {
  if (started) return; started = true;
  for (let i = 0; i < mods.length; i++) call(mods[i], 'init', T);
  for (let i = 0; i < mods.length; i++) call(mods[i], 'resize', T);
  redraw();
  let saved = false; try { saved = localStorage.getItem('strataDev') === '1'; } catch (err) {}
  if (hash.includes('dev') || saved) setDev(true, false);
  T.emit('age', { i: T.age.i, id: T.age.id, name: T.age.name, jump: T.opening.jump }); say(T.age.name);
  wake(); last = performance.now(); requestAnimationFrame(frame);
}

/* test helpers (see API.md) */
const D = T.debug;
D.run = (sec, dt) => { dt = dt || 1 / 30; const n = Math.round(sec / dt); for (let i = 0; i < n; i++) { T.drawing = i === n - 1; idleT += dt; step(dt); } return +T.clock.toFixed(2); };
D.idle = sec => { idleT = sec === undefined ? LOBBY_AFTER + 1 : sec; if (sec === undefined) auto.next = Math.min(auto.next, 1); };
D.age = (id, at) => { const i = typeof id === 'number' ? id : AGES.findIndex(a => a.id === id); if (i < 0) return null; idleT = 0; setClock(i, at || 0, true); if (!T.strata) standIn(); return T.age.id; };
D.next = nextAge;
D.lobby = on => { lobbyOn = !!on; idleT = 0; return lobbyOn; };   // tests: keep the tank from remembering by itself
D.remember = (yFrac, sec) => { idleT = 0; beginRemember(T.W * .5, T.seabedPx + T.sectionH * (yFrac === undefined ? .5 : yFrac), true, sec || 10); };
D.release = endRemember;
D.hush = hush;                                              // clear the stage word and its queue (screenshots after debug.run)
D.sway = on => { swaying = !!on && !reduce; updateCamera(); };
/* close-up for studies: magnify the 3D layer k times about the css point (x, y); hides the section, which cannot follow. No arguments: back */
D.zoom = (x, y, k) => {
  if (x === undefined) { zoom.k = 1; zoom.x = zoom.y = 0; rkc.style.visibility = ''; }
  else { zoom.k = k || 3; zoom.x = x - W / (2 * zoom.k); zoom.y = y - H / (2 * zoom.k); rkc.style.visibility = 'hidden'; }
  updateCamera(); return zoom.k;
};
D.bloom = (th, st, ra, kn) => { if (!T.bloom) return null; if (th !== undefined) T.bloom.threshold = th; if (st !== undefined) T.bloom.strength = st; if (ra !== undefined) T.bloom.radius = ra; if (kn !== undefined && hpU) hpU.smoothWidth.value = kn; return [T.bloom.threshold, T.bloom.strength, T.bloom.radius]; };

if (window.ResizeObserver) new ResizeObserver(size).observe(sceneEl); else addEventListener('resize', size);
size();
})();
