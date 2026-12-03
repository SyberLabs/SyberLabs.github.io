// ARENA in a browser: serves the built site (dist/) with the game's live files laid over it, opens
// /psycho-syber/arena/ in headless Chromium, plays a wave, a two-browser duel and a brawl among four, and takes screenshots.
// Run by hand after `pnpm build:site` (CI has no browser):
//   PW_REQUIRE_FROM=/opt/npm-tools/package.json PW_EXECUTABLE=/usr/bin/google-chrome node psycho-syber/test/arena-browser.mjs <outDir> [waves|phone|brawl|duel|all]
// The duel and the brawl run between separate browser contexts on one machine, through the real relay Worker (workers/duel/)
// started here with `wrangler dev` (run `npm ci --prefix deploy` once), or one already running at ARENA_RELAY.
// Exit code 1 if any check fails.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { mkdirSync, existsSync, statSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
const require = createRequire(process.env.PW_REQUIRE_FROM || import.meta.url);
const { chromium } = require('playwright');
const root = resolve('.'), out = process.argv[2] || 'shots', which = process.argv[3] || 'all';
mkdirSync(out, { recursive: true });
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain' };
const server = createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  for (const base of p.startsWith('/psycho-syber/') ? [root, join(root, 'dist')] : [join(root, 'dist'), root]) {
    const f = join(base, p);
    if (existsSync(f) && statSync(f).isFile()) { res.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(await readFile(f)); return; }
  }
  res.writeHead(404); res.end('not found');
}).listen(0);
const BASE = `http://127.0.0.1:${server.address().port}`, URL_ARENA = BASE + '/psycho-syber/arena/';
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--disable-background-networking', '--disable-component-update'] });

let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' · ' + extra : ''}`); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const outside = [];
async function open(ctxOpts, url = URL_ARENA) {
  const { relay: to, ...opts } = ctxOpts;
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, ...opts });
  const page = await ctx.newPage(); page.errors = [];
  if (to) await page.addInitScript(r => { window.__arenaRelay = r; }, to);
  page.on('pageerror', e => page.errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') page.errors.push('console: ' + m.text().slice(0, 300)); });
  page.on('request', r => { if (!r.url().startsWith(BASE) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) outside.push(r.url()); });
  page.on('websocket', w => { if (!to || !w.url().startsWith(to + '/duel/')) outside.push(w.url()); });
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__arena && !document.getElementById('ar-gowave').disabled, null, { timeout: 30000 });
  return page;
}
const state = page => page.evaluate(() => ({ state: __arena.G.state, mode: __arena.G.mode, wave: __arena.G.wave, score: __arena.G.score, hp: __arena.P.hp, form: __arena.P.form, enemies: __arena.enemies.length, run: document.getElementById('ar-stage').classList.contains('run') }));
// advance the game by hand: headless frames are slow, and the rules do not care who calls update()
const step = (page, seconds, each = '') => page.evaluate(([s, src]) => { const f = src ? new Function('A', src) : null; for (let t = 0; t < s; t += 1 / 60) { if (__arena.G.state !== 'play') break; if (f) f(__arena); __arena.update(1 / 60); } }, [seconds, each]);

async function waves(tag, ctxOpts) {
  const page = await open(ctxOpts);
  await page.screenshot({ path: join(out, `arena-${tag}-title.png`) });
  const metrics = await page.evaluate(() => { const st = document.getElementById('ar-stage').getBoundingClientRect(), hd = document.querySelector('.sy-header').getBoundingClientRect(), c = document.getElementById('ar-c'); const small = [...document.querySelectorAll('#ar-stage *')].filter(e => e.childNodes.length && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).map(e => e.id || e.className); return { stageTop: st.top, headerBottom: hd.bottom, cw: c.width, ch: c.height, small, h1: document.querySelectorAll('h1').length, overflow: document.documentElement.scrollWidth - innerWidth }; });
  check(`${tag}: the stage starts under the header`, Math.abs(metrics.stageTop - metrics.headerBottom) < 2, JSON.stringify(metrics));
  check(`${tag}: no text in the stage is set below 12px`, metrics.small.length === 0, metrics.small.join(','));
  check(`${tag}: one h1, and no sideways scroll`, metrics.h1 === 1 && metrics.overflow <= 0);
  await page.click('#ar-gowave');
  await page.waitForFunction(() => __arena.G.state === 'play');
  let s = await state(page);
  check(`${tag}: Waves starts a game that covers the screen`, s.state === 'play' && s.mode === 'wave' && s.run, JSON.stringify(s));
  // stand still, aim at whatever is nearest and fire both weapons, changing form every two seconds
  await step(page, 4);
  await page.screenshot({ path: join(out, `arena-${tag}-play.png`) });
  await step(page, 45, `const P = A.P, e = A.enemies.find(e => !e.dead && e.spawnT <= 0); P.hp = 100;
    if (e) { const dx = e.pos.x - P.pos.x, dy = e.pos.y + e.h * 0.5 - (P.pos.y + 1.5), dz = e.pos.z - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(dy, Math.hypot(dx, dz)); A.In.mFire = true; } else A.In.mFire = false;
    if (Math.floor(A.G.time / 2) !== Math.floor((A.G.time - 1 / 60) / 2)) A.In.swapPressed = true;`);
  s = await state(page);
  check(`${tag}: enemies die, the score rises and a wave is cleared`, s.score > 0 && (s.wave >= 2 || s.state === 'pick'), JSON.stringify(s));
  if (s.state === 'pick') { await page.screenshot({ path: join(out, `arena-${tag}-pick.png`) }); await page.click('#ar-picks .pick'); await page.waitForFunction(() => __arena.G.state === 'play'); }
  await page.evaluate(() => __arena.pause());
  await page.screenshot({ path: join(out, `arena-${tag}-pause.png`) });
  s = await state(page);
  check(`${tag}: Pause keeps the whole screen, says Paused and offers Restart`, s.state === 'pause' && s.run && await page.evaluate(() => document.getElementById('ar-pause-lede').textContent === 'Paused.' && !document.getElementById('ar-restart').hidden));
  await page.click('#ar-quit');
  const back = await page.evaluate(() => ({ run: document.getElementById('ar-stage').classList.contains('run'), state: __arena.G.state, header: document.querySelector('.sy-header').getBoundingClientRect().height > 0 && getComputedStyle(document.documentElement).overflow !== 'hidden', privacy: !!document.querySelector('a[href="/privacy/"]') }));
  check(`${tag}: Leave the game brings back the page, its header and the privacy link`, !back.run && back.state === 'menu' && back.header && back.privacy, JSON.stringify(back));
  await page.evaluate(() => { __arena.startRun("wave"); __arena.P.inv = 0; __arena.hurtPlayer(500); });
  await step(page, 0.2);
  s = await state(page);
  check(`${tag}: health at zero ends the game`, s.state === 'dead', JSON.stringify(s));
  await page.screenshot({ path: join(out, `arena-${tag}-dead.png`) });
  check(`${tag}: no errors in the page`, page.errors.length === 0, page.errors.join(' | '));
  await page.context().close();
}

// The duel goes through the relay (workers/duel/). The test runs the real Worker with `wrangler dev` and points the
// two pages at it; only a page served from this machine may be pointed anywhere but its own site.
let relay = process.env.ARENA_RELAY || '', worker = null;
async function startRelay() {
  if (relay) return;
  const port = 8700 + Math.floor(Math.random() * 200);
  worker = spawn(resolve('deploy/node_modules/.bin/wrangler'), ['dev', '--config', 'workers/duel/wrangler.toml', '--port', String(port), '--ip', '127.0.0.1', '--var', 'ORIGINS:' + BASE], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
  await new Promise((done, fail) => { const t = setTimeout(() => fail(new Error('wrangler dev did not start; run `npm ci --prefix deploy` first')), 90000); const on = d => { if (String(d).includes('Ready on')) { clearTimeout(t); done(); } }; worker.stdout.on('data', on); worker.stderr.on('data', on); worker.on('exit', () => fail(new Error('wrangler dev stopped'))); });
  relay = `ws://127.0.0.1:${port}`;
}
const player = (opts = {}, url) => open({ ...opts, relay }, url);
const dstate = page => page.evaluate(() => ({ state: __arena.G.state, mode: __arena.G.mode, seat: __arena.D.seat, form: __arena.P.form, phase: __arena.D.phase, round: __arena.D.round, score: __arena.D.score.join(':'), hp: __arena.P.hp, open: !!__arena.D.ws && __arena.D.ws.readyState === 1, run: document.getElementById('ar-stage').classList.contains('run'), said: document.getElementById('ar-duel-status').textContent }));
const until = (page, fn, ms = 20000) => page.waitForFunction(fn, null, { timeout: ms }).then(() => true, () => false);

async function duel() {
  const tag = 'duel';
  const a = await player();
  await a.click('#ar-goduel');
  check(`${tag}: nothing is connected until a button is pressed`, await a.evaluate(() => !__arena.D.ws));
  await a.click('#ar-duel-make');
  await until(a, () => /^[A-HJ-NP-Z2-9]{6}$/.test(document.getElementById('ar-duel-code').textContent));
  const code = await a.textContent('#ar-duel-code'), link = await a.inputValue('#ar-duel-invite');
  check(`${tag}: Start a duel shows a six-character code and a link that carries it`, /^[A-HJ-NP-Z2-9]{6}$/.test(code) && link === URL_ARENA + '#j=' + code, `${code} ${link}`);
  await a.screenshot({ path: join(out, 'arena-duel-code.png') });

  const c = await player();
  await c.click('#ar-goduel'); await c.fill('#ar-duel-in', 'ZZZ222'); await c.click('#ar-duel-answer');
  await until(c, () => /No duel has that code/.test(document.getElementById('ar-duel-status').textContent), 8000);
  check(`${tag}: a code nobody started is refused in words`, /No duel has that code/.test(await c.textContent('#ar-duel-status')), await c.textContent('#ar-duel-status'));
  await c.fill('#ar-duel-in', 'hello'); await c.click('#ar-duel-answer');
  check(`${tag}: text that is not a code is not sent`, /six letters and digits/.test(await c.textContent('#ar-duel-status')));

  const b = await player({}, link);
  const got = await b.evaluate(() => ({ state: __arena.G.state, got: !document.getElementById('ar-duel-got').hidden, code: document.getElementById('ar-duel-got-code').textContent, ws: !!__arena.D.ws }));
  check(`${tag}: opening the link shows the code and connects nothing until Join is pressed`, got.state === 'duel' && got.got && got.code === code && !got.ws, JSON.stringify(got));
  await b.click('#ar-duel-accept');
  await Promise.all([a, b].map(p => until(p, () => __arena.G.mode === 'duel' && __arena.G.state === 'play', 30000)));
  let sa = await dstate(a), sb = await dstate(b);
  check(`${tag}: both browsers are in round one, one as Psycho and one as Syber`, sa.round === 1 && sb.round === 1 && sa.form !== sb.form && sa.seat === 0 && sb.seat === 1, JSON.stringify([sa, sb]));
  check(`${tag}: the address bar no longer holds the code`, !(await b.evaluate(() => location.hash)));

  await c.fill('#ar-duel-in', code.toLowerCase().replace(/(...)/, '$1 ')); await c.click('#ar-duel-answer');
  await until(c, () => /already has two players/.test(document.getElementById('ar-duel-status').textContent), 8000);
  check(`${tag}: a third player is told the duel is full`, /already has two players/.test(await c.textContent('#ar-duel-status')), await c.textContent('#ar-duel-status'));
  await c.context().close();

  // the relay runs the countdown in real time; the pages' own frames are slow, so the test also steps them by hand
  const advance = s => Promise.all([a, b].map(p => step(p, s)));
  const live = async () => { await Promise.all([a, b].map(p => until(p, () => __arena.D.phase === 'live' || __arena.G.state === 'duelend', 15000))); await advance(0.3); await sleep(250); await advance(0.2); };
  await live();
  const seen = await a.evaluate(() => { const r = __arena.D.rival; return r ? { buf: __arena.D.buf.length, phase: __arena.D.phase } : null; });
  check(`${tag}: the relay starts the round and each side receives the other's position`, !!seen && seen.buf > 0 && seen.phase === 'live', JSON.stringify(seen));
  await a.screenshot({ path: join(out, 'arena-duel-live.png') });

  // a duel does not pause: the panel says so, has no Restart, and positions keep going out from under it
  const before = await b.evaluate(() => { __arena.pause(); return __arena.D.seq; });
  await sleep(2500);
  const held = await b.evaluate(() => ({ state: __arena.G.state, seq: __arena.D.seq, text: document.getElementById('ar-pause-lede').textContent, restart: document.getElementById('ar-restart').hidden, back: document.getElementById('ar-resume').textContent }));
  check(`${tag}: the panel in a duel says the duel goes on, and it does`, held.state === 'pause' && held.seq > before && /does not pause/.test(held.text) && held.restart && held.back === 'Back to the duel', JSON.stringify({ ...held, before }));
  await b.click('#ar-resume');

  // whoever is Psycho stands next to the other and fires at their feet until the relay ends the round
  const fight = async () => {
    const fa = await a.evaluate(() => __arena.P.form), hunter = fa === 0 ? a : b, prey = fa === 0 ? b : a;
    const at = await prey.evaluate(() => ({ x: __arena.P.pos.x, y: __arena.P.pos.y, z: __arena.P.pos.z }));
    await hunter.evaluate(p => { const A = __arena; A.P.pos.set(p.x + 3, p.y, p.z); A.P.vel.set(0, 0, 0); }, at);
    await step(hunter, 0.1); await step(prey, 0.1); await sleep(250); await step(hunter, 0.2);
    for (let i = 0; i < 60; i++) {
      const done = await hunter.evaluate(() => { const A = __arena; if (A.D.phase !== 'live') return true; const r = A.D.rival; if (!r) return true; const P = A.P, dx = r.pos.x - P.pos.x, dy = r.pos.y + 0.2 - (P.pos.y + 1.5), dz = r.pos.z - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(dy, Math.hypot(dx, dz)); P.vel.set(0, 0, 0); A.fireRocket(); return false; });
      if (done) break; await step(hunter, 0.4); await sleep(80); await step(prey, 0.1); await sleep(80);
    }
    return { hunter, prey };
  };
  const first = await fight();
  sa = await dstate(a); sb = await dstate(b);
  check(`${tag}: the relay ends the round when health runs out, and both browsers have its score`, sa.phase === 'end' && sb.phase === 'end' && sa.score === sb.score && /^(1:0|0:1)$/.test(sa.score) && (await first.prey.evaluate(() => __arena.P.hp)) === 0, JSON.stringify([sa.score, sb.score, sa.phase, sb.phase]));

  await live();
  // a connection that drops: the page takes its seat back with the token the relay gave it
  await b.evaluate(() => __arena.D.ws.close());
  const back = await until(b, () => !!__arena.D.ws && __arena.D.ws.readyState === 1 && __arena.D.retry === 0 && __arena.D.token, 8000);
  sa = await dstate(a); sb = await dstate(b);
  check(`${tag}: a dropped connection comes back to the same seat and the same round`, back && sb.seat === 1 && sb.round === 2 && sa.round === 2 && sb.state === 'play' && sa.state === 'play' && sb.phase === 'live', JSON.stringify([sa, sb]));

  for (let round = 2; round <= 9; round++) {
    if (await a.evaluate(() => __arena.G.state === 'duelend' || __arena.D.over)) break;
    await live(); if (await a.evaluate(() => __arena.D.over)) break;
    await fight(); await advance(0.2); await sleep(300);
  }
  for (let i = 0; i < 8 && !(await a.evaluate(() => __arena.G.state === 'duelend')); i++) { await advance(1); await sleep(150); }
  await Promise.all([a, b].map(p => until(p, () => __arena.G.state === 'duelend', 20000)));
  sa = await dstate(a); sb = await dstate(b);
  const [x, y] = sa.score.split(':').map(Number);
  check(`${tag}: the duel ends at five rounds with the same score in both browsers`, sa.state === 'duelend' && sb.state === 'duelend' && sa.score === sb.score && Math.max(x, y) === 5, JSON.stringify([sa.score, sb.score, sa.state, sb.state]));
  await a.screenshot({ path: join(out, 'arena-duel-end.png') });
  await b.click('#ar-de-again');
  await Promise.all([a, b].map(p => until(p, () => __arena.G.state === 'play' && __arena.D.round === 1, 20000)));
  sa = await dstate(a); sb = await dstate(b);
  check(`${tag}: either player's rematch starts round one again`, sa.round === 1 && sb.round === 1 && sa.score === '0:0' && sa.state === 'play' && sb.state === 'play', JSON.stringify([sa.score, sa.state, sb.state]));

  // a player who leaves: the other is told at once and gets the page back
  await b.evaluate(() => __arena.pause()); await b.click('#ar-quit');
  const told = await until(a, () => __arena.G.state === 'duel' && /left the duel/.test(document.getElementById('ar-duel-status').textContent), 6000);
  sa = await dstate(a);
  check(`${tag}: when one player leaves, the other is told and gets the page back`, told && !sa.run && !sa.open, JSON.stringify(sa));
  check(`${tag}: no errors in either page`, a.errors.length + b.errors.length === 0, [...a.errors, ...b.errors].join(' | '));
  await b.context().close();

  // the same page starts another duel; this time the second player types the code and then vanishes
  await a.click('#ar-duel-make');
  await until(a, () => { const t = document.getElementById('ar-duel-code').textContent; return /^[A-HJ-NP-Z2-9]{6}$/.test(t) && !document.getElementById('ar-duel-wait').hidden && __arena.D.code === t; });
  const code2 = await a.evaluate(() => __arena.D.code);
  const d = await player({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await d.click('#ar-goduel'); await d.screenshot({ path: join(out, 'arena-duel-phone-panel.png') });
  await d.fill('#ar-duel-in', code2.toLowerCase()); await d.click('#ar-duel-answer');
  const both = (await Promise.all([a, d].map(p => until(p, () => __arena.G.mode === 'duel' && __arena.G.state === 'play', 30000)))).every(Boolean);
  check(`${tag}: a second duel starts from the same page, joined by a typed code on a phone-sized screen`, code2 !== code && both, `${code} ${code2}`);
  await d.context().close();
  const gone = await until(a, () => __arena.G.state === 'duel' && /left the duel/.test(document.getElementById('ar-duel-status').textContent), 25000);
  check(`${tag}: a player who vanishes is given twelve seconds, then the other is told`, gone, JSON.stringify(await dstate(a)));
  await a.context().close();

  // the relay itself, asked from outside a page: only the site's own origin is let in, and one address cannot open duels without end
  const knock = (path, origin) => new Promise(done => { const ws = new WebSocket(relay + path, origin === null ? undefined : { headers: { Origin: origin } }); const t = setTimeout(() => { done('silent'); ws.close(); }, 5000); ws.onmessage = e => { clearTimeout(t); const m = JSON.parse(e.data); done(m[0] === 'e' ? m[1] : m[0]); ws.close(); }; ws.onerror = () => { clearTimeout(t); done('refused'); }; });
  const strangers = await Promise.all([knock('/duel/new', 'https://evil.example'), knock('/duel/new', BASE + '.evil.example'), knock('/duel/new', null), knock('/duel/join/' + code2, 'https://evil.example')]);
  check(`${tag}: the relay refuses a request that does not come from the site's own pages`, strangers.every(r => r === 'refused'), strangers.join(' '));
  const flood = []; for (let i = 0; i < 9; i++) flood.push(await knock('/duel/new', BASE));
  check(`${tag}: the relay stops one address from opening duels without end`, flood[0] === 'w' && flood.includes('busy') && flood.lastIndexOf('w') < flood.indexOf('busy'), flood.join(' '));
}

// The brawl goes through the same relay: three pages in one lobby, a fourth that joins while a match is on, and a
// match played to its end. One page is Psycho from the start and does the knocking out.
async function brawl() {
  const tag = 'brawl';
  const bstate = page => page.evaluate(() => { const A = __arena, B = A.B; return { state: A.G.state, mode: A.G.mode, kind: A.D.kind, seat: A.D.seat, form: A.P.form, phase: B.phase, mask: B.mask, ko: B.ko.join(''), out: B.out.join(''), dead: B.dead, hp: A.P.hp, rivals: B.rv.filter(r => r && r.rival && !r.rival.dead).length, open: !!A.D.ws && A.D.ws.readyState === 1, run: document.getElementById('ar-stage').classList.contains('run'), said: document.getElementById('ar-brawl-status').textContent }; });
  const roster = page => page.evaluate(() => [...document.querySelectorAll('#ar-brawl-roster li')].map(li => li.textContent));
  const a = await player();
  await a.click('#ar-gobrawl');
  check(`${tag}: nothing is connected until a button is pressed`, await a.evaluate(() => !__arena.D.ws));
  await a.click('#ar-brawl-make');
  await until(a, () => /^[A-HJ-NP-Z2-9]{6}$/.test(document.getElementById('ar-brawl-code').textContent) && document.querySelectorAll('#ar-brawl-roster li').length === 1);
  const code = await a.textContent('#ar-brawl-code'), link = await a.inputValue('#ar-brawl-invite');
  // (the relay lets one address open six rooms a minute, and `wrangler dev` remembers the count between runs: a run
  // started within a minute of a duel run's last check is refused here, and the page's words say so)
  check(`${tag}: Open a lobby shows a six-character code and a link that carries it`, /^[A-HJ-NP-Z2-9]{6}$/.test(code) && link === URL_ARENA + '#b=' + code, `${code} ${link} ${await a.textContent('#ar-brawl-status')}`);
  check(`${tag}: one player is listed and cannot start a match alone`, (await roster(a)).join('|') === 'Player 1 (you)' && await a.isDisabled('#ar-brawl-go'), (await roster(a)).join('|'));

  const b = await player({}, link);
  const got = await b.evaluate(() => ({ state: __arena.G.state, got: !document.getElementById('ar-brawl-got').hidden, code: document.getElementById('ar-brawl-got-code').textContent, ws: !!__arena.D.ws }));
  check(`${tag}: opening the link shows the code and connects nothing until Join is pressed`, got.state === 'brawl' && got.got && got.code === code && !got.ws, JSON.stringify(got));
  await b.click('#ar-brawl-accept');
  // the third player types the code into the Duel panel: the relay says the room is a brawl and the page shows its lobby
  const c = await player();
  await c.click('#ar-goduel'); await c.fill('#ar-duel-in', code.toLowerCase()); await c.click('#ar-duel-answer');
  await Promise.all([a, b, c].map(p => until(p, () => __arena.B.mask === 7 && document.querySelectorAll('#ar-brawl-roster li').length === 3)));
  let s = await Promise.all([a, b, c].map(bstate));
  check(`${tag}: three players are in one lobby, in seats 0, 1 and 2, and each page lists them`, s.every((x, i) => x.state === 'brawl' && x.kind === 'brawl' && x.seat === i && x.mask === 7) && (await roster(c)).join('|') === 'Player 1|Player 2|Player 3 (you)' && !(await a.isDisabled('#ar-brawl-go')), JSON.stringify(s.map(x => [x.state, x.kind, x.seat, x.mask])));
  check(`${tag}: the address bar no longer holds the code`, !(await b.evaluate(() => location.hash)));
  await a.screenshot({ path: join(out, 'arena-brawl-lobby.png') });

  // any player starts the match; the relay runs the countdown in real time and the pages are also stepped by hand
  await b.click('#ar-brawl-go');
  const all = [a, b, c], advance = async (pages, sec) => { for (const p of pages) await step(p, sec); };
  await Promise.all(all.map(p => until(p, () => __arena.G.mode === 'brawl' && __arena.G.state === 'play', 30000)));
  await Promise.all(all.map(p => until(p, () => __arena.B.phase === 'live', 15000)));
  for (let i = 0; i < 4; i++) { await advance(all, 0.3); await sleep(200); }
  s = await Promise.all(all.map(bstate));
  check(`${tag}: any player starts the match; all three are in it, with the forms the relay gave and two rivals each`, s.every(x => x.state === 'play' && x.mode === 'brawl' && x.phase === 'live' && x.rivals === 2 && x.hp === 100) && s.map(x => x.form).join('') === '101', JSON.stringify(s.map(x => [x.state, x.phase, x.form, x.rivals])));
  const spots = await Promise.all(all.map(p => p.evaluate(() => Math.round(__arena.P.pos.x) + ',' + Math.round(__arena.P.pos.z))));
  check(`${tag}: each player starts at a place of their own`, new Set(spots).size === 3, spots.join(' '));
  await a.screenshot({ path: join(out, 'arena-brawl-live.png') });

  // a brawl does not pause either
  const before = await c.evaluate(() => { __arena.pause(); return __arena.D.seq; });
  await sleep(1500);
  const held = await c.evaluate(() => ({ state: __arena.G.state, seq: __arena.D.seq, text: document.getElementById('ar-pause-lede').textContent, restart: document.getElementById('ar-restart').hidden, back: document.getElementById('ar-resume').textContent }));
  check(`${tag}: the panel in a brawl says the brawl goes on, and it does`, held.state === 'pause' && held.seq > before && /brawl does not pause/.test(held.text) && held.restart && held.back === 'Back to the brawl', JSON.stringify({ ...held, before }));
  await c.click('#ar-resume');

  // the Psycho player stands next to another and fires at their feet until the relay calls a knockout
  const knockOut = async (hunter, prey, seat) => {
    for (let i = 0; i < 60 && !(await prey.evaluate(() => !__arena.B.dead && __arena.B.phase === 'live' && __arena.G.state === 'play')); i++) { if (await prey.evaluate(() => __arena.B.phase !== 'live')) return 'over'; await step(prey, 0.2); await sleep(150); }
    const at = await prey.evaluate(() => ({ x: __arena.P.pos.x, y: __arena.P.pos.y, z: __arena.P.pos.z }));
    const was = await hunter.evaluate(([p, k]) => { const A = __arena; A.P.pos.set(p.x + 3, p.y, p.z); A.P.vel.set(0, 0, 0); return A.B.out[k]; }, [at, seat]);
    for (let i = 0; i < 90; i++) {
      await step(prey, 0.1); await sleep(70);
      const st = await hunter.evaluate(([k, n]) => { const A = __arena, B = A.B; if (B.phase !== 'live') return 'over'; if (B.out[k] > n) return 'out'; const rv = B.rv[k], r = rv && rv.rival; if (!r || r.dead) return 'wait'; const P = A.P, dx = r.pos.x - P.pos.x, dy = r.pos.y + 0.2 - (P.pos.y + 1.5), dz = r.pos.z - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(dy, Math.hypot(dx, dz)); P.vel.set(0, 0, 0); A.fireRocket(); return 'fire'; }, [seat, was]);
      if (st === 'out' || st === 'over') return st;
      await step(hunter, 0.4); await sleep(70);
    }
    return 'timeout';
  };
  // The player is back three seconds after the knockout, and a page hears of it a moment after the relay calls it,
  // so each page notes what it saw while the test was looking elsewhere: that it was out, and the fewest rivals it drew.
  await Promise.all(all.map(p => p.evaluate(() => { const seen = window.__seen = { out: false, hp: -1, least: 9 }; setInterval(() => { const A = __arena, B = A.B; if (B.dead && !seen.out) { seen.out = true; seen.hp = A.P.hp; } seen.least = Math.min(seen.least, B.rv.filter(r => r && r.rival && !r.rival.dead).length); }, 25); })));
  const formC = await c.evaluate(() => __arena.P.form), first = await knockOut(b, c, 2);
  await Promise.all(all.map(p => until(p, () => __arena.B.out[2] === 1, 4000))); await sleep(120);
  s = await Promise.all(all.map(bstate)); const seen = await Promise.all(all.map(p => p.evaluate(() => window.__seen)));
  check(`${tag}: the relay calls the knockout: one for the player who made it, on every page, and the other is out of play`, first === 'out' && s.every(x => x.ko === '010000' && x.out === '001000') && seen[2].out && seen[2].hp === 0 && seen[0].least === 1 && seen[1].least === 1 && !seen[0].out, JSON.stringify([first, ...s.map(x => [x.ko, x.out]), seen]));
  await c.screenshot({ path: join(out, 'arena-brawl-out.png') });
  const backIn = await until(c, () => !__arena.B.dead, 8000);
  for (let i = 0; i < 4; i++) { await advance(all, 0.3); await sleep(200); }
  s = await Promise.all(all.map(bstate));
  check(`${tag}: three seconds later the player is back in the other form, with full health, and the others see them`, backIn && s[2].form === 1 - formC && s[2].hp === 100 && s[0].rivals === 2 && s[1].rivals === 2, JSON.stringify(s.map(x => [x.form, x.hp, x.rivals, x.dead])));

  // a fourth player opens the link while the match is on, after one player has broken five blocks of the ziggurat
  await b.evaluate(() => { for (let i = 0; i < 5; i++) { const k = __arena.blk[i * 7]; __arena.destroyBlock(k.x, k.y, k.z, false); } });
  await advance([b], 0.2); await sleep(300); await advance([a, c], 0.3);
  const d = await player({}, link); await d.click('#ar-brawl-accept');
  const inPlay = await until(d, () => __arena.G.mode === 'brawl' && __arena.G.state === 'play' && !__arena.B.dead, 20000);
  for (let i = 0; i < 5; i++) { await advance([a, b, c, d], 0.3); await sleep(200); }
  const sd = await bstate(d), blocks = await Promise.all([a, d].map(p => p.evaluate(() => { let n = 0; for (let i = 0; i < __arena.vox.length; i++) n += __arena.vox[i]; return { now: n, built: __arena.blk.length }; })));
  s = await Promise.all(all.map(bstate));
  check(`${tag}: a player who joins late enters the match with the score so far and three rivals`, inPlay && sd.seat === 3 && sd.phase === 'live' && sd.ko === '010000' && sd.out === '001000' && sd.rivals === 3 && s.every(x => x.mask === 15 && x.rivals === 3), JSON.stringify([sd, s.map(x => [x.mask, x.rivals])]));
  check(`${tag}: and sees the blocks already broken`, blocks[0].now < blocks[0].built && blocks[1].now === blocks[0].now, JSON.stringify(blocks));
  const apart = await Promise.all([a, b, c, d].map(p => p.evaluate(() => [__arena.P.pos.x, __arena.P.pos.z])));
  check(`${tag}: and starts away from the other three`, apart.slice(0, 3).every(q => Math.hypot(q[0] - apart[3][0], q[1] - apart[3][1]) > 6), JSON.stringify(apart.map(q => q.map(Math.round))));
  await d.screenshot({ path: join(out, 'arena-brawl-four.png') });

  // a connection that drops comes back to the same seat; a player who leaves frees theirs and the others play on
  await a.evaluate(() => __arena.D.ws.close());
  const back = await until(a, () => !!__arena.D.ws && __arena.D.ws.readyState === 1 && __arena.D.retry === 0 && __arena.D.token, 8000);
  await advance([a], 0.2); let sa = await bstate(a);
  check(`${tag}: a dropped connection comes back to the same seat in the same match`, back && sa.seat === 0 && sa.state === 'play' && sa.phase === 'live' && sa.ko === '010000', JSON.stringify(sa));
  await d.evaluate(() => __arena.pause()); await d.click('#ar-quit');
  const freed = (await Promise.all(all.map(p => until(p, () => __arena.B.mask === 7, 6000)))).every(Boolean);
  s = await Promise.all(all.map(bstate));
  check(`${tag}: when one of four leaves, the other three play on`, freed && s.every(x => x.state === 'play' && x.phase === 'live') && (await d.evaluate(() => __arena.G.state)) === 'menu', JSON.stringify(s.map(x => [x.state, x.phase, x.mask])));
  await d.context().close();

  // to the end: the first to eight knockouts wins, and every page shows the same board
  let last = '';
  for (let n = 0; n < 12; n++) { last = await knockOut(b, c, 2); if (last === 'over' || last === 'timeout') break; await advance(all, 0.1); }
  for (let i = 0; i < 12 && !(await a.evaluate(() => __arena.G.state === 'brawlend')); i++) { await advance(all, 1); await sleep(150); }
  await Promise.all(all.map(p => until(p, () => __arena.G.state === 'brawlend', 20000)));
  s = await Promise.all(all.map(bstate));
  const heads = await Promise.all(all.map(p => p.textContent('#ar-h1'))), board = await a.evaluate(() => [...document.querySelectorAll('#ar-be-board li')].map(li => li.textContent));
  check(`${tag}: the match ends at eight knockouts with the same board on every page`, s.every(x => x.state === 'brawlend' && x.ko === '080000' && x.out === '008000') && heads.join('|') === 'Player 2 wins|Victory|Player 2 wins' && /^Player 2 · 8 knockouts/.test(board[0]) && board.length === 3, JSON.stringify([last, s.map(x => [x.state, x.ko, x.out]), heads, board]));
  await b.screenshot({ path: join(out, 'arena-brawl-end.png') });
  await c.click('#ar-be-again');
  await Promise.all(all.map(p => until(p, () => __arena.G.state === 'play' && __arena.B.phase === 'live', 20000)));
  s = await Promise.all(all.map(bstate));
  const fresh = await a.evaluate(() => { let n = 0; for (let i = 0; i < __arena.vox.length; i++) n += __arena.vox[i]; return n === __arena.blk.length; });
  check(`${tag}: any player starts the next match: the score is zero, the forms have traded and the arena is whole`, s.every(x => x.state === 'play' && x.ko === '000000' && x.out === '000000') && s.map(x => x.form).join('') === '010' && fresh, JSON.stringify(s.map(x => [x.state, x.ko, x.form])));

  // down to one player: the match stops and the lobby stays open for the code
  await b.evaluate(() => __arena.pause()); await b.click('#ar-quit');
  await c.evaluate(() => __arena.pause()); await c.click('#ar-quit');
  const alone = await until(a, () => __arena.G.state === 'brawl' && /match stopped/.test(document.getElementById('ar-brawl-status').textContent) && !document.getElementById('ar-brawl-lobby').hidden, 8000);
  sa = await bstate(a);
  check(`${tag}: with one player left the match stops and the lobby stays open`, alone && sa.open && !sa.run && sa.mask === 1 && (await roster(a)).join('|') === 'Player 1 (you)' && await a.isDisabled('#ar-brawl-go'), JSON.stringify(sa));
  check(`${tag}: no errors in any page`, a.errors.length + b.errors.length + c.errors.length === 0, [...a.errors, ...b.errors, ...c.errors].join(' | '));
  await b.context().close(); await c.context().close();

  // the same code lets a new player in, here on a phone-sized screen, by typing it
  const e = await player({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await e.screenshot({ path: join(out, 'arena-brawl-phone-title.png') });
  await e.click('#ar-gobrawl'); await e.fill('#ar-brawl-in', code.toLowerCase().replace(/(...)/, '$1 ')); await e.click('#ar-brawl-answer');
  const two = await until(e, () => __arena.B.mask === 3 && document.querySelectorAll('#ar-brawl-roster li').length === 2);
  await e.screenshot({ path: join(out, 'arena-brawl-phone-lobby.png') });
  const fits = await e.evaluate(() => document.documentElement.scrollWidth - innerWidth <= 0);
  await e.click('#ar-brawl-go');
  const both = (await Promise.all([a, e].map(p => until(p, () => __arena.G.mode === 'brawl' && __arena.G.state === 'play', 30000)))).every(Boolean);
  check(`${tag}: a new player joins the same lobby by typing the code on a phone-sized screen, and starts a match`, two && fits && both && (await e.evaluate(() => __arena.D.seat)) === 1, JSON.stringify(await bstate(e)));
  await Promise.all([a, e].map(p => until(p, () => __arena.B.phase === 'live', 15000))); await advance([a, e], 0.5); await sleep(300); await advance([e], 0.3);
  await e.screenshot({ path: join(out, 'arena-brawl-phone-play.png') });
  await e.context().close(); await a.context().close();

  // the welcome says which kind of room a code belongs to, so a duel's code typed into the Brawl panel joins the duel
  const x = await player(); await x.click('#ar-goduel'); await x.click('#ar-duel-make');
  await until(x, () => /^[A-HJ-NP-Z2-9]{6}$/.test(document.getElementById('ar-duel-code').textContent));
  const dcode = await x.textContent('#ar-duel-code'), y = await player();
  await y.click('#ar-gobrawl'); await y.fill('#ar-brawl-in', dcode); await y.click('#ar-brawl-answer');
  const crossed = (await Promise.all([x, y].map(p => until(p, () => __arena.G.mode === 'duel' && __arena.G.state === 'play', 30000)))).every(Boolean);
  check(`${tag}: a duel's code typed into the Brawl panel joins the duel`, crossed && (await y.evaluate(() => __arena.D.kind + ' ' + __arena.D.panel + ' ' + __arena.D.seat)) === 'duel duel 1', await y.evaluate(() => __arena.D.kind + ' ' + __arena.D.panel + ' ' + __arena.D.seat + ' ' + __arena.G.state));
  check(`${tag}: no errors in those two pages`, x.errors.length + y.errors.length === 0, [...x.errors, ...y.errors].join(' | '));
  await x.context().close(); await y.context().close();

  // the relay itself: a brawl is opened only from the site's own pages, and a seventh player is told the lobby is full
  const ask = (path, origin) => new Promise(done => { const ws = new WebSocket(relay + path, { headers: { Origin: origin } }); const t = setTimeout(() => { done({ ws, m: ['silent'] }); }, 5000); ws.onmessage = ev => { clearTimeout(t); done({ ws, m: JSON.parse(ev.data) }); }; ws.onerror = () => { clearTimeout(t); done({ ws, m: ['refused'] }); }; });
  const stranger = await ask('/duel/brawl', 'https://evil.example');
  const opened = await ask('/duel/brawl', BASE), seats = [opened]; let full = null;
  if (opened.m[0] === 'w') { for (let i = 0; i < 5; i++) seats.push(await ask('/duel/join/' + opened.m[3], BASE)); full = await ask('/duel/join/' + opened.m[3], BASE); }
  check(`${tag}: the relay refuses a brawl from another site, seats six players and tells a seventh the lobby is full`, stranger.m[0] === 'refused' && seats.length === 6 && seats.every((x, i) => x.m[0] === 'w' && x.m[2] === i && x.m[6] === 1) && full && full.m.join(',') === 'e,full,1', JSON.stringify([stranger.m, seats.map(x => x.m.slice(0, 3)), full && full.m]));
  for (const x of [stranger, ...seats, full]) if (x) try { x.ws.close(); } catch (err) { }
}

if (which === 'all' || which === 'waves') await waves('desktop', {});
if (which === 'all' || which === 'phone') await waves('phone', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
// the brawl runs before the duel, whose last check uses up the relay's allowance of new rooms for a minute
if (which === 'all' || which === 'brawl' || which === 'duel') {
  await startRelay();
  try { if (which !== 'duel') await brawl(); if (which !== 'brawl') await duel(); } finally { if (worker) worker.kill(); }
}
check('the page asked nothing of any other site', outside.length === 0, [...new Set(outside)].join(' '));
await browser.close(); server.close();
console.log(failed ? `${failed} check(s) failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
