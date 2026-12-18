// node --test workers/interview/calendar.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { CAPS } from './config.js';
import { sameToken, tidy, nextTidy, prepare, remove } from './calendar.js';
import { memoryCalendar, memorySql } from './memory.mjs';

const HOUR = 3_600_000, DAY = 24 * HOUR;
const NOW = Date.parse('2026-12-17T10:00:00Z');
const SLOT = Date.parse('2026-12-18T18:00:00Z');
const TOKEN = 'a'.repeat(32);
const booking = (over = {}) => ({ start: SLOT, name: 'Ada Lovelace', company: 'Engines Ltd', linkedin: 'https://www.linkedin.com/in/ada-lovelace', token: TOKEN, made: NOW, ...over });

test('a booked time is taken, and stays so', () => {
  const calendar = memoryCalendar(CAPS);
  assert.deepEqual(calendar.state(NOW), { taken: [], open: true });
  assert.deepEqual(calendar.book(booking()), { ok: true });
  assert.deepEqual(calendar.state(NOW), { taken: [SLOT], open: true });
});

test('the same time cannot be booked twice, by anyone', () => {
  const calendar = memoryCalendar(CAPS);
  assert.deepEqual(calendar.book(booking()), { ok: true });
  assert.deepEqual(calendar.book(booking({ name: 'Grace Hopper', token: 'b'.repeat(32), made: NOW + 1 })), { ok: false, error: 'taken' });
  // The first booking is untouched, and the second left no trace.
  assert.equal(calendar.find(SLOT, TOKEN)?.name, 'Ada Lovelace');
  assert.equal(calendar.find(SLOT, 'b'.repeat(32)), null);
  assert.equal(calendar.sql.exec('SELECT COUNT(*) AS n FROM bookings').toArray()[0].n, 1);
  assert.equal(calendar.sql.exec('SELECT COUNT(*) AS n FROM made').toArray()[0].n, 1);
});

test('the database itself refuses a second row for a time', () => {
  const calendar = memoryCalendar(CAPS);
  calendar.book(booking());
  assert.throws(() => calendar.sql.exec('INSERT INTO bookings (start, name, company, linkedin, token, made) VALUES (?, ?, ?, ?, ?, ?)', SLOT, 'x', 'y', 'z', 't', NOW), /UNIQUE|PRIMARY/i);
});

test('other times stay free', () => {
  const calendar = memoryCalendar(CAPS);
  calendar.book(booking());
  assert.deepEqual(calendar.book(booking({ start: SLOT + 30 * 60_000, token: 'c'.repeat(32) })), { ok: true });
  assert.deepEqual(calendar.state(NOW).taken, [SLOT, SLOT + 30 * 60_000]);
});

test('a booking is found and freed only with its token', () => {
  const calendar = memoryCalendar(CAPS);
  calendar.book(booking());
  assert.equal(calendar.find(SLOT, 'f'.repeat(32)), null);
  assert.equal(calendar.remove(SLOT, 'f'.repeat(32)), null);
  assert.equal(calendar.remove(SLOT, ''), null);
  assert.deepEqual(calendar.state(NOW).taken, [SLOT]);
  assert.deepEqual(calendar.find(SLOT, TOKEN), booking());
  assert.deepEqual(calendar.remove(SLOT, TOKEN), booking());
  assert.deepEqual(calendar.state(NOW).taken, []);
  assert.equal(calendar.remove(SLOT, TOKEN), null);
  // A freed time can be booked again.
  assert.deepEqual(calendar.book(booking({ token: 'd'.repeat(32), made: NOW + 5 })), { ok: true });
});

test('no more than the hourly cap, and cancelling does not get round it', () => {
  const calendar = memoryCalendar(CAPS);
  for (let i = 0; i < CAPS.perHour; i++) {
    assert.deepEqual(calendar.book(booking({ start: SLOT + i * 30 * 60_000, made: NOW + i })), { ok: true });
    calendar.remove(SLOT + i * 30 * 60_000, TOKEN);
  }
  assert.deepEqual(calendar.book(booking({ made: NOW + 100 })), { ok: false, error: 'paused' });
  assert.equal(calendar.state(NOW + 100).open, false);
  // An hour later there is room again.
  assert.equal(calendar.state(NOW + HOUR + 10).open, true);
  assert.deepEqual(calendar.book(booking({ made: NOW + HOUR + 10 })), { ok: true });
});

test('no more than the daily cap', () => {
  const calendar = memoryCalendar(CAPS);
  for (let i = 0; i < CAPS.perDay; i++) {
    // Spread out, so the hourly cap is never the one that refuses.
    assert.deepEqual(calendar.book(booking({ start: SLOT + i * 30 * 60_000, made: NOW + i * 61 * 60_000 })), { ok: true });
  }
  const later = NOW + CAPS.perDay * 61 * 60_000;
  assert.deepEqual(calendar.book(booking({ start: SLOT + 99 * 30 * 60_000, made: later })), { ok: false, error: 'paused' });
  assert.equal(calendar.state(later).open, false);
  assert.equal(calendar.state(NOW + DAY + 11 * 61 * 60_000 + 1).open, true);
});

test('past times are not listed, and old bookings are deleted', () => {
  const calendar = memoryCalendar(CAPS);
  calendar.book(booking());
  assert.deepEqual(calendar.state(SLOT + 1).taken, []);
  assert.equal(calendar.find(SLOT, TOKEN)?.start, SLOT);
  // The next booking made after keepDays have passed clears it out.
  const muchLater = SLOT + (CAPS.keepDays + 1) * DAY;
  calendar.book(booking({ start: muchLater + DAY, token: 'e'.repeat(32), made: muchLater }));
  assert.equal(calendar.find(SLOT, TOKEN), null);
  assert.equal(calendar.sql.exec('SELECT COUNT(*) AS n FROM bookings').toArray()[0].n, 1);
  assert.equal(calendar.sql.exec('SELECT COUNT(*) AS n FROM made').toArray()[0].n, 1);
});

test('the calendar knows when its oldest booking is due to be deleted, and deletes it then', () => {
  const calendar = memoryCalendar(CAPS);
  assert.equal(nextTidy(calendar.sql, CAPS), null);
  calendar.book(booking({ start: SLOT + DAY, token: 'b'.repeat(32), made: NOW }));
  calendar.book(booking({ made: NOW + 1 }));
  const due = SLOT + CAPS.keepDays * DAY + 60_000;
  assert.equal(nextTidy(calendar.sql, CAPS), due);
  // A moment before it is due nothing goes; when it is due the oldest goes and the next one sets the time.
  tidy(calendar.sql, SLOT + CAPS.keepDays * DAY - 1, CAPS);
  assert.equal(calendar.sql.exec('SELECT COUNT(*) AS n FROM bookings').toArray()[0].n, 2);
  tidy(calendar.sql, due, CAPS);
  assert.equal(calendar.find(SLOT, TOKEN), null);
  assert.equal(calendar.find(SLOT + DAY, 'b'.repeat(32))?.start, SLOT + DAY);
  assert.equal(nextTidy(calendar.sql, CAPS), due + DAY);
  tidy(calendar.sql, due + DAY, CAPS);
  assert.equal(nextTidy(calendar.sql, CAPS), null);
});

test('tokens are compared whole', () => {
  assert.ok(sameToken('abc', 'abc'));
  assert.ok(!sameToken('abc', 'abd'));
  assert.ok(!sameToken('abc', 'ab'));
  assert.ok(!sameToken('', 'a'));
  assert.ok(sameToken('', ''));
});

test('upgrading an existing calendar preserves old bookings and their cancellation links', () => {
  const sql = memorySql();
  sql.exec('CREATE TABLE bookings (start INTEGER PRIMARY KEY, name TEXT, company TEXT, linkedin TEXT, token TEXT, made INTEGER)');
  sql.exec('INSERT INTO bookings VALUES (?, ?, ?, ?, ?, ?)', SLOT, 'Ada', 'Lab', 'linkedin.com/in/ada', TOKEN, NOW);
  prepare(sql);
  prepare(sql);
  assert.equal(remove(sql, SLOT, TOKEN).name, 'Ada');
});
