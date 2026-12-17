# Interview booking Worker

`syberlabs-interview`, on `syberlabs.io/mateo/interview/api/*`. It serves the booking page at `/mateo/interview/`
(`mateo/interview/`): it says which times are open, books one with a name, a company and a LinkedIn profile, and
emails the founder. CLAUDE.md ("The interview booking") has the rules; this file has the mechanics.

## What it does

| Request | Takes | Does |
| --- | --- | --- |
| `GET slots` | nothing | Lists the open times: the hours in `config.js`, less the times already booked. |
| `POST book` | `start`, `name`, `company`, `linkedin` | Books the time and emails the founder's two addresses. |
| `POST find` | `start`, `token` | Returns the name, company and time of one booking, for the cancel page. |
| `POST cancel` | `start`, `token` | Emails the founder's two addresses, then frees the time. |

- `config.js` holds the hours (zone, weekdays, first and last time, call length, notice, how far ahead, closed
  dates) and the caps. `slots.js` turns them into times, with daylight saving handled by the runtime's zone data.
- `calendar.js` is the calendar: one Durable Object (`InterviewCalendar`, named `mateo`) with a SQLite table whose
  primary key is a booking's time. A time cannot be booked twice: the object runs one call at a time and a booking is
  checked and written without waiting on anything, and the database refuses a second row for a time.
- `mateo/interview/fields.js` holds the rules for the three fields. The page imports the same file, so the page
  cannot accept what the Worker refuses. A name or company is one line of letters (and digits and a few marks for a
  company); a LinkedIn profile is rebuilt as `https://www.linkedin.com/in/NAME`, so nothing else can be stored or
  emailed.
- `mail.js` writes the two emails. A booking's email carries the time in the founder's zone, the three fields, a
  link that adds the event to Google Calendar, the event as `interview.ics`, and a link to
  `/mateo/interview/cancel/` with the booking's token after the `#`. Each email ends by saying that the name and
  company are a visitor's words: one of the two readers is an AI assistant.
- `api.js` refuses a request that changes anything unless its `Origin` is in `ORIGINS` (and `Sec-Fetch-Site`, when
  sent, is `same-origin`), it is a urlencoded form of at most 4 KiB, the hidden field `website` is empty (if it is
  filled the request is answered as booked and dropped) and the caller's IP address is under the per-minute limit
  (`BOOKS`: 5; `SLOTS`: 60 looks at the times).
- If neither email can be sent, the booking is undone and the visitor is told (`send_failed`, with Cloudflare's
  error codes), so no booking stands that the founder does not know about. If one of the two goes, the booking
  stands, and the answer's `notified` says how many went and why the other did not.
- A booking is deleted 30 days after its time (the object's alarm) or when it is cancelled. Nothing is logged: no
  `console`, and no `[observability]` in `wrangler.toml`. `/privacy/` ("Interview booking") says what is sent, kept
  and for how long. A change to any of that changes this Worker, the page and `/privacy/` in the same commit.

## Before the button is switched over (Cloudflare dashboard, once)

The Worker deploys without these, but until they are done no email can be delivered, every booking is undone and
the page says booking is not working.

1. **Email Routing > Destination addresses**: add the founder's address (`TO` in `wrangler.toml`) and his
   assistant's address, and open the verification email Cloudflare sends to each. On this account's plan Cloudflare
   delivers only to verified destination addresses.
2. **Workers & Pages > syberlabs-interview > Settings > Variables and Secrets**: add a secret named `TO_ASSISTANT`
   whose value is the assistant's address. It is a secret so that the address of an inbox an AI reads is not written
   in this public repository. `wrangler deploy` keeps secrets. Until it is set only `TO` is emailed.
3. Confirm the hours in `config.js` with Mateo (currently every day, weekends included, 10:00 to 01:00
   Pacific, 30 minutes, a day's notice, about six months (183 days) ahead, closed December 25 and January 1).
4. Book a time at `/mateo/interview/` and check that both inboxes get the email; then cancel it from the page.

## Tests and deploy

`node --test 'workers/interview/*.test.mjs'` runs the hours, the calendar (over Node's own SQLite), the field rules,
the emails and the four requests with a stand-in mail binding and rate limiters (CI runs it).
`workers/interview/browser.mjs` runs the page in a browser against this Worker under `wrangler dev`, by hand, as CI
has no browser: a booking at a laptop's and a phone's width, six requests racing for one time, and both ways to
cancel. `.github/workflows/interview-booking.yml` bundles and deploys on a push to `main` that touches this folder
or the two shared files, with the same token as the other two Workers. By hand, from the repository root:

    deploy/node_modules/.bin/wrangler deploy --config workers/interview/wrangler.toml

## Not done

- No CAPTCHA. Turnstile would load a script from challenges.cloudflare.com, and the site loads no script from
  another origin. The caps in `config.js` (6 bookings in an hour, 12 in a day, whoever makes them) bound what a
  flood can do to the calendar and to the two inboxes; adding a CAPTCHA is the owner's decision.
- It does not read the founder's own calendar, so it can offer a time at which he is busy. He can take such a time
  off the page by booking it himself.
- The person who books is not emailed (the page asks for no address): the confirmation is on the page, with a file
  and a link for their calendar, and the founder sends the call link on LinkedIn.
