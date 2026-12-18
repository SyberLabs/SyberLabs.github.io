# Interview booking Worker

`syberlabs-interview`, on `syberlabs.io/mateo/interview/api/*`. It serves `/book/` and `/mateo/interview/`
(`mateo/interview/`): it says which times are open, books one with a name, email and topic (company and LinkedIn optional), and
emails the founder. CLAUDE.md ("The interview booking") has the rules; this file has the mechanics.

## What it does

| Request | Takes | Does |
| --- | --- | --- |
| `GET slots` | nothing | Lists the open times: the hours in `config.js`, less the times already booked. |
| `POST book` | `start`, `name`, `email`, `topic`, optional `company` and `linkedin` | Books the time and emails Mateo directly. |
| `POST find` | `start`, `token` | Returns the name, company and time of one booking, for the cancel page. |
| `POST cancel` | `start`, `token` | Emails Mateo directly, then frees the time. |

- `config.js` holds the hours (zone, weekdays, first and last time, call length, notice, how far ahead, closed
  dates) and the caps. `slots.js` turns them into times, with daylight saving handled by the runtime's zone data.
- `calendar.js` is the calendar: one Durable Object (`InterviewCalendar`, named `mateo`) with a SQLite table whose
  primary key is a booking's time. A time cannot be booked twice: the object runs one call at a time and a booking is
  checked and written without waiting on anything, and the database refuses a second row for a time.
- `mateo/interview/fields.js` holds the rules for the booking fields. The page imports the same file, so the page
  cannot accept what the Worker refuses. A name or company is one line of letters (and digits and a few marks for a
  company); a LinkedIn profile is rebuilt as `https://www.linkedin.com/in/NAME`, and the topic must be a recognized option. Cached forms without email and topic still require LinkedIn.
- `mail.js` writes the two emails. A booking's email carries the time in the founder's zone, the booking fields, a
  link that adds the event to Google Calendar, the event as `call.ics`, and a link to
  `/mateo/interview/cancel/` with the booking's token after the `#`. Each email ends by saying that the name and
  company are a visitor's words.
- `api.js` refuses a request that changes anything unless its `Origin` is in `ORIGINS` (and `Sec-Fetch-Site`, when
  sent, is `same-origin`), it is a urlencoded form of at most 4 KiB, the hidden field `website` is empty (if it is
  filled the request is answered as booked and dropped) and the caller's IP address is under the per-minute limit
  (`BOOKS`: 5; `SLOTS`: 60 looks at the times).
- If delivery fails, the Worker releases the time and reports the failure.
- A booking is deleted 30 days after its time (the object's alarm) or when it is cancelled. Nothing is logged: no
  `console`, and no `[observability]` in `wrangler.toml`. `/privacy/` ("Interview booking") says what is sent, kept
  and for how long. A change to any of that changes this Worker, the page and `/privacy/` in the same commit.

## Delivery

The binding allows only Mateo's verified address. No assistant receives booking data.
The Pages deploy checks for `emailBooking` on the slot response before publishing the new forms.
The Worker still accepts the previous LinkedIn-only form while Pages rolls out.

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
  flood can do to the calendar and to the inbox; adding a CAPTCHA is the owner's decision.
- It does not read the founder's own calendar, so it can offer a time at which he is busy. He can take such a time
  off the page by booking it himself.
- Visitors can download a calendar file or use Google Calendar, and Mateo emails the meeting link manually.
