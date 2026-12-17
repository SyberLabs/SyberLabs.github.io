// node --test workers/interview/slots.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { HOURS } from './config.js';
import { instant, dateIn, addDays, weekday, minutesOf, offered, isOffered } from './slots.js';

const LA = 'America/Los_Angeles';
const at = iso => Date.parse(iso);
// Thursday, December 17, 2026, 2:00 in the morning in Los Angeles.
const NOW = at('2026-12-17T10:00:00Z');
const local = (ms, options) => new Intl.DateTimeFormat('en-US', { timeZone: LA, hourCycle: 'h23', ...options }).format(ms);

test('a clock time in Los Angeles becomes the right instant, in winter and in summer', () => {
  assert.equal(instant('2026-12-18', 10 * 60, LA), at('2026-12-18T18:00:00Z'));
  assert.equal(instant('2027-06-15', 10 * 60, LA), at('2027-06-15T17:00:00Z'));
  assert.equal(instant('2026-12-18', 16 * 60 + 30, LA), at('2026-12-19T00:30:00Z'));
});

test('the days the clocks change are right on both sides', () => {
  // Clocks go forward on March 14, 2027 and back on November 7, 2027.
  assert.equal(instant('2027-03-13', 600, LA), at('2027-03-13T18:00:00Z'));
  assert.equal(instant('2027-03-14', 600, LA), at('2027-03-14T17:00:00Z'));
  assert.equal(instant('2027-03-15', 600, LA), at('2027-03-15T17:00:00Z'));
  assert.equal(instant('2027-11-06', 600, LA), at('2027-11-06T17:00:00Z'));
  assert.equal(instant('2027-11-07', 600, LA), at('2027-11-07T18:00:00Z'));
  assert.equal(instant('2027-11-08', 600, LA), at('2027-11-08T18:00:00Z'));
});

test('another zone works the same way', () => {
  assert.equal(instant('2026-12-18', 9 * 60, 'Europe/Berlin'), at('2026-12-18T08:00:00Z'));
  assert.equal(instant('2026-12-18', 9 * 60, 'Asia/Kolkata'), at('2026-12-18T03:30:00Z'));
});

test('dates, weekdays and clock times', () => {
  assert.equal(dateIn(at('2026-12-18T07:30:00Z'), LA), '2026-12-17');
  assert.equal(dateIn(at('2026-12-18T08:00:00Z'), LA), '2026-12-18');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2027-02-28', 1), '2027-03-01');
  assert.equal(weekday('2026-12-17'), 4);
  assert.equal(weekday('2026-12-20'), 0);
  assert.equal(minutesOf('10:00'), 600);
  assert.equal(minutesOf('16:30'), 990);
});

test('the first time on offer is a full notice ahead, inside the hours', () => {
  const starts = offered(NOW, HOURS);
  assert.equal(starts[0], at('2026-12-18T18:00:00Z'));
  assert.equal(local(starts[0], { hour: '2-digit', minute: '2-digit' }), '10:00');
});

test('every time on offer is inside the hours, off the closed dates, and in order', () => {
  const starts = offered(NOW, HOURS);
  // Every day from Dec 18 to Jun 17 (182 days, weekends included) but the closed Dec 25 and Jan 1: 10:00 to 01:00
  // Pacific, 30 half hours a day, minus the 2 post-midnight slots that fall on each closed date.
  assert.equal(starts.length, 180 * 30 - 4);
  assert.deepEqual([...starts].sort((a, b) => a - b), starts);
  assert.equal(new Set(starts).size, starts.length);
  const from = minutesOf(HOURS.from);
  const until = minutesOf(HOURS.until);
  for (const start of starts) {
    const date = dateIn(start, LA);
    assert.ok(!HOURS.closed.includes(date), `${date} is not closed`);
    const [hour, minute] = local(start, { hour: '2-digit', minute: '2-digit' }).split(':').map(Number);
    const minutes = hour * 60 + minute;
    const afterMidnight = until <= from && minutes + HOURS.minutes <= until;
    const shiftDate = afterMidnight ? addDays(date, -1) : date;
    assert.ok(HOURS.weekdays.includes(weekday(shiftDate)), `${shiftDate} is a weekday`);
    assert.ok(afterMidnight || minutes >= from, `${minutes} is inside the hours`);
    assert.ok(start >= NOW + HOURS.noticeHours * 3_600_000);
    assert.ok(start <= NOW + HOURS.aheadDays * 86_400_000);
  }
  const dates = new Set(starts.map(start => dateIn(start, LA)));
  assert.ok(!dates.has('2026-12-25') && !dates.has('2027-01-01'));
  assert.ok(dates.has('2026-12-19') && dates.has('2026-12-20'), 'weekends are open');
  // The spring clock change (March 14, 2027) is inside the horizon: that day's times are still on the hour in Los Angeles.
  assert.ok(starts.includes(instant('2027-03-14', 600, LA)) && starts.includes(instant('2027-03-15', 30, LA)));
  assert.ok(starts.includes(at('2026-12-19T08:30:00Z')), 'Friday night includes 00:30 PST (ending 01:00 PST)');
  assert.ok(!starts.includes(at('2026-12-19T09:00:00Z')), '01:00 PST is not offered');
});

test('the notice cuts into the first day', () => {
  // Noon on Thursday in Los Angeles: Friday's calls before noon are less than a day ahead.
  const starts = offered(at('2026-12-17T20:00:00Z'), HOURS);
  assert.equal(starts[0], at('2026-12-18T20:00:00Z'));
});

test('other hours give other times', () => {
  const hours = { ...HOURS, from: '09:00', until: '12:00', minutes: 45, weekdays: [6], noticeHours: 0, aheadDays: 7, closed: [] };
  const starts = offered(NOW, hours);
  assert.deepEqual(starts.map(start => local(start, { weekday: 'short', hour: '2-digit', minute: '2-digit' })), ['Sat 09:00', 'Sat 09:45', 'Sat 10:30', 'Sat 11:15']);
});

test('only a time on offer can be booked', () => {
  const good = at('2026-12-18T18:00:00Z');
  assert.ok(isOffered(good, NOW, HOURS));
  for (const bad of [good + 1, good + 60_000, at('2026-12-17T18:00:00Z'), at('2026-12-19T16:00:00Z'), at('2026-12-25T18:00:00Z'), at('2027-07-01T18:00:00Z'), NaN, 0, 18.5, Infinity]) {
    assert.ok(!isOffered(bad, NOW, HOURS), `${bad} is refused`);
  }
});
