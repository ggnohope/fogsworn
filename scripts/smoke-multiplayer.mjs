#!/usr/bin/env node
// Multiplayer smoke test against a running server, local or deployed.
// Plays like N browsers: create a room, join it, get ready, start, then play a whole game to the end.
// On the way it drops a player and brings them back with their token, opens a seat in a second tab,
// moves a seat to a new device with its 4-digit code, and checks that no page is ever sent a secret.
//
//   node scripts/smoke-multiplayer.mjs https://your-app.onrender.com [players=5]
//
// Needs Node 22+ (global WebSocket). Exits 0 on success, 1 on the first failure. Takes a minute or
// two: the server keeps quest cards face down for at least 8 seconds.

const base = process.argv[2] || 'http://localhost:8080';
const players = Number(process.argv[3] || 5);
const wsUrl = base.replace(/^http/, 'ws').replace(/\/+$/, '') + '/ws';
const EVIL = ['ASSASSIN', 'MORGANA', 'MORDRED', 'OBERON', 'HENCHMAN'];
const TIMEOUT_MS = 30000;

function check(ok, what) {
  if (!ok) throw new Error(what);
}

class Client {
  constructor(name) {
    this.name = name;
    this.waiters = [];
    this.errors = [];
  }

  async open() {
    this.ws = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
      this.ws.onopen = resolve;
      this.ws.onerror = () => reject(new Error(`${this.name}: cannot connect to ${wsUrl}`));
    });
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.t === 'joined') Object.assign(this, { code: msg.code, token: msg.token });
      else if (msg.t === 'state') { this.state = msg; this.noSecrets(msg.game); }
      else if (msg.t === 'replaced') this.replaced = true;
      else if (msg.t === 'error') this.errors.push(msg.code);
      this.waiters = this.waiters.filter((w) => !w());
    };
    return this;
  }

  get game() { return this.state?.game; }
  send(m) { this.ws.send(JSON.stringify(m)); }
  act(a) { this.send({ t: 'act', a }); }

  until(what, test) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`${this.name}: timed out waiting for ${what} (phase ${this.game?.phase}, errors ${this.errors})`)), TIMEOUT_MS);
      const w = () => {
        if (!test(this)) return false;
        clearTimeout(timer);
        resolve(this);
        return true;
      };
      if (!w()) this.waiters.push(w);
    });
  }

  /** Before the end, a page may only know its own role and what that role is shown. */
  noSecrets(g) {
    if (!g || g.phase === 'OVER') return;
    check(!g.roles, `${this.name} was sent every role during ${g.phase}`);
    check(!g.quests.some((q) => q.failers), `${this.name} was sent who failed a quest`);
    check(g.phase === 'ASSASSIN' || !g.evil, `${this.name} was sent the evil side during ${g.phase}`);
    if (g.phase === 'VOTE') check(!g.proposals.at(-1).votes, `${this.name} was sent votes before they were turned over`);
  }
}

const started = Date.now();
const step = (s) => console.log(`✓ ${s} (${((Date.now() - started) / 1000).toFixed(1)} s)`);

async function main() {
  const all = [];
  for (let i = 0; i < players; i++) all.push(await new Client(`P${i + 1}`).open());
  const [host] = all;
  host.send({ t: 'create', name: host.name });
  await host.until('the room', (c) => c.state);
  for (const c of all.slice(1)) {
    c.send({ t: 'join', code: host.code, name: c.name });
    await c.until('a seat', (x) => x.state?.you >= 0);
    c.send({ t: 'ready', on: true });
  }
  await host.until('everyone ready', (c) => c.state.room.seats.length === players && c.state.room.seats.slice(1).every((s) => s.ready));
  step(`${players} players in room ${host.code}`);

  host.send({ t: 'start' });
  await Promise.all(all.map((c) => c.until('a role', (x) => x.game?.me)));
  const evil = all.filter((c) => EVIL.includes(c.game.me.role));
  check(evil.length === [2, 2, 3, 3, 3, 4][players - 5], `wrong number of evil players: ${evil.length}`);
  check(all.filter((c) => c.game.me.role === 'MERLIN').length === 1, 'there must be one Merlin');
  step('roles dealt');

  // A dropped connection comes back to the same seat and role.
  const role = all[1].game.me.role;
  all[1].ws.close();
  await host.until('P2 offline', (c) => !c.state.room.seats[1].online);
  const back = await new Client('P2 again').open();
  back.send({ t: 'join', code: host.code, token: all[1].token });
  await back.until('the seat', (c) => c.state?.you === 1);
  check(back.game.me.role === role, 'the role changed after coming back');
  // The same seat in a second tab takes over from the first.
  const tab = await new Client('P2 tab').open();
  tab.send({ t: 'join', code: host.code, token: all[1].token });
  await back.until('the takeover', (c) => c.replaced);
  await tab.until('the seat', (c) => c.state?.you === 1);
  all[1] = tab;
  // A new device has no token: it watches, then types the seat code.
  const pin = all[2].state.room.pin;
  const phone = await new Client('P3 phone').open();
  phone.send({ t: 'join', code: host.code, name: 'Phone' });
  await phone.until('watching', (c) => c.state?.you === -1);
  check(!phone.game.me && !phone.state.room.pin, 'a spectator was sent private information');
  phone.send({ t: 'claim', pin });
  await phone.until('the seat', (c) => c.state.you === 2);
  all[2] = phone;
  step('reconnect, second tab and seat code');

  let quests = 0;
  while (host.game.phase !== 'OVER') {
    const { phase, step: at } = host.game;
    const live = all.map((c) => c.until('the same step', (x) => x.game.step >= at));
    await Promise.all(live);
    if (phase === 'ROLES' || phase === 'VOTE_RESULT' || phase === 'QUEST_RESULT') {
      if (phase === 'QUEST_RESULT') {
        const q = host.game.quests.at(-1);
        console.log(`  quest ${++quests}: ${q.success ? 'success' : 'fail'}, ${q.fails} fail card(s)`);
      }
      all.forEach((c) => c.act({ a: 'ready' }));
    } else if (phase === 'TEAM') {
      const leader = all[host.game.leader];
      const size = host.game.sizes[host.game.quest];
      for (let i = 0; i < size; i++) leader.act({ a: 'pick', seat: (host.game.leader + i) % players });
      await leader.until('a full team', (c) => c.game.team.length === size || c.game.step > at);
      leader.act({ a: 'propose' });
    } else if (phase === 'VOTE') {
      all.forEach((c) => c.act({ a: 'vote', ok: true }));
    } else if (phase === 'QUEST') {
      host.game.team.forEach((s) => all[s].act({ a: 'card', ok: !EVIL.includes(all[s].game.me.role) || quests % 2 === 1 }));
    } else if (phase === 'ASSASSIN') {
      const killer = all[host.game.striker];
      killer.act({ a: 'aim', seat: all.findIndex((c) => !EVIL.includes(c.game.me.role)) });
      killer.act({ a: 'strike' });
    }
    await host.until(`the end of ${phase}`, (c) => c.game.step > at);
  }
  check(host.game.roles.length === players, 'roles are shown at the end');
  step(`game over: ${host.game.winner} (${host.game.reason})`);

  host.send({ t: 'restart' });
  await Promise.all(all.map((c) => c.until('the lobby', (x) => x.game === null)));
  step('back in the lobby with the same seats');
  all.forEach((c) => { c.send({ t: 'leave' }); c.ws.close(); });
}

main().then(
  () => { console.log('Smoke test passed'); process.exit(0); },
  (e) => { console.error(`✗ ${e.message}`); process.exit(1); },
);
