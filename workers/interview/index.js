// The interview booking's Worker, `syberlabs-interview`, on syberlabs.io/mateo/interview/api/* (README.md here),
// and the Durable Object that is the founder's calendar. The rules are in api.js (requests), slots.js (hours),
// calendar.js (what is booked) and mail.js (the emails); this file only joins them to Cloudflare.
import { DurableObject } from 'cloudflare:workers';
import { handle } from './api.js';
import { CAPS } from './config.js';
import { prepare, state, book, find, remove, tidy, nextTidy } from './calendar.js';

// One object, named `mateo`, holds every booking in its own SQLite database. It runs one call at a time, and a
// booking is checked and written before this file waits on anything (calendar.js says why that matters).
export class InterviewCalendar extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    prepare(this.sql);
  }

  state(now) { return state(this.sql, now, CAPS); }
  find(start, token) { return find(this.sql, start, token); }
  remove(start, token) { return remove(this.sql, start, token); }

  async book(booking) {
    const held = book(this.sql, booking, CAPS);
    if (held.ok) await this.arm();
    return held;
  }

  // Sets the object's alarm for the moment its oldest booking is due to be deleted, unless one is set for sooner.
  async arm() {
    const due = nextTidy(this.sql, CAPS);
    if (due === null) return;
    const set = await this.ctx.storage.getAlarm();
    if (set === null || set > due) await this.ctx.storage.setAlarm(due);
  }

  // The alarm: delete what is due, then wait for the next one. /privacy/ says a booking is deleted 30 days after
  // its time; this is what makes that true when nobody books again.
  async alarm() {
    tidy(this.sql, Date.now(), CAPS);
    await this.arm();
  }
}

export default {
  fetch(request, env) {
    const calendar = env.CALENDAR.get(env.CALENDAR.idFromName('mateo'));
    return handle(request, { env, calendar, now: Date.now() });
  },
};
