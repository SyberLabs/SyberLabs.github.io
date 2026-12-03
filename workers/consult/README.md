# Consultation form Worker

`syberlabs-consult`, on `syberlabs.io/consult/send`. It takes the form at `/consult/` (`consult/index.html`) and
emails it to the SyberLabs inbox. CLAUDE.md ("The consultation form") has the rules; this file has the mechanics.

## What it does

`consult.js` holds the logic and `index.js` exports it. A request is refused, in this order, unless:

1. it is a `POST` to `/consult/send` (404 otherwise; 405 with `Allow: POST` for another method);
2. its `Origin` is in `ORIGINS` and, when the browser sends `Sec-Fetch-Site`, that is `same-origin` (403);
3. it is `application/x-www-form-urlencoded` (415) and at most 16 KiB (413);
4. the hidden field `website` is empty. If it is filled, the request is answered as sent and dropped;
5. the sender's IP address has sent fewer than 5 messages in the last minute at that Cloudflare location (429,
   `SENDS` rate limiter);
6. each field passes `FIELDS`: name 1 to 100 characters, a full email address, company up to 120, one of the five
   `TOPICS`, message 20 to 5,000. Control characters are removed first. A line break in a single-line field is
   refused (422), so no value can reach an email header.

Then it sends one plain-text email from `FROM` to `TO`, with the visitor's name and address as `Reply-To`. The
`send_email` binding is locked to that one destination address, so the code cannot send anywhere else.

A request that asks for JSON (`Accept: application/json`, which `consult/consult.js` sends) gets `{ ok: true }` or
`{ ok: false, error, fields? }`. A form posted without JavaScript gets a 303 to `/consult/sent/`, or a page that says
what went wrong, shows the message so nothing typed is lost, and links to the form and to an email with the
message filled in. Every response is `Cache-Control: no-store` and `nosniff`.

It stores nothing and writes no log: no `console`, no KV, D1 or R2, and no `[observability]` in `wrangler.toml`.
`/privacy/` ("Consultation form") says so. A change to what is sent, kept or counted changes this Worker, the form
page and `/privacy/` in the same commit.

## Before the first deploy (Cloudflare dashboard, once)

1. On the `syberlabs.io` zone, turn on **Email Routing** (Compute > Email Service > Email Routing). The sender,
   `consult@syberlabs.io`, must be on a domain with Email Routing on.
2. Under **Destination addresses**, add `syberlabs.support@gmail.com` and open the verification email Cloudflare
   sends to that inbox. Sending to a verified destination address is free on every plan.

Until both are done the Worker deploys but every send fails, and the form tells the visitor so and offers email.

## Tests and deploy

`node --test workers/consult/consult.test.mjs` runs the rules above with a stand-in mail binding and rate limiter
(CI runs it). `.github/workflows/consult-form.yml` bundles and deploys on a push to `main` that touches this folder,
with the same token as the duel relay (`workers/duel/README.md`, "Deploying"). By hand, from the repository root:

    deploy/node_modules/.bin/wrangler deploy --config workers/consult/wrangler.toml

## Not done

- No CAPTCHA. Turnstile would load a script from challenges.cloudflare.com, and the site loads no script from
  another origin. If spam gets through the hidden field and the rate limit, adding it is the owner's decision.
- The rate limit is per minute only (Cloudflare's limiter offers 10 or 60 seconds).
