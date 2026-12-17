// @ts-check
// When an interview with the founder can be booked, and the limits that keep the page from being flooded.
// These hours are a placeholder until Mateo confirms them (README.md here, "Before the button is switched over"):
// change them here and nowhere else. The page shows what the Worker offers; it holds no hours of its own.

/**
 * @typedef {{
 *   timeZone: string, weekdays: number[], from: string, until: string, minutes: number,
 *   noticeHours: number, aheadDays: number, closed: string[],
 * }} Hours
 */

/** @type {Hours} */
export const HOURS = {
  // His zone. Every time below is a clock time there, daylight saving included.
  timeZone: 'America/Los_Angeles',
  // 0 is Sunday. Monday to Friday.
  weekdays: [1, 2, 3, 4, 5],
  // The first call starts at `from`; the last one ends at `until`.
  from: '10:00',
  until: '17:00',
  // The length of a call, and the step between start times.
  minutes: 30,
  // A time can be booked no sooner than this many hours ahead and no later than this many days ahead.
  noticeHours: 24,
  aheadDays: 21,
  // Dates in his zone with no calls.
  closed: ['2026-12-25', '2027-01-01'],
};

// The page has no CAPTCHA (the site loads no script from another origin), so the calendar itself refuses a flood:
// at most this many bookings made in any hour and in any day, whoever makes them. A booking is deleted this many
// days after its time.
export const CAPS = { perHour: 6, perDay: 12, keepDays: 30 };
