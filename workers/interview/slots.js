// @ts-check
// The times that can be booked, worked out from the hours in config.js. No Cloudflare API here: Node runs
// slots.test.mjs against the same code. A time is a number, milliseconds since 1970 in UTC; clock times in the
// founder's zone are turned into such numbers with the runtime's own zone data, so daylight saving is handled there.

/** @typedef {import('./config.js').Hours} Hours */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** @type {Map<string, Intl.DateTimeFormat>} */
const formats = new Map();
/** @param {string} timeZone */
function clock(timeZone) {
  let format = formats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
    formats.set(timeZone, format);
  }
  return format;
}

// The clock in a zone at an instant, written as if it were UTC: 10:00 on December 18 there gives the number for
// 10:00 on December 18 in UTC. The difference from the instant is the zone's offset at that moment.
/** @param {number} ms @param {string} timeZone */
function wall(ms, timeZone) {
  /** @type {Record<string, number>} */
  const part = {};
  for (const { type, value } of clock(timeZone).formatToParts(ms)) part[type] = Number(value);
  return Date.UTC(part.year ?? 0, (part.month ?? 1) - 1, part.day ?? 1, part.hour ?? 0, part.minute ?? 0);
}

/** @param {number} ms @param {string} timeZone @returns {string} the date there, as 2026-12-18 */
export function dateIn(ms, timeZone) {
  return new Date(wall(ms, timeZone)).toISOString().slice(0, 10);
}

/** @param {string} date 2026-12-18 @param {number} days @returns {string} the date that many days later */
export function addDays(date, days) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
}

/** @param {string} date 2026-12-18 @returns {number} 0 for Sunday to 6 for Saturday */
export const weekday = date => new Date(`${date}T00:00:00Z`).getUTCDay();

/** @param {string} time 10:30 @returns {number} minutes after midnight */
export function minutesOf(time) {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

// The instant at which a zone's clock shows a date and a time of day. The first guess reads the clock as UTC; each
// pass corrects it by the zone's offset at the guess, and two passes settle it on either side of a clock change.
/** @param {string} date 2026-12-18 @param {number} minutes after midnight @param {string} timeZone */
export function instant(date, minutes, timeZone) {
  const shown = Date.parse(`${date}T00:00:00Z`) + minutes * MINUTE;
  let guess = shown;
  for (let pass = 0; pass < 2; pass++) guess = shown - (wall(guess, timeZone) - guess);
  return guess;
}

/** @param {Hours} hours @returns {[number, number]} the first start and the end of the day, in minutes after midnight */
function span(hours) {
  const from = minutesOf(hours.from);
  const until = minutesOf(hours.until);
  return [from, until <= from ? until + 24 * 60 : until];
}

/** @param {string} date @param {Hours} hours @returns {number[]} every start time on one date in the founder's zone */
function startsOn(date, hours) {
  if (!hours.weekdays.includes(weekday(date)) || hours.closed.includes(date)) return [];
  const [from, until] = span(hours);
  const next = addDays(date, 1);
  // The zone's offset is read at the first and the last start. When they agree (no clock change inside the hours,
  // which is every day but a handful), the starts between are a fixed step apart; otherwise each is read on its own.
  // This keeps six months of times to two zone lookups a day.
  const lastAt = from + Math.floor((until - from - hours.minutes) / hours.minutes) * hours.minutes;
  if (lastAt < from) return [];
  const first = instant(date, from, hours.timeZone);
  const steady = instant(date, lastAt, hours.timeZone) - first === (lastAt - from) * MINUTE;
  const starts = [];
  for (let at = from; at <= lastAt; at += hours.minutes) {
    // A start past midnight falls on the next date there, which may itself be closed.
    if (at >= 24 * 60 && hours.closed.includes(next)) continue;
    starts.push(steady ? first + (at - from) * MINUTE : instant(date, at, hours.timeZone));
  }
  return starts;
}

// Every start time on offer at `now`, soonest first: inside the hours, no sooner than the notice and no later than
// the horizon. Times already booked are still in this list; the calendar takes them out.
/** @param {number} now @param {Hours} hours @returns {number[]} */
export function offered(now, hours) {
  const first = now + hours.noticeHours * HOUR;
  const last = now + hours.aheadDays * DAY;
  const today = dateIn(now, hours.timeZone);
  const starts = [];
  for (let day = -1; day <= hours.aheadDays + 1; day++) starts.push(...startsOn(addDays(today, day), hours));
  return starts.filter(start => start >= first && start <= last);
}

/** @param {number} start @param {number} now @param {Hours} hours */
export const isOffered = (start, now, hours) => Number.isSafeInteger(start) && offered(now, hours).includes(start);
