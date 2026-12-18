// The cancel page (/mateo/interview/cancel/). The founder's booking email links here with the booking's time and
// token after the #, which the browser keeps to itself: neither is sent with the page request. This script asks
// the Worker (workers/interview/) what the booking is, shows it, and cancels it only when the button is pressed,
// so a mail program that opens the link to look at it cancels nothing.
import { when } from './event.js';

const API = '/mateo/interview/api/';
const $ = selector => document.querySelector(selector);
const panel = $('[data-cancel-page]');
const key = /^#(\d{1,16})\.([0-9a-f]{32})$/.exec(location.hash);
const fields = key ? { start: key[1], token: key[2] } : null;

async function ask(path) {
  try {
    const res = await fetch(API + path, { method: 'POST', body: new URLSearchParams(fields), headers: { Accept: 'application/json' }, credentials: 'omit', cache: 'no-store' });
    return await res.json();
  } catch {
    return null;
  }
}

// One line of the panel: its text, shown, or hidden when there is none.
function set(selector, text) {
  const line = $(selector);
  line.textContent = text;
  line.hidden = !text;
}

function show({ title, time = '', note = '', actions = false }) {
  set('[data-title]', title);
  set('[data-when]', time);
  set('[data-note]', note);
  $('[data-actions]').hidden = !actions;
  panel.hidden = false;
}

const NO_BOOKING = { title: 'This link matches no booking.', note: 'The booking may already be cancelled, or its time may be long past.' };
const NO_ANSWER = { title: 'The booking could not be looked up.', note: 'Reload the page to try again.' };

async function look() {
  if (!fields) return show(NO_BOOKING);
  show({ title: 'Looking up the booking.' });
  const data = await ask('find');
  if (!data) return show(NO_ANSWER);
  if (!data.ok) return show(NO_BOOKING);
  // The name and company were typed by the person who booked: they are set as text, never as markup.
  return show({ title: [data.name, data.company].filter(Boolean).join(', '), time: when(data.start, data.minutes), note: 'Cancelling frees the time for someone else and emails Mateo. The page tells nobody else.', actions: true });
}

$('[data-confirm]').addEventListener('click', async event => {
  const button = event.currentTarget;
  button.disabled = true;
  const data = await ask('cancel');
  if (data?.ok) {
    show({ title: 'The call is cancelled.', time: $('[data-when]').textContent, note: 'Its time can be booked again. If you did not book it yourself, tell the person who did directly.' });
    panel.focus();
    return;
  }
  button.disabled = false;
  set('[data-status]', data?.error === 'none' ? 'This booking is already cancelled.' : 'It was not cancelled, so it still stands. Press the button again.');
});

look();
