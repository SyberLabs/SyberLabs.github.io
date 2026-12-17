// @ts-check
// One interview as a calendar event: how its time is written, the text of an .ics file, and a link that opens
// Google Calendar with the event filled in. The booking page uses these for the visitor's calendar and the Worker
// (workers/interview/) for the founder's, so both say the same time.

/** @typedef {{ start: number, minutes: number, title: string, details: string, uid: string, made?: number }} CalendarEvent */
/** @typedef {{ timeZone?: string, locale?: string }} Place */

const MINUTE = 60_000;

/** @param {number} ms @returns {string} 20261218T180000Z */
const stamp = ms => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

// RFC 5545 text: a backslash, semicolon, comma or line break is escaped.
/** @param {string} value */
const text = value => value.replace(/\\/g, '\\\\').replace(/([;,])/g, '\\$1').replace(/\r?\n/g, '\\n');

const encoder = new TextEncoder();
/** @param {string} value */
const octets = value => encoder.encode(value).length;

// RFC 5545: a line is at most 75 octets. A longer one goes on, after a line break and one space. Characters are
// taken whole, so a letter outside ASCII is never cut in two.
/** @param {string} line */
function fold(line) {
  const parts = [];
  let part = '';
  for (const char of line) {
    if (octets(part + char) > (parts.length ? 74 : 75)) {
      parts.push(part);
      part = '';
    }
    part += char;
  }
  return [...parts, part].join('\r\n ');
}

/** @param {Place} place @param {Intl.DateTimeFormatOptions} options */
const format = (place, options) => new Intl.DateTimeFormat(place.locale, place.timeZone ? { ...options, timeZone: place.timeZone } : options);

/** @param {number} start @param {Place} [place] @returns {string} the zone's short name there and then, such as PST */
export function zoneName(start, place = {}) {
  return format(place, { timeZoneName: 'short' }).formatToParts(start).find(part => part.type === 'timeZoneName')?.value ?? '';
}

// "Friday, December 18, 2026, 10:00 AM to 10:30 AM PST", in the reader's zone and language unless `place` says otherwise.
/** @param {number} start @param {number} minutes @param {Place} [place] */
export function when(start, minutes, place = {}) {
  const day = format(place, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }).format(start);
  const time = format(place, { hour: 'numeric', minute: '2-digit' });
  return `${day}, ${time.format(start)} to ${time.format(start + minutes * MINUTE)} ${zoneName(start, place)}`.trim();
}

/** @param {CalendarEvent} event @returns {string} the .ics file, with the line ends the format requires */
export function icsFile(event) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SyberLabs//Interview booking//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${text(event.uid)}`,
    `DTSTAMP:${stamp(event.made ?? event.start)}`,
    `DTSTART:${stamp(event.start)}`,
    `DTEND:${stamp(event.start + event.minutes * MINUTE)}`,
    `SUMMARY:${text(event.title)}`,
    `DESCRIPTION:${text(event.details)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return `${lines.map(fold).join('\r\n')}\r\n`;
}

/** @param {CalendarEvent} event @returns {string} */
export function googleLink(event) {
  const dates = `${stamp(event.start)}/${stamp(event.start + event.minutes * MINUTE)}`;
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: 'TEMPLATE', text: event.title, dates, details: event.details })}`;
}
