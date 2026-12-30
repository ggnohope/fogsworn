// No cutscene may tell its ending early. A film is a function of its own clock, so this compares numbers, not pictures: two
// films that differ only in the outcome must be the same, frame by frame, until the moment that tells it.
//
//   cd client && npm run check:films
import { build } from 'esbuild';
const { outputFiles } = await build({ stdin: { contents: `export {quest} from './scene/film/quest';export {strike} from './scene/film/strike';export {vote} from './scene/film/vote';export {end, join} from './scene/film/end';export {lookOf, nightOf} from './scene/look';export * as G from './scene/gl'`, resolveDir: new URL('../src', import.meta.url).pathname, loader: 'ts' }, bundle: true, format: 'esm', write: false, logLevel: 'error' });
const { quest, strike, vote, end, join, lookOf, nightOf, G } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`);
const RING = { 5: 3.1, 7: 3.48, 10: 4.08 };
const stand = (n, you) => { const ring = RING[n], wide = (ring - .62) / 2.4; return { n, you, wide, onTable: 12, candle: (i) => [Math.sin(i) * 1.4, 1.2, Math.cos(i) * 1.4], seat: (i) => { const a = (-(i - Math.max(you, 0)) / n) * G.TAU; return G.chain(G.T(Math.sin(a) * ring, 0, Math.cos(a) * ring), G.RY(a + Math.PI)); }, sword: (i) => { const a = Math.PI - (i - 2) * .7; return [Math.sin(a) * .9 * wide, .98, Math.cos(a) * .9 * wide]; } }; };
const json = (f) => JSON.stringify(f, (_, v) => (v instanceof Float32Array ? [...v] : typeof v === 'function' ? Array.from({ length: 36 }, (_, i) => v(i)) : v));
let bad = 0, checks = 0; const say = (ok, what) => { checks++; if (!ok) { bad++; console.log('FAIL', what); } };
for (const n of [5, 7, 10]) for (let target = 0; target < n; target++) for (const you of [-1, 0, 3]) {
  const c = stand(n, you), striker = (target + 2) % n, evil = [striker, (target + 3) % n], names = Array.from({ length: n }, (_, i) => 'P' + i), other = [...names.keys()].find((i) => i !== target && !evil.includes(i));
  const last = (how, from, fallen) => (shot) => end(c, { how, evil, from, fallen }, shot);
  const A = join(strike(c, { striker, target, merlin: target, found: true, evil, names }), last('mist', target, target)), B = join(strike(c, { striker, target, merlin: other, found: false, evil, names }), last('dawn', other, -1));
  for (let s = 0; s < 4.68; s += .04) say(json(A.frame(s)) === json(B.frame(s)), `strike n=${n} target=${target} you=${you} at ${s.toFixed(2)}`);
  say(json(A.cues.filter(([t]) => t < 4.7)) === json(B.cues.filter(([t]) => t < 4.7)), 'strike sounds'); say(A.lines.every((l) => l.at > 4.7) && B.lines.every((l) => l.at > 4.7), 'strike text');
}
// cards: until one is turned, its front must not face the camera nor the sky; and the rest of the frame must not depend on the fails
for (const n of [2, 3, 4, 5]) for (let q = 0; q < 5; q++) for (let fails = 0; fails <= Math.min(3, n); fails++) {
  const c = stand(7, 0), team = Array.from({ length: n }, (_, i) => i), before = ['won', 'lost', 'now', 'idle', 'idle'], f = quest(c, { quest: q, team, fails, needs: 1, success: !fails, before });
  for (let s = 0; s < f.len; s += .03) { const F = f.frame(s), cards = F.things.filter((t) => t.part === 'fail' || t.part === 'success'), art = F.things.filter((t) => t.part === 'half' || t.part === 'sword').length; let open = 0;
    for (const { m, part } of cards) { const nrm = [m[8], m[9], m[10]], e = F.shot.eye, to = [e[0] - m[12], e[1] - m[13], e[2] - m[14]], l = Math.hypot(...to) * Math.hypot(...nrm), facing = (nrm[0] * to[0] + nrm[1] * to[1] + nrm[2] * to[2]) / l; if (facing > .02) open++; }
    const first = 1.25 + (n === 1 ? .22 : 0); if (s < first) say(open === 0 && art === 0, `card shows its face at ${s.toFixed(2)} (team ${n}, quest ${q + 1})`); }
  const g = quest(c, { quest: q, team, fails: 0, needs: 1, success: true, before }), strip = (F) => json({ ...F, things: F.things.map((t) => [...t.m]), shot: null, away: null });
  for (let s = 0; s < 1.2; s += .04) say(strip(f.frame(s)) === strip(g.frame(s)) && json(f.frame(s).shot) === json(g.frame(s).shot), `quest frame depends on the outcome at ${s.toFixed(2)}`);
}
// votes: the same until all hands go up at once, whoever raises one and whatever comes of it
for (const n of [5, 7, 10]) for (const short of [false, true]) {
  const c = stand(n, 0), team = [0, 2], up = short ? .75 : 1.55, tell = up + (short ? .55 : .95), film = (yes, candle) => vote(c, { votes: yes, team, approved: yes.filter(Boolean).length * 2 > n, rejects: 1, candle, short });
  const all = Array(n).fill(true), none = Array(n).fill(false), some = all.map((_, i) => i % 2 === 0), films = [film(all, 8), film(none, 8), film(some, 6), film(some.map((v) => !v), 11)];
  for (const f of films) { for (let s = 0; s < up; s += .03) say(json(f.frame(s)) === json(films[0].frame(s)), `vote n=${n} at ${s.toFixed(2)}`); say(json(f.cues.filter(([t]) => t < tell)) === json(films[0].cues.filter(([t]) => t < tell)), 'vote sounds'); say(f.lines.every((l) => l.at > tell), 'vote text'); }
}
// the night of the roles shows what the card says and no more, and nothing at all to the others
for (const [evil, maybeMerlin] of [[[], []], [[1, 4], []], [[], [1, 3]]]) {
  const seat = (_, i) => ({ helm: 'h' + i, online: true }), g = { phase: 'ROLES', step: 0, quest: 0, leader: 0, rejects: 0, sizes: [2, 3, 3, 4, 4], team: [], quests: [], proposals: [], me: { evil, maybeMerlin } }, state = { you: 0, room: { seats: Array.from({ length: 7 }, seat) }, game: g };
  const night = nightOf(state), marked = (k) => night.seats.flatMap((s, i) => (s[k] ? [i] : []));
  say(json(marked('evil')) === json(evil) && json(marked('violet')) === json(maybeMerlin), 'night: who is marked'); say(night.seats.every((s, i) => i === 0 || !!s.asleep !== (evil.includes(i) || maybeMerlin.includes(i))), 'night: who sleeps');
  say(lookOf(state).seats.every((s) => !s.evil && !s.violet && !s.asleep), 'day: nobody is marked'); say(json(nightOf({ ...state, game: { ...g, phase: 'TEAM' } })) === json(lookOf({ ...state, game: { ...g, phase: 'TEAM' } })), 'night: only while the roles are read');
}
console.log(checks, 'checks,', bad, 'failed'); process.exit(bad ? 1 : 0);
