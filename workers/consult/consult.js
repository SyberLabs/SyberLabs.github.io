// The consultation form's handler (CLAUDE.md, "The consultation form"; README.md here). Pure: everything it needs
// arrives in `env`, so the tests run it with a stand-in mail binding and rate limiter.
//
// One route, POST /consult/send. A request is refused, in this order, unless: it is a POST; its Origin is the site's
// own; it is a urlencoded form of at most MAX_BYTES; the hidden field is empty (if not, it is answered as sent and
// dropped, so a bot learns nothing); the address has not sent LIMIT messages in the last minute; every field passes
// FIELDS. Then one plain-text email goes to the SyberLabs inbox, with the visitor's address as Reply-To.
// Nothing is stored and nothing is logged: there is no console call, no storage binding and no observability.

export const MAX_BYTES = 16 * 1024;

// What a visitor can choose under "What it is about". The form's <select> carries the same values.
export const TOPICS = {
  consultation: 'AI consultation',
  build: 'Custom build',
  partnership: 'Design partnership',
  pilot: 'Pilot of a SyberLabs product',
  other: 'Something else',
};

// Lengths are in characters, after the text is cleaned. A single-line field may not hold a line break: that is
// what would let a value spill into a header.
export const FIELDS = {
  name: { min: 1, max: 100, line: true },
  email: { min: 6, max: 254, line: true },
  company: { min: 0, max: 120, line: true },
  topic: { min: 1, max: 20, line: true },
  message: { min: 20, max: 5000, line: false },
};

const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[A-Za-z]{2,63}$/;

// Turns CRLF, CR and the Unicode line and paragraph separators into LF, removes every other control character but
// the tab, and trims. Line breaks are kept here so that validate() can refuse them in a single-line field.
export function clean(value) {
  return String(value ?? '').replace(/\r\n?|[\u2028\u2029]/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim();
}

// Returns { ok: true, data } or { ok: false, fields: [names that failed] }.
export function validate(form) {
  const data = {};
  const bad = [];
  for (const [name, rule] of Object.entries(FIELDS)) {
    const value = clean(form.get(name));
    if (rule.line && /\n/.test(value)) { bad.push(name); continue; }
    if (value.length < rule.min || value.length > rule.max) { bad.push(name); continue; }
    data[name] = value;
  }
  if (data.email !== undefined && !EMAIL_RE.test(data.email)) bad.push('email');
  if (data.topic !== undefined && !Object.hasOwn(TOPICS, data.topic)) bad.push('topic');
  return bad.length ? { ok: false, fields: [...new Set(bad)] } : { ok: true, data };
}

export function compose(data, env) {
  const topic = TOPICS[data.topic];
  const lines = [
    `Topic: ${topic}`,
    `Name: ${data.name}`,
    `Email: ${data.email}`,
    `Company: ${data.company || 'not given'}`,
    '',
    data.message,
    '',
    '-- ',
    'Sent from the consultation form at https://syberlabs.io/consult/. Reply to this email to answer the sender.',
  ];
  return {
    from: { email: env.FROM, name: 'SyberLabs consultation form' },
    to: env.TO,
    replyTo: { email: data.email, name: data.name },
    subject: `Consultation request: ${topic}, from ${data.name}`.slice(0, 200),
    text: lines.join('\n'),
  };
}

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = v => String(v).replace(/[&<>"']/g, c => ESC[c]);

const SECURE = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
};

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...SECURE, 'Content-Type': 'application/json; charset=utf-8' } });

// What a visitor without JavaScript sees when a send fails: the reason, their message (so nothing typed is lost) and
// a link that opens it in their email app instead.
const WORDS = {
  origin: 'The form must be sent from syberlabs.io.',
  type: 'The form arrived in a shape this page does not accept.',
  size: 'The message is longer than this form accepts. Please shorten it to 5,000 characters.',
  busy: 'Several messages have come from your network in the last minute. Please wait a minute and send it again.',
  invalid: 'Some fields need another look.',
  send_failed: 'The message could not be sent just now.',
};
const FIELD_WORDS = {
  name: 'Name: 1 to 100 characters.',
  email: 'Email: a full address, such as name@company.com.',
  company: 'Company: up to 120 characters.',
  topic: 'What it is about: choose one of the options.',
  message: 'What you are building: 20 to 5,000 characters.',
};

export function failurePage(error, { fields = [], message = '', inbox }) {
  const mailto = `mailto:${inbox}?subject=${encodeURIComponent('AI consultation')}&body=${encodeURIComponent(message.slice(0, 1800))}`;
  const list = fields.map(f => `<li>${esc(FIELD_WORDS[f] || f)}</li>`).join('');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>Not sent | SyberLabs</title><link rel="stylesheet" href="/syberlabs.css"></head>
<body><main id="main" class="sy-container" style="padding-block:96px">
<p class="sy-eyebrow">Book a consultation</p>
<h1>Your message was not sent.</h1>
<p class="sy-body-lg">${esc(WORDS[error] || WORDS.send_failed)}</p>
${list ? `<ul>${list}</ul>` : ''}
${message ? `<p>Your message is below, so nothing is lost:</p><pre style="white-space:pre-wrap;max-width:70ch">${esc(message)}</pre>` : ''}
<p><a class="sy-btn sy-btn--line" href="/consult/">Back to the form</a> <a class="sy-btn sy-btn--ghost" href="${esc(mailto)}">Send it by email instead</a></p>
</main></body></html>`;
}

function fail(status, error, wantsJson, extra = {}, env) {
  if (wantsJson) return json(status, { ok: false, error, ...(extra.fields ? { fields: extra.fields } : {}) });
  return new Response(failurePage(error, { ...extra, inbox: env.TO }), {
    status,
    headers: { ...SECURE, 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; style-src 'self' 'unsafe-inline'; font-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'" },
  });
}

function sent(wantsJson) {
  if (wantsJson) return json(200, { ok: true });
  return new Response(null, { status: 303, headers: { ...SECURE, Location: '/consult/sent/' } });
}

export async function handle(request, env) {
  const url = new URL(request.url);
  if (url.pathname !== '/consult/send') return new Response('Not found', { status: 404, headers: SECURE });
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: { ...SECURE, Allow: 'POST' } });

  const wantsJson = (request.headers.get('Accept') || '').includes('application/json');
  const origins = String(env.ORIGINS || '').split(/[\s,]+/).filter(Boolean);
  const origin = request.headers.get('Origin');
  const site = request.headers.get('Sec-Fetch-Site');
  if (!origin || !origins.includes(origin) || (site && site !== 'same-origin')) return fail(403, 'origin', wantsJson, {}, env);

  const type = (request.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
  if (type !== 'application/x-www-form-urlencoded') return fail(415, 'type', wantsJson, {}, env);
  const declared = Number(request.headers.get('Content-Length') || 0);
  if (declared > MAX_BYTES) return fail(413, 'size', wantsJson, {}, env);
  const body = await request.text();
  if (new TextEncoder().encode(body).length > MAX_BYTES) return fail(413, 'size', wantsJson, {}, env);
  const form = new URLSearchParams(body);
  const message = clean(form.get('message')).slice(0, 5000);

  // The hidden field is empty for people. A bot that fills it is told the message went.
  if (clean(form.get('website')) !== '') return sent(wantsJson);

  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const { success } = await env.SENDS.limit({ key: ip });
  if (!success) return fail(429, 'busy', wantsJson, { message }, env);

  const checked = validate(form);
  if (!checked.ok) return fail(422, 'invalid', wantsJson, { fields: checked.fields, message }, env);

  try {
    await env.EMAIL.send(compose(checked.data, env));
  } catch {
    return fail(502, 'send_failed', wantsJson, { message }, env);
  }
  return sent(wantsJson);
}
