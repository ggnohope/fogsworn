/**
 * Good has won three quests and the swords shine; then the candles go out, the moon turns red, evil opens its eyes and the
 * assassin rises with a sword. From here on everybody may know who is evil, so nothing in it is a secret.
 */
import { chain, mixN, T, type V3 } from '../gl';
import type { Cue } from '../../shared/sound';
import type { SwordLook } from '../scene';
import { between, breathe, ease, from, mixShot, mixV, rnd, span, swell, track } from './motion';
import type { Film, Lamp, Pose, Shot, Spark, Stand } from './types';

export interface MoonFacts { evil: number[]; striker: number; swords: SwordLook[] }
/** Colours of the air after the change: Scene's own 'blood' and 'dawn'. */
export const BLOOD = { moon: [.85, .27, .16] as V3, warm: .26, fog: [.042, .009, .012] as V3 };
export const DAWN = { moon: [1.7, 1.0, .64] as V3, warm: .95, fog: [.072, .043, .036] as V3, blood: 0, dawn: 1 };

const RISE = 3.15, LEN = 5;
export function moon(c: Stand, q: MoonFacts): Film {
  const chair = c.seat(q.striker), out = (i: number) => (i < c.onTable ? 1.05 + (1 - (i * 7) % c.onTable / c.onTable) * 1.15 : 9), opens = (j: number) => 2.30 + j * .16;
  // close to the shining swords, then away from them, until the eyes round the table are all in view
  const near: Shot = { eye: [.25, 1.95, 1.75 * c.wide], to: [0, 1.62, -1.2], fov: .90, w: .46 }, far: Shot = { eye: [-.15, 3.0, 4.1 * c.wide], to: [0, 1.38, -.5], fov: .96, w: .62 };
  const face = from(chair, [-.80, 1.42, 2.55], [.06, 1.74, 0], .86, .34, .02), up = from(chair, [-.55, 1.30, 2.75], [.12, 1.98, 0], .92, .34, .04);
  const away = between(c, [face, up]);
  const cues: [number, Cue][] = [[0, 'blaze'], [1.0, 'gust'], [RISE + .15, 'draw'], [4.25, 'drum']];
  for (let i = 0; i < c.onTable; i += 2) cues.push([out(i), 'puff']);
  q.evil.forEach((_, j) => j < 2 && cues.push([opens(j), 'eyes']));
  return {
    kind: 'moon', len: LEN, turn: 1.7, cues: cues.sort((a, b) => a[0] - b[0]),
    lines: [{ at: .35, key: 'film.three' }, { at: 2.35, key: 'film.hunt' }],
    frame(s) {
      const red = ease(span(s, 1.55, 1.5)), burnt = Array.from({ length: c.onTable }, (_, i) => span(s, out(i), .22)).reduce((a, b) => a + b, 0) / c.onTable;
      const joy = swell(s, 0, .35, .7, .7), rising = ease(span(s, RISE, .8)), hero = s >= RISE;
      const knights: Record<number, Pose> = {}, lamps: Lamp[] = [], sparks: Spark[] = [];
      for (let i = 0; i < c.n; i++) {
        const j = q.evil.indexOf(i), e = j < 0 ? 0 : ease(span(s, opens(j), .25));
        // the good let their heads sink with the light, the evil raise theirs
        knights[i] = j < 0 ? { hp: mixN(.03, .30, ease(span(s, 1.8, .9))), hy: 0, evil: 0, eyes: mixN(1, .35, red), rate: 6 } : { hp: mixN(mixN(.05, .42, ease(span(s, 1.3, .7))), -.06, e), hy: 0, evil: e, eyes: mixN(mixN(1, .05, ease(span(s, 1.3, .6))), 1, e) + .8 * swell(s, opens(j), .1, opens(j) + .15, .5), rate: 12 };
      }
      if (hero) {
        const lift = rising * .20, arm = track(s, [[RISE, -.10], [RISE + .30, -.18], [RISE + .95, .82, 'out']]);
        knights[q.striker] = { evil: 1, eyes: 1.15, hp: mixN(.30, .10, rising), hy: -.14, hr: .04, ar: arm, ary: mixN(0, .16, rising), al: -.12, aly: 0, at: chain(chair, T(0, lift, rising * .10)), hold: s > RISE + .12 ? { part: 'sword', tilt: arm + 2.99 + .5 * (1 - rising), glow: .16 * swell(s, RISE + .5, .3, RISE + .8, .8) } : undefined };
        const g = rising * .9; lamps.push([[chair[12]! * .62, 1.1, chair[14]! * .62], .8, [3.4 * g, .30 * g, .18 * g]]);
      }
      const under = red * (hero ? .6 : 1); for (let i = 0; i < 2 && under > .02; i++) sparks.push([[0, .7, (i * 2 - 1) * 1.5 * c.wide], 2.2, 1.0, 2, 0, [.22 * under, .012 * under, .008 * under], 0]);
      const shot = hero ? mixShot(face, up, ease(span(s, RISE, 1.3))) : mixShot(near, far, ease(span(s, .7, 2.5)));
      return {
        shot: breathe(shot, s), k: ease(s / .8) * (1 - ease(span(s, LEN - .75, .75))), knights, lamps, sparks, away: hero && s < LEN - .6 ? away : undefined,
        glow: q.swords.map((w) => (w === 'won' ? 1 + joy * .9 - red * .55 : 0)),
        mood: { moon: mixV(c.now.moon, BLOOD.moon, red), fog: mixV(c.now.fog, BLOOD.fog, red), warm: mixN(mixN(c.now.warm, 1, ease(s)) * (1 + joy * .35) * (1 - burnt * .88), BLOOD.warm, ease(span(s, 3.6, 1.2))), blood: red, dawn: c.now.dawn * (1 - red) },
        flame: (i) => (i < c.onTable ? mixN(c.lit(i), 1, ease(s / .5)) * (1 - span(s, out(i), .22)) + joy * .25 * (1 - span(s, out(i), .22)) : 1 - .3 * red * rnd(i)),
      };
    },
  };
}
