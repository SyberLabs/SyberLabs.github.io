// The interview booking page (/mateo/interview/). It asks the Worker (workers/interview/) which times are open,
// shows them in the visitor's own time zone, and books one with a name, a company and a LinkedIn profile.
// The page talks to syberlabs.io/mateo/interview/api/ and nothing else, and keeps nothing in the browser: no cookie
// and no local storage. The token that lets the visitor cancel is held in this page until the tab closes.
import { RULES } from './fields.js';
import { when, icsFile, googleLink } from './event.js';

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
const state = { slots: [], minutes: 30, day: '', start: 0, token: '', sending: false };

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
// The visitor's own calendar date for a time, as 2026-12-18: a time late in the founder's day can be tomorrow here.
const dayOf = ms => {
  const date = new Date(ms);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(part => String(part).padStart(2, '0')).join('-');
};

// The zone's everyday name, such as Pacific Time. An older browser may only know the dated one, or none.
function zoneWords(ms) {
  for (const timeZoneName of ['longGeneric', 'long']) {
    try {
      const part = new Intl.DateTimeFormat(undefined, { timeZoneName }).formatToParts(ms).find(item => item.type === 'timeZoneName');
      if (part) return part.value;
    } catch { /* this browser does not know that style */ }
  }
  return '';
}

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

// One choice in a list: a button that says whether it is the chosen one.
function chip({ value, text, small, pick }) {
  const item = document.createElement('li');
  const choice = document.createElement('button');
  choice.type = 'button';
  choice.className = 'book__chip';
  choice.value = value;
  choice.setAttribute('aria-pressed', 'false');
  if (small) choice.append(Object.assign(document.createElement('small'), { textContent: small }));
  choice.append(Object.assign(document.createElement('span'), { textContent: text }));
  choice.addEventListener('click', pick);
  item.append(choice);
  return item;
}

function press(list, value) {
  for (const choice of list.querySelectorAll('button')) choice.setAttribute('aria-pressed', String(choice.value === value));
}

function pickTime(start) {
  if (state.sending) return;
  state.start = start;
  press($('[data-times]'), String(start));
  form.elements.namedItem('start').value = start ? String(start) : '';
  const chosen = $('[data-chosen]');
  chosen.textContent = start ? when(start, state.minutes) : WORDS.choose;
  chosen.classList.toggle('is-set', Boolean(start));
  button.disabled = !start;
  if (start) settle(WORDS.choose, WORDS.taken, WORDS.gone);
}

function pickDay(day) {
  if (state.sending) return;
  state.day = day;
  press($('[data-days]'), day);
  const starts = state.slots.filter(start => dayOf(start) === day);
  $('[data-times]').replaceChildren(...starts.map(start => chip({ value: String(start), text: label(start, { hour: 'numeric', minute: '2-digit' }), pick: () => pickTime(start) })));
  pickTime(0);
}

// Draws the days that have an open time, and the times of the day that was chosen (or of the first day).
function draw() {
  const days = [...new Set(state.slots.map(dayOf))];
  const firstOf = day => state.slots.find(start => dayOf(start) === day);
  $('[data-days]').replaceChildren(...days.map(day => chip({ value: day, small: label(firstOf(day), { weekday: 'short' }), text: label(firstOf(day), { month: 'short', day: 'numeric' }), pick: () => pickDay(day) })));
  pickDay(days.includes(state.day) ? state.day : days[0]);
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
  for (const choice of app.querySelectorAll('.book__chip')) choice.disabled = on;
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

tell(notice, WORDS.loading);
load();
