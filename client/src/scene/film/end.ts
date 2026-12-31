/**
 * The last picture of the game, with everything on the table: day comes and the good raise their swords; the mist swallows
 * the table until only red eyes are left; or, after five teams turned down, one chair after another is empty.
 */
import { chain, dot, mixN, norm, sub, T, type V3 } from '../gl';
import type { Cue } from '../../shared/sound';
import { BLOOD, DAWN } from './moon';
import { breathe, ease, eyesOf, glide, hand, mixShot, mixV, rnd, span, swell, toward } from './motion';
import type { Film, Lamp, Line, Pose, Shot, Spark, Stand } from './types';

export interface EndFacts { how: 'dawn' | 'mist' | 'empty'; evil: number[]; /** The seat where it began: the swords go up from here, or this one stays down. */ from: number; /** Merlin was struck down. */ fallen: number; /** What it says first. */ why?: string }
const LEN = 5;

/** `start`: the last shot of the film before this one; the camera pulls back from there. */
export function end(c: Stand, q: EndFacts, start?: Shot): Film {
  const ring = Math.hypot(c.seat(0)[12]!, c.seat(0)[14]!), good = Array.from({ length: c.n }, (_, i) => i).filter((i) => !q.evil.includes(i));
  const wide: Shot = { eye: [-1.5, 2.55, ring + 2.7], to: [.1, 1.72, -.8], fov: .88, w: (ring + .3) / (ring + 2.7) }, near: Shot = { eye: [.5, 1.72, 2.05 * c.wide], to: [0, 1.66, -2.4], fov: .92, w: .60 };
  // when the close-up looked the other way, turning round would make everybody dizzy: a blink and a new picture instead
  const way = (x: Shot) => { const d = norm(sub(x.to, x.eye)); return [d[0], 0, d[2]] as V3; }, blink = !!start && dot(way(start), way(wide)) < .35, high: Shot = { ...wide, eye: [.9, 3.3, ring + .7], to: [0, 1.45, -.9] };
  const first = blink ? high : start ?? near, dim = (s: number) => (blink ? .95 * (1 - ease(s / .3)) : 0), k = (s: number) => (start ? 1 : ease(s / .7)) * (1 - ease(span(s, LEN - .95, .95)));
  /** Back from the first shot to the whole table, over the heads and the swords. */
  const pull = (s: number, a: number, d: number): Shot => { const u = ease(span(s, a, d)), m = mixShot(first, wide, u), up = blink ? 0 : Math.sin(u * Math.PI) * 1.25; return { ...m, eye: [m.eye[0], m.eye[1] + up, m.eye[2]] }; };
  /** A film that ends in a close-up had taken the swords off the table. */
  const hideSwords = (s: number) => (start && !blink ? 1 - ease(span(s, .75, .8)) : 0);
  const lines: Line[] = q.why ? [{ at: .3, key: q.why }] : [];
  return q.how === 'dawn' ? dawn() : q.how === 'mist' ? mist() : empty();

  function dawn(): Film {
    const m0 = c.seat(q.from), far = (i: number) => Math.hypot(c.seat(i)[12]! - m0[12]!, c.seat(i)[14]! - m0[14]!), rise = (i: number) => (i === q.from ? 0 : .25 + (far(i) / (2 * ring)) * 1.15);
    const cues: [number, Cue][] = [[.3, 'draw'], [.9, 'blaze'], [1.9, 'dawn']];
    return {
      kind: 'end', len: LEN, turn: 0, tail: .95, cues, lines: [...lines, { at: 1.5, key: 'over.GOOD' }],
      frame(s) {
        const knights: Record<number, Pose> = {}, sparks: Spark[] = [], lamps: Lamp[] = [], back = ease(span(s, LEN - 1.0, .8)), sun = ease(span(s, .4, 2));
        for (let i = 0; i < c.n; i++) {
          if (q.evil.includes(i)) { knights[i] = { hp: .55, hy: 0, eyes: .08, evil: 0, lean: .08, rate: 6 }; continue; }
          const u = glide(span(s, rise(i), .8)) * (1 - back), arm = mixN(-.05, 1.12, u), seat = chain(c.seat(i), T(0, .20 * u, .06 * u));
          knights[i] = { at: seat, ar: arm, ary: .12 * u, al: -.05, aly: 0, hp: mixN(.10, -.10, u), hy: 0, hr: 0, yaw: 0, lean: 0, evil: 0, eyes: 1 + .5 * u, hold: u > .06 ? { part: 'sword', tilt: arm + 2.99 + .45 * (1 - u), glow: .85 * ease(span(s, rise(i) + .3, .6)) * (1 - back) } : undefined };
          const g = swell(s, rise(i) + .3, .25, rise(i) + .6, 1.2) * .7, p = hand(seat, arm, .12); if (g > .02) sparks.push([[p[0], p[1] + .55, p[2]], .55, 1.0, 2, 0, [.75 * g, .48 * g, .20 * g], 0]);
        }
        for (let i = 0; i < 26; i++) { const age = s - .6 - rnd(i) * 1.6, life = 1.5 + rnd(i + 40); if (age > 0 && age < life) { const o = Math.sin((age / life) * Math.PI) * (1 - back); sparks.push([[(rnd(i + 9) - .5) * 5 * c.wide, 1.0 + rnd(i + 20) * 1.2 + age * .55, (rnd(i + 30) - .5) * 5 * c.wide], .035, .035, 2, 0, [1.3 * o, .82 * o, .34 * o], 0]); } }
        lamps.push([[0, 2.3, 0], .5, [2.4 * sun * (1 - back), 1.5 * sun * (1 - back), .7 * sun * (1 - back)]]);
        return { shot: breathe(pull(s, 0, 2.6), s), k: k(s), dim: dim(s), hideSwords: hideSwords(s), knights, sparks, lamps, mood: { ...DAWN }, flame: () => 1 };
      },
    };
  }

  /** Evil has won: eyes open round the table, and the mist climbs over everything else. */
  function mist(): Film {
    const OPEN = start ? .2 : 1.0, FOG = OPEN + .55, cues: [number, Cue][] = [[0, 'low'], [FOG, 'gust'], [FOG + 1.1, 'drum']];
    if (!start) { q.evil.forEach((_, j) => j < 2 && cues.push([OPEN + j * .16, 'eyes'])); for (let i = 0; i < c.onTable; i += 3) cues.push([.7 + i * .07, 'puff']); }
    return {
      kind: 'end', len: LEN, turn: .8, tail: .95, cues: cues.sort((a, b) => a[0] - b[0]), lines: [...lines, { at: FOG + 1.1, key: 'over.EVIL' }],
      frame(s) {
        const red = start ? 1 : ease(span(s, .7, 1.2)), knights: Record<number, Pose> = {}, sparks: Spark[] = [], back = ease(span(s, LEN - 1.0, 1.0)), veil = .9 * ease(span(s, FOG, 1.7)) * (1 - back);
        for (let i = 0; i < c.n; i++) {
          const j = q.evil.indexOf(i), e = j < 0 ? 0 : start ? 1 : ease(span(s, OPEN + j * .16, .25));
          if (i !== q.fallen) knights[i] = j < 0 ? { hp: .42, hy: 0, evil: 0, eyes: 1 - ease(span(s, .6, .9)) * .85 * (1 - back), rate: 5 } : { hp: mixN(.35, -.05, e), hy: toward(c, i, [0, 1.7, 0]), evil: e, eyes: start ? 1.15 : mixN(.05, 1.15, e), rate: 9 };
          const g = e * veil; if (g > .03) sparks.push([eyesOf(c.seat(i)), .58, .32, 2, 0, [2.6 * g, .07 * g, .04 * g], 0]);
        }
        return {
          shot: breathe(pull(s, start ? 0 : .8, start ? 2.8 : 2.6), s), k: k(s), dim: dim(s), hideSwords: hideSwords(s), knights, sparks, veil,
          mood: { moon: mixV(c.now.moon, BLOOD.moon, red), fog: mixV(c.now.fog, BLOOD.fog, red), warm: mixN(c.now.warm, BLOOD.warm, red), blood: red, dawn: c.now.dawn * (1 - red) },
          flame: (i) => (i < c.onTable ? (start ? 0 : c.lit(i) * (1 - span(s, .7 + (i % c.onTable) * .07, .2))) : 1 - .92 * veil),
        };
      },
    };
  }

  /** The table could not agree: whoever is good is gone before anybody notices. */
  function empty(): Film {
    const gap = Math.min(.32, 1.9 / good.length), OFF = .85, gone = (i: number) => OFF + good.indexOf(i) * gap, RED = OFF + good.length * gap + .15;
    const cues: [number, Cue][] = [[0, 'low'], ...good.map((i): [number, Cue] => [gone(i), 'puff']), [RED, 'eyes'], [RED + .35, 'drum']];
    return {
      kind: 'end', len: LEN, turn: RED - .3, tail: .95, cues: cues.sort((a, b) => a[0] - b[0]), lines: [...lines, { at: RED + .35, key: 'over.EVIL' }],
      frame(s) {
        const red = ease(span(s, RED - .4, .9)), back = ease(span(s, LEN - .9, .8)), knights: Record<number, Pose> = {}, sparks: Spark[] = [];
        for (let i = 0; i < c.n; i++) {
          if (q.evil.includes(i)) { const e = ease(span(s, RED, .3)); knights[i] = { hp: mixN(.40, -.05, e), hy: 0, evil: e, eyes: mixN(1 - .9 * ease(s / .8), 1.15, e), rate: 9 }; continue; }
          const u = ease(span(s, gone(i), .55)), m = c.seat(i); knights[i] = { fade: Math.max(1 - u, back), hp: .30, hy: 0, eyes: 1 - ease(span(s, gone(i) - .15, .25)) * (1 - back), lantern: 0, rate: 7 };
          const g = Math.sin(u * Math.PI); if (g > .02) for (let j = 0; j < 3; j++) sparks.push([[m[12]! + (rnd(i * 3 + j) - .5) * .5, 1.0 + j * .42 + u * .25, m[14]! + (rnd(i * 5 + j) - .5) * .4], .75, .55, 2, 0, [.09 * g, .14 * g, .19 * g], 0]);
        }
        return {
          shot: breathe(pull(s, .5, 3.0), s), k: k(s), knights, sparks,
          mood: { moon: mixV(c.now.moon, BLOOD.moon, red), fog: mixV(c.now.fog, BLOOD.fog, red), warm: mixN(c.now.warm * (1 - .55 * ease(span(s, OFF, good.length * gap))), BLOOD.warm, red), blood: red, dawn: c.now.dawn * (1 - red) },
          flame: (i) => (i < c.onTable ? c.lit(i) * (1 - span(s, OFF + (i / c.onTable) * good.length * gap, .25)) : 1 - .5 * red * (1 - back)),
        };
      },
    };
  }
}
/** One film after another, without giving the camera back in between. */
export function join(a: Film, make: (last: Shot) => Film): Film {
  const cut = a.len - (a.tail ?? 0), b = make(a.frame(cut - .001).shot!), late = <X extends { at: number }>(x: X) => ({ ...x, at: x.at + cut });
  return { ...a, len: cut + b.len, tail: b.tail, cues: [...a.cues.filter(([t]) => t < cut), ...b.cues.map(([t, x]) => [t + cut, x] as const)], lines: [...a.lines.filter((l) => l.at < cut), ...b.lines.map(late)], frame: (s) => (s < cut ? a.frame(s) : b.frame(s - cut)) };
}
