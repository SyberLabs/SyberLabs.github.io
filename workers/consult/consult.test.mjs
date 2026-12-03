// node --test workers/consult/consult.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { handle, validate, clean, compose, failurePage, TOPICS, MAX_BYTES } from './consult.js';

const ENV = () => {
  const sent = [];
  let left = 5;
  return {
    sent,
    ORIGINS: 'https://syberlabs.io', FROM: 'consult@syberlabs.io', TO: 'syberlabs.support@gmail.com',
    EMAIL: { send: async m => { sent.push(m); return { messageId: 'x' }; } },
    SENDS: { limit: async () => ({ success: left-- > 0 }) },
  };
};
const GOOD = { name: 'Ada Lovelace', email: 'ada@example.com', company: 'Engines Ltd', topic: 'build', message: 'We want an agent that drafts quotes from RFQs and a person approves each one.' };
const req = (fields = GOOD, { origin = 'https://syberlabs.io', json = true, type = 'application/x-www-form-urlencoded', method = 'POST', path = '/consult/send', headers = {} } = {}) =>
  new Request(`https://syberlabs.io${path}`, {
    method,
    headers: { 'Content-Type': type, ...(origin ? { Origin: origin } : {}), ...(json ? { Accept: 'application/json' } : {}), 'CF-Connecting-IP': '203.0.113.9', ...headers },
    body: method === 'POST' ? new URLSearchParams(fields).toString() : undefined,
  });

test('a good message is sent once, to the inbox, with the visitor as Reply-To', async () => {
  const env = ENV();
  const res = await handle(req(), env);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
  assert.equal(env.sent.length, 1);
  const m = env.sent[0];
  assert.equal(m.to, 'syberlabs.support@gmail.com');
  assert.equal(m.from.email, 'consult@syberlabs.io');
  assert.deepEqual(m.replyTo, { email: 'ada@example.com', name: 'Ada Lovelace' });
  assert.match(m.subject, /^Consultation request: Custom build, from Ada Lovelace$/);
  assert.match(m.text, /Company: Engines Ltd/);
  assert.ok(m.text.includes(GOOD.message));
});

test('without JavaScript a sent form is redirected to the confirmation page', async () => {
  const res = await handle(req(GOOD, { json: false }), ENV());
  assert.equal(res.status, 303);
  assert.equal(res.headers.get('Location'), '/consult/sent/');
});

test('only POST on /consult/send', async () => {
  assert.equal((await handle(req(GOOD, { path: '/consult/other' }), ENV())).status, 404);
  const res = await handle(req(GOOD, { method: 'GET' }), ENV());
  assert.equal(res.status, 405);
  assert.equal(res.headers.get('Allow'), 'POST');
});

test('another origin, a missing origin or a cross-site fetch is refused and nothing is sent', async () => {
  for (const opts of [{ origin: 'https://evil.example' }, { origin: null }, { headers: { 'Sec-Fetch-Site': 'cross-site' } }]) {
    const env = ENV();
    const res = await handle(req(GOOD, opts), env);
    assert.equal(res.status, 403);
    assert.equal(env.sent.length, 0);
  }
});

test('only a urlencoded form of at most 16 KiB is read', async () => {
  assert.equal((await handle(req(GOOD, { type: 'application/json' }), ENV())).status, 415);
  assert.equal((await handle(req(GOOD, { type: 'multipart/form-data' }), ENV())).status, 415);
  const big = { ...GOOD, message: 'x'.repeat(MAX_BYTES) };
  assert.equal((await handle(req(big), ENV())).status, 413);
});

test('a filled hidden field is answered as sent and dropped', async () => {
  const env = ENV();
  const res = await handle(req({ ...GOOD, website: 'http://spam.example' }), env);
  assert.equal(res.status, 200);
  assert.equal(env.sent.length, 0);
});

test('the sixth message in a minute from one address is refused', async () => {
  const env = ENV();
  for (let i = 0; i < 5; i++) assert.equal((await handle(req(), env)).status, 200);
  const res = await handle(req(), env);
  assert.equal(res.status, 429);
  assert.equal((await res.json()).error, 'busy');
  assert.equal(env.sent.length, 5);
});

test('a line break in a single-line field is refused: no header can be injected', async () => {
  for (const field of ['name', 'email', 'company', 'topic']) {
    const env = ENV();
    const res = await handle(req({ ...GOOD, [field]: `${GOOD[field]}\r\nBcc: victim@example.com` }), env);
    assert.equal(res.status, 422, field);
    assert.ok((await res.json()).fields.includes(field), field);
    assert.equal(env.sent.length, 0);
  }
});

test('each field is checked', () => {
  const v = o => validate(new URLSearchParams({ ...GOOD, ...o }));
  assert.equal(v({}).ok, true);
  assert.deepEqual(v({ name: '' }).fields, ['name']);
  assert.deepEqual(v({ name: 'n'.repeat(101) }).fields, ['name']);
  assert.deepEqual(v({ email: 'not-an-address' }).fields, ['email']);
  assert.deepEqual(v({ email: 'a@b' }).fields, ['email']);
  assert.deepEqual(v({ email: 'a <x>@b.com' }).fields, ['email']);
  assert.deepEqual(v({ company: '' }).ok, true);
  assert.deepEqual(v({ topic: 'admin' }).fields, ['topic']);
  assert.deepEqual(v({ topic: '__proto__' }).fields, ['topic']);
  assert.deepEqual(v({ message: 'too short' }).fields, ['message']);
  assert.deepEqual(v({ message: 'm'.repeat(5001) }).fields, ['message']);
  for (const key of Object.keys(TOPICS)) assert.equal(v({ topic: key }).ok, true, key);
});

test('control characters are removed and line endings normalised; the message keeps its lines', () => {
  assert.equal(clean('  a\u0000b\u0007c  '), 'abc');
  assert.equal(clean('one\r\ntwo\rthree four'), 'one\ntwo\nthree\nfour');
  assert.equal(clean('tab\there'), 'tab\there');
  const ok = validate(new URLSearchParams({ ...GOOD, message: 'line one is here\r\nline two is here' }));
  assert.equal(ok.data.message, 'line one is here\nline two is here');
});

test('a failed send says so and keeps the message', async () => {
  const env = ENV();
  env.EMAIL.send = async () => { throw Object.assign(new Error('nope'), { code: 'E_RECIPIENT_NOT_ALLOWED' }); };
  const res = await handle(req(), env);
  assert.equal(res.status, 502);
  assert.equal((await res.json()).error, 'send_failed');
  const page = await (await handle(req(GOOD, { json: false }), env)).text();
  assert.match(page, /Your message was not sent/);
  assert.ok(page.includes('We want an agent that drafts quotes'));
  assert.match(page, /mailto:syberlabs\.support@gmail\.com\?subject=AI%20consultation&amp;body=/);
});

test('the failure page escapes what the visitor typed', () => {
  const page = failurePage('invalid', { fields: ['email'], message: '<script>alert(1)</script>"', inbox: 'x@y.z' });
  assert.ok(!page.includes('<script>alert'));
  assert.ok(page.includes('&lt;script&gt;alert(1)&lt;/script&gt;&quot;'));
});

test('every response is uncached and unsniffable', async () => {
  for (const r of [req(), req(GOOD, { origin: 'https://evil.example' }), req(GOOD, { json: false })]) {
    const res = await handle(r, ENV());
    assert.equal(res.headers.get('Cache-Control'), 'no-store');
    assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff');
  }
});

test('the subject is one line and capped', () => {
  const m = compose({ ...GOOD, name: 'n'.repeat(100) }, ENV());
  assert.ok(!/\n/.test(m.subject));
  assert.ok(m.subject.length <= 200);
});
