// Views: every page renders inside the shared chrome with no script, every value is escaped, the nav
// follows permissions, the sign-in page reads no D1 and never redirects.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv, signIn, call, seedUser, HOUR } from './helpers.js';
import { page, navItems, alert, field } from '../views/layout.js';
import { ERROR_COPY, signinBody } from '../views/signin.js';
import { forbiddenHtml, deniedHtml, notFoundHtml, errorHtml, unavailableHtml, CSRF_COPY } from '../views/forbidden.js';
import { confirmHtml, actingAs } from '../views/confirm.js';
import { HttpError } from '../http.js';
import { newId } from '../crypto.js';

const XSS = `<script>alert(1)</script>'"><img src=x>`;
const ALL = ['id:users.read', 'id:audit.read'];

// A ctx for calling views directly.
function ctxFor({ perms = [], user = {}, path = '/admin/', method = 'GET' } = {}) {
  const url = new URL(path, 'https://syberlabs.io');
  return {
    env: { ORIGIN: 'https://syberlabs.io' }, url, now: Date.now(), request: new Request(url, { method }),
    form: new URLSearchParams(), perms: new Set(perms),
    user: { id: 'u1', identityId: 'i1', sessionHash: 'h', displayName: 'Test user', provider: 'github', login: 'test-user', email: null, expiresAt: Date.now() + HOUR, ...user },
  };
}

function assertShell(body) {
  assert.match(body, /^<!doctype html>/);
  assert.match(body, /<html lang="en" data-field="calm">/);
  assert.match(body, /<meta name="robots" content="noindex, nofollow">/);
  assert.match(body, /<link rel="stylesheet" href="\/syberlabs\.css\?v=20261207">/);
  assert.match(body, /<link rel="stylesheet" href="\/staff\.css\?v=20261207">/);
  assert.match(body, /<!--email_off-->[\s\S]*<main id="main" class="staff sy-container" tabindex="-1">[\s\S]*<\/main>[\s\S]*<!--\/email_off-->/);
  // RFC-0002 2.6 and test 10: the staff header, never the public one, its Atlas or remote fonts.
  assert.match(body, /<a class="sy-skip" href="#main">Skip to content<\/a>\n<div class="sy-field-host" aria-hidden="true"><\/div>\n<header class="staff-header">/);
  assert.match(body, /<a class="sy-lockup" href="\/"/);
  assert.match(body, /<footer class="(?:sy-footer|portal-footer sy-container)">/);
  assert.doesNotMatch(body, /<script/i, 'staff pages load no script');
  for (const banned of ['sy-atlas', 'sy-nav', 'sy-header', 'sy-menu', 'fonts.googleapis.com', 'fonts.gstatic.com']) {
    assert.ok(!body.includes(banned), banned);
  }
}

const noRawXss = body => {
  assert.ok(!body.includes('<script>alert(1)'), 'raw <script> leaked');
  assert.ok(!body.includes('<img src=x>'), 'raw <img> leaked');
  assert.ok(!body.includes(`'"><img`), 'attribute breakout leaked');
};

// ---- layout and nav ------------------------------------------------------------------------------

test('nav is filtered by permissions and always includes Launchpad, Saved things and Account (RFC-0002 3.3, test 10)', () => {
  assert.deepEqual(navItems(ctxFor()).map(i => i.id), ['portal', 'saves', 'account']);
  assert.deepEqual(navItems(ctxFor({ perms: ['id:audit.read'] })).map(i => i.id), ['portal', 'audit', 'saves', 'account']);
  assert.deepEqual(navItems(ctxFor({ perms: ['id:users.read', 'id:audit.read'] })).map(i => i.id), ['portal', 'people', 'roles', 'audit', 'saves', 'account']);

  const none = page(ctxFor(), { title: 'X', body: '', section: 'account' });
  assertShell(none);
  assert.match(none, /aria-label="Workspace"/);
  assert.match(none, /href="\/admin\/account" aria-current="page"/);
  assert.doesNotMatch(none, /aria-label="Team"/);
  const reader = page(ctxFor({ perms: ['id:audit.read'] }), { title: 'X', body: '', section: 'audit' });
  assert.match(reader, /<a href="\/admin\/audit" aria-current="page">[\s\S]*?<span>Audit<\/span><\/a>/);
  assert.match(reader, /<a href="\/admin\/account">[\s\S]*?<span>Account<\/span><\/a>/);
  assert.doesNotMatch(reader, /\/admin\/people|\/admin\/roles/);
  assertShell(reader);
  assert.doesNotMatch(reader, /sy-badge--private|Staff only/, 'no Private badge (RFC-0002 2.6)');
});

test('workspace shell keeps profile and permission-filtered desktop and mobile navigation available without scripts', () => {
  const html = page(ctxFor({ perms: ['id:audit.read'], user: { login: 'octocat' } }), { title: 'X', body: '', section: 'audit' });
  assert.match(html, /<body class="workspace-app">/);
  assert.match(html, /class="workspace-sidebar"/);
  assert.match(html, /<details class="workspace-mobile-nav"><summary>Navigate<\/summary>/);
  assert.equal((html.match(/aria-label="Workspace"/g) || []).length, 2);
  assert.equal((html.match(/aria-label="Team"/g) || []).length, 2);
  assert.equal((html.match(/href="\/admin\/audit" aria-current="page"/g) || []).length, 2);
  assert.equal((html.match(/action="\/auth\/signout"/g) || []).length, 2);
  assert.match(html, /aria-label="Profile: @octocat \(GitHub\)"/);
  assert.match(html, /staff-profile__label">@octocat<small>GitHub<\/small>/);
  assert.doesNotMatch(html, /\/admin\/people|\/admin\/roles/);
  const byId = page(ctxFor({ user: { login: null, subject: '4242' } }), { title: 'X', body: '' });
  assert.match(byId, /Profile: GitHub id 4242 \(GitHub\)/);
  assertShell(html);
});

test('bare pages (admin: false): the lockup only, no Sign out, account line or nav; signOut: true keeps Sign out', () => {
  const html = page(ctxFor(), { title: 'Sign in', body: '<p>x</p>', admin: false });
  assertShell(html);
  const header = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
  assert.equal(header.split('staff-header__row').length - 1, 1);
  assert.doesNotMatch(header, /auth\/signout|staff-nav|Signed in as/);
  assert.match(html, /<title>Sign in · SyberLabs staff<\/title>/);
  const gated503 = page(null, { title: 'Unavailable', body: '', admin: false, signOut: true });
  assert.match(gated503, /action="\/auth\/signout"/);
  assert.doesNotMatch(gated503, /staff-nav|Signed in as/);
});

test('alert kinds and field markup follow RFC-0002 3.4', () => {
  assert.match(alert('danger', 'x'), /class="sy-alert sy-alert--danger staff-alert" role="alert"/);
  assert.match(alert('neutral', 'x'), /class="sy-alert staff-alert" role="status"/);
  const f = field({ name: 'date', label: 'Date', value: XSS, error: 'Use a date like 2026-10-09.' });
  assert.match(f, /class="sy-field staff-field is-invalid"/);
  assert.match(f, /<label class="sy-field__label" for="f-date">Date<\/label>/);
  assert.match(f, /aria-invalid="true" aria-describedby="f-date-err"/);
  assert.match(f, /<p class="sy-field__error" id="f-date-err">Use a date like 2026-10-09\.<\/p>/);
  noRawXss(f);
});

// ---- escaping of names everywhere a name appears -----------------------------------------------

test('display names and logins are escaped in every view that shows them', () => {
  const ctx = ctxFor({ user: { displayName: XSS, login: XSS }, perms: ALL });
  const pages = [
    page(ctx, { title: XSS, body: '' }),
    forbiddenHtml(ctx, 'id:audit.read'),
    deniedHtml(ctx, { provider: 'github', name: XSS, next: XSS }),
    deniedHtml(ctx, { provider: 'google', name: XSS }),
    confirmHtml(ctx, { title: XSS, lines: [`${actingAs(ctx.user)} are granting admin.`], action: '/admin/people/roles/grant', fields: { user: XSS }, submitLabel: XSS }),
    errorHtml(ctx, new HttpError('bad_request', XSS)),
    notFoundHtml(ctx),
  ];
  for (const html of pages) {
    assertShell(html);
    noRawXss(html);
  }
  assert.ok(pages[0].includes('&lt;script&gt;alert(1)&lt;/script&gt;&#39;&quot;&gt;&lt;img src=x&gt;'));
});

// ---- the sign-in page -------------------------------------------------------------------------

test('sign-in page: chrome, the GitHub button only while Google is off, sanitized next, privacy link', async () => {
  const env = makeEnv();
  const res = await call(env, '/auth/signin?next=//evil.com');
  assert.equal(res.status, 200);
  const body = await res.text();
  assertShell(body);
  assert.match(body, /<title>Sign in · SyberLabs staff<\/title>/);
  assert.match(body, /Sign in\.<\/h1>/);
  assert.equal(body.match(/action="\/auth\/start\//g).length, 1);
  assert.match(body, /action="\/auth\/start\/github"/);
  assert.match(body, /<input type="hidden" name="next" value="\/admin\/">/);
  assert.doesNotMatch(body, /evil\.com/);
  assert.match(body, /href="\/privacy\/#staff"/);
  assert.match(body, /Continue with GitHub/);
  assert.doesNotMatch(body, /Google|staff-google/);
  assert.match(body, /Only people SyberLabs has added can sign in\./);
  assert.match(body, /<svg class="staff-provider__mark"/);
});

test('every ?e= code renders its RFC-0002 3.4 copy first after the h1, in the title too; unknown codes are ignored', async () => {
  const env = makeEnv();
  const expected = {
    cancelled: ['Sign-in was cancelled. Try again.', 'Sign-in was cancelled'],
    expired: ["That sign-in couldn&#39;t be finished. Try again. If this keeps happening, allow cookies for syberlabs.io.", 'That sign-in couldn’t be finished'],
    provider: ["GitHub didn&#39;t finish the sign-in. Try again, or <a href=\"mailto:", 'GitHub didn’t finish the sign-in'],
    disabled: ['This account has been turned off. <a href="mailto:', 'This account has been turned off'],
    expired_session: ['Your session ended. Sign in again.', 'Your session ended'],
    signed_out: ["You&#39;re signed out.", 'You’re signed out'],
    signed_out_all: ["You&#39;re signed out on every device.", 'You’re signed out on every device'],
  };
  assert.deepEqual(Object.keys(ERROR_COPY).sort(), Object.keys(expected).sort());
  for (const [code, [text, title]] of Object.entries(expected)) {
    const body = await (await call(env, `/auth/signin?e=${code}&p=github`)).text();
    assert.ok(body.replace(/'/g, '&#39;').includes(text), `${code} copy`);
    assert.ok(body.includes(`<title>${title} · Sign in · SyberLabs staff</title>`), `${code} title`);
    assert.match(body, /<\/h1>\s*<\/div>\s*<div class="sy-alert/, `${code}: alert right after the h1`);
    assert.match(body, /\/auth\/start\/github/);
  }
  // "Unavailable" is not a code: ?e=unconfigured means nothing, and good config always shows the buttons.
  for (const junk of ['<b>nope', 'unconfigured']) {
    const body = await (await call(env, `/auth/signin?e=${encodeURIComponent(junk)}`)).text();
    assert.doesNotMatch(body, /sy-alert/, junk);
    assert.doesNotMatch(body, /nope|unavailable/, junk);
    assert.match(body, /\/auth\/start\/github/, junk);
  }
});

test('e=provider names the provider from p, and any other p says "The sign-in provider"', async () => {
  const env = makeEnv();
  const named = await (await call(env, '/auth/signin?e=provider&p=github')).text();
  assert.match(named, /GitHub didn't finish the sign-in\./);
  for (const p of ['', '&p=gitlab', '&p=%3Cb%3E', '&p=constructor']) {
    const body = await (await call(env, `/auth/signin?e=provider${p}`)).text();
    assert.match(body, /The sign-in provider didn't finish the sign-in\. Try again, or <a href="mailto:[^"]+">email SyberLabs<\/a>\./, p);
    assert.doesNotMatch(body, /gitlab|<b>/, p);
  }
});

test('the GitHub button is solid, full width and the only way in (RFC-0002 3.2)', async () => {
  const body = await (await call(makeEnv(), '/auth/signin')).text();
  assert.match(body, /<button class="sy-btn sy-btn--solid staff-provider" type="submit"><svg class="staff-provider__mark"[^>]*>[\s\S]*?<\/svg><span>Continue with GitHub<\/span><\/button>/);
  assert.match(body, /<p class="sy-eyebrow">Staff<\/p>\s*<h1 class="sy-display">Sign in\.<\/h1>/);
});

test('signed out with switch=1: the copy changes and every button asks for the account picker', async () => {
  const body = await (await call(makeEnv(), '/auth/signin?e=signed_out&switch=1')).text();
  assert.ok(body.includes("You're signed out. Choose the account to use."));
  assert.equal(body.match(/name="switch" value="1"/g).length, 1);
  assert.doesNotMatch(body, /name="prompt"/);
});

// Review round 3, finding 2 (RFC-0002 R3-1, 3.2, test 3 and 8): the sign-in page never reads D1 and never
// redirects, with no cookie, a live session cookie or a dead one, so it cannot loop with a gated page.
test('the sign-in page makes zero D1 calls and answers 200 with no cookie, a valid one and a dead one', async () => {
  const env = makeEnv();
  const live = await signIn(env.DB, { perms: [] });
  const dead = await signIn(env.DB, { perms: [], now: Date.now() - 13 * HOUR });
  let calls = 0;
  const real = env.DB;
  env.DB = { prepare: (...a) => { calls++; return real.prepare(...a); }, batch: (...a) => { calls++; return real.batch(...a); } };
  for (const cookie of [undefined, live.cookie, dead.cookie]) {
    const res = await call(env, `/auth/signin?next=/admin/audit&invite=${'A'.repeat(43)}`, { cookie });
    assert.equal(res.status, 200, String(cookie));
    assert.equal(res.headers.get('Location'), null);
    assert.equal(res.headers.getSetCookie().length, 0, 'not even an expiry: no D1 read, so nothing is known');
    const body = await res.text();
    assert.match(body, /name="next" value="\/admin\/audit"/);
    assert.match(body, /action="\/auth\/start\/github"/);
    assert.doesNotMatch(body, /AAAAAAAAAA|name="invite"|sy-alert/);
  }
  assert.equal(calls, 0);

  // The dead cookie's loop, end to end: /admin/ expires it and sends it here, and here renders the page.
  env.DB = real;
  const gated = await call(env, '/admin/', { cookie: dead.cookie });
  assert.equal(gated.headers.get('Location'), '/auth/signin?next=%2Fadmin%2F&e=expired_session');
  const signin = await call(env, gated.headers.get('Location'), { cookie: dead.cookie });
  assert.equal(signin.status, 200);
  assert.match(await signin.text(), /Your session ended\. Sign in again\./);
});

// RFC-0002 3.4: 503 in place, never a redirect or a code. The sign-in page hides its buttons; a gated page
// keeps the lockup and Sign out but not the account line or nav, because the session was not resolved.
test('503 renders in place: sign-in unavailable on /auth/, staff pages unavailable under /admin/', async () => {
  const signin = unavailableHtml('/auth/signin');
  assertShell(signin);
  assert.ok(signin.includes('Sign-in is unavailable right now. Reload in a minute, or <a href="mailto:'));
  assert.doesNotMatch(signin, /\/auth\/start\//);
  assert.doesNotMatch(signin, /action="\/auth\/signout"/);
  assert.equal(signinBody({ code: 'expired', next: '/admin/' }).match(/<form/g).length, 1);

  const gated = unavailableHtml('/admin/people');
  assertShell(gated);
  assert.ok(gated.includes('Staff pages are unavailable right now. Reload in a minute, or <a href="mailto:'));
  assert.match(gated, /action="\/auth\/signout"/);
  assert.doesNotMatch(gated, /staff-nav|Signed in as|\/auth\/start\//);

  for (const [path, copy] of [['/auth/signin', 'Sign-in is unavailable'], ['/admin/people', 'Staff pages are unavailable']]) {
    const res = await call(makeEnv({ APP_SECRET: '' }), path);
    assert.equal(res.status, 503, path);
    assert.equal(res.headers.get('Location'), null, path);
    assert.ok((await res.text()).includes(copy), path);
  }
});

// ---- admin pages through handle() --------------------------------------------------------------

test('no keys at all: personal pages remain available and the account page explains team access', async () => {
  const env = makeEnv();
  const nobody = await signIn(env.DB, { perms: [], login: XSS });
  const home = await call(env, '/admin/', { cookie: nobody.cookie });
  assert.equal(home.status, 200);
  const portal = await home.text();
  noRawXss(portal);
  assert.match(portal, /<a\b(?=[^>]*class="[^"]*\bportal-card\b)(?=[^>]*href="\/admin\/account")[^>]*>/);
  assert.doesNotMatch(portal, /href="\/admin\/(?:people|roles|audit)"/);
  assert.match(portal, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  const empty = await (await call(env, '/admin/account', { cookie: nobody.cookie })).text();
  assertShell(empty);
  noRawXss(empty);
  const guidance = empty.match(/<aside class="account-guidance">([\s\S]*?)<\/aside>/)?.[1];
  assert.ok(guidance, 'zero-permission users receive guidance');
  assert.match(guidance, /href="\/admin\/">launchpad<\/a>/);
  assert.match(guidance, /href="\/admin\/saves">saved things<\/a>/);
  assert.match(guidance, /If you need team tools, ask an admin for a role/);
  assert.match(guidance, /href="mailto:[^"]+">Email SyberLabs<\/a>/);
  assert.doesNotMatch(empty, /only this account page is open to you/);
  assert.ok(empty.indexOf('account-guidance') > empty.indexOf('id="session-h"'), 'optional team guidance follows the account controls');

  const reader = await signIn(env.DB, { perms: ['id:audit.read'] });
  const page = await (await call(env, '/admin/account', { cookie: reader.cookie })).text();
  assert.doesNotMatch(page, /If you need team tools, ask an admin for a role/);
});

test('account page: methods with date added, the session line, the "Don\'t recognise" line', async () => {
  const env = makeEnv();
  const now = Date.UTC(2026, 9, 9, 14, 2);
  const u = await signIn(env.DB, { perms: [], login: 'acct-test', now });
  const res = await call(env, '/admin/account?added=google', { cookie: u.cookie, now: now + 20 * 60000 });
  assert.equal(res.status, 200);
  const body = await res.text();
  assertShell(body);
  assert.match(body, /@acct-test <span class="sy-small">\(this session\)<\/span>/);
  assert.match(body, /Added <time datetime="2026-10-09T14:02:00.000Z">2026-10-09 14:02 UTC<\/time>/);
  assert.match(body, /This session ends in 11 h 40 min, at <time datetime="2026-10-10T02:02:00.000Z">02:02 UTC<\/time>\. It started at <time datetime="2026-10-09T14:02:00.000Z">2026-10-09 14:02 UTC<\/time>\./);
  assert.match(body, /Don't recognise one of these\? Press Sign out everywhere, then <a href="mailto:[^"]+">email SyberLabs<\/a> and we'll remove it\./);
  assert.match(body, /action="\/admin\/account\/signout-everywhere"/);
  assert.doesNotMatch(body, /is added\.|Add Google|add-google/, 'Google is off in makeEnv(): nothing about it renders');
});

test('a missing key renders the 403 page with switch-account sign-out', async () => {
  const env = makeEnv();
  const u = await signIn(env.DB, { perms: ['id:users.read'], login: 'reader-test' });
  const res = await call(env, '/admin/audit', { cookie: u.cookie });
  assert.equal(res.status, 403);
  const body = await res.text();
  assertShell(body);
  assert.match(body, /You're signed in as @reader-test \(GitHub\)\. This page is for people who can read the audit log\./);
  assert.match(body, /<a class="sy-btn sy-btn--line" href="\/admin\/">Back to staff home<\/a>/);
  assert.match(body, /<input type="hidden" name="next" value="\/admin\/audit"><input type="hidden" name="switch" value="1"><button[^>]*>Sign out and switch account</);
});

test('the denied page (case b): solid Try another account, Ask for access as a text link', () => {
  const body = deniedHtml(ctxFor(), { provider: 'github', name: 'stranger', next: '/admin/audit' });
  assertShell(body);
  assert.match(body, /<strong>This GitHub account \(@stranger\) doesn't have access to SyberLabs\.<\/strong>/);
  assert.match(body, /Only people SyberLabs has added can sign in\. If you were added, you may be signed in to GitHub as a different account\./);
  assert.match(body, /action="\/auth\/start\/github"[^>]*><input type="hidden" name="next" value="\/admin\/audit"><input type="hidden" name="switch" value="1"><button class="sy-btn sy-btn--solid" type="submit">Try another account<\/button>/);
  assert.match(body, /<a class="staff-link" href="mailto:[^"]+">Ask for access<\/a>/);
  assert.match(body, /<title>No access · Sign in · SyberLabs staff<\/title>/);
  assert.doesNotMatch(body, /Signed in as|staff-nav/);
});

test('404 and CSRF pages render in the chrome', async () => {
  const env = makeEnv();
  const u = await signIn(env.DB, { perms: [] });
  const nf = await call(env, '/admin/nope', { cookie: u.cookie });
  assert.equal(nf.status, 404);
  const nfBody = await nf.text();
  assertShell(nfBody);
  assert.match(nfBody, /<title>Not found · SyberLabs staff<\/title>/);
  assert.match(nfBody, /There's no staff page here\./);
  assert.match(nfBody, /href="\/admin\/">Back to staff home</);
  assert.match(nfBody, /<nav class="staff-nav" aria-label="Workspace">/);
  const csrf = await call(env, '/admin/account/signout-everywhere', { cookie: u.cookie, form: { a: 1 }, origin: 'https://sketch.syberlabs.io' });
  assert.equal(csrf.status, 403);
  assert.ok((await csrf.text()).includes(CSRF_COPY.replace(/'/g, '&#39;')));
});

test('audit page: an ordered list of one-line sentences, newest first, names never hex, empty state', async () => {
  const env = makeEnv();
  const admin = await signIn(env.DB, { perms: ['id:audit.read'], login: 'octocat' });
  const empty = await (await call(env, '/admin/audit', { cookie: admin.cookie })).text();
  assert.match(empty, /Nothing recorded yet\./);
  const byId = seedUser(env.DB, { login: null, subject: '4242' });
  const ins = env.DB.sqlite.prepare('INSERT INTO audit_events (at, actor_user_id, action, target_type, target_id, detail_json, ip_prefix) VALUES (?, ?, ?, ?, ?, ?, ?)');
  const at = Date.UTC(2026, 9, 9, 14, 2);
  ins.run(at, admin.userId, 'user.disable', 'user', byId.userId, '{}', '203.0.113.0/24');
  ins.run(at + 1000, null, 'changes.create', 'change_entry', 'c1', JSON.stringify({ title: XSS }), null);
  ins.run(at + 2000, admin.userId, 'role.grant', 'user', 'ffffffffffffffffffffffffffffffff', JSON.stringify({ role: 'role_viewer' }), null);
  ins.run(at + 3000, admin.userId, 'user.add', 'user', byId.userId, JSON.stringify({ role: 'role_admin' }), null);
  const body = await (await call(env, '/admin/audit', { cookie: admin.cookie })).text();
  assertShell(body);
  noRawXss(body);
  assert.match(body, /<ol class="staff-audit">/);
  assert.doesNotMatch(body, /<table/);
  assert.ok(body.includes('<li><time datetime="2026-10-09T14:02:00.000Z">2026-10-09 14:02 UTC</time>, @octocat turned off GitHub id 4242.</li>'));
  assert.ok(body.includes('the terminal added the What changed entry "&lt;script&gt;'));
  assert.ok(body.includes('@octocat granted viewer to a removed account.'));
  assert.ok(body.includes('@octocat added GitHub id 4242 as admin.'));
  assert.ok(body.indexOf('added GitHub id 4242') < body.indexOf('turned off GitHub id 4242'), 'newest first');
  assert.doesNotMatch(body, /ffffffff|203\.0\.113/, 'no hex ids, no IP prefixes');
});

test('Google account UI: fresh sessions can add it, older sessions reauthenticate, existing methods show success', async () => {
  const env = makeEnv({ GOOGLE_CLIENT_ID: 'google-test', GOOGLE_CLIENT_SECRET: 'google-secret' });
  const now = Date.UTC(2026, 9, 9, 14, 2);
  const user = await signIn(env.DB, { roles: ['role_viewer'], now });
  const render = async (path, at) => (await call(env, path, { cookie: user.cookie, now: at })).text();
  const fresh = await render('/admin/account?added=google', now + 599999);
  assert.match(fresh, /action="\/admin\/account\/add-google"/);
  assert.doesNotMatch(fresh, /Google is added/);
  const boundary = await render('/admin/account', now + 600000);
  assert.doesNotMatch(boundary, /action="\/admin\/account\/add-google"/);
  assert.match(boundary, /To add Google, continue with GitHub again first/);
  assert.match(boundary, /action="\/auth\/start\/github"/);
  assert.match(boundary, /name="next" value="\/admin\/account"/);
  env.DB.sqlite.prepare("INSERT INTO identities (id, user_id, provider, subject, email, created_at) VALUES (?, ?, 'google', ?, ?, ?)")
    .run(newId(), user.userId, 'google-test-sub', 'test@example.test', now + 1000);
  const added = await render('/admin/account?added=google', now + 600000);
  assert.match(added, /Google is added\. You can now sign in with GitHub or Google\./);
  assert.match(added, /test@example\.test/);
  assert.doesNotMatch(added, /action="\/admin\/account\/add-google"|To add Google, continue/);
});

test('Google sign-in uses local branded assets, retains switch and next, and names Google failures', async () => {
  const env = makeEnv({ GOOGLE_CLIENT_ID: 'google-test', GOOGLE_CLIENT_SECRET: 'google-secret' });
  const body = await (await call(env, '/auth/signin?next=%2Fadmin%2Faccount&switch=1&e=provider&p=google')).text();
  assertShell(body);
  assert.match(body, /Google didn't finish the sign-in/);
  assert.match(body, /action="\/auth\/start\/google"[^>]*><input type="hidden" name="next" value="\/admin\/account"><input type="hidden" name="switch" value="1">/);
  assert.match(body, /src="\/staff\/google-signin-dark-360\.png"/);
  assert.match(body, /alt="Sign in with Google"/);
});
