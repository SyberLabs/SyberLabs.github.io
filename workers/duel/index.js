// The relay for PSYCHO SYBER: ARENA: a Worker on syberlabs.io/duel/* and one Durable Object per room. A room is a
// duel, for two players (room.js), or a brawl, for two to six (brawl.js).
// The game's page opens a WebSocket here; the Worker checks where the request came from, counts it against the
// caller's address for a minute, and hands it to the room named by the code. Nothing is stored: a room lives in
// memory while a player is connected, and the Worker writes no log.
//
//   GET /duel/new            (WebSocket)  open a duel and take its first seat; the welcome carries the code
//   GET /duel/new/sniper     (WebSocket)  the same, for a sniper duel
//   GET /duel/brawl          (WebSocket)  open a brawl and take its first seat; the welcome carries the code
//   GET /duel/join/CODE      (WebSocket)  take a free seat in the room with that code, duel or brawl
//   GET /duel/join/CODE?t=…  (WebSocket)  come back to a seat after a dropped connection
//
// A browser cannot read the status of a refused WebSocket, so every refusal after the origin check is sent as a
// message, ["e", why], on a socket that is then closed.
import { Room, makeCode } from './room.js';
import { Brawl } from './brawl.js';

const plain = (body, status) => new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });

function refuse(why, code) {
  const pair = new WebSocketPair(), client = pair[0], server = pair[1];
  server.accept(); server.send(JSON.stringify(['e', why])); server.close(code, why);
  return new Response(null, { status: 101, webSocket: client });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url), m = /^\/duel\/(?:(new)(?:\/(sniper))?|(brawl)|join\/([A-HJ-NP-Z2-9]{6}))$/.exec(url.pathname);
    if (!m) return plain('Not found', 404);
    if (request.method !== 'GET' || (request.headers.get('Upgrade') || '').toLowerCase() !== 'websocket') return plain('This address takes WebSocket connections from the game page.', 426);
    const allowed = String(env.ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    if (!allowed.includes(request.headers.get('Origin') || '')) return plain('Forbidden', 403);
    // one counter per address and minute, held by Cloudflare's rate limiter; the address is not written anywhere
    const limiter = m[1] || m[3] ? env.NEW_ROOMS : env.JOINS;
    if (limiter) {
      let ok = true; try { ok = (await limiter.limit({ key: request.headers.get('CF-Connecting-IP') || 'none' })).success; } catch (e) { ok = true; }
      if (!ok) return refuse('busy', 4429);
    }
    if (m[1] || m[3]) {
      for (let i = 0; i < 5; i++) {
        const code = makeCode(crypto.getRandomValues(new Uint8Array(6)));
        const res = await env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(new Request(m[3] ? 'https://room/brawl/' + code : 'https://room/new/' + code + (m[2] ? '?k=sniper' : ''), request));
        if (res.status !== 409) return res;
      }
      return refuse('busy', 4429);
    }
    const token = url.searchParams.get('t') || '', pageV = Math.min(99, Math.max(0, parseInt(url.searchParams.get('v'), 10) || 0));
    if (token && !/^[0-9a-f]{24}$/.test(token)) return refuse('none', 4404);
    return env.ROOMS.get(env.ROOMS.idFromName(m[4])).fetch(new Request('https://room/join/' + m[4] + '?v=' + pageV + (token ? '&t=' + token : ''), request));
  },
};

export class DuelRoom {
  constructor() {
    this.ticker = null;
    const io = {
      now: () => Date.now(),
      later: (ms, fn) => { const t = setTimeout(fn, ms); return () => clearTimeout(t); },
      token: () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join(''),
    };
    // one object serves one code, and a code is a duel or a brawl, never both at once
    this.duel = new Room(io); this.brawl = new Brawl(io);
  }
  get room() { return this.brawl.open ? this.brawl : this.duel; }
  // a new room is of the kind asked for; a join goes to whichever room is open
  roomFor(kind) {
    if (kind === 'brawl') return this.brawl;
    return kind === 'new' ? this.duel : this.room;
  }
  async fetch(request) {
    const url = new URL(request.url), [, kind, code] = url.pathname.split('/');
    const fresh = kind === 'new' || kind === 'brawl';
    if (fresh && this.room.open) return new Response('in use', { status: 409 });
    const room = this.roomFor(kind);
    const pair = new WebSocketPair(), client = pair[0], server = pair[1];
    server.accept();
    const conn = { send: s => { try { server.send(s); } catch (e) { } }, close: (c, why) => { try { server.close(c, why); } catch (e) { } } };
    server.addEventListener('message', ev => { if (typeof ev.data === 'string') room.message(conn, ev.data); else conn.close(4400, 'text only'); });
    const gone = () => room.leave(conn);
    server.addEventListener('close', gone); server.addEventListener('error', gone);
    if (fresh) room.create(conn, code, url.searchParams.get('k') || 'duel'); else room.join(conn, url.searchParams.get('t') || '', +url.searchParams.get('v') || 0);
    if (!this.ticker) this.ticker = setInterval(() => { this.duel.tick(); this.brawl.tick(); if (!this.duel.open && !this.brawl.open) { clearInterval(this.ticker); this.ticker = null; } }, 5000);
    return new Response(null, { status: 101, webSocket: client });
  }
}
