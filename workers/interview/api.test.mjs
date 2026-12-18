// node --test workers/interview/api.test.mjs
// The four addresses (api.js), run in Node with a stand-in mail binding and rate limiters and an in-memory calendar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { handle, MAX_BYTES } from './api.js';
import { HOURS, CAPS } from './config.js';
import { memoryCalendar } from './memory.mjs';

// Thursday, December 17, 2026, 2:00 in the morning in Los Angeles.
const NOW = Date.parse('2026-12-17T10:00:00Z');
const SLOT = Date.parse('2026-12-18T18:00:00Z');
const MAIN = 'founder@example.com';
const GOOD = { start: String(SLOT), name: 'Ada Lovelace', company: 'Engines Ltd', linkedin: 'linkedin.com/in/ada-lovelace' };

// `fails` lists the addresses Cloudflare will not deliver to, each with the code it answers with.
function world({ fails = {}, books = 5, looks = 60 } = {}) {
  const sent = [];
  let booksLeft = books, looksLeft = looks;
  const env = {
    ORIGINS: 'https://syberlabs.io', SITE: 'https://syberlabs.io', FROM: 'interview@syberlabs.io', TO: MAIN,
    TO_ASSISTANT: 'unused@example.com', // Old deployments may still carry this secret.
    EMAIL: {
      send: async mail => {
        if (fails[mail.to]) throw Object.assign(new Error('refused'), { code: fails[mail.to] });
        sent.push(mail);
        return { messageId: 'x' };
      },
    },
    SLOTS: { limit: async () => ({ success: looksLeft-- > 0 }) },
    BOOKS: { limit: async () => ({ success: booksLeft-- > 0 }) },
  };
  return { sent, fails, context: { env, calendar: memoryCalendar(CAPS), now: NOW } };
}

const post = (path, fields, { origin = 'https://syberlabs.io', type = 'application/x-www-form-urlencoded', headers = {}, body } = {}) =>
  new Request(`https://syberlabs.io/mateo/interview/api/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': type, ...(origin ? { Origin: origin } : {}), 'CF-Connecting-IP': '203.0.113.9', ...headers },
    body: body ?? new URLSearchParams(fields).toString(),
  });
const get = path => new Request(`https://syberlabs.io/mateo/interview/api/${path}`, { headers: { 'CF-Connecting-IP': '203.0.113.9' } });
const slotsOf = async context => (await (await handle(get('slots'), context)).json()).slots;

test('the times on offer are listed, and the answer is not cached', async () => {
  const { context } = world();
  const res = await handle(get('slots'), context);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
  assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff');
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.open, true);
  assert.equal(body.emailBooking, true);
  assert.equal(body.minutes, HOURS.minutes);
  assert.equal(body.timeZone, 'America/Los_Angeles');
  assert.equal(body.slots.length, 180 * 30 - 4);
  assert.equal(body.slots[0], SLOT);
});

test('a booking holds the time, emails only Mateo and gives the visitor a way to cancel', async () => {
  const { context, sent } = world();
  const res = await handle(post('book', GOOD), context);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.start, SLOT);
  assert.equal(body.minutes, 30);
  assert.match(body.cancel, /^[0-9a-f]{32}$/);
  assert.deepEqual(body.notified, { sent: 1, failed: [] });
  assert.deepEqual(sent.map(mail => mail.to).sort(), [MAIN]);
  for (const mail of sent) {
    assert.equal(mail.from.email, 'interview@syberlabs.io');
    assert.equal(mail.subject, 'Interview booked: Fri, Dec 18, 10:00 AM PST, Ada Lovelace (Engines Ltd)');
    assert.ok(mail.text.includes('LinkedIn: https://www.linkedin.com/in/ada-lovelace'));
    assert.ok(mail.text.includes(`/mateo/interview/cancel/#${SLOT}.${body.cancel}`));
    assert.equal(mail.attachments[0].filename, 'call.ics');
  }
  assert.ok(!(await slotsOf(context)).includes(SLOT));
  assert.equal((await slotsOf(context)).length, 180 * 30 - 5);
  assert.deepEqual(context.calendar.find(SLOT, body.cancel), { start: SLOT, name: 'Ada Lovelace', company: 'Engines Ltd', linkedin: 'https://www.linkedin.com/in/ada-lovelace', token: body.cancel, made: NOW });
});

test('a time that is booked cannot be booked again, and nobody is emailed about the attempt', async () => {
  const { context, sent } = world();
  assert.equal((await handle(post('book', GOOD), context)).status, 200);
  const res = await handle(post('book', { ...GOOD, name: 'Grace Hopper' }), context);
  assert.equal(res.status, 409);
  assert.deepEqual(await res.json(), { ok: false, error: 'taken' });
  assert.equal(sent.length, 1);
});

test('five people pressing Book on one time at once: one gets it', async () => {
  const { context, sent } = world({ books: 50 });
  const answers = await Promise.all(['Ada', 'Grace', 'Edsger', 'Barbara', 'Alan'].map(first => handle(post('book', { ...GOOD, name: `${first} Example` }), context)));
  assert.deepEqual(answers.map(res => res.status).sort(), [200, 409, 409, 409, 409]);
  assert.equal(sent.length, 1);
  assert.equal(context.calendar.state(NOW).taken.length, 1);
});

test('when no email can be sent the time is freed and the visitor is told', async () => {
  const { context, sent, fails } = world({ fails: { [MAIN]: 'E_RECIPIENT_PLAN_RESTRICTED' } });
  const res = await handle(post('book', GOOD), context);
  assert.equal(res.status, 502);
  assert.deepEqual(await res.json(), { ok: false, error: 'send_failed', codes: ['E_RECIPIENT_PLAN_RESTRICTED'] });
  assert.equal(sent.length, 0);
  assert.deepEqual(context.calendar.state(NOW).taken, []);
  assert.ok((await slotsOf(context)).includes(SLOT));
  // Once mail works the same time can be booked.
  delete fails[MAIN];
  assert.equal((await handle(post('book', GOOD), context)).status, 200);
});

test('a field that breaks its rule is named, and nothing is kept or sent', async () => {
  const { context, sent } = world();
  const cases = [
    [{ name: 'A' }, ['name']],
    [{ name: 'Ada\nBcc: x@example.com' }, ['name']],
    [{ company: 'Acme <script>alert(1)</script>' }, ['company']],
    [{ linkedin: 'https://example.com/in/ada' }, ['linkedin']],
    [{ name: '', company: '', linkedin: '' }, ['name', 'linkedin']],
  ];
  for (const [change, fields] of cases) {
    const res = await handle(post('book', { ...GOOD, ...change }), world().context);
    assert.equal(res.status, 422);
    assert.deepEqual(await res.json(), { ok: false, error: 'invalid', fields });
  }
  assert.equal(sent.length, 0);
  assert.deepEqual(context.calendar.state(NOW).taken, []);
});

test('only a time on offer can be booked', async () => {
  const bad = ['', 'soon', String(SLOT + 1), String(SLOT + 15 * 60_000), String(Date.parse('2026-12-17T18:00:00Z')), String(Date.parse('2026-12-19T16:00:00Z')), String(Date.parse('2026-12-25T18:00:00Z')), String(Date.parse('2028-01-04T18:00:00Z')), '1e400', '-1'];
  for (const start of bad) {
    const { context, sent } = world();
    const res = await handle(post('book', { ...GOOD, start }), context);
    assert.equal(res.status, 409, start);
    assert.deepEqual(await res.json(), { ok: false, error: 'gone' });
    assert.equal(sent.length, 0);
    assert.deepEqual(context.calendar.state(NOW).taken, []);
  }
});

test('a request from another origin, with no origin or from another site is refused before anything is read', async () => {
  for (const options of [{ origin: 'https://evil.example' }, { origin: null }, { headers: { 'Sec-Fetch-Site': 'cross-site' } }, { headers: { 'Sec-Fetch-Site': 'same-site' } }]) {
    for (const path of ['book', 'find', 'cancel']) {
      const { context, sent } = world();
      const res = await handle(post(path, GOOD, options), context);
      assert.equal(res.status, 403);
      assert.deepEqual(await res.json(), { ok: false, error: 'origin' });
      assert.equal(sent.length, 0);
      assert.deepEqual(context.calendar.state(NOW).taken, []);
    }
  }
  const same = await handle(post('book', GOOD, { headers: { 'Sec-Fetch-Site': 'same-origin' } }), world().context);
  assert.equal(same.status, 200);
});

test('only a short urlencoded form is read', async () => {
  assert.equal((await handle(post('book', GOOD, { type: 'application/json', body: JSON.stringify(GOOD) }), world().context)).status, 415);
  assert.equal((await handle(post('book', GOOD, { type: 'multipart/form-data; boundary=x' }), world().context)).status, 415);
  const { context, sent } = world();
  const res = await handle(post('book', { ...GOOD, extra: 'x'.repeat(MAX_BYTES) }), context);
  assert.equal(res.status, 413);
  assert.equal(sent.length, 0);
  const declared = await handle(post('book', GOOD, { headers: { 'Content-Length': String(MAX_BYTES + 1) } }), world().context);
  assert.equal(declared.status, 413);
});

test('a program that fills the hidden field is answered, and nothing is kept or sent', async () => {
  const { context, sent } = world();
  const res = await handle(post('book', { ...GOOD, website: 'https://spam.example' }), context);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
  assert.equal(sent.length, 0);
  assert.deepEqual(context.calendar.state(NOW).taken, []);
});

test('too many requests from one address in a minute are refused', async () => {
  const { context, sent } = world({ books: 1, looks: 1 });
  assert.equal((await handle(post('book', GOOD), context)).status, 200);
  const res = await handle(post('book', { ...GOOD, start: String(SLOT + 30 * 60_000) }), context);
  assert.equal(res.status, 429);
  assert.deepEqual(await res.json(), { ok: false, error: 'busy' });
  assert.equal(sent.length, 1);
  assert.equal((await handle(get('slots'), context)).status, 200);
  assert.equal((await handle(get('slots'), context)).status, 429);
});

test('a limiter that fails does not close the page', async () => {
  const { context } = world();
  context.env.SLOTS = { limit: async () => { throw new Error('down'); } };
  context.env.BOOKS = { limit: async () => { throw new Error('down'); } };
  assert.equal((await handle(get('slots'), context)).status, 200);
  assert.equal((await handle(post('book', GOOD), context)).status, 200);
});

test('each address takes one method, and nothing else is there', async () => {
  const { context } = world();
  const wrong = await handle(get('book'), context);
  assert.equal(wrong.status, 405);
  assert.equal(wrong.headers.get('Allow'), 'POST');
  const posted = await handle(post('slots', {}), context);
  assert.equal(posted.status, 405);
  assert.equal(posted.headers.get('Allow'), 'GET');
  for (const path of ['', 'nothing', 'constructor', '__proto__', 'slots/', 'book/extra', 'toString']) assert.equal((await handle(get(path), context)).status, 404, path);
  assert.equal((await handle(new Request('https://syberlabs.io/mateo/interview/'), context)).status, 404);
  assert.equal((await handle(new Request('https://syberlabs.io/mateo/interview/apix/slots'), context)).status, 404);
});

test('a booking can be read with its token: the name and company, and no more', async () => {
  const { context } = world({ books: 50 });
  const { cancel } = await (await handle(post('book', GOOD), context)).json();
  const res = await handle(post('find', { start: String(SLOT), token: cancel }), context);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true, start: SLOT, minutes: 30, name: 'Ada Lovelace', company: 'Engines Ltd' });
  for (const key of [{ start: String(SLOT), token: 'f'.repeat(32) }, { start: String(SLOT + 1), token: cancel }, { start: 'x', token: cancel }, { start: String(SLOT), token: 'short' }, { start: String(SLOT) }, {}]) {
    const miss = await handle(post('find', key), context);
    assert.equal(miss.status, 404);
    assert.deepEqual(await miss.json(), { ok: false, error: 'none' });
  }
});

test('cancelling with the token emails only Mateo and frees the time', async () => {
  const { context, sent } = world();
  const { cancel } = await (await handle(post('book', GOOD), context)).json();
  sent.length = 0;
  assert.equal((await handle(post('cancel', { start: String(SLOT), token: 'f'.repeat(32) }), context)).status, 404);
  assert.equal(sent.length, 0);
  const res = await handle(post('cancel', { start: String(SLOT), token: cancel }), context);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
  assert.deepEqual(sent.map(mail => mail.to).sort(), [MAIN]);
  assert.equal(sent[0].subject, 'Interview cancelled: Fri, Dec 18, 10:00 AM PST, Ada Lovelace (Engines Ltd)');
  assert.ok((await slotsOf(context)).includes(SLOT));
  // The link works once.
  assert.equal((await handle(post('cancel', { start: String(SLOT), token: cancel }), context)).status, 404);
  assert.equal(sent.length, 1);
  // The time can be booked again.
  assert.equal((await handle(post('book', GOOD), context)).status, 200);
});

test('a cancellation the founder cannot be told about does not happen', async () => {
  const { context, fails } = world();
  const { cancel } = await (await handle(post('book', GOOD), context)).json();
  fails[MAIN] = 'E_RATE_LIMIT_EXCEEDED';
  const res = await handle(post('cancel', { start: String(SLOT), token: cancel }), context);
  assert.equal(res.status, 502);
  assert.deepEqual(await res.json(), { ok: false, error: 'send_failed', codes: ['E_RATE_LIMIT_EXCEEDED'] });
  assert.deepEqual(context.calendar.state(NOW).taken, [SLOT]);
});

test('when the caps are reached the page is told booking is paused', async () => {
  const { context } = world({ books: 50 });
  const starts = (await slotsOf(context)).slice(0, CAPS.perHour);
  for (const start of starts) assert.equal((await handle(post('book', { ...GOOD, start: String(start) }), context)).status, 200);
  const listed = await (await handle(get('slots'), context)).json();
  assert.equal(listed.open, false);
  assert.deepEqual(listed.slots, []);
  const res = await handle(post('book', { ...GOOD, start: String(SLOT + 6 * 30 * 60_000) }), context);
  assert.equal(res.status, 503);
  assert.deepEqual(await res.json(), { ok: false, error: 'paused' });
});

test('an evaluation can be booked and cancelled with email alone, without exposing it in the calendar URL', async () => {
  const { sent, context } = world();
  const form = { start: GOOD.start, name: GOOD.name, topic: 'Tool evaluation', email: 'ada+trial@example.org' };
  for (const bad of [{ email: '' }, { email: 'x@y.org\nBcc: z@y.org' }, { topic: 'Unknown' }]) {
    assert.equal((await handle(post('book', { ...form, ...bad }), context)).status, 422);
  }
  const result = await handle(post('book', form), context);
  assert.equal(result.status, 200);
  assert.match(sent[0].subject, /^Tool evaluation booked/);
  assert.ok(sent[0].text.includes(form.email));
  const calendar = new TextDecoder().decode(sent[0].attachments[0].content).replace(/\r\n /g, '');
  assert.ok(calendar.includes('https://syberlabs.io/book/'));
  assert.ok(!calendar.includes(form.email));
  const link = sent[0].text.split('\n').find(line => line.startsWith('Add to Google Calendar: '));
  assert.ok(!decodeURIComponent(link).includes(form.email));
  const token = (await result.json()).cancel;
  assert.equal(context.calendar.find(SLOT, token).email, form.email);
  assert.equal((await handle(post('cancel', { start: GOOD.start, token }), context)).status, 200);
  assert.ok(sent.at(-1).text.includes(form.email));
});
