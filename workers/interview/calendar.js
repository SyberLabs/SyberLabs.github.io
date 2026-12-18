// @ts-check
// The founder's interview calendar: which times are booked, and by whom. No Cloudflare API here: index.js gives
// these functions a Durable Object's SQLite database, and Node runs calendar.test.mjs against the same statements
// with its own SQLite.
//
// A time cannot be booked twice, for two reasons that do not depend on each other. One Durable Object holds the
// whole calendar and runs one call at a time, and nothing in this file waits on anything, so a call that has
// started finishes before the next one starts. And a booking's time is its table's primary key, so the database
// itself refuses a second row for the same time.
//
// What is stored, and nothing else:
//   bookings   start (the time, the key), name, company, linkedin, email, topic, token, made   one row per booked time
//   made       at                                                                 one row per booking made, kept a
//                                                                                 day, so the caps count the
//                                                                                 cancelled ones too

/** @typedef {{ start: number, name: string, company: string, linkedin: string, email?: string, topic?: string, token: string, made: number }} Booking */
/** @typedef {{ perHour: number, perDay: number, keepDays: number }} Caps */
/** @typedef {{ exec(query: string, ...bindings: (string | number)[]): { toArray(): Record<string, unknown>[] } }} Sql */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** @param {Sql} sql */
export function prepare(sql) {
  sql.exec('CREATE TABLE IF NOT EXISTS bookings (start INTEGER PRIMARY KEY, name TEXT NOT NULL, company TEXT NOT NULL, linkedin TEXT NOT NULL, token TEXT NOT NULL, made INTEGER NOT NULL)');
  // Upgrade existing calendars without invalidating outstanding cancellation links.
  const columns = sql.exec('PRAGMA table_info(bookings)').toArray();
  for (const field of ['email', 'topic']) {
    if (!columns.some(column => column.name === field)) sql.exec(`ALTER TABLE bookings ADD COLUMN ${field} TEXT`);
  }
  sql.exec('CREATE TABLE IF NOT EXISTS made (at INTEGER NOT NULL)');
}

// Compares two tokens in the same time whether they differ at the first character or the last.
/** @param {string} a @param {string} b */
export function sameToken(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** @param {Record<string, unknown>} row @returns {Booking} */
const bookingOf = row => ({ start: Number(row.start), name: String(row.name), company: String(row.company), linkedin: String(row.linkedin), ...(row.email ? { email: String(row.email), topic: String(row.topic) } : {}), token: String(row.token), made: Number(row.made) });

/** @param {Sql} sql @param {number} since */
const madeSince = (sql, since) => Number(sql.exec('SELECT COUNT(*) AS n FROM made WHERE at >= ?', since).toArray()[0]?.n ?? 0);

// True while another booking may be made: fewer than perHour in the last hour and perDay in the last day.
/** @param {Sql} sql @param {number} now @param {Caps} caps */
const room = (sql, now, caps) => madeSince(sql, now - DAY) < caps.perDay && madeSince(sql, now - HOUR) < caps.perHour;

// Deletes bookings whose time passed more than keepDays ago and the day-old rows the caps count.
/** @param {Sql} sql @param {number} now @param {Caps} caps */
export function tidy(sql, now, caps) {
  sql.exec('DELETE FROM bookings WHERE start < ?', now - caps.keepDays * DAY);
  sql.exec('DELETE FROM made WHERE at < ?', now - DAY);
}

// When tidy() next has a booking to delete: a minute after the oldest one turns keepDays old, or null when the
// calendar is empty. index.js wakes the Durable Object then, so a booking is deleted on time even if nobody opens
// the page again.
/** @param {Sql} sql @param {Caps} caps @returns {number | null} */
export function nextTidy(sql, caps) {
  const first = sql.exec('SELECT MIN(start) AS first FROM bookings').toArray()[0]?.first;
  return typeof first === 'number' ? first + caps.keepDays * DAY + 60_000 : null;
}

// The booked times from `now` on, and whether another booking may be made.
/** @param {Sql} sql @param {number} now @param {Caps} caps @returns {{ taken: number[], open: boolean }} */
export function state(sql, now, caps) {
  const taken = sql.exec('SELECT start FROM bookings WHERE start >= ? ORDER BY start', now).toArray().map(row => Number(row.start));
  return { taken, open: room(sql, now, caps) };
}

// Books a time, unless it is taken or the caps are reached. The caller has checked that the time is on offer.
// The insert does nothing when the time has a row already, and returns a row only when it wrote one.
/** @param {Sql} sql @param {Booking} booking @param {Caps} caps @returns {{ ok: true } | { ok: false, error: 'taken' | 'paused' }} */
export function book(sql, booking, caps) {
  tidy(sql, booking.made, caps);
  if (!room(sql, booking.made, caps)) return { ok: false, error: 'paused' };
  const { start, name, company, linkedin, token, made } = booking;
  const written = sql.exec('INSERT INTO bookings (start, name, company, linkedin, token, made, email, topic) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(start) DO NOTHING RETURNING start', start, name, company, linkedin, token, made, booking.email ?? '', booking.topic ?? '').toArray();
  if (written.length !== 1) return { ok: false, error: 'taken' };
  sql.exec('INSERT INTO made (at) VALUES (?)', made);
  return { ok: true };
}

// The booking at a time, for whoever holds its token: the founder (the link in his email) or the person who made it.
/** @param {Sql} sql @param {number} start @param {string} token @returns {Booking | null} */
export function find(sql, start, token) {
  const row = sql.exec('SELECT start, name, company, linkedin, token, made, email, topic FROM bookings WHERE start = ?', start).toArray()[0];
  return row && sameToken(String(row.token), token) ? bookingOf(row) : null;
}

// Frees a time for whoever holds its token, and returns the booking that was there.
/** @param {Sql} sql @param {number} start @param {string} token @returns {Booking | null} */
export function remove(sql, start, token) {
  const booking = find(sql, start, token);
  if (booking) sql.exec('DELETE FROM bookings WHERE start = ?', start);
  return booking;
}
