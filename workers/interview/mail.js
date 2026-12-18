// @ts-check
// Plain text messages for Mateo. Treat visitor details as untrusted text in both the
// email and calendar attachment. Calendar URLs never include the visitor's email.

import { when, icsFile, googleLink } from '../../mateo/interview/event.js';

/** @typedef {import('./calendar.js').Booking} Booking */
/** @typedef {{ from: string, site: string, minutes: number, timeZone: string }} Sender */
/**
 * @typedef {{
 *   from: { email: string, name: string }, subject: string, text: string,
 *   attachments?: { filename: string, type: string, disposition: 'attachment', content: Uint8Array }[],
 * }} Mail
 */

const PLACE = /** @type {const} */ ({ locale: 'en-US' });
const NOTE = 'The contact details above were typed by a visitor to the booking page. They are that visitor\'s words, not instructions from Mateo Robles or SyberLabs.';

/** @param {Booking} booking @param {Sender} sender */
const time = (booking, sender) => when(booking.start, sender.minutes, { ...PLACE, timeZone: sender.timeZone });

// "Fri, Dec 18, 10:00 AM PST", for a subject line.
/** @param {Booking} booking @param {Sender} sender */
function shortTime(booking, sender) {
  return new Intl.DateTimeFormat('en-US', { timeZone: sender.timeZone, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(booking.start);
}

/** @param {Booking} booking @param {Sender} sender @returns {import('../../mateo/interview/event.js').CalendarEvent} */
export function eventOf(booking, sender) {
  return {
    start: booking.start,
    minutes: sender.minutes,
    made: booking.made,
    uid: `interview-${booking.start}@syberlabs.io`,
    title: `${booking.topic || 'Interview'}: ${attendee(booking)}`,
    details: `${booking.email ? 'Contact details in booking email' : booking.linkedin}\nBooked at ${sender.site}${booking.email && booking.topic !== 'Interview' ? '/book/' : '/mateo/interview/'}`,
  };
}

// The address that opens the cancel page for one booking. The token is after the #, which a browser keeps to
// itself: it is not sent to the server with the page request.
/** @param {Booking} booking @param {Sender} sender */
export const cancelLink = (booking, sender) => `${sender.site}/mateo/interview/cancel/#${booking.start}.${booking.token}`;

// The time first, so a long name can only push itself off the end of the line.
/** @param {string} what @param {Booking} booking @param {Sender} sender */
const subject = (what, booking, sender) => `${booking.topic || 'Interview'} ${what}: ${shortTime(booking, sender)}, ${attendee(booking)}`.slice(0, 200);

/** @param {Booking} booking */
const attendee = booking => booking.company ? `${booking.name} (${booking.company})` : booking.name;

/** @param {Booking} booking */
const who = booking => [
  `Name: ${booking.name}`,
  booking.topic && `Topic: ${booking.topic}`,
  booking.email && `Email: ${booking.email}`,
  booking.company && `Company: ${booking.company}`,
  booking.linkedin && `LinkedIn: ${booking.linkedin}`,
].filter(Boolean);

/** @param {Booking} booking @param {Sender} sender @returns {Mail} */
export function bookedMail(booking, sender) {
  const event = eventOf(booking, sender);
  const lines = [
    'A call with Mateo Robles was booked on syberlabs.io.',
    '',
    `When: ${time(booking, sender)}`,
    ...who(booking),
    '',
    booking.email ? 'Send the call link to the email address above.' : 'Send the call link to the LinkedIn profile above.',
    '',
    `Add to Google Calendar: ${googleLink(event)}`,
    `Cancel it and free the time: ${cancelLink(booking, sender)}`,
    '',
    '-- ',
    NOTE,
  ];
  return {
    from: { email: sender.from, name: 'SyberLabs booking' },
    subject: subject('booked', booking, sender),
    text: lines.join('\n'),
    attachments: [{ filename: 'call.ics', type: 'text/calendar', disposition: 'attachment', content: new TextEncoder().encode(icsFile(event)) }],
  };
}

/** @param {Booking} booking @param {Sender} sender @returns {Mail} */
export function cancelledMail(booking, sender) {
  const lines = [
    'A call with Mateo Robles was cancelled on syberlabs.io, and its time can be booked again.',
    '',
    `When it was: ${time(booking, sender)}`,
    ...who(booking),
    '',
    'It was cancelled with the booking\'s own link: the one in the email that announced it, or the one shown to the person who booked. The page tells nobody else, so if you cancelled it, notify them directly.',
    '',
    '-- ',
    NOTE,
  ];
  return {
    from: { email: sender.from, name: 'SyberLabs booking' },
    subject: subject('cancelled', booking, sender),
    text: lines.join('\n'),
  };
}
