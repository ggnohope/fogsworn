/**
 * The team leaves: the mist takes them from their chairs, and out on the causeway their lanterns grow small. All walk the
 * same walk, whatever they are; those who stay look after them.
 */
import { at, chain, mixN, RY, RZ, T, type V3 } from '../gl';
import type { Cue } from '../../shared/sound';
import { breathe, ease, mixShot, span, swell, toward } from './motion';
import type { Film, Lamp, Pose, Shot, Spark, Stand } from './types';

export interface GateFacts { team: number[] }
/** Until here they sit at the table; then they walk. */
const OUT = 1.75, LEN = 5, AHEAD = 1.3;
/** Two by two, in the order of the table; Scene.stand() goes on from here, but lets you walk last. */
const onRoad = (j: number, s: number) => chain(T((j % 2 ? .62 : -.62) * (j === 4 ? 0 : 1), Math.abs(Math.sin(s * 5 + j)) * .035, -6.6 - Math.floor(j / 2) * 1.35 - 1.05 * (s - OUT + AHEAD)), RY(Math.PI), RZ(Math.sin(s * 5 + j) * .02));
export function gate(c: Stand, q: GateFacts): Film {
  const ring = Math.hypot(c.seat(0)[12]!, c.seat(0)[14]!), home = q.team.map((i) => c.seat(i));
  const table: Shot = { eye: [1.35, 2.75, ring + .5], to: [-.1, 1.35, -1.8], fov: .92, w: .62 }, table2: Shot = { eye: [.95, 2.25, ring - .5], to: [0, 1.60, -3.4], fov: .90, w: .56 };
  const road: Shot = { eye: [.62, .74, -ring - 1.75], to: [-.10, 1.50, -12], fov: .84, w: .42 }, road2: Shot = { eye: [.30, 1.75, -ring - 1.0], to: [0, 1.35, -14], fov: .92, w: .42 };
  const cues: [number, Cue][] = [[0, 'lantern'], [.5, 'gust'], [OUT + .3, 'gust']];
  for (let i = 0; i < 6; i++) cues.push([OUT + .12 + i * .52, 'step']);
  return {
    kind: 'gate', len: LEN, turn: 0, tail: .6, cues: cues.sort((a, b) => a[0] - b[0]), lines: [{ at: .55, key: 'film.gate' }],
    frame(s) {
      const knights: Record<number, Pose> = {}, lamps: Lamp[] = [], sparks: Spark[] = [], away = s >= OUT;
      for (let i = 0; i < c.n; i++) if (!q.team.includes(i)) knights[i] = { hy: toward(c, i, [0, 1.7, -9]), hp: -.02, rate: 3.5 };
      q.team.forEach((i, j) => {
        const u = ease(span(s, .75, .85)), lamp = at(home[j]!, [.74, 1.22 + u * .5, 1.06]), g = swell(s, .05, .4, .75, .85);
        knights[i] = away ? { walk: s - OUT + AHEAD, at: onRoad(j, s), fade: ease(span(s, OUT, .35)), hy: 0, hp: .05, hr: 0, yaw: 0, ar: -.12, ary: -.25, al: -.75, aly: 0, lean: .05, lantern: 1, evil: 0 } : { fade: 1 - u, lantern: 1 - u, hy: 0, hp: mixN(.06, .20, ease(s / .6)), rate: 8 };
        if (!away && g > .02) { lamps.push([lamp, 1.1, [3.4 * g, 1.25 * g, .3 * g]]); sparks.push([lamp, .8, .8, 2, 0, [.55 * g, .30 * g, .10 * g], 0]); }
      });
      // banks of mist that close behind them
      if (away) for (let i = 0; i < 4; i++) { const a = ease(span(s, OUT + .9 + i * .3, 1.6)) ; if (a > .01) sparks.push([[(i % 2 ? .8 : -.8), .75, -8.4 - i * 1.7], 4.6, 1.15, 3, .13 + i * .21, [1.7, 1.7, 1.7] as V3, .42 * a]); }
      // to the road and back in the blink of an eye: the way there is full of helms and swords
      const cut = Math.max(swell(s, OUT - .22, .20, OUT + .02, .28), swell(s, LEN - .58, .24, LEN - .32, .32)), over = s >= LEN - .33;
      return {
        shot: breathe(away ? mixShot(road, road2, ease(span(s, OUT, LEN - OUT))) : mixShot(table, table2, ease(s / (OUT + .5))), s), k: over ? 0 : away ? 1 : ease(s / .7), dim: cut * .96, knights, lamps, sparks,
        // the table darkens as they go: see 'empty' in scene.ts
        flame: (i) => (i < c.onTable ? mixN(c.lit(i), .34, ease(span(s, .7, 1.2))) : 1),
      };
    },
  };
}
