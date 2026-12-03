// The rules of one brawl room, with no Cloudflare API in them, like room.js: index.js gives a Brawl its clock, its
// timers and its connections, and Node runs brawl.test.mjs against the same code.
//
// A brawl is a free-for-all for two to six players who all joined with one code. The room has six seats and a
// lobby: any player may start a match once two are in, and a player who joins while a match is on enters it. The
// room relays each player's positions, shots and broken blocks to the others, and it keeps what decides a brawl:
// the countdown, the clock, health, who is in play, each player's form, the knockouts and the blocks broken so
// far (so that a player who joins late sees the same arena). A player's browser reports its own hits; the room
// caps them as room.js does, and does not check aim.
//
// Every message is a JSON array whose first item names it (README.md has the table).
import { V, HP, LIMITS } from './room.js';

export const SEATS = 6, KO = 8;         // seats in a room, and the knockouts that win a match
export const BRAWL = {
  matchMs: 6 * 60e3,                    // a match ends here if nobody has reached KO
  countMs: 3000,                        // the countdown before a match
  backMs: 3000,                         // how long a knocked-out player waits
  guardMs: 1500,                        // after coming back, how long a player cannot be hit
  broken: 20000,                        // most broken blocks the room remembers for late joiners
};

const num = v => typeof v === 'number' && Number.isFinite(v);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const r2 = v => Math.round(v * 100) / 100;

export class Brawl {
  // io: { now() -> ms, later(ms, fn) -> cancel(), token() -> string }
  constructor(io) { this.io = io; this.timers = new Set(); this.clear(); }

  clear() {
    for (const cancel of this.timers) cancel();
    this.timers.clear(); this.code = ''; this.seats = new Array(SEATS).fill(null); this.phase = 'empty';
    this.opened = 0; this.since = 0; this.endsAt = 0; this.matches = 0; this.step = null; this.broken = new Set();
  }
  get open() { return this.phase !== 'empty'; }
  get seated() { return this.seats.filter(Boolean).length; }
  get players() { return this.seats.filter(s => s && s.conn).length; }
  get inMatch() { return this.phase === 'count' || this.phase === 'live'; }

  later(ms, fn) { const cancel = this.io.later(ms, () => { this.timers.delete(cancel); fn(); }); this.timers.add(cancel); return () => { cancel(); this.timers.delete(cancel); }; }
  next(ms, fn) { if (this.step) this.step(); this.step = this.later(ms, () => { this.step = null; fn(); }); }
  send(i, m) { const s = this.seats[i]; if (s && s.conn) s.conn.send(JSON.stringify(m)); }
  all(m) { const t = JSON.stringify(m); for (const s of this.seats) if (s && s.conn) s.conn.send(t); }
  others(i, m) { const t = JSON.stringify(m); for (let j = 0; j < SEATS; j++) { const s = this.seats[j]; if (j !== i && s && s.conn) s.conn.send(t); } }
  seatOf(conn) { return this.seats.findIndex(s => s && s.conn === conn); }
  // the 1 says the refusal comes from a brawl, so the page can word it for one
  refuse(conn, why, code) { conn.send(JSON.stringify(['e', why, 1])); conn.close(code, why); }
  bits(test) { let b = 0; for (let i = 0; i < SEATS; i++) if (this.seats[i] && test(this.seats[i])) b |= 1 << i; return b; }
  col(key) { return this.seats.map(s => (s ? s[key] : 0)); }

  // who is in the room, and which of them has no connection just now
  roster() { this.all(['L', this.bits(() => true), this.bits(s => !s.conn)]); }
  // where the brawl stands, for a player who has just come in or come back
  state(i) {
    const left = this.phase === 'live' ? Math.max(0, this.endsAt - this.io.now()) : this.phase === 'count' ? BRAWL.matchMs : 0;
    this.send(i, ['S', this.phase, left, this.bits(s => s.form === 1), this.bits(s => s.alive), ...this.col('ko'), ...this.col('out'), ...this.col('hp')]);
    const list = [...this.broken]; for (let k = 0; k < list.length; k += LIMITS.blocks) this.send(i, ['k', ...list.slice(k, k + LIMITS.blocks)]);
  }

  sit(i, conn) {
    const t = this.io.now();
    this.seats[i] = { conn, token: this.io.token(), seen: t, msgs: LIMITS.msgBurst, dmg: LIMITS.dmgBurst, blocks: LIMITS.blocksBurst, fx: LIMITS.fxBurst, at: t, gone: null, sent: 0, alive: false, hp: 0, form: (i + this.matches) % 2, ko: 0, out: 0, guard: 0, back: null };
    this.send(i, ['w', V, i, this.code, this.seats[i].token, 0, 1]);
  }
  // put a seat in play: full health, and a moment in which it cannot be hit
  enter(i) {
    const s = this.seats[i]; if (!s) return;
    s.alive = true; s.hp = HP; s.guard = this.io.now() + BRAWL.guardMs; this.all(['B', i, s.form]);
  }

  // the first player: false if the room is already in use (index.js then tries another code)
  create(conn, code) {
    if (this.open) return false;
    this.code = code; this.phase = 'wait'; this.opened = this.since = this.io.now(); this.sit(0, conn); this.roster(); return true;
  }
  // another player, at any time while a seat is free, or a player coming back with the token their welcome carried
  join(conn, token) {
    if (!this.open) return this.refuse(conn, 'none', 4404);
    if (token) {
      const i = this.seats.findIndex(s => s && s.token === token);
      if (i < 0) return this.refuse(conn, 'none', 4404);
      const s = this.seats[i], old = s.conn;
      if (s.gone) { s.gone(); s.gone = null; }
      s.conn = conn; s.seen = this.io.now(); if (old && old !== conn) old.close(4000, 'replaced');
      this.send(i, ['w', V, i, this.code, s.token, 1, 1]); this.roster(); this.state(i); this.others(i, ['a', i, 1]);
      return;
    }
    const i = this.seats.indexOf(null);
    if (i < 0) return this.refuse(conn, 'full', 4409);
    this.sit(i, conn); this.roster(); this.state(i);
    if (this.inMatch) this.enter(i);
  }

  // any player, from the lobby or after a match, once two are connected
  start() {
    if ((this.phase !== 'wait' && this.phase !== 'over') || this.players < 2) return;
    this.matches++; this.phase = 'count'; this.broken.clear();
    for (let i = 0; i < SEATS; i++) { const s = this.seats[i]; if (!s) continue; if (s.back) { s.back(); s.back = null; } s.ko = 0; s.out = 0; s.alive = true; s.hp = HP; s.guard = 0; s.form = (i + this.matches) % 2; s.dmg = LIMITS.dmgBurst; }
    this.all(['R', BRAWL.countMs, BRAWL.matchMs, this.bits(s => s.form === 1), this.bits(s => s.alive)]);
    this.next(BRAWL.countMs, () => {
      this.phase = 'live'; this.endsAt = this.io.now() + BRAWL.matchMs; this.all(['G']);
      this.next(BRAWL.matchMs, () => this.finish());
    });
  }
  // the match is over: the most knockouts wins, and a shared first place is a tie (-1)
  finish() {
    if (this.step) { this.step(); this.step = null; }
    for (const s of this.seats) if (s && s.back) { s.back(); s.back = null; }
    this.phase = 'over'; this.since = this.io.now(); const ko = this.col('ko'), top = Math.max(...ko), first = this.seats.map((s, i) => (s && s.ko === top ? i : -1)).filter(i => i >= 0);
    this.all(['E', first.length === 1 ? first[0] : -1, ...ko, ...this.col('out')]);
  }
  // fewer than two players are left in a match: back to the lobby, where the code still lets others in
  lobby() {
    if (this.step) { this.step(); this.step = null; }
    for (const s of this.seats) if (s) { if (s.back) { s.back(); s.back = null; } s.alive = false; }
    this.phase = 'wait'; this.since = this.io.now(); this.all(['W']);
  }

  message(conn, text) {
    const i = this.seatOf(conn); if (i < 0) return;
    const s = this.seats[i], t = this.io.now(), dt = Math.max(0, t - s.at) / 1000; s.at = t; s.seen = t;
    s.msgs = Math.min(LIMITS.msgBurst, s.msgs + dt * LIMITS.msgPerSec) - 1;
    s.dmg = Math.min(LIMITS.dmgBurst, s.dmg + dt * LIMITS.dmgPerSec);
    s.blocks = Math.min(LIMITS.blocksBurst, s.blocks + dt * LIMITS.blocksPerSec); s.fx = Math.min(LIMITS.fxBurst, s.fx + dt * LIMITS.fxPerSec);
    if (s.msgs < 0) return this.drop(i, 4429, 'too many messages');
    if (typeof text !== 'string' || text.length > LIMITS.msgLen) return this.drop(i, 4400, 'bad message');
    let m; try { m = JSON.parse(text); } catch (e) { return this.drop(i, 4400, 'bad message'); }
    if (!Array.isArray(m) || typeof m[0] !== 'string') return this.drop(i, 4400, 'bad message');
    const k = m[0], inMatch = this.inMatch, playing = inMatch && s.alive;
    // positions: sent on with the sender's seat and the room's own number, as in a duel
    if (k === 's') { if (playing && m.length === 19 && m.slice(1).every(v => num(v) && Math.abs(v) < 1e6)) { m[1] = ++s.sent; m.splice(1, 0, i); this.others(i, m); } }
    else if (k === 'h') this.hit(i, m);
    // Broken blocks are rationed as in a duel, and remembered so that a late joiner can be told of them. A player
    // who has just been knocked out may still have a rocket in the air, so blocks and blasts do not ask who is in play.
    else if (k === 'k') {
      if (inMatch && m.length > 1 && m.length <= LIMITS.blocks + 1 && m.length - 1 <= s.blocks && m.slice(1).every(v => Number.isInteger(v) && v >= 0 && v < 65536)) {
        s.blocks -= m.length - 1; for (let n = 1; n < m.length && this.broken.size < BRAWL.broken; n++) this.broken.add(m[n]); this.others(i, m);
      }
    }
    else if (k === 'b') { if (inMatch && s.fx >= 1 && m.length === 6 && m.slice(1).every(num)) { s.fx--; this.others(i, ['b', m[1], m[2], m[3], clamp(m[4], 1, 16), m[5] ? 1 : 0]); } }
    else if (k === 'r') { if (this.phase === 'live' && s.alive && s.fx >= 1 && m.length === 7 && m.slice(1).every(num)) { s.fx--; this.others(i, m); } }
    else if (k === 'g') this.start();
    else if (k === 'q') this.free(i);
    // 'p' and anything unknown: counted, otherwise ignored
  }
  // ['h', seat, damage, push x, y, z]: only in a live match, on another player who is in play and past their guard.
  // The sender may have been knocked out a moment ago: a rocket already in the air still counts.
  hit(i, m) {
    if (this.phase !== 'live' || m.length !== 6 || !m.slice(1).every(num)) return;
    const s = this.seats[i], j = m[1], v = Number.isInteger(j) && j >= 0 && j < SEATS && j !== i ? this.seats[j] : null;
    if (!v || !v.alive || this.io.now() < v.guard) return;
    const d = r2(Math.min(clamp(m[2], 0, LIMITS.hit), s.dmg)); if (!(d > 0)) return;
    s.dmg -= d; v.hp = r2(Math.max(0, v.hp - d));
    this.all(['H', j, v.hp, d, clamp(m[3], -30, 30), clamp(m[4], -30, 30), clamp(m[5], -30, 30), i]);
    if (v.hp > 0) return;
    v.alive = false; v.out++; s.ko++; this.all(['K', j, i, s.ko, v.out, BRAWL.backMs]);
    if (s.ko >= KO) return this.finish();
    // the knocked-out player comes back in the other form
    v.back = this.later(BRAWL.backMs, () => { v.back = null; if (this.phase === 'live' && this.seats[j] === v) { v.form = 1 - v.form; this.enter(j); } });
  }

  // a connection closed, by itself or by us: hold the seat for a while, then free it
  leave(conn) {
    const i = this.seatOf(conn); if (i < 0) return;
    const s = this.seats[i]; s.conn = null; this.others(i, ['a', i, 0]);
    if (!s.gone) s.gone = this.later(LIMITS.graceMs, () => { s.gone = null; if (this.seats[i] === s) this.free(i); });
  }
  drop(i, code, why) { const c = this.seats[i].conn; this.leave(c); c.close(code, why); }
  // a player left for good: the seat is free again, and the others play on if two are left
  free(i) {
    const s = this.seats[i]; if (!s) return;
    if (s.gone) { s.gone(); s.gone = null; } if (s.back) { s.back(); s.back = null; }
    this.seats[i] = null; if (s.conn) s.conn.close(1000, 'left');
    if (!this.seated) return this.clear();            // the last seat is empty: the room is gone
    this.roster(); if (this.inMatch && this.seated < 2) this.lobby();
  }
  end(why) { for (const s of this.seats) if (s && s.conn) this.refuse(s.conn, why, 4408); this.clear(); }

  // every five seconds: keep connections warm, drop silent ones, and close rooms that have gone on too long
  tick() {
    if (!this.open) return;
    const t = this.io.now();
    if (t - this.opened > LIMITS.roomMs) return this.end('long');
    // ten minutes with no match on, before the first or after the last, and the lobby is closed
    if ((this.phase === 'wait' || this.phase === 'over') && t - this.since > LIMITS.waitMs) return this.end('wait');
    for (let i = 0; i < SEATS; i++) {
      const s = this.seats[i]; if (!s || !s.conn) continue;
      if (t - s.seen > LIMITS.silentMs) this.drop(i, 4408, 'silent'); else this.send(i, ['p']);
    }
  }
}
