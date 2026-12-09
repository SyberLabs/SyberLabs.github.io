// The brawl room's rules, run in Node with a clock and timers the test moves by hand:
//   node --test workers/duel/brawl.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { V, HP, LIMITS, PAGE_V as DUEL_PAGE_V } from './room.js';
import { Brawl, BRAWL, SEATS, KO, PAGE_V } from './brawl.js';

function world() {
  let t = 1e6, n = 0; const timers = [];
  const io = { now: () => t, token: () => (++n).toString(16).padStart(24, '0'), later: (ms, fn) => { const e = { at: t + ms, fn, off: false }; timers.push(e); return () => { e.off = true; }; } };
  const pass = ms => { const end = t + ms; for (;;) { const e = timers.filter(x => !x.off && x.at <= end).sort((a, b) => a.at - b.at)[0]; if (!e) break; t = e.at; e.off = true; e.fn(); } t = end; };
  const conn = () => { const c = { got: [], closed: null, send: s => c.got.push(JSON.parse(s)), close: (code, why) => { if (!c.closed) c.closed = [code, why]; }, last: k => c.got.filter(m => m[0] === k).pop(), count: k => c.got.filter(m => m[0] === k).length }; return c; };
  const room = new Brawl(io);
  return { io, pass, conn, room, say: (c, m) => room.message(c, JSON.stringify(m)) };
}
// n players in a lobby; seat 0 opened it
function lobby(n) {
  const w = world(), c = [];
  for (let i = 0; i < n; i++) { c.push(w.conn()); if (i) w.room.join(c[i], '', PAGE_V); else w.room.create(c[0], 'ABCDEF'); }
  return { ...w, c };
}
// n players in a live match, past the guard that follows the start
function live(n) { const w = lobby(n); w.say(w.c[0], ['g']); w.pass(BRAWL.countMs + 10); return w; }
const POS = ['s', 1, 10, 0, 12, 0, 0, 0, 1.5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
// knock seat j out with hits from seat i, waiting out the cap on damage a second
function knock(w, i, j) { for (let n = 0; n < 4 && w.room.seats[j].alive; n++) { w.say(w.c[i], ['h', j, 50, 0, 0, 0]); w.pass(1000); } }

test('the first player opens a lobby; others join it with the code and nothing starts by itself', () => {
  const w = world(), a = w.conn(), b = w.conn(), c = w.conn();
  assert.equal(w.room.create(a, 'ABCDEF'), true);
  assert.deepEqual(a.got[0].slice(0, 4), ['w', V, 0, 'ABCDEF']); assert.match(a.got[0][4], /^[0-9a-f]{24}$/); assert.equal(a.got[0][6], 1, 'the welcome says this is a brawl');
  assert.deepEqual(a.last('L'), ['L', 0b1, 0]);
  assert.equal(w.room.create(w.conn(), 'ABCDEF'), false, 'a room in use is not opened again');
  w.room.join(b, '', PAGE_V); w.room.join(c, '', PAGE_V);
  assert.deepEqual(b.got[0].slice(0, 4), ['w', V, 1, 'ABCDEF']); assert.deepEqual(c.got[0].slice(0, 4), ['w', V, 2, 'ABCDEF']);
  assert.deepEqual(a.last('L'), ['L', 0b111, 0]); assert.deepEqual(c.last('L'), a.last('L'));
  assert.equal(c.last('S')[1], 'wait', 'a player who joins is told where the brawl stands');
  w.pass(60e3); assert.equal(a.count('R'), 0); assert.equal(w.room.phase, 'wait');
});

test('a match needs two players, and any of them may start it', () => {
  const w = lobby(1); w.say(w.c[0], ['g']); assert.equal(w.room.phase, 'wait');
  const b = w.conn(); w.room.join(b, '', PAGE_V); w.say(b, ['g']);
  assert.equal(w.room.phase, 'count');
  assert.deepEqual(b.last('R'), ['R', BRAWL.countMs, BRAWL.matchMs, 0b01, 0b11], 'seat 0 has the second form in the first match, seat 1 the first');
  assert.deepEqual(w.c[0].last('R'), b.last('R'));
  assert.equal(b.count('G'), 0); w.pass(BRAWL.countMs); assert.equal(b.count('G'), 1); assert.equal(w.c[0].count('G'), 1); assert.equal(w.room.phase, 'live');
  w.say(b, ['g']); assert.equal(w.c[0].count('R'), 1, 'a match that is on is not started again');
});

test('a room has six seats; a seventh player and a code nobody opened are refused with a message', () => {
  const w = lobby(SEATS), x = w.conn(); w.room.join(x, '', PAGE_V);
  assert.deepEqual(x.got, [['e', 'full', 1]]); assert.equal(x.closed[0], 4409);
  assert.deepEqual(w.c[5].got[0].slice(0, 4), ['w', V, 5, 'ABCDEF']);
  const e = world(), y = e.conn(); e.room.join(y, '', PAGE_V); assert.deepEqual(y.got, [['e', 'none', 1]]); assert.equal(y.closed[0], 4404);
  const z = w.conn(); w.room.join(z, 'f'.repeat(24), PAGE_V); assert.deepEqual(z.got, [['e', 'none', 1]], 'a token that is not a seat\'s');
});

test('a page from before the brawl is sent to reload, whether it takes a seat or comes back to one', () => {
  assert.ok(PAGE_V > DUEL_PAGE_V, 'a page from before the brawl says the sniper duel\'s version, and that is not enough');
  const w = lobby(2), token = w.c[1].got[0][4];
  for (const v of [undefined, 0, DUEL_PAGE_V]) { const old = w.conn(); w.room.join(old, '', v); assert.deepEqual(old.got, [['e', 'old', 1]], String(v)); assert.equal(old.closed[0], 4426); }
  assert.equal(w.room.seated, 2, 'the older pages took no seat');
  w.room.leave(w.c[1]);
  const stale = w.conn(); w.room.join(stale, token, DUEL_PAGE_V); assert.deepEqual(stale.got, [['e', 'old', 1]], 'coming back needs the newer page too');
  assert.equal(w.room.seats[1].conn, null, 'and the seat is still held');
  const back = w.conn(); w.room.join(back, token, PAGE_V); assert.deepEqual(back.got[0], ['w', V, 1, 'ABCDEF', token, 1, 1]);
  const e = world(), y = e.conn(); e.room.join(y, '', 0); assert.deepEqual(y.got, [['e', 'none', 1]], 'a code nobody opened is none, whatever the page says');
});

test('positions go to every other player, with the sender\'s seat and the room\'s own number', () => {
  const w = lobby(3); w.say(w.c[0], POS); assert.equal(w.c[1].count('s'), 0, 'nothing is passed on in the lobby');
  w.say(w.c[0], ['g']); w.pass(BRAWL.countMs + 10);
  const sent = POS.slice(); sent[1] = 999999; w.say(w.c[1], sent);
  const got = w.c[0].last('s'); assert.equal(got.length, 20); assert.deepEqual(got.slice(0, 3), ['s', 1, 1], 'seat 1, numbered 1 by the room'); assert.deepEqual(got.slice(3), POS.slice(2));
  assert.deepEqual(w.c[2].last('s'), got); assert.equal(w.c[1].count('s'), 0, 'not back to the sender');
  for (const bad of [POS.slice(0, 18), POS.concat([0]), POS.map((v, i) => (i === 5 ? 'x' : v)), POS.map((v, i) => (i === 5 ? 1e9 : v))]) { const n = w.c[0].count('s'); w.say(w.c[1], bad); assert.equal(w.c[0].count('s'), n); }
});

test('the room keeps health: a hit names a seat, counts only in a live match and is capped', () => {
  const w = lobby(3); w.say(w.c[0], ['g']); w.pass(100);
  w.say(w.c[0], ['h', 1, 30, 0, 0, 0]); assert.equal(w.c[1].count('H'), 0, 'no hits during the countdown');
  w.pass(BRAWL.countMs);
  w.say(w.c[0], ['h', 1, 30, 5, 99, -99]);
  assert.deepEqual(w.c[1].last('H'), ['H', 1, 70, 30, 5, 30, -30, 0], 'the push is clamped, and the hit names who made it');
  assert.deepEqual(w.c[2].last('H'), w.c[1].last('H'), 'every player is told');
  w.say(w.c[2], ['h', 1, 5000, 0, 0, 0]); assert.deepEqual(w.c[1].last('H').slice(0, 4), ['H', 1, 70 - LIMITS.hit, LIMITS.hit]);
  for (const bad of [['h', 0, 20, 0, 0, 0], ['h', 5, 20, 0, 0, 0], ['h', 9, 20, 0, 0, 0], ['h', -1, 20, 0, 0, 0], ['h', 1.5, 20, 0, 0, 0], ['h', 1, -5, 0, 0, 0], ['h', 1, 'x', 0, 0, 0], ['h', 1, 20], ['h', 1, 20, 0, 0, 0, 0]]) {
    const n = w.c[1].count('H') + w.c[0].count('H'); w.say(w.c[0], bad); assert.equal(w.c[1].count('H') + w.c[0].count('H'), n, JSON.stringify(bad));
  }
});

test('one player cannot do more than the cap in a second, whoever they hit', () => {
  const w = live(3);
  w.say(w.c[0], ['h', 1, 60, 0, 0, 0]); w.say(w.c[0], ['h', 2, 60, 0, 0, 0]); w.say(w.c[0], ['h', 2, 60, 0, 0, 0]);
  assert.equal(HP - w.room.seats[1].hp + HP - w.room.seats[2].hp, LIMITS.dmgBurst);
});

test('a knockout scores for the player who made it; the other comes back in the other form and cannot be hit at once', () => {
  const w = live(3), form = w.room.seats[1].form;
  knock(w, 0, 1);
  assert.deepEqual(w.c[2].last('K'), ['K', 1, 0, 1, 1, BRAWL.backMs]); assert.equal(w.room.seats[1].alive, false);
  w.say(w.c[1], POS); assert.equal(w.c[0].count('s'), 0, 'a knocked-out player is not drawn');
  const hits = w.c[1].count('H'); w.say(w.c[2], ['h', 1, 20, 0, 0, 0]); assert.equal(w.c[1].count('H'), hits, 'and cannot be hit');
  w.pass(BRAWL.backMs);
  assert.deepEqual(w.c[0].last('B'), ['B', 1, 1 - form]); assert.equal(w.room.seats[1].hp, HP);
  w.say(w.c[2], ['h', 1, 20, 0, 0, 0]); assert.equal(w.room.seats[1].hp, HP, 'guarded for a moment after coming back');
  w.pass(BRAWL.guardMs); w.say(w.c[2], ['h', 1, 20, 0, 0, 0]); assert.equal(w.room.seats[1].hp, HP - 20);
});

test('a rocket in the air still counts after its player is knocked out', () => {
  const w = live(3); knock(w, 0, 1);
  w.say(w.c[1], ['h', 2, 40, 0, 0, 0]); assert.equal(w.room.seats[2].hp, HP - 40);
  w.say(w.c[1], ['k', 5, 6]); assert.deepEqual(w.c[0].last('k'), ['k', 5, 6]);
});

test('the first player to reach the knockouts wins, and anyone can start the next match', () => {
  const w = live(2);
  for (let n = 0; n < KO; n++) { knock(w, 0, 1); if (n < KO - 1) w.pass(BRAWL.backMs + BRAWL.guardMs); }
  assert.equal(w.room.phase, 'over');
  assert.deepEqual(w.c[1].last('E'), ['E', 0, KO, 0, 0, 0, 0, 0, 0, KO, 0, 0, 0, 0]);
  const backs = w.c[0].count('B'); w.pass(BRAWL.backMs * 2); assert.equal(w.c[0].count('B'), backs, 'nobody comes back after the end');
  w.say(w.c[0], ['h', 1, 20, 0, 0, 0]); assert.equal(w.c[1].last('H')[2], 0, 'no hits after the end');
  w.say(w.c[0], ['k', 7]); w.say(w.c[1], ['g']);
  assert.equal(w.room.phase, 'count'); assert.deepEqual(w.room.seats.slice(0, 2).map(s => [s.ko, s.out, s.hp, s.alive]), [[0, 0, HP, true], [0, 0, HP, true]]);
  assert.deepEqual(w.c[0].last('R').slice(3), [0b10, 0b11], 'the forms trade from one match to the next');
  assert.equal(w.room.broken.size, 0);
});

test('a match ends on the clock: the most knockouts wins, and a shared first place is a tie', () => {
  const w = live(3); knock(w, 0, 1); w.pass(BRAWL.matchMs);
  assert.equal(w.room.phase, 'over'); assert.deepEqual(w.c[2].last('E').slice(0, 5), ['E', 0, 1, 0, 0]);
  const t = live(3); knock(t, 0, 1); knock(t, 2, 0); t.pass(BRAWL.matchMs);
  assert.equal(t.c[1].last('E')[1], -1); assert.deepEqual(t.c[1].last('E').slice(2, 5), [1, 0, 1]);
});

test('a player who joins late is told the score, the broken blocks and the forms, and enters the match', () => {
  const w = live(2); knock(w, 0, 1);
  w.say(w.c[0], ['k', 3, 4, 5]); w.say(w.c[1], ['k', 5, 9]);
  const c = w.conn(); w.room.join(c, '', PAGE_V);
  assert.deepEqual(c.got[0].slice(0, 4), ['w', V, 2, 'ABCDEF']);
  const S = c.last('S'); assert.equal(S[1], 'live'); assert.ok(S[2] > 0 && S[2] < BRAWL.matchMs);
  assert.deepEqual(S.slice(5, 11), [1, 0, 0, 0, 0, 0]); assert.deepEqual(S.slice(11, 17), [0, 1, 0, 0, 0, 0]);
  assert.deepEqual(c.last('k').slice(1).sort((x, y) => x - y), [3, 4, 5, 9]);
  assert.deepEqual(c.last('B'), ['B', 2, w.room.seats[2].form]); assert.deepEqual(w.c[0].last('B'), c.last('B')); assert.equal(w.room.seats[2].alive, true);
  assert.deepEqual(w.c[0].last('L'), ['L', 0b111, 0]);
});

test('broken blocks are rationed, and the room remembers them for the length of a match', () => {
  const w = live(2);
  w.say(w.c[0], ['k', ...Array.from({ length: 300 }, (_, i) => i)]); w.say(w.c[0], ['k', ...Array.from({ length: 300 }, (_, i) => 300 + i)]);
  assert.equal(w.c[1].count('k'), 2); assert.equal(w.room.broken.size, 600);
  w.say(w.c[0], ['k', 700, 701]); assert.equal(w.c[1].count('k'), 2, 'the ration is spent');
  for (const bad of [['k'], ['k', -1], ['k', 70000], ['k', 1.5], ['k', 'x']]) { w.pass(1000); const n = w.c[1].count('k'); w.say(w.c[0], bad); assert.equal(w.c[1].count('k'), n); }
});

test('a dropped connection keeps its seat for twelve seconds and comes back to the same match', () => {
  const w = live(3), token = w.c[1].got[0][4]; knock(w, 0, 2);
  w.room.leave(w.c[1]); assert.deepEqual(w.c[0].last('a'), ['a', 1, 0]);
  w.pass(LIMITS.graceMs - 2000);
  const again = w.conn(); w.room.join(again, token, PAGE_V);
  assert.deepEqual(again.got[0], ['w', V, 1, 'ABCDEF', token, 1, 1]); assert.equal(again.last('S')[1], 'live'); assert.deepEqual(again.last('S').slice(5, 8), [1, 0, 0]);
  assert.deepEqual(w.c[0].last('a'), ['a', 1, 1]);
  w.pass(LIMITS.graceMs); assert.ok(w.room.seats[1], 'the seat was not freed after the player came back');
});

test('a player who does not come back loses the seat; with one player left the match stops and the lobby stays open', () => {
  const w = live(3);
  w.room.leave(w.c[2]); w.pass(LIMITS.graceMs);
  assert.equal(w.room.seats[2], null); assert.deepEqual(w.c[0].last('L'), ['L', 0b011, 0]); assert.equal(w.room.phase, 'live', 'two are left: the match goes on');
  w.say(w.c[1], ['q']); assert.ok(w.c[1].closed);
  assert.equal(w.room.phase, 'wait'); assert.equal(w.c[0].count('W'), 1); assert.deepEqual(w.c[0].last('L'), ['L', 0b001, 0]);
  const c = w.conn(); w.room.join(c, '', PAGE_V); assert.deepEqual(c.got[0].slice(0, 4), ['w', V, 1, 'ABCDEF'], 'the code still lets a player in, to the first free seat');
  w.say(c, ['g']); assert.equal(w.room.phase, 'count');
});

test('when the last player leaves, the room is gone', () => {
  const w = lobby(2); w.say(w.c[0], ['q']); assert.equal(w.room.open, true);
  w.say(w.c[1], ['q']); assert.equal(w.room.open, false);
  const x = w.conn(); w.room.join(x, '', PAGE_V); assert.deepEqual(x.got, [['e', 'none', 1]]);
  const v = lobby(1); v.room.leave(v.c[0]); assert.equal(v.room.open, true, 'a dropped connection is given time'); v.pass(LIMITS.graceMs); assert.equal(v.room.open, false);
});

test('a lobby with no match for ten minutes is closed, and any room after 45', () => {
  const w = lobby(2); w.pass(LIMITS.waitMs + 1); w.room.tick();
  assert.deepEqual(w.c[0].last('e'), ['e', 'wait', 1]); assert.equal(w.room.open, false);
  const u = live(2); u.pass(BRAWL.matchMs); assert.equal(u.room.phase, 'over');
  u.pass(LIMITS.waitMs - 5000); for (const c of u.c) u.say(c, ['p']); u.room.tick(); assert.equal(u.room.open, true);
  u.pass(6000); u.room.tick(); assert.deepEqual(u.c[1].last('e'), ['e', 'wait', 1], 'and so is one where nobody starts the next match');
  const v = live(2);
  for (let t = 0; t < LIMITS.roomMs; t += 5000) { v.pass(5000); for (const c of v.c) v.say(c, ['p']); v.room.tick(); if (v.room.phase === 'over') v.say(v.c[0], ['g']); }
  v.pass(5000); v.room.tick();
  assert.deepEqual(v.c[1].last('e'), ['e', 'long', 1]); assert.equal(v.room.open, false);
});

test('a connection that floods, sends what is not a message or goes silent is dropped', () => {
  const w = live(3);
  for (let i = 0; i < LIMITS.msgBurst + 5; i++) w.say(w.c[1], ['p']);
  assert.equal(w.c[1].closed[0], 4429);
  w.room.message(w.c[2], 'not json'); assert.equal(w.c[2].closed[0], 4400);
  const v = live(2); v.pass(LIMITS.silentMs + 1); v.say(v.c[0], ['p']); v.room.tick(); assert.equal(v.c[1].closed[0], 4408); assert.equal(v.c[0].last('p')[0], 'p');
});

test('blasts and rockets are passed to the others, and rationed', () => {
  const w = live(3);
  w.say(w.c[0], ['b', 1, 2, 3, 99, 7]); assert.deepEqual(w.c[1].last('b'), ['b', 1, 2, 3, 16, 1]); assert.deepEqual(w.c[2].last('b'), w.c[1].last('b'));
  w.say(w.c[0], ['r', 1, 2, 3, 0, 0, 1]); assert.deepEqual(w.c[2].last('r'), ['r', 1, 2, 3, 0, 0, 1]);
  for (let i = 0; i < LIMITS.fxBurst + 10; i++) w.say(w.c[0], ['b', 1, 2, 3, 4, 0]);
  assert.ok(w.c[1].count('b') <= LIMITS.fxBurst);
});
