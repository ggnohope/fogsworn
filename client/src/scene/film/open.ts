/**
 * The way in: low over the lake, through the gate, once round the table. The candles are out; they come alight from the
 * gate towards you, and each knight wakes with them. It tells what everybody at the table knows: how many are evil.
 */
import { clamp, mixN, type V3 } from '../gl';
import type { Cue } from '../../shared/sound';
import { breathe, ease, mixV, rnd, span, swell, track } from './motion';
import type { Film, Lamp, Pose, Spark, Stand } from './types';

export interface OpenFacts { evil: number }
const LEN = 6, DARK = { moon: [.62, .72, .84] as V3, fog: [.0105, .023, .033] as V3 }, NIGHT = { moon: [1, 1, 1] as V3, fog: [.0145, .0315, .0445] as V3 };
/** From 0 at the gate to 1 at your own place. */
const near = (p: V3) => 1 - Math.abs(Math.atan2(p[0], p[2])) / Math.PI;

export function open(c: Stand, q: OpenFacts): Film {
  const ring = Math.hypot(c.seat(0)[12]!, c.seat(0)[14]!), when = (u: number) => 2.05 + clamp(u) * 2.35;
  const seats = Array.from({ length: c.n }, (_, i) => { const m = c.seat(i); return { p: [m[12]!, 1.2, m[14]!] as V3, at: when(near([m[12]!, 0, m[14]!])) }; });
  const flames = Array.from({ length: 64 }, (_, i) => (i < c.onTable + 24 ? when(i < 4 ? .45 + i * .08 : near(c.candle(i))) - (i < c.onTable ? .1 : .3) : 0));
  const cues: [number, Cue][] = [[0, 'gust'], [1.9, 'bell']];
  for (const t of new Set(seats.map((s) => +s.at.toFixed(2)))) cues.push([t, 'light']);
  return {
    kind: 'open', len: LEN, turn: 2, tail: 1, cues: cues.sort((a, b) => a[0] - b[0]),
    lines: [{ at: 2.9, key: 'film.open', vars: { n: c.n, e: q.evil } }],
    frame(s) {
      // over the water and through the gate, then up and round by the right-hand side
      const a = track(s, [[2.0, Math.PI], [5.2, .10]]), r = track(s, [[0, 19], [2.15, 6.6, 'line'], [3.1, ring + 1.5, 'out'], [5.4, ring + 2.6]]), y = track(s, [[0, .55], [1.5, 1.15], [2.75, 3.9], [5.4, 3.3]]);
      const eye: V3 = [Math.sin(a) * r + (1 - ease(span(s, .4, 1.6))) * 1.3, y, Math.cos(a) * r], to = mixV([0, 1.75, 0], [0, 1.25, -.3], ease(span(s, 2.2, 2)));
      const knights: Record<number, Pose> = {}, lamps: Lamp[] = [], sparks: Spark[] = [];
      let lit = 0;
      seats.forEach(({ p, at }, i) => {
        const u = ease(span(s, at, .45)), g = swell(s, at, .16, at + .30, 1.0); lit += u / c.n;
        knights[i] = { hp: mixN(.5, .04, ease(span(s, at + .05, .6))), hy: 0, hr: 0, eyes: u + g * .7, evil: 0 };
        if (g > .03) { lamps.push([[p[0] * .72, 1.5, p[2] * .72], 1.5, [2.6 * g, .95 * g, .22 * g]]); sparks.push([[p[0] * .70, 1.25, p[2] * .70], .8, .6, 2, 0, [.30 * g, .15 * g, .05 * g], 0]); }
      });
      const day = ease(span(s, 1.6, 2.6));
      return {
        outside: s < 2.6, veil: .85 * (1 - ease(span(s, .5, 1.6))), shot: breathe({ eye, to, fov: mixN(.92, .84, ease(span(s, 1, 3))), w: .52 }, s), k: 1 - ease(span(s, LEN - 1.05, 1.05)), dim: 1 - ease(s / .5), knights, lamps, sparks,
        glow: [0, 0, 0, 0, 0], mood: { moon: mixV(DARK.moon, NIGHT.moon, day), fog: mixV(DARK.fog, NIGHT.fog, day), warm: mixN(.02, 1, lit), blood: 0, dawn: 0 },
        flame: (i) => { const u = span(s, flames[i]!, .3); return u && (u + swell(s, flames[i]!, .1, flames[i]! + .15, .5) * .5) * (1 - .1 * rnd(i + Math.floor(s * 18))); },
      };
    },
  };
}
