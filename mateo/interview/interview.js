// The interview booking page (/mateo/interview/). It asks the Worker (workers/interview/) which times are open,
// shows them in the visitor's own time zone, and books one with a name, a company and a LinkedIn profile.
// The page talks to syberlabs.io/mateo/interview/api/ and nothing else, and keeps nothing in the browser: no cookie
// and no local storage. The token that lets the visitor cancel is held in this page until the tab closes.
import { RULES } from './fields.js';
import { when, icsFile, googleLink } from './event.js';
import { dayOf, noonOf, monthOf, byDay, firstOpenIn, nextMonth, step, weekHeads, monthCells, refill, zoneWords } from './month.js';

const API = '/mateo/interview/api/';
const HIS_PAGE = '<a href="/mateo/">his page</a>';
const WORDS = {
  loading: 'Loading the open times.',
  unreachable: `The open times could not be loaded. Reload the page to try again, or reach Mateo on LinkedIn from ${HIS_PAGE}.`,
  none: `No times are open right now. Reach Mateo on LinkedIn from ${HIS_PAGE}.`,
  choose: 'Choose a day and a time.',
  invalid: 'Some fields need another look.',
  busy: 'Several requests have come from your network in the last minute. Wait a minute and press Book again.',
  paused: `Booking is paused for now. Reach Mateo on LinkedIn from ${HIS_PAGE}.`,
  taken: 'That time was booked a moment ago. Choose another one.',
  gone: 'That time is no longer open. Choose another one.',
  failed: `The booking did not go through, and no time is held. Press Book again, or reach Mateo on LinkedIn from ${HIS_PAGE}.`,
  uncertain: `The connection dropped before the answer arrived, so this page cannot tell whether the time was booked. Reload to see if it is still open, or reach Mateo on LinkedIn from ${HIS_PAGE}.`,
  sure: 'This frees the time and tells Mateo.',
  kept: 'The booking was not cancelled, so it still stands. Press the button again, or tell Mateo on LinkedIn.',
};

const $ = selector => document.querySelector(selector);
const app = $('[data-book]');
const form = $('[data-form]');
const notice = $('[data-notice]');
const done = $('[data-done]');
const button = form.querySelector('button[type="submit"]');
const state = { slots: [], byDay: new Map(), minutes: 30, month: '', day: '', start: 0, token: '', sending: false };

// A GET, or a POST when there are fields. Returns the Worker's answer, or null when there is none to read.
async function ask(path, fields) {
  try {
    const post = fields ? { method: 'POST', body: new URLSearchParams(fields) } : {};
    const res = await fetch(API + path, { ...post, headers: { Accept: 'application/json' }, credentials: 'omit', cache: 'no-store' });
    return await res.json();
  } catch {
    return null;
  }
}

const label = (ms, options) => new Intl.DateTimeFormat(undefined, options).format(ms);

function tell(target, html, error = false) {
  target.innerHTML = html;
  target.hidden = false;
  target.classList.toggle('is-error', error);
}

// Takes the line beside Book away once what it asked for has been done: it stays only while it is still true.
function settle(...asked) {
  const status = $('[data-status]');
  if (asked.includes(status.textContent)) tell(status, '');
}

const timeText = start => label(start, { hour: 'numeric', minute: '2-digit' });
const dayText = day => label(noonOf(day), { weekday: 'long', month: 'long', day: 'numeric' });
const narrow = () => matchMedia('(max-width: 1100px)').matches;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// One time of the chosen day: a button that says whether it is the chosen one.
function chip(start) {
  const item = document.createElement('li');
  const choice = Object.assign(document.createElement('button'), { type: 'button', className: 'book__chip', value: String(start), textContent: timeText(start) });
  choice.setAttribute('aria-pressed', String(start === state.start));
  choice.disabled = state.sending;
  choice.addEventListener('click', () => pickTime(start, true));
  item.append(choice);
  return item;
}

// A time picked by hand moves the visitor straight on to the first empty field (and, on a phone, scrolls to it).
function moveOn() {
  if (narrow()) form.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' });
  ['name', 'company', 'linkedin'].map(field).find(input => !input.value)?.focus({ preventScroll: true });
}

function pickTime(start, byHand = false) {
  if (state.sending) return;
  state.start = start;
  for (const choice of $('[data-times]').querySelectorAll('button')) choice.setAttribute('aria-pressed', String(choice.value === String(start)));
  form.elements.namedItem('start').value = start ? String(start) : '';
  const chosen = $('[data-chosen]');
  chosen.textContent = start ? when(start, state.minutes) : WORDS.choose;
  chosen.classList.toggle('is-set', Boolean(start));
  button.disabled = !start;
  if (!start) return;
  settle(WORDS.choose, WORDS.taken, WORDS.gone);
  if (byHand) moveOn();
}

function pickDay(day, keep = false) {
  if (state.sending) return;
  state.day = day;
  state.month = monthOf(day);
  drawMonth();
  const starts = state.byDay.get(day) || [];
  refill($('[data-times]'), starts.map(chip), keep);
  $('[data-day-title]').textContent = `${dayText(day)} · ${starts.length} open`;
  pickTime(keep && starts.includes(state.start) ? state.start : 0);
}

function drawMonth() {
  const [year = 0, month = 1] = state.month.split('-').map(Number);
  $('[data-month]').textContent = label(new Date(year, month - 1, 1, 12).getTime(), { month: 'long', year: 'numeric' });
  $('[data-grid]').replaceChildren(...monthCells(state.month, { days: state.byDay, chosen: state.day, today: dayOf(Date.now()), off: state.sending, name: dayText, pick: day => pickDay(day) }));
  $('[data-prev]').disabled = state.sending || !nextMonth(state.byDay, state.month, -1);
  $('[data-next]').disabled = state.sending || !nextMonth(state.byDay, state.month, 1);
}

function goMonth(by) {
  const month = nextMonth(state.byDay, state.month, by);
  if (month) pickDay(firstOpenIn(state.byDay, month));
}
$('[data-prev]').addEventListener('click', () => goMonth(-1));
$('[data-next]').addEventListener('click', () => goMonth(1));

// Arrow keys move between open dates, across months.
const ARROWS = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
$('[data-grid]').addEventListener('keydown', event => {
  const next = event.key in ARROWS && event.target.value ? step(state.byDay, event.target.value, ARROWS[event.key]) : '';
  if (!next) return;
  event.preventDefault();
  pickDay(next);
  $(`[data-grid] button[value="${next}"]`)?.focus();
});

$('[data-soonest]').addEventListener('click', () => {
  const [start] = state.slots;
  if (!start) return;
  pickDay(dayOf(start));
  pickTime(start, true);
});

function drawSoonest() {
  const [start] = state.slots;
  const soonest = $('[data-soonest]');
  soonest.replaceChildren('Soonest open time: ', Object.assign(document.createElement('b'), { textContent: `${label(start, { weekday: 'short', month: 'short', day: 'numeric' })}, ${timeText(start)}` }));
  soonest.hidden = false;
}

// Groups the open times by the visitor's own date and shows the chosen day (or the first open one).
function draw() {
  state.byDay = byDay(state.slots);
  const keep = state.byDay.has(state.day);
  $('[data-week]').replaceChildren(...weekHeads(label));
  drawSoonest();
  pickDay(keep ? state.day : state.byDay.keys().next().value, keep);
}

// Asks for the open times and shows them, or says why there are none to show. Returns whether there are any.
async function load() {
  const data = await ask('slots');
  if (!data?.ok) return tell(notice, WORDS.unreachable);
  state.minutes = data.minutes;
  state.slots = data.slots;
  for (const item of document.querySelectorAll('[data-minutes]')) item.textContent = String(data.minutes);
  if (!data.open || !data.slots.length) {
    app.hidden = true;
    return tell(notice, WORDS.none);
  }
  const zone = zoneWords(data.slots[0]);
  $('[data-zone]').textContent = zone ? `, ${zone}` : '';
  draw();
  notice.hidden = true;
  app.hidden = false;
  return true;
}

const field = name => form.elements.namedItem(name);
function mark(name, bad) {
  form.querySelector(`[data-field="${name}"]`)?.classList.toggle('is-invalid', bad);
  field(name)?.setAttribute('aria-invalid', String(bad));
}
function badFields() {
  const bad = Object.keys(RULES).filter(name => RULES[name](field(name).value) === null);
  for (const name of Object.keys(RULES)) mark(name, bad.includes(name));
  return bad;
}
function busy(on) {
  state.sending = on;
  button.disabled = on || !state.start;
  for (const choice of app.querySelectorAll('.book__chip, .book__soonest')) choice.disabled = on;
  drawMonth();
  if (on) button.setAttribute('aria-busy', 'true');
  else button.removeAttribute('aria-busy');
}

// The time is held and the founder has been told: show when it is, and the ways to put it in a calendar.
function booked(data) {
  Object.assign(state, { start: data.start, minutes: data.minutes, token: data.cancel });
  const event = {
    start: data.start, minutes: data.minutes, made: Date.now(), uid: `interview-${data.start}@syberlabs.io`,
    title: 'Call with Mateo Robles',
    details: 'Booked at https://syberlabs.io/mateo/interview/. Mateo sends the call link on LinkedIn.',
  };
  $('[data-done-when]').textContent = when(data.start, data.minutes);
  $('[data-ics]').href = URL.createObjectURL(new Blob([icsFile(event)], { type: 'text/calendar' }));
  $('[data-google]').href = googleLink(event);
  app.hidden = true;
  done.hidden = false;
  done.focus();
}

// The Worker named fields that break their rules: mark them. Returns whether that was the answer.
function wrongFields(data) {
  if (data?.error !== 'invalid' || !Array.isArray(data.fields)) return false;
  data.fields.forEach(name => mark(name, true));
  tell($('[data-status]'), WORDS.invalid, true);
  field(data.fields[0])?.focus();
  return true;
}

// The Worker said no: say why, with the open times fresh if the chosen one has gone.
const REASONS = ['busy', 'paused', 'taken', 'gone'];
async function refused(data) {
  if (wrongFields(data)) return;
  let why = 'failed';
  if (!data) why = 'uncertain';
  else if (REASONS.includes(data.error)) why = data.error;
  const stale = why === 'taken' || why === 'gone';
  if (stale && !(await load())) return;
  tell($('[data-status]'), WORDS[why], true);
}

// A field's error goes as soon as the field is right, and the line beside Book goes with the last of them.
form.addEventListener('input', event => {
  const { name, value } = event.target;
  if (!Object.hasOwn(RULES, name) || RULES[name](value) === null) return;
  mark(name, false);
  if (!form.querySelector('.is-invalid')) settle(WORDS.invalid);
});

// Checks the page's side of the form. Returns whether it may be sent.
function ready() {
  const bad = badFields();
  if (!bad.length && state.start) return true;
  tell($('[data-status]'), bad.length ? WORDS.invalid : WORDS.choose, true);
  field(bad[0])?.focus();
  return false;
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (state.sending || !ready()) return;
  busy(true);
  tell($('[data-status]'), '');
  const data = await ask('book', new FormData(form));
  busy(false);
  if (data?.ok && data.cancel) booked(data);
  else await refused(data);
});

// Cancelling takes two presses of the same button, so one slip of a finger does not free the time.
const cancel = $('[data-cancel]');
cancel.addEventListener('click', async () => {
  const status = $('[data-done-status]');
  if (cancel.dataset.sure !== 'yes') {
    cancel.dataset.sure = 'yes';
    cancel.textContent = 'Yes, cancel it';
    tell(status, WORDS.sure);
    return;
  }
  cancel.disabled = true;
  const data = await ask('cancel', { start: String(state.start), token: state.token });
  if (!data?.ok) {
    cancel.disabled = false;
    tell(status, WORDS.kept, true);
    return;
  }
  $('[data-done-title]').textContent = 'Your booking is cancelled.';
  $('[data-done-note]').textContent = 'The time is open again, and Mateo has been told.';
  $('[data-done-actions]').replaceChildren(Object.assign(document.createElement('a'), { className: 'sy-btn sy-btn--line', href: '/mateo/interview/', textContent: 'Choose another time' }));
  status.hidden = true;
  done.focus();
});

// The open times stay current while the page is open: every minute, and whenever the visitor comes back to the tab.
// A time someone else books disappears; if it was the chosen one, the line beside Book says so.
const idle = () => !state.sending && done.hidden && !document.hidden && !app.hidden;
const fresh = data => Boolean(data?.ok && data.slots?.length) && idle();
async function refresh() {
  if (!idle()) return;
  const had = state.start;
  const data = await ask('slots');
  if (!fresh(data)) return;
  state.slots = data.slots;
  draw();
  if (had && !state.start) tell($('[data-status]'), WORDS.gone, true);
}
setInterval(refresh, 60_000);
document.addEventListener('visibilitychange', refresh);

tell(notice, WORDS.loading);
load();
