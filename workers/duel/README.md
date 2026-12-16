# The duel relay

`syberlabs-duel` is a Cloudflare Worker on the route `syberlabs.io/duel/*`, with one Durable Object per room. It is
the server side of the Duel and, since December 2, 2026, of the Brawl in PSYCHO SYBER: ARENA (`psycho-syber/arena/`).
A room is a duel, for two players, or a brawl, for two to six. The rules for it are in `CLAUDE.md`, under
"Studio", in the bullet "ARENA: the Brawl".

| File | What it does |
|---|---|
| `index.js` | The Worker: checks the path, the method and the origin, counts the request against the caller's address, and hands the WebSocket to the room named by the code. Also the Durable Object class, which gives a room its clock, timers and connections |
| `room.js` | The rules of one duel. No Cloudflare API: Node runs the same file |
| `room.test.mjs` | `node --test workers/duel/room.test.mjs`, in CI |
| `brawl.js` | The rules of one brawl: six seats, a lobby, knockouts. No Cloudflare API either |
| `brawl.test.mjs` | `node --test workers/duel/brawl.test.mjs`, in CI |
| `wrangler.toml` | The Worker's name, route, allowed origin, Durable Object and rate limits |

## What it keeps

In memory, while at least one player is connected: the two seats, a token for each, the kind of duel, the round,
each player's health, the score and a few timers. A brawl keeps six seats, each with a token, health, a form and two
counts (knockouts made, times knocked out), the match clock, and the indexes of the blocks broken in the match,
20,000 at most, for a player who joins late. Nothing else. It has no storage, database or log, and it reads no cookie. The
Durable Object class is declared SQLite-backed because the free plan requires that; the code never touches storage.
One class serves both kinds of room, so the brawl needed no new class and no migration.

Cloudflare's rate limiter holds one counter per network address and minute for new rooms, duels and brawls
together (6), and for joins (30), at each Cloudflare location. The Worker passes it the address and does not otherwise use it.

## Addresses

    GET /duel/new             WebSocket   open a duel and take its first seat
    GET /duel/new/sniper      WebSocket   the same, for a sniper duel
    GET /duel/brawl           WebSocket   open a brawl and take its first seat
    GET /duel/join/CODE       WebSocket   take a free seat in the room with that code, duel or brawl
    GET /duel/join/CODE?t=…   WebSocket   take a seat back with the token from its welcome

Each takes `?v=N`, the number of the page's version of the game (`PAGE_V`); the room reads it on a join. A sniper duel needs 3 (`PAGE_V` in `room.js`) and a brawl 4 (`PAGE_V` in `brawl.js`), because a page from before the brawl would take a brawl's code for a duel's. Anything else is 404. A request that is not a WebSocket is 426. A request whose `Origin` is not in `ORIGINS` is 403.
Every other refusal is a message, `["e", why]`, on a socket that is then closed, because a browser cannot read the
status of a refused WebSocket.

## Messages

Every message is a JSON array. The first item names it.

| From the game | Carries | What the room does |
|---|---|---|
| `s` | 18 numbers: a counter, position, velocity, aim, what the body is doing, the grapple's anchor, the last arc shot | Passes it to the other seat during a round, if every item is a finite number, with the counter replaced by the room's own |
| `h` | Damage, and a push in x, y, z | In a live round only: caps the damage, takes it from the other seat's health, tells both with `H`, and ends the round at zero. In a sniper duel any hit takes all of it |
| `k` | Indexes of broken blocks, 300 at most | Passes it on during a round, up to 300 blocks a second |
| `b`, `r` | A blast to draw; a rocket to draw | Passes it on, up to 15 a second |
| `x` | Rematch | Starts a new duel when the last is over and both players are there |
| `q` | I am leaving | Tells the other seat and empties the room |
| `p` | Nothing | Counts as a sign of life |

| From the room | Carries |
|---|---|
| `w` | Welcome: version, seat (0 started the duel), the code, the seat's token, 1 if this is a return, and the kind of duel (`duel` or `sniper`) |
| `n` | The second player has joined |
| `R` | A round starts: its number, seat 0's form, the score, the length of the countdown |
| `G` | The round is live |
| `H` | Health: whose, what it is now, the damage and the push |
| `E` | A round ended: who won, the score, whether the duel is over |
| `S` | After a return: round, seat 0's form, the score, the phase, both players' health |
| `a` | The other player's connection dropped (0) or came back (1) |
| `q` | The other player left; the room is closed |
| `e` | A refusal: `none`, `full`, `busy`, `wait`, `long`, or `old` (a sniper duel, and a page from before there was one) |
| `p` | Every five seconds, so the page can tell a dead connection |

## A brawl's messages

A brawl's welcome has a seventh item, 1, and that is how the page knows which kind of room a code belongs to. Its
refusals carry the same 1 as a third item; a page older than `PAGE_V` in `brawl.js` is refused with `old`, on a first
join and on a return. `k`, `b`, `r`, `q` and `p` are as in a duel, passed to every other player.

| From the game | Carries | What the room does |
|---|---|---|
| `s` | The 18 numbers a duel sends | In a match, from a player who is in play: passes it to every other player with the sender's seat put first and the room's own counter |
| `h` | The seat it lands on, damage, and a push in x, y, z | In a live match only, on a player who is in play and past their guard: caps the damage, takes it from that seat's health, tells everyone with `H`, and calls a knockout at zero |
| `k` | Indexes of broken blocks, 300 at most | Passes it on, rationed as in a duel, and remembers the indexes for the length of the match |
| `g` | Nothing | Starts a match, from the lobby or after one, if two players are connected |

| From the room | Carries |
|---|---|
| `w` | Welcome: version, seat (0 to 5), the code, the seat's token, 1 if this is a return, and 1 for a brawl |
| `L` | Who is in the room: one bit for each seat taken, and one for each seat whose connection has dropped |
| `S` | To a player coming in or back: the phase, milliseconds left, one bit for each seat's form, one for each seat in play, then six knockout counts, six counts of times knocked out and six healths. The broken blocks follow as `k` |
| `R` | A match starts: the countdown, the length of the match, the forms and who is in play |
| `G` | The match is live |
| `s` | Another player's position: their seat, then the room's counter and the rest |
| `H` | Health: whose, what it is now, the damage, the push, and the seat that made the hit |
| `K` | A knockout: who, by whom, that player's knockouts, the other's times knocked out, and the wait before they come back |
| `B` | A player is in play: the seat and its form. After a knockout, or on joining a match that is on |
| `E` | The match is over: the winner's seat, or -1 for a tie, then the six knockout counts and the six counts of times knocked out |
| `W` | Fewer than two players are left: the match has stopped and the room is a lobby again |
| `a` | A player's connection dropped (0) or came back (1), with their seat |

A brawl's numbers are `SEATS`, `KO` and `BRAWL` in `brawl.js`: six seats, eight knockouts to win, six minutes, three
seconds before a knocked-out player comes back, a second and a half in which they cannot be hit. A seat's form is
its number plus the count of matches, modulo two, so the forms trade from one match to the next; a knocked-out
player comes back in the other. The seat is held for twelve seconds after a dropped connection, as in a duel, and
is then free for the next player with the code. The room is gone when its last seat is empty.

## Limits

All in `LIMITS` in `room.js`: 60 damage for one hit, 90 at once and 70 a second after that, 300 blocks and 15
blasts or rockets a second, 90 messages a second,
ten minutes of waiting for a second player, 45 minutes for a room, twelve seconds of grace for a dropped connection,
twenty seconds of silence before a connection counts as dropped.

A duel is played to five rounds and a sniper duel to seven (`WINS`).

The caps limit a player who alters the game; they do not stop one. The room does not check aim or movement, and
in a sniper duel one reported hit ends a round, so there a player who alters the game can win every round.

What a brawl costs: the free plan counts one request for every 20 messages a room receives. A player in a brawl
sends 20 positions a second, so a full lobby of six receives 120 messages a second, which is counted as about
21,600 requests an hour of play, against 100,000 a day. A duel's two players send 30 a second each: about 10,800 an
hour. When the day's allowance is spent, new rooms fail until it resets and the rest of the site is unaffected.

A room that is waiting costs Durable Object time. One address can open 6 a minute and each can wait ten minutes, so
one address can hold about 60 rooms open. On the free plan, enough idle rooms held open would use up the day's
Durable Object allowance; duels would then fail until the allowance resets, and the rest of the site would be
unaffected. If that happens, add a rate limiting rule for `/duel/new` in the zone's security settings.

## Running it here

    npm ci --prefix deploy
    deploy/node_modules/.bin/wrangler dev --config workers/duel/wrangler.toml --port 8787 --ip 127.0.0.1 --var ORIGINS:http://127.0.0.1:8000

`psycho-syber/test/arena-browser.mjs` does this itself and plays a brawl and a duel through it.

## Deploying

`.github/workflows/duel-relay.yml` deploys the relay when a push to `main` changes this folder, and can be run by
hand from the Actions tab. It uses `CLOUDFLARE_API_TOKEN`, as the Pages workflow does. That token needs, beyond
what Pages needs:

- Account: Workers Scripts, Edit
- Zone `syberlabs.io`: Workers Routes, Edit

If the workflow fails on authorization, either add those two permissions to the token, or deploy once by hand from
a machine signed in to the account:

    npx wrangler@4.141.0 deploy --config workers/duel/wrangler.toml

The first deploy creates the Worker, its Durable Object class and the route. To check it, open the game, press
Duel and Start a duel: a code appears. If the page says the duel server did not answer, the route is not there.

On December 2, 2026 the relay had never been published: all three runs of the workflow had failed, the last two at
"Publish the relay" with "No access to the specified resource" from the Workers scripts API, and
`https://syberlabs.io/duel/new` returned the site's 404 page. The first run that succeeded was on December 3, 2026, and since then the relay
answers at that address.

To take the relay down: delete the Worker `syberlabs-duel` in the Cloudflare dashboard. The game then says the duel
server did not answer, and Waves is unaffected.

The route is on `syberlabs.io` only. A Pages preview or `staging.syberlabs.io` has no relay, so a duel cannot be
started there.
