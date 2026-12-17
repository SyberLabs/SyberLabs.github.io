// A calendar for tests: calendar.js over Node's own SQLite, in memory, with the same statements the Durable Object
// runs. `exec` has the one shape calendar.js uses from Cloudflare's SQL storage: it runs a statement and returns its
// rows through toArray().
import { DatabaseSync } from 'node:sqlite';
import { prepare, state, book, find, remove } from './calendar.js';

export function memorySql() {
  const db = new DatabaseSync(':memory:');
  return {
    db,
    exec(query, ...bindings) {
      const rows = db.prepare(query).all(...bindings).map(row => ({ ...row }));
      return { toArray: () => rows };
    },
  };
}

// The four calls index.js's Durable Object answers, over one in-memory database.
export function memoryCalendar(caps) {
  const sql = memorySql();
  prepare(sql);
  return {
    sql,
    state: now => state(sql, now, caps),
    book: booking => book(sql, booking, caps),
    find: (start, token) => find(sql, start, token),
    remove: (start, token) => remove(sql, start, token),
  };
}
