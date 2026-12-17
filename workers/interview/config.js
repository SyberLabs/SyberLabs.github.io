// @ts-check
// When an interview with the founder can be booked, and the limits that keep the page from being flooded.
// Change Mateo's hours here and nowhere else. The page shows what the Worker offers; it holds no hours of its own.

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
  // 0 is Sunday. Every day of the week, weekends included (the owner's direction, December 17, 2026).
  weekdays: [0, 1, 2, 3, 4, 5, 6],
  // The first call starts at `from`; the last one ends at `until` (when `until` is past midnight, it runs into the next morning).
  from: '10:00',
  until: '01:00',
  // The length of a call, and the step between start times.
  minutes: 30,
  // A time can be booked no sooner than this many hours ahead and no later than this many days ahead.
  noticeHours: 24,
  // About six months, so a visitor can book months ahead.
  aheadDays: 183,
  // Dates in his zone with no calls.
  closed: ['2026-12-25', '2027-01-01'],
};

// The page has no CAPTCHA (the site loads no script from another origin), so the calendar itself refuses a flood:
// at most this many bookings made in any hour and in any day, whoever makes them. A booking is deleted this many
// days after its time.
export const CAPS = { perHour: 6, perDay: 12, keepDays: 30 };
