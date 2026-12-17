// The interview booking's four addresses, under syberlabs.io/mateo/interview/api/ (README.md here has the table).
// No Cloudflare API here: everything a request needs arrives in `env` and `calendar`, so api.test.mjs runs this code
// in Node with a stand-in mail binding, rate limiters and calendar.
//
//   GET  slots    the times that can be booked now
//   POST book     start, name, company, linkedin: books a time and emails the founder
//   POST find     start, token: the booking a cancel link is for
//   POST cancel   start, token: frees the time and emails the founder
//
// Nothing is logged: there is no console call and no observability block in wrangler.toml.

import { check } from '../../mateo/interview/fields.js';
import { HOURS } from './config.js';
import { offered, isOffered } from './slots.js';
import { bookedMail, cancelledMail } from './mail.js';

export const BASE = '/mateo/interview/api/';
export const MAX_BYTES = 4 * 1024;

const SECURE = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
};

const json = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { ...SECURE, 'Content-Type': 'application/json; charset=utf-8', ...headers } });
const refuse = (status, error, extra = {}) => json(status, { ok: false, error, ...extra });

const sender = env => ({ from: env.FROM, site: env.SITE, minutes: HOURS.minutes, timeZone: HOURS.timeZone });
const newToken = () => [...crypto.getRandomValues(new Uint8Array(16))].map(byte => byte.toString(16).padStart(2, '0')).join('');

// One counter per network address and minute, held by Cloudflare's rate limiter. The address is written nowhere.
// If the limiter itself fails the request goes on: the calendar's own caps (config.js) still hold.
async function limited(limiter, request) {
  try {
    return !(await limiter.limit({ key: request.headers.get('CF-Connecting-IP') || 'unknown' })).success;
  } catch {
    return false;
  }
}

// A request that changes anything must come from the site's own pages.
function fromSite(request, env) {
  const origins = String(env.ORIGINS || '').split(/[\s,]+/).filter(Boolean);
  const site = request.headers.get('Sec-Fetch-Site');
  return origins.includes(request.headers.get('Origin') || '') && (!site || site === 'same-origin');
}

// The posted form, or the response that refuses it: wrong origin, wrong shape or too long.
async function posted(request, env) {
  if (!fromSite(request, env)) return refuse(403, 'origin');
  const type = (request.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
  if (type !== 'application/x-www-form-urlencoded') return refuse(415, 'type');
  if (Number(request.headers.get('Content-Length') || 0) > MAX_BYTES) return refuse(413, 'size');
  const body = await request.text();
  return new TextEncoder().encode(body).length > MAX_BYTES ? refuse(413, 'size') : new URLSearchParams(body);
}

// Sends one email to each of the founder's addresses, each on its own, so that one address that cannot be reached
// does not hold back the other. Returns how many went and Cloudflare's code for each that did not.
async function notify(env, mail) {
  const to = [env.TO, env.TO_ASSISTANT].filter(Boolean);
  const results = await Promise.allSettled(to.map(address => env.EMAIL.send({ ...mail, to: address })));
  const failed = results.flatMap(result => (result.status === 'rejected' ? [String(result.reason?.code || 'E_UNKNOWN')] : []));
  return { sent: results.length - failed.length, failed };
}

async function slots(request, { env, calendar, now }) {
  if (await limited(env.SLOTS, request)) return refuse(429, 'busy');
  const { taken, open } = await calendar.state(now);
  const free = open ? offered(now, HOURS).filter(start => !taken.includes(start)) : [];
  return json(200, { ok: true, open, minutes: HOURS.minutes, timeZone: HOURS.timeZone, slots: free });
}

// Holds the time, then tells the founder. If no email could be sent the time is freed again and the visitor is
// told, so a booking never stands that he does not know about.
async function reserve(booking, { env, calendar }) {
  const held = await calendar.book(booking);
  if (!held.ok) return refuse(held.error === 'taken' ? 409 : 503, held.error);
  const told = await notify(env, bookedMail(booking, sender(env)));
  if (told.sent === 0) {
    await calendar.remove(booking.start, booking.token);
    return refuse(502, 'send_failed', { codes: told.failed });
  }
  return json(200, { ok: true, start: booking.start, minutes: HOURS.minutes, cancel: booking.token, notified: told });
}

async function book(request, context) {
  const form = await posted(request, context.env);
  if (form instanceof Response) return form;
  // The hidden field is empty for people. A program that fills it is told the booking went, and nothing is kept.
  if (form.get('website')) return json(200, { ok: true });
  if (await limited(context.env.BOOKS, request)) return refuse(429, 'busy');
  const fields = check(name => form.get(name));
  if (!fields.ok) return refuse(422, 'invalid', { fields: fields.bad });
  const start = Number(form.get('start'));
  if (!isOffered(start, context.now, HOURS)) return refuse(409, 'gone');
  return reserve({ ...fields.data, start, token: newToken(), made: context.now }, context);
}

// The time and token a cancel link carries, or the response that refuses the request.
async function keyOf(request, env) {
  const form = await posted(request, env);
  if (form instanceof Response) return form;
  if (await limited(env.BOOKS, request)) return refuse(429, 'busy');
  const start = Number(form.get('start'));
  const token = String(form.get('token') ?? '');
  return Number.isSafeInteger(start) && /^[0-9a-f]{32}$/.test(token) ? { start, token } : refuse(404, 'none');
}

async function find(request, { env, calendar }) {
  const key = await keyOf(request, env);
  if (key instanceof Response) return key;
  const booking = await calendar.find(key.start, key.token);
  if (!booking) return refuse(404, 'none');
  return json(200, { ok: true, start: booking.start, minutes: HOURS.minutes, name: booking.name, company: booking.company });
}

// Tells the founder first and frees the time after, so a time is never freed without his knowing.
async function cancel(request, { env, calendar }) {
  const key = await keyOf(request, env);
  if (key instanceof Response) return key;
  const booking = await calendar.find(key.start, key.token);
  if (!booking) return refuse(404, 'none');
  const told = await notify(env, cancelledMail(booking, sender(env)));
  if (told.sent === 0) return refuse(502, 'send_failed', { codes: told.failed });
  await calendar.remove(key.start, key.token);
  return json(200, { ok: true });
}

const ROUTES = new Map(Object.entries({ slots: ['GET', slots], book: ['POST', book], find: ['POST', find], cancel: ['POST', cancel] }));

// context: { env, calendar, now }. `calendar` has state(now), book(booking), find(start, token), remove(start, token).
export async function handle(request, context) {
  const { pathname } = new URL(request.url);
  const route = pathname.startsWith(BASE) ? ROUTES.get(pathname.slice(BASE.length)) : undefined;
  if (!route) return refuse(404, 'not_found');
  const [method, run] = route;
  return request.method === method ? run(request, context) : json(405, { ok: false, error: 'method' }, { Allow: method });
}
