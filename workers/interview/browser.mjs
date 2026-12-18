// The interview booking in a browser, through the real Worker: serves the built site (dist/), starts this Worker
// with `wrangler dev` (its own empty calendar, mail written to files, nothing sent), and in headless Chromium books
// a time, has six requests race for one time, cancels from the page and cancels from the email's link, at a
// laptop's width and a phone's. Run by hand after `pnpm build:site` and `npm ci --prefix deploy` (CI has no browser):
//   PW_REQUIRE_FROM=/opt/npm-tools/package.json PW_EXECUTABLE=/usr/bin/google-chrome node workers/interview/browser.mjs <outDir>
// Exit code 1 if any check fails. Screenshots go to <outDir>.
import { createRequire } from 'node:module';
import { createServer, request } from 'node:http';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { mkdirSync, mkdtempSync, existsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname, resolve, sep } from 'node:path';
import { when } from '../../mateo/interview/event.js';

const require = createRequire(process.env.PW_REQUIRE_FROM || import.meta.url);
const { chromium } = require('playwright');
const out = resolve(process.argv[2] || 'shots');
const work = mkdtempSync(join(tmpdir(), 'interview-'));
const API = '/mateo/interview/api/';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json' };
const GOOD = { name: 'Ada Lovelace', company: 'Engines Ltd', linkedin: 'linkedin.com/in/ada-lovelace/' };
const sleep = ms => new Promise(done => setTimeout(done, ms));
mkdirSync(out, { recursive: true });

let failed = 0;
function check(name, ok, extra = '') {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ` · ${extra}` : ''}`);
}

// The four addresses the Worker answers. The site below passes on these and nothing else.
const CALLS = ['slots', 'book', 'find', 'cancel'];

/** @param {import('node:http').IncomingMessage} req @returns {string | null} the path asked for, or null if it cannot be read */
function pathOf(req) {
  try {
    return decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
  } catch {
    return null;
  }
}

// The file for a path: from dist/, or for the booking page's own files from the repository first, so that a change
// to them needs no rebuild. A path that climbs out of its folder finds nothing.
function fileFor(path) {
  const name = path.endsWith('/') ? `${path}index.html` : path;
  const folders = [resolve('.'), resolve('dist')].slice(name.startsWith('/mateo/interview/') ? 0 : 1);
  return folders.map(folder => ({ folder, file: resolve(folder, `.${name}`) })).find(({ folder, file }) => file.startsWith(`${folder}${sep}`) && existsSync(file) && statSync(file).isFile())?.file;
}

// The site, on this machine only: files from fileFor(), and the Worker's four addresses passed on to wrangler dev
// at a fixed address and port. What a request can choose is which of the four, never where the call goes.
function serve(port) {
  return createServer(async (req, res) => {
    const path = pathOf(req);
    const call = CALLS.find(name => path === `${API}${name}`);
    if (call) return void req.pipe(request({ host: '127.0.0.1', port, path: `${API}${call}`, method: req.method, headers: req.headers }, back => { res.writeHead(back.statusCode ?? 502, back.headers); back.pipe(res); }));
    const file = path === null ? undefined : fileFor(path);
    if (!file) return void res.writeHead(404).end('not found');
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    return void res.end(await readFile(file));
  }).listen(0, '127.0.0.1');
}

// This Worker under wrangler dev, from a copy of its config that points the emails' links at this run's site, lifts the per-minute limits, which six racing requests would otherwise meet
// first. wrangler dev presents a request from the local site as one from the route's site over http, so ORIGINS is
// http://syberlabs.io here; in production the browser's own Origin, https://syberlabs.io, arrives untouched.
async function startWorker(site, port) {
  const config = (await readFile('workers/interview/wrangler.toml', 'utf8'))
    .replace('main = "index.js"', `main = "${resolve('workers/interview/index.js')}"`)
    .replace('ORIGINS = "https://syberlabs.io"', 'ORIGINS = "http://syberlabs.io"')
    .replace('SITE = "https://syberlabs.io"', `SITE = "${site}"`)
    .replace(/limit = \d+/g, 'limit = 1000');
  await writeFile(join(work, 'wrangler.toml'), config);
  const child = spawn(resolve('deploy/node_modules/.bin/wrangler'), ['dev', '--config', join(work, 'wrangler.toml'), '--port', String(port), '--ip', '127.0.0.1', '--persist-to', join(work, 'state')], { env: { ...process.env, WRANGLER_SEND_METRICS: 'false' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  child.stdout.on('data', chunk => { log += chunk; });
  child.stderr.on('data', chunk => { log += chunk; });
  for (let tries = 0; tries < 60 && !log.includes('Ready on'); tries++) await sleep(500);
  if (!log.includes('Ready on')) throw new Error(`wrangler dev did not start:\n${log.slice(-2000)}`);
  return { child, mail: () => (log.match(/send_email binding called/g) || []).length, log: () => log };
}

async function open(browser, url, { viewport, timeZone = 'America/New_York' }) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, timezoneId: timeZone, locale: 'en-US' });
  const page = await context.newPage();
  page.errors = [];
  page.outside = [];
  page.on('pageerror', error => page.errors.push(`pageerror: ${error.message}`));
  page.on('console', message => { if (message.type() === 'error') page.errors.push(`console: ${message.text().slice(0, 300)}`); });
  page.answers = [];
  page.on('response', async response => { if (response.url().includes(API)) page.answers.push(`${response.status()} ${await response.text().catch(() => '')}`.slice(0, 200)); });
  page.on('request', request => { if (!request.url().startsWith(new URL(url).origin) && !/^(data|blob):/.test(request.url())) page.outside.push(request.url()); });
  await page.goto(url, { waitUntil: 'load' });
  return page;
}

// What every page of the site must hold to: one title, nothing wider than the screen, no type under 12px.
async function layout(page, tag) {
  const seen = await page.evaluate(() => ({
    h1: document.querySelectorAll('h1').length,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    small: [...document.querySelectorAll('main *')].filter(node => node.checkVisibility() && [...node.childNodes].some(child => child.nodeType === 3 && child.textContent.trim()) && parseFloat(getComputedStyle(node).fontSize) < 12).map(node => node.className || node.tagName),
  }));
  check(`${tag}: one h1, no sideways scroll, nothing under 12px`, seen.h1 === 1 && seen.overflow <= 0 && seen.small.length === 0, JSON.stringify(seen));
}

async function fill(page, fields) {
  for (const [name, value] of Object.entries(fields)) await page.fill(`[name="${name}"]`, value);
}

// The same instant can fall on different calendar dates for the two visitors.
const clock = (ms, place) => new Intl.DateTimeFormat(place.locale, { timeZone: place.timeZone, hour: 'numeric', minute: '2-digit' }).format(ms);
const firstOpen = async site => (await (await fetch(`${site}${API}slots`)).json()).slots[0];

// Chooses the first open time, sends a profile that is not LinkedIn, corrects it and books.
async function book(page, { tag, start, place, zone }) {
  await page.waitForSelector('[data-book]:not([hidden]) [data-times] button');
  const lede = await page.textContent('.book__lede');
  const shown = await page.innerText('.book__day [data-zone]');
  check(`${tag}: the introduction applies in any zone`, lede.includes('device’s time zone') && !lede.includes(shown));
  check(`${tag}: the visitor's zone appears beside the times`, zone.test(shown), shown);
  const date = new Intl.DateTimeFormat('sv-SE', { timeZone: place.timeZone }).format(start);
  check(`${tag}: the calendar selects the visitor's date`, await page.getAttribute('[data-grid] [aria-pressed="true"]', 'value') === date, date);
  check(`${tag}: Book is off until a time is chosen`, await page.isDisabled('button[type="submit"]'));
  await page.screenshot({ path: join(out, `${tag}-1-open.png`), fullPage: true });
  check(`${tag}: the first time is shown on the visitor's clock`, (await page.textContent('[data-times] li:first-child button')) === clock(start, place));
  await page.click('[data-times] li:first-child button');
  check(`${tag}: the chosen time is written out in full`, (await page.textContent('[data-chosen]')) === when(start, 30, place));
  const topic = tag === 'phone' ? 'Tool evaluation' : 'Interview';
  check(`${tag}: correct topic for this entry point`, await page.inputValue('#b-topic') === topic);
  await fill(page, { ...GOOD, email: 'ada@example.org', linkedin: 'https://example.com/in/ada' });
  await page.click('button[type="submit"]');
  check(`${tag}: a profile that is not LinkedIn is refused in the page`, await page.isVisible('#b-linkedin-e'));
  await page.screenshot({ path: join(out, `${tag}-2-refused.png`), fullPage: true });
  await fill(page, { company: '', linkedin: '' });
  check(`${tag}: the error and the line beside Book go once the field is right`, !(await page.isVisible('#b-linkedin-e')) && (await page.textContent('[data-status]')) === '');
  await page.click('button[type="submit"]');
  await page.waitForFunction(() => !document.querySelector('[data-done]').hidden || document.querySelector('[data-status]').textContent);
  const through = await page.isVisible('[data-done]');
  check(`${tag}: the booking went through`, through, through ? '' : `${await page.textContent('[data-status]')} ${page.answers.join(' ')}`);
  check(`${tag}: the confirmation gives the time`, (await page.textContent('[data-done-when]')) === when(start, 30, place));
  check(`${tag}: the confirmation has the keyboard's focus`, await page.evaluate(() => document.activeElement?.hasAttribute('data-done')));
  const google = await page.getAttribute('[data-google]', 'href');
  check(`${tag}: both calendar links are filled in`, google.startsWith('https://calendar.google.com/calendar/render?') && (await page.getAttribute('[data-ics]', 'href')).startsWith('blob:'));
  const manage = await page.getAttribute('[data-manage]', 'href');
  check(`${tag}: cancellation link belongs to this booking`, manage.startsWith(`/mateo/interview/cancel/#${start}.`) && !google.includes(manage.split('.')[1]));
  await page.screenshot({ path: join(out, `${tag}-3-booked.png`), fullPage: true });
}

// From the confirmation: two presses cancel, and the time is offered again.
async function cancelFromPage(page, { tag, start, place }) {
  await page.click('[data-cancel]');
  check(`${tag}: the first press only asks`, (await page.textContent('[data-cancel]')) === 'Yes, cancel it');
  await page.click('[data-cancel]');
  await page.waitForFunction(() => document.querySelector('[data-done-title]').textContent.includes('cancelled'));
  await page.screenshot({ path: join(out, `${tag}-4-cancelled.png`), fullPage: true });
  await page.click('[data-done-actions] a');
  await page.waitForSelector('[data-times] button');
  check(`${tag}: the cancelled time is open again`, (await page.textContent('[data-times] li:first-child button')) === clock(start, place));
}

const post = (site, path, fields) => fetch(`${site}${API}${path}`, { method: 'POST', headers: { Origin: site, 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields) }).then(res => res.json());

// Six requests for one time, sent together to the real Worker: one books it.
async function race(site) {
  const { slots } = await (await fetch(`${site}${API}slots`)).json();
  const start = String(slots.at(-1));
  const answers = await Promise.all(Array.from({ length: 6 }, (_, i) => post(site, 'book', { ...GOOD, name: `Racer ${'abcdef'[i]}`, start })));
  const won = answers.filter(answer => answer.ok);
  check('six at once for one time: one books it, five are told it is taken', won.length === 1 && answers.filter(answer => answer.error === 'taken').length === 5, JSON.stringify(answers.map(answer => answer.error || 'ok')));
  const after = await (await fetch(`${site}${API}slots`)).json();
  check('the raced time is no longer offered', !after.slots.includes(Number(start)));
  return { start, token: won[0]?.cancel };
}

// The link in the founder's email: opening it changes nothing; the button cancels; the link works once.
async function cancelFromLink(browser, site, key) {
  const link = `${site}/mateo/interview/cancel/#${key.start}.${key.token}`;
  const page = await open(browser, link, { viewport: { width: 390, height: 844 } });
  await page.waitForSelector('[data-actions]:not([hidden])');
  check('cancel page: names the booking', (await page.textContent('[data-title]')).startsWith('Racer '));
  await layout(page, 'cancel page');
  await page.screenshot({ path: join(out, 'cancel-1-found.png'), fullPage: true });
  check('cancel page: opening the link cancelled nothing', !(await (await fetch(`${site}${API}slots`)).json()).slots.includes(Number(key.start)));
  await page.click('[data-confirm]');
  await page.waitForFunction(() => document.querySelector('[data-title]').textContent.includes('cancelled'));
  await page.screenshot({ path: join(out, 'cancel-2-done.png'), fullPage: true });
  check('cancel page: the time is offered again', (await (await fetch(`${site}${API}slots`)).json()).slots.includes(Number(key.start)));
  check('cancel page: no errors, nothing from another origin', page.errors.length === 0 && page.outside.length === 0, [...page.errors, ...page.outside].join(' | '));
  // A used link is answered with 404, which the browser also writes to its console: checked above, before this.
  await page.reload();
  await page.waitForFunction(() => document.querySelector('[data-title]').textContent.includes('no booking'));
  check('cancel page: the link works once', true);
  await page.screenshot({ path: join(out, 'cancel-3-used.png'), fullPage: true });
  await page.context().close();
}

async function visit(browser, site, { tag, viewport, timeZone, zone }) {
  const run = { tag, start: await firstOpen(site), place: { locale: 'en-US', timeZone }, zone };
  const path = tag === 'phone' ? '/book/?topic=Tool%20evaluation' : '/mateo/interview/';
  const page = await open(browser, site + path, { viewport, timeZone });
  await book(page, run);
  check(`${tag}: the booked time is no longer offered`, (await firstOpen(site)) !== run.start);
  await layout(page, tag);
  await cancelFromPage(page, run);
  check(`${tag}: no errors, nothing from another origin`, page.errors.length === 0 && page.outside.length === 0, [...page.errors, ...page.outside].join(' | '));
  await page.context().close();
}

// Change availability without making a real reservation or waiting a minute.
async function checkRefresh(browser, site) {
  const page = await browser.newPage();
  const start = Date.UTC(2030, 1, 1, 18);
  let slots = [start, start + 1800000, start + 3600000];
  const refresh = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.route('**/api/slots', route => route.fulfill({ json: { ok: true, emailBooking: true, minutes: 30, open: true, slots } }));
  await page.goto(site + '/book/');
  await page.locator('[data-times] button').nth(1).focus();
  slots = slots.slice(1);
  await refresh();
  await page.waitForFunction(() => document.querySelectorAll('[data-times] button').length === 2);
  check('keyboard focus stays on the same available time', await page.evaluate(() => document.activeElement.value) === String(slots[0]));
  slots = [];
  await refresh();
  await page.waitForSelector('[data-notice]:visible');
  slots = [start];
  await refresh();
  await page.waitForSelector('[data-book]:visible');
  check('a slot can reopen after the calendar is full', await page.locator('[data-times] button').count() === 1);
  await page.context().close();
}

const port = 8800 + Math.floor(Math.random() * 100);
const server = serve(port);
await once(server, 'listening');
const site = `http://127.0.0.1:${server.address().port}`;
const worker = await startWorker(site, port);
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, args: ['--no-sandbox'] });
try {
  await checkRefresh(browser, site);
  await visit(browser, site, { tag: 'laptop', viewport: { width: 1440, height: 900 }, timeZone: 'America/New_York', zone: /^Eastern (Standard |Daylight )?Time$/ });
  await visit(browser, site, { tag: 'phone', viewport: { width: 390, height: 844 }, timeZone: 'Asia/Tokyo', zone: /^Japan (Standard )?Time$/ });
  const key = await race(site);
  await cancelFromLink(browser, site, key);
  // Two visits, each a booking and a cancellation; the race's one booking; the link's cancellation: six events, one email each.
  check('every booking and cancellation emailed only Mateo', worker.mail() === 6, `${worker.mail()} emails`);
} finally {
  await browser.close();
  worker.child.kill();
  server.close();
}
console.log(failed ? `${failed} checks failed` : `all checks passed; screenshots in ${out}`);
process.exit(failed ? 1 : 0);
