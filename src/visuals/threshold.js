/* SyberLabs: the threshold, the homepage's one sequence (src/home/). The coda of the film "Construct Possibility",
   computed live in the browser: a cloud of points gathers into the name SyberLabs, lets go and pours into the Aizawa
   attractor, falls into one point, and the point travels along the line until it lands as the period of
   "Construct possibility.", which is the page's own text. Then the name, Enter and the founder's line come up.

   The attractor is computed here, from its equations, by fourth-order Runge-Kutta, from seeds a hair apart, with the
   parameters in AIZAWA. The name is drawn once off screen in the site's typeface and the points are scattered over
   its ink. Nothing is a stored picture or a video.

   The words are in the page before this runs and stay there: without JavaScript, without WebGL or with reduced motion
   they stand alone (src/home/home.css). The sequence plays on each visit and lasts about eleven seconds; a press, a
   tap or a key ends it at once on the finished page. Afterwards the canvas keeps a faint halo round the period.

   mount(home) returns false where it cannot play, and the page is then shown as it is. */
const root = typeof window !== 'undefined' ? window : globalThis;

// Aizawa, as in the film's coda: a = 0.95, b = 0.7, c = 0.6, d = 3.5, e = 0.25, f = 0.1.
export const AIZAWA = {
  dt: 0.012, start: [0.1, 0, 0], axes: [0, 2, 1],
  f: (x, y, z, o) => { const a = 0.95, b = 0.7, c = 0.6, d = 3.5, e = 0.25, g = 0.1; o[0] = (z - b) * x - d * y; o[1] = d * x + (z - b) * y; o[2] = c + a * z - z * z * z / 3 - (x * x + y * y) * (1 + e * z) + g * z * x * x * x; },
};
const STRANDS = 14, BURN = 600;

// When each part happens, in seconds from the start. The name gathers (to `named`) and holds; the cloud pours into
// the attractor (to `poured`) and stays; it falls into a point (to `fallen`) as the line comes in behind it, and the
// point lands on the period (`landed`). The rest of the page comes up by `rest`.
export const TIME = { named: 1.7, letgo: 2.5, poured: 4.6, fall: 7.6, fallen: 9.0, landed: 10.1, rest: 11.3 };

function prng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const clamp = x => (x < 0 ? 0 : x > 1 ? 1 : x);
const ease = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const span = (t, a, b) => clamp((t - a) / (b - a));

// The attractor as `count` points inside the unit ball: STRANDS paths, each from a seed a hair from the last.
export function trace(form, count) {
  const out = new Float32Array(count * 3), per = Math.ceil(count / STRANDS), rand = prng(23);
  const k1 = [0, 0, 0], k2 = [0, 0, 0], k3 = [0, 0, 0], k4 = [0, 0, 0], h = form.dt;
  let n = 0, cx = 0, cy = 0, cz = 0;
  for (let s = 0; s < STRANDS && n < count; s++) {
    let x = form.start[0] + (rand() - 0.5) * 0.02, y = form.start[1] + (rand() - 0.5) * 0.02, z = form.start[2] + (rand() - 0.5) * 0.02;
    for (let i = -BURN; i < per && n < count; i++) {
      form.f(x, y, z, k1);
      form.f(x + k1[0] * h / 2, y + k1[1] * h / 2, z + k1[2] * h / 2, k2);
      form.f(x + k2[0] * h / 2, y + k2[1] * h / 2, z + k2[2] * h / 2, k3);
      form.f(x + k3[0] * h, y + k3[1] * h, z + k3[2] * h, k4);
      x += h / 6 * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]); y += h / 6 * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]); z += h / 6 * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]);
      if (i < 0) continue;   // the first steps only bring the path onto the attractor
      out[n * 3] = x; out[n * 3 + 1] = y; out[n * 3 + 2] = z; cx += x; cy += y; cz += z; n++;
    }
  }
  cx /= n; cy /= n; cz /= n;
  let far = 0;
  for (let i = 0; i < n; i++) { const dx = out[i * 3] - cx, dy = out[i * 3 + 1] - cy, dz = out[i * 3 + 2] - cz; far = Math.max(far, dx * dx + dy * dy + dz * dz); }
  const k = 1 / Math.sqrt(far || 1), [ax, ay, az] = form.axes, p = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    p[0] = (out[i * 3] - cx) * k; p[1] = (out[i * 3 + 1] - cy) * k; p[2] = (out[i * 3 + 2] - cz) * k;
    out[i * 3] = p[ax]; out[i * 3 + 1] = p[ay]; out[i * 3 + 2] = p[az];
  }
  return out;
}

// The name as `count` points: the letters are drawn once, off screen, and points are scattered over their ink.
// x runs from about -1 to 1 across the name.
function letters(count, text, font) {
  const out = new Float32Array(count * 3), W = 1000, H = 240, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = font;
  const wide = g.measureText(text).width;
  g.fillText(text, W / 2, H / 2 + 8);
  const data = g.getImageData(0, 0, W, H).data, ink = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (data[(y * W + x) * 4 + 3] > 140) ink.push(x, y);
  if (!ink.length) return null;
  const rand = prng(11), half = Math.max(1, wide / 2);
  for (let i = 0; i < count; i++) {
    const j = (rand() * (ink.length / 2) | 0) * 2;
    out[i * 3] = (ink[j] + rand() - W / 2) / half;
    out[i * 3 + 1] = (ink[j + 1] + rand() - H / 2) / half;   // y grows downward, as on the screen
    out[i * 3 + 2] = (rand() - 0.5) * 0.04;
  }
  return out;
}

const VERT = `
attribute vec3 aDust, aWord, aAttr; attribute vec2 aSeed;
uniform float uA, uB, uC, uFade, uTime, uYaw, uPitch, uSize, uCore, uHalo, uWordR, uAttrR, uDotR, uDotSize;
uniform vec2 uCentre, uDot, uView;
varying float vGlow, vWarm, vCore, vHalo, vDim;
float h(float n) { return fract(sin(n) * 43758.5453); }
void main() {
  float s = aSeed.y;
  float ka = clamp(uA * 1.5 - s * 0.5, 0.0, 1.0); ka = ka * ka * (3.0 - 2.0 * ka);
  vec3 word = mix(aDust, aWord, ka) * uWordR;
  // the attractor turns; the name does not
  float kb = clamp(uB * 1.55 - h(s * 5.3) * 0.55, 0.0, 1.0); kb = kb * kb * (3.0 - 2.0 * kb);
  float yaw = uYaw * kb, pitch = uPitch * kb, cy = cos(yaw), sy = sin(yaw), cp = cos(pitch), sp = sin(pitch);
  vec3 p = aAttr;
  p = vec3(p.x * cy + p.z * sy, p.y, p.z * cy - p.x * sy);
  p = vec3(p.x, p.y * cp - p.z * sp, p.z * cp + p.y * sp);
  float near = 1.0 / (1.0 - p.z * 0.32);
  vec3 attr = vec3(p.x * near, -p.y * near, p.z) * uAttrR;
  float mid = 1.0 - abs(2.0 * kb - 1.0);   // on the way from the name to the attractor a point swings wide
  vec3 q = mix(word, attr, kb) + mid * 0.36 * uAttrR * vec3(sin(s * 41.0 + uTime), cos(s * 29.0), sin(s * 17.0 - uTime));
  vec2 xy = uCentre + q.xy;
  // the fall: every point goes into a small disk round the point, and a few stay a little outside it as a halo
  float kc = clamp(uC * 1.6 - h(s * 3.1) * 0.6, 0.0, 1.0); kc = kc * kc * (3.0 - 2.0 * kc);
  float halo = step(0.975, h(s * 11.3));
  float ang = h(s * 7.7) * 6.2831853, rad = sqrt(h(s * 2.9));
  float reach = mix(max(0.0, uDotR - uDotSize * 0.5) * rad, uDotR * (1.1 + 1.5 * rad * rad), halo);
  xy = mix(xy, uDot + reach * vec2(cos(ang), sin(ang)), kc);
  gl_Position = vec4(xy.x / uView.x * 2.0 - 1.0, 1.0 - xy.y / uView.y * 2.0, 0.0, 1.0);
  float size = uSize * mix(1.0, near, kb) * (0.75 + 0.6 * s);
  gl_PointSize = mix(size, mix(uDotSize, max(uSize, uDotSize * 0.9), halo), kc);
  float head = fract(aSeed.x * 46.0 - uTime * 0.22);
  vGlow = mix(0.62, 0.22 + 0.78 * pow(head, 5.0), kb) + 0.5 * mid;
  vGlow = mix(vGlow, mix(1.6, 0.35, halo), kc);
  vWarm = step(0.982, s) * (1.0 - kc);
  vCore = mix(1.0, mix(uCore, 0.0, halo), kc);
  vHalo = halo * kc * uHalo * (1.0 - rad * 0.8);
  // as the cloud falls in, each point gives less light, so the gathering point is bright without blowing out
  vDim = uFade * mix(1.0, 0.22, kc * (1.0 - halo));
}`;
const FRAG = `
precision mediump float;
uniform float uAlpha;
varying float vGlow, vWarm, vCore, vHalo, vDim;
void main() {
  vec2 d = gl_PointCoord - 0.5; float r = dot(d, d);
  if (r > 0.25) discard;
  float a = smoothstep(0.25, 0.02, r);
  vec3 c = mix(vec3(0.008, 0.592, 0.871), vec3(0.298, 0.753, 0.961), clamp(vGlow, 0.0, 1.0));
  c = mix(c, vec3(0.945, 0.965, 0.976), clamp(vGlow * vGlow * vGlow, 0.0, 1.0) * 0.85);
  c = mix(c, vec3(0.988, 0.451, 0.302), vWarm);
  c *= a * (uAlpha * (0.3 + vGlow) * vCore * vDim + vHalo * 0.018);
  gl_FragColor = vec4(c, max(c.r, max(c.g, c.b)));
}`;

export function mount(home) {
  const line = home.querySelector('.home-line'), name = home.querySelector('.home-name');
  const later = [...home.querySelectorAll('.home-enter, .home-founder')];
  if (!line || !name) return false;
  if (root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  const canvas = document.createElement('canvas');
  canvas.className = 'home-field'; canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: 'low-power' });
  if (!gl) return false;
  const small = Math.min(root.innerWidth, root.innerHeight) < 700, COUNT = small ? 40000 : 76000;

  const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
  const vs = shader(gl.VERTEX_SHADER, VERT), fs = shader(gl.FRAGMENT_SHADER, FRAG), prog = gl.createProgram();
  if (!vs || !fs) return false;
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
  gl.useProgram(prog);
  const U = n => gl.getUniformLocation(prog, n);
  const u = Object.fromEntries(['uA', 'uB', 'uC', 'uFade', 'uTime', 'uYaw', 'uPitch', 'uSize', 'uCore', 'uHalo', 'uWordR', 'uAttrR', 'uDotR', 'uDotSize', 'uCentre', 'uDot', 'uView', 'uAlpha'].map(n => [n, U(n)]));
  const attrib = (name, data, size) => {
    const loc = gl.getAttribLocation(prog, name), b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
  };
  const seed = new Float32Array(COUNT * 2), rand = prng(3);
  for (let i = 0; i < COUNT; i++) { seed[i * 2] = i / COUNT; seed[i * 2 + 1] = rand(); }
  attrib('aSeed', seed, 2);
  // before the name: a loose drift of points, wider than tall, thinning toward its edge
  const dust = new Float32Array(COUNT * 3), gauss = () => Math.sqrt(-2 * Math.log(rand() || 1e-9)) * Math.cos(2 * Math.PI * rand());
  for (let i = 0; i < COUNT; i++) { dust[i * 3] = gauss() * 0.62; dust[i * 3 + 1] = gauss() * 0.26; dust[i * 3 + 2] = gauss() * 0.2; }
  attrib('aDust', dust, 3);
  gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);

  const words = [name, line, ...later];
  const show = (el, o) => { el.style.opacity = o >= 1 ? '' : o.toFixed(3); el.style.visibility = o <= 0 ? 'hidden' : ''; };
  let W = 0, H = 0, dpr = 1, cx = 0, cy = 0, wordR = 100, attrR = 100;
  let state = 'wait', raf = 0, last = 0, t = 0, yaw = 0.6, pitch = 0.2;
  let trackFrom = 0.05, trackTo = -0.014;   // the line's letter spacing, in em, as it comes in and when it is set

  // Where the period of the line is, from the page itself: the last character's box, and the ink of "." in the line's
  // own font inside it. The point lands there and the page's own period takes its place.
  const probe = document.createElement('canvas').getContext('2d');
  function period() {
    const node = [...line.childNodes].reverse().find(n => n.nodeType === 3 && n.textContent.trim());
    if (!node) return null;
    const text = node.textContent, at = text.lastIndexOf('.');
    if (at < 0) return null;
    const range = document.createRange(); range.setStart(node, at); range.setEnd(node, at + 1);
    const box = range.getClientRects()[0];
    if (!box) return null;
    const cs = getComputedStyle(line);
    probe.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const m = probe.measureText('.'), asc = m.fontBoundingBoxAscent ?? parseFloat(cs.fontSize) * 0.92;
    const base = box.top + asc;
    const r = (m.actualBoundingBoxRight + m.actualBoundingBoxLeft) / 2 || parseFloat(cs.fontSize) * 0.06;
    return { x: box.left + (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2, y: base - (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2, r, left: box.left - line.getBoundingClientRect().left };
  }

  function layout() {
    const vw = root.innerWidth, vh = root.innerHeight;
    dpr = Math.min(root.devicePixelRatio || 1, 2);
    if (vw !== W || vh !== H) { W = vw; H = vh; canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); gl.viewport(0, 0, canvas.width, canvas.height); }
    const lb = line.getBoundingClientRect();
    cx = vw / 2; cy = Math.min(Math.max(lb.top + lb.height / 2, vh * 0.3), vh * 0.62);
    wordR = Math.min(vw * 0.42, 520);
    attrR = Math.min(vw * 0.4, vh * 0.34, 340);
    gl.uniform2f(u.uView, W, H); gl.uniform2f(u.uCentre, cx, cy);
    gl.uniform1f(u.uWordR, wordR); gl.uniform1f(u.uAttrR, attrR);
    gl.uniform1f(u.uSize, Math.max(1.5, Math.min(2.6, attrR / 110)) * dpr);
    gl.uniform1f(u.uAlpha, small ? 0.6 : 0.48);
    if (state === 'done') rest();
  }

  // One frame of the sequence at time t.
  function paint() {
    const tr = trackFrom + (trackTo - trackFrom) * ease(span(t, TIME.fall - 0.2, TIME.landed + 0.2));
    line.style.letterSpacing = `${tr.toFixed(4)}em`;
    const dot = period();
    const fall = span(t, TIME.fall, TIME.fallen), go = ease(span(t, TIME.fallen - 0.35, TIME.landed));
    // the point gathers a little larger than the period and shrinks to its size as it lands
    const r = dot ? dot.r : 6, dx = dot ? cx + (dot.x - cx) * go : cx, dy = dot ? cy + (dot.y - cy) * go : cy;
    const dotR = r * (1.7 - 0.7 * go);
    gl.uniform1f(u.uFade, ease(span(t, 0, 0.9))); gl.uniform1f(u.uA, span(t, 0.1, TIME.named)); gl.uniform1f(u.uB, span(t, TIME.letgo, TIME.poured)); gl.uniform1f(u.uC, fall);
    gl.uniform1f(u.uTime, t); gl.uniform1f(u.uYaw, yaw); gl.uniform1f(u.uPitch, pitch);
    gl.uniform2f(u.uDot, dx, dy); gl.uniform1f(u.uDotR, dotR); gl.uniform1f(u.uDotSize, Math.max(2, dotR * 0.9) * dpr);
    // after landing the drawn point gives way to the page's period, and a faint halo stays
    const land = span(t, TIME.landed, TIME.landed + 0.45);
    gl.uniform1f(u.uCore, 1 - land); gl.uniform1f(u.uHalo, ease(span(t, TIME.fallen - 0.4, TIME.landed)));
    // the line comes in from the left behind the point; its period shows as the point lands on it
    if (dot) {
      const soft = parseFloat(getComputedStyle(line).fontSize) * 0.45;
      const edge = t < TIME.landed ? (dot.left - 2) * ease(span(t, TIME.fall + 0.4, TIME.landed - 0.15)) : dot.left + dot.r * 4 + soft * land;
      line.style.setProperty('--home-edge', `${edge.toFixed(1)}px`);
      line.style.setProperty('--home-soft', `${soft.toFixed(1)}px`);
    }
    show(line, span(t, TIME.fall + 0.3, TIME.fall + 0.6));
    show(name, ease(span(t, TIME.landed - 0.1, TIME.landed + 0.9)));
    for (const el of later) show(el, ease(span(t, TIME.landed + 0.4, TIME.rest)));
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, COUNT);
  }
  // The finished page: the words as they are, and the halo round the period.
  function rest() {
    line.style.letterSpacing = ''; line.style.removeProperty('--home-edge'); line.style.removeProperty('--home-soft');
    for (const el of words) { el.style.opacity = ''; el.style.visibility = ''; }
    const dot = period();
    if (!dot) { canvas.hidden = true; return; }
    gl.uniform1f(u.uC, 1); gl.uniform1f(u.uFade, 1); gl.uniform1f(u.uCore, 0); gl.uniform1f(u.uHalo, 1); gl.uniform1f(u.uB, 1);
    gl.uniform2f(u.uDot, dot.x, dot.y); gl.uniform1f(u.uDotR, dot.r); gl.uniform1f(u.uDotSize, Math.max(2, dot.r * 0.9) * dpr);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, COUNT);
  }
  function finish() {
    if (state === 'done') return;
    state = 'done'; root.cancelAnimationFrame(raf);
    home.classList.remove('home--play'); home.classList.add('home--done');
    removeEventListener('pointerdown', finish, true); removeEventListener('keydown', finish, true);
    rest();
  }
  function frame(now) {
    if (state !== 'play') return;
    raf = root.requestAnimationFrame(frame);
    if (document.hidden) { last = 0; return; }
    const dt = Math.min(last ? (now - last) / 1000 : 0.016, 0.05); last = now;
    t += dt;
    yaw += dt * 0.16 * (t > TIME.letgo ? 1 : 0); pitch = 0.2 + 0.08 * Math.sin(t * 0.3);
    if (t >= TIME.rest) { finish(); return; }
    paint();
  }

  home.classList.add('home--play');
  for (const el of words) show(el, 0);
  home.insertBefore(canvas, home.firstChild);
  addEventListener('pointerdown', finish, true); addEventListener('keydown', finish, true);
  addEventListener('resize', layout);
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); canvas.hidden = true; finish(); });

  // The name is made with the site's own typeface: wait for it once, and then only for a moment.
  const font = '600 176px "Instrument Sans", system-ui, -apple-system, "Segoe UI", sans-serif';
  const ready = document.fonts && document.fonts.load ? Promise.race([document.fonts.load('600 176px "Instrument Sans"'), new Promise(r => setTimeout(r, 900))]).catch(() => {}) : Promise.resolve();
  ready.then(() => {
    if (state !== 'wait') return;
    const word = letters(COUNT, 'SyberLabs', font);
    if (!word) { finish(); return; }
    attrib('aWord', word, 3); attrib('aAttr', trace(AIZAWA, COUNT), 3);
    // the line's tracking tightens as it comes in, unless that would change where it breaks
    line.style.letterSpacing = `${trackFrom}em`; const wide = line.getBoundingClientRect().height;
    line.style.letterSpacing = `${trackTo}em`; if (Math.abs(line.getBoundingClientRect().height - wide) > 1) trackFrom = trackTo;
    layout();
    state = 'play'; t = 0; last = 0;
    raf = root.requestAnimationFrame(frame);
  });
  return true;
}
