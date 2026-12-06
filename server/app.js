// The Function's front door. Order matters: ORIGIN -> canonical host -> config -> method rules -> /admin
// -> CSRF -> session -> route -> access -> form -> handler. Every response leaves through secure().
import { CSP, CSP_WITH_GOOGLE, HttpError, checkCsrf, clearCookie, html, readForm, redirect, secure } from './http.js';
import { secretKeyBytes } from './crypto.js';
import { PUBLIC, SIGNED_IN } from './permissions.js';
import { TABLE, match, ownerPage, tableFor } from './routes.js';
import { googleEnabled } from './providers.js';
import { SESSION_COOKIE, loadSession } from './session.js';
import { accountApi, accountCors, isAccountApi } from './account-api.js';
import { errorHtml, forbiddenHtml, notFoundHtml, unavailableHtml } from './views/forbidden.js';

const REQUIRED = ['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET', 'APP_SECRET'];

const configured = env => REQUIRED.every(k => typeof env[k] === 'string' && env[k].length > 0) &&
  Boolean(secretKeyBytes(env.APP_SECRET)) && Boolean(env.DB);

const isAdminPath = p => p === '/admin' || p.startsWith('/admin/');
const noHead = p => p.startsWith('/auth/start/') || p.startsWith('/auth/callback/');

// RFC-0002 2.1, 3.4: rendered in place on the path that failed, so a reload retries.
const unavailable = pathname => html(unavailableHtml(pathname), { status: 503 });

// Every error is an HTML page (RFC-0002 R1-8: no /api/*, so no JSON error shape).
function fail(ctx, code) {
  const err = code instanceof HttpError ? code : new HttpError(code);
  if (err.code === 'not_found') return html(notFoundHtml(ctx), { status: 404 });
  return html(errorHtml(ctx, err), { status: err.status });
}

function methodNotAllowed(ctx, allow) {
  const res = fail(ctx, 'method_not_allowed');
  res.headers.set('Allow', allow.join(', '));
  return res;
}

// Signed out on a gated route (every one is under /admin/): 303 to sign-in with the page to come back to.
function signinRequired(ctx, stale) {
  const { pathname, search } = ctx.url;
  const cookies = stale ? [clearCookie(SESSION_COOKIE)] : [];
  const next = ctx.request.method === 'POST' ? ownerPage(TABLE, pathname) : pathname + search;
  return redirect(`/auth/signin?next=${encodeURIComponent(next)}${stale ? '&e=expired_session' : ''}`, { cookies });
}

// A response for a request no route may answer: a method this app never takes, HEAD where a route refuses it,
// the bare /admin, or a POST from another origin. null when the request may go on.
function refuseEarly(ctx) {
  const { method } = ctx.request;
  const { pathname, search } = ctx.url;
  if (!['GET', 'HEAD', 'POST'].includes(method)) return methodNotAllowed(ctx, ['GET', 'HEAD', 'POST']);
  if (method === 'HEAD' && noHead(pathname)) return methodNotAllowed(ctx, pathname.startsWith('/auth/start/') ? ['POST'] : ['GET']);
  if (pathname === '/admin' && method !== 'POST') return redirect('/admin/' + search, { status: 308 });
  if (method === 'POST' && !checkCsrf(ctx.request, ctx.env.ORIGIN)) return fail(ctx, 'csrf');
  return null;
}

// Signed out on a gated route: sign in. Signed in without the route's permission: 403. null when allowed.
function refuseAccess(ctx, access, stale) {
  if (access === PUBLIC) return null;
  if (!ctx.user) return signinRequired(ctx, stale);
  if (access !== SIGNED_IN && !ctx.perms.has(access)) return html(forbiddenHtml(ctx, access), { status: 403 });
  return null;
}

async function route(request, env, now) {
  const url = new URL(request.url);
  const ctx = { request, env, url, now, params: {}, form: new URLSearchParams(), user: null, perms: new Set() };
  if (!configured(env)) return unavailable(url.pathname);
  const early = refuseEarly(ctx);
  if (early) return early;

  // Only /admin* reads the session. Every /auth/ route is PUBLIC: the sign-in page never reads D1 or
  // redirects, with or without a cookie, and sign-out reads its own cookie (RFC-0002 R3-1, 2.2).
  const session = isAdminPath(url.pathname) ? await loadSession(env, request, now) : { user: null, perms: null, stale: false };
  ctx.user = session.user || null;
  ctx.perms = session.perms || new Set();

  const found = match(tableFor(env), request.method, url.pathname);
  if (!found) return !ctx.user && isAdminPath(url.pathname) ? signinRequired(ctx, session.stale) : fail(ctx, 'not_found');
  if (found.methods) return methodNotAllowed(ctx, found.methods.includes('GET') ? [...found.methods, 'HEAD'] : found.methods);
  ctx.params = found.params;
  const denied = refuseAccess(ctx, found.route.access, session.stale);
  if (denied) return denied;
  try {
    if (request.method === 'POST') ctx.form = await readForm(request);
    return await found.route.handler(ctx);
  } catch (err) {
    if (err instanceof HttpError) return fail(ctx, err);
    throw err;
  }
}

const apiUnavailable = () => Response.json({ version: 1, error: 'unavailable' }, { status: 503 });

// pages.dev and preview hosts never serve the app: the same path on the canonical origin.
async function respond(request, env, now, api) {
  const url = new URL(request.url);
  if (!env || typeof env.ORIGIN !== 'string' || !env.ORIGIN) return api ? apiUnavailable() : unavailable(url.pathname);
  if (url.origin !== env.ORIGIN) return redirect(env.ORIGIN + url.pathname + url.search, { status: 308 });
  try {
    return api ? await accountApi(request, env, now) : await route(request, env, now);
  } catch (err) {
    // Fail closed (D1 down, a bug). The message may hold data, so only its class is logged.
    console.error(`staff: unhandled ${err && err.name ? err.name : 'error'}`);
    return api ? apiUnavailable() : unavailable(url.pathname);
  }
}

export async function handle(request, env, now = Date.now()) {
  const url = new URL(request.url);
  const api = isAccountApi(url.pathname);
  let res = secure(await respond(request, env, now, api), googleEnabled(env) ? CSP_WITH_GOOGLE : CSP);
  if (api && url.origin === env?.ORIGIN) res = accountCors(res, request, env);
  if (request.method === 'HEAD') return new Response(null, { status: res.status, statusText: res.statusText, headers: res.headers });
  return res;
}
