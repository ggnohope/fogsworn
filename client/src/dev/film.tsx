/**
 * Dev page of the cutscenes: http://localhost:5173/film.html with `npm run dev`, not part of the build. The real page runs on
 * a made-up game: choose a film, a table size and a seat, play it, or drag the slider to any second.
 *
 * For pictures: self.film(name, n, you), then self.at(seconds) or self.step(seconds); ?bare hides the bar.
 */
import type { GameJ, Helm, Phase, ProposalJ, QuestJ, RoleId, StateMsg } from '../shared/types';
import { EVIL_ROLES, HELMS } from '../shared/types';
import type { Scene } from '../scene/scene';

const NAMES = ['Linh', 'Khoa', 'Minh', 'Vy', 'Bảo', 'Trang', 'Quân', 'Hà', 'An', 'Phúc'];
const SIZES: Record<number, number[]> = { 5: [2, 3, 2, 3, 3], 6: [2, 3, 4, 3, 4], 7: [2, 3, 3, 4, 4], 8: [3, 4, 4, 5, 5], 9: [3, 4, 4, 5, 5], 10: [3, 4, 4, 5, 5] };
const EVILS: Record<number, number> = { 5: 2, 6: 2, 7: 3, 8: 3, 9: 3, 10: 4 };

/** Evil sits here and there; Merlin is at seat 3, the assassin at the last evil seat. */
function roles(n: number): RoleId[] {
  const evil = [1, 5, 4, 8].map((s) => s % n).slice(0, EVILS[n]!), kinds: RoleId[] = ['MORGANA', 'ASSASSIN', 'MORDRED', 'OBERON'];
  return Array.from({ length: n }, (_, i) => (evil.includes(i) ? kinds[evil.indexOf(i)]! : i === 3 ? 'MERLIN' : i === 2 ? 'PERCIVAL' : 'KNIGHT'));
}
interface Facts { phase: Phase; step: number; done: { team: number[]; fails: number }[]; target?: number; reason?: GameJ['reason']; /** Teams turned down before this one, and the votes on it. */ rejects?: number; yes?: number }
function state(n: number, you: number, f: Facts): StateMsg {
  const R = roles(n), sizes = SIZES[n]!, needs = [1, 1, 1, n > 6 ? 2 : 1, 1], evil = R.flatMap((r, i) => (EVIL_ROLES.includes(r) ? [i] : [])), over = f.phase === 'OVER';
  const quests: QuestJ[] = f.done.map((q, i) => ({ ...q, success: q.fails < needs[i]! })), open = ['ROLES', 'TEAM', 'VOTE', 'VOTE_RESULT', 'QUEST'].includes(f.phase), at = open ? quests.length : quests.length - 1, team = teamOf(n, at), before = f.rejects ?? 0, result = f.phase === 'VOTE_RESULT', approved = f.yes === undefined || f.yes * 2 > n;
  const votes = f.yes === undefined ? R.map((_, s) => s % 3 !== 1) : R.map((_, s) => (s * 3 + 1) % n < f.yes!), missed = R.map(() => false), leader = (at + before) % n;
  const proposals: ProposalJ[] = f.phase === 'ROLES' ? [] : [...Array.from({ length: at }, (_, i) => ({ quest: i, leader: i % n, team: teamOf(n, i), approved: true, votes, missed })), ...Array.from({ length: before }, (_, i) => ({ quest: at, leader: (at + i) % n, team, approved: false, votes, missed })),
    ...(f.phase === 'TEAM' ? [] : [{ quest: at, leader, team, ...(f.phase === 'VOTE' ? {} : { approved, votes, missed }) }])];
  return {
    t: 'state', you,
    room: { code: 'FILMS', host: 0, watchers: [], locked: false, chatOn: true, suggested: [], pin: '0000', clock: { left: 60000, total: 60000, paused: false, waiting: false },
      settings: { auto: true, extra: [], reveal: 20, discuss: 120, vote: 20, quest: 20, strike: 90, call: '' },
      seats: R.map((_, i) => ({ name: NAMES[i]!, helm: HELMS[(i * 3 + 3) % 10] as Helm, bot: false, online: true, away: false, auto: false, ready: true })) },
    game: {
      phase: f.phase, step: f.step, quest: at, leader, rejects: result ? (approved ? 0 : before + 1) : over && f.reason === 'REJECTS' ? 5 : f.phase === 'QUEST' ? 0 : before, sizes, needs, inPlay: R, team: f.phase === 'TEAM' || f.phase === 'ROLES' ? [] : team, quests, proposals, done: [], cardsIn: 0,
      ...(f.phase === 'ASSASSIN' || over ? { striker: R.indexOf('ASSASSIN'), target: f.target ?? -1 } : {}), ...(f.phase === 'ASSASSIN' ? { evil } : {}),
      ...(over ? { roles: R, reason: f.reason, winner: f.reason === 'MERLIN_SAFE' ? 'GOOD' : 'EVIL' } : {}),
      ...(you >= 0 ? { me: { role: R[you]!, side: evil.includes(you) ? 'EVIL' : 'GOOD', ...sees(R, you), played: true } } : {}),
    },
  } as StateMsg;
}
/** What a role is told: as GameView.java. */
function sees(R: RoleId[], you: number): { evil: number[]; maybeMerlin: number[] } {
  const seats = (...r: RoleId[]) => R.flatMap((x, i) => (r.includes(x) && i !== you ? [i] : [])), me = R[you]!;
  return { evil: me === 'MERLIN' ? seats('MORGANA', 'ASSASSIN', 'OBERON', 'HENCHMAN') : EVIL_ROLES.includes(me) && me !== 'OBERON' ? seats('MORGANA', 'ASSASSIN', 'MORDRED', 'HENCHMAN') : [], maybeMerlin: me === 'PERCIVAL' ? seats('MERLIN', 'MORGANA') : [] };
}
const teamOf = (n: number, q: number) => Array.from({ length: SIZES[n]![q]! }, (_, i) => (q * 2 + i) % n).sort((a, b) => a - b);

type Pair = (n: number, you: number) => [StateMsg, StateMsg];
const quest = (fails: number[]): Pair => (n, you) => {
  const done = fails.map((x, i) => ({ team: teamOf(n, i), fails: x }));
  return [state(n, you, { phase: 'QUEST', step: 10, done: done.slice(0, -1) }), state(n, you, { phase: 'QUEST_RESULT', step: 11, done })];
};
const won = (n: number) => [0, 1, 0, 0].map((fails, i) => ({ team: teamOf(n, i), fails }));
const hunt = (pick: (r: RoleId[]) => number, reason: GameJ['reason']): Pair => (n, you) => {
  const target = pick(roles(n)), done = won(n);
  return [state(n, you, { phase: 'ASSASSIN', step: 20, done, target }), state(n, you, { phase: 'OVER', step: 21, done, target, reason })];
};
const ballot = (before: number, yes: (n: number) => number, quests = 0): Pair => (n, you) => {
  const done = Array.from({ length: quests }, (_, i) => ({ team: teamOf(n, i), fails: 0 })), f = { done, rejects: before, yes: yes(n) };
  return [state(n, you, { ...f, phase: 'VOTE', step: 4 }), state(n, you, { ...f, phase: 'VOTE_RESULT', step: 5 })];
};
const most = (n: number) => Math.floor(n / 2) + 1, few = (n: number) => Math.floor(n / 2);
const FILMS: Record<string, Pair> = {
  open: (n, you) => { const s = state(n, you, { phase: 'ROLES', step: 0, done: [] }); return [{ ...s, room: { ...s.room, clock: undefined }, game: null }, s]; },
  roles: (n, you) => { const s = state(n, you, { phase: 'ROLES', step: 0, done: [] }); return [s, s]; },
  'vote yes': ballot(0, most), 'vote no': ballot(0, few), 'vote 3 yes': ballot(2, most, 1), 'vote 4 no': ballot(3, few, 1), 'vote 5 no': ballot(4, few, 1),
  gate: (n, you) => { const f = { done: [], rejects: 0, yes: most(n) }; return [state(n, you, { ...f, phase: 'VOTE_RESULT', step: 5 }), state(n, you, { ...f, phase: 'QUEST', step: 6 })]; },
  'end three lost': (n, you) => { const done = [1, 0, 1, 2].map((fails, i) => ({ team: teamOf(n, i), fails })); return [state(n, you, { phase: 'QUEST_RESULT', step: 20, done }), state(n, you, { phase: 'OVER', step: 21, done, reason: 'QUESTS' })]; },
  'end rejected': (n, you) => { const f = { done: [{ team: teamOf(n, 0), fails: 0 }], rejects: 4, yes: few(n) }; return [state(n, you, { ...f, phase: 'VOTE_RESULT', step: 20 }), state(n, you, { ...f, phase: 'OVER', step: 21, reason: 'REJECTS' })]; },
  'quest won': quest([0]), 'quest lost': quest([0, 1]), 'quest 3 lost by 2': quest([0, 1, 2]), 'quest 4 held': quest([1, 0, 0, 1]), 'quest 5 won': quest([1, 0, 0, 2, 0]),
  moon: (n, you) => [state(n, you, { phase: 'QUEST_RESULT', step: 18, done: won(n) }), state(n, you, { phase: 'ASSASSIN', step: 19, done: won(n) })],
  'strike found': hunt((r) => r.indexOf('MERLIN'), 'MERLIN_FOUND'), 'strike missed': hunt((r) => r.lastIndexOf('KNIGHT'), 'MERLIN_SAFE'), 'strike none': hunt(() => -1, 'MERLIN_SAFE'),
};

/** Stands in for the server. */
let page: Wire | null = null as Wire | null;
class Wire { static OPEN = 1; static CONNECTING = 0; static CLOSING = 2; static CLOSED = 3; readyState = 1; onopen?: () => void; onmessage?: (e: { data: string }) => void; constructor() { page = this; setTimeout(() => this.onopen?.(), 0); } send() {} close() {} }
Object.assign(self, { WebSocket: Wire });
const tell = (m: unknown) => page!.onmessage!({ data: JSON.stringify(m) });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const scene = () => (self as unknown as { scene?: Scene }).scene;

const q = new URLSearchParams(location.search);
await import('../main');
while (!page?.onmessage) await wait(20);
/** The table before the film, at rest, then the news that starts it. */
async function film(name: string, n = 7, you = 0, rest = 4): Promise<void> {
  const [before, after] = FILMS[name]!(n, you);
  tell({ ...before, game: null }); // whatever played before is over
  tell(before);
  while (!scene() || !(self as unknown as { films?: boolean }).films) await wait(50);
  await wait(80); // the page hands the table to the scene after it has drawn itself
  scene()!.snap(rest);
  tell(after);
}
const step = (seconds: number) => scene()!.snap(seconds);
let now = '';
async function at(seconds: number) { await film(...(JSON.parse(now) as [string, number, number])); step(seconds); }
Object.assign(self, { film: (name: string, n = 7, you = 0) => { now = JSON.stringify([name, n, you]); return film(name, n, you); }, at, step, tell, FILMS: Object.keys(FILMS), pair: (name: string, n = 7, you = 0) => FILMS[name]!(n, you) });

/**
 * How long a picture takes on this machine, film by film, next to the table at rest before it. Reading one pixel back makes
 * the graphics card finish, so the numbers also mean something above 60 pictures a second.
 */
interface Cost { film: string; rest: number; mid: number; worst: number; tris: number; calls: number }
async function bench(n = 7, say: (c: Cost) => void = () => {}, every = .2): Promise<Cost[]> {
  const all: Cost[] = [], px = new Uint8Array(4), nth = (a: number[], q: number) => a.sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))]!;
  for (const name of Object.keys(FILMS).filter((f) => f !== 'roles')) {
    await film(name, n, 0);
    const s = scene()!, gl = document.querySelector<HTMLCanvasElement>('.stage canvas')!.getContext('webgl2')!;
    const one = (dt: number) => { const t0 = performance.now(); s.snap(dt); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t0; };
    const film_: number[] = []; let tris = 0, calls = 0;
    while (document.querySelector('.film-frame')) { film_.push(one(every)); tris = Math.max(tris, s.stats.tris); calls = Math.max(calls, s.stats.calls); await wait(0); }
    s.snap(3); const rest = Array.from({ length: 12 }, () => one(.03)), c = { film: name, rest: nth(rest, .5), mid: nth(film_, .5), worst: nth(film_, .95), tris, calls };
    all.push(c); say(c);
  }
  return all;
}
Object.assign(self, { bench });

const bar = document.getElementById('bar')!;
if (q.has('bare')) bar.remove();
else {
  const pick = (list: (string | number)[]) => { const s = document.createElement('select'); for (const x of list) s.add(new Option(String(x))); return s; };
  const which = pick(Object.keys(FILMS)), size = pick([7, 5, 6, 8, 9, 10]), seat = pick([0, 1, 2, 3, 4, -1]), go = document.createElement('button'), when = Object.assign(document.createElement('input'), { type: 'range', min: '0', max: '9', step: '.05', value: '0' }), out = document.createElement('output');
  const start = () => { now = JSON.stringify([which.value, +size.value, +seat.value]); };
  go.textContent = 'Play'; go.onclick = async () => { start(); await at(0); scene()!.pause(false); };
  when.oninput = async () => { start(); out.value = `${when.value} s`; await at(+when.value); };
  const time = document.createElement('button'), table = document.createElement('pre'); time.textContent = 'Measure'; table.style.margin = '6px 0 0';
  time.onclick = async () => { table.textContent = 'ms per picture        table  film  worst  triangles  calls\n'; await bench(+size.value, (c) => { table.textContent += `${c.film.padEnd(20)}${c.rest.toFixed(1).padStart(7)}${c.mid.toFixed(1).padStart(6)}${c.worst.toFixed(1).padStart(7)}${String(c.tris).padStart(11)}${String(c.calls).padStart(7)}\n`; }); table.textContent += 'done'; };
  bar.append(which, size, ' seats, you are ', seat, go, when, out, time, table);
}
