/**
 * The assassin's one strike. Until the screen goes black every version is the same, second by second, so nobody can read
 * the ending from the beginning: only then does the table learn whether it was Merlin. No blood.
 */
import { chain, mixN, T, type V3 } from '../gl';
import type { Cue } from '../../shared/sound';
import { BLOOD } from './moon';
import { beside, between, breathe, ease, fall, from, glide, jolt, mixShot, mixV, rnd, span, swell, toward, track } from './motion';
import type { Film, Lamp, Line, Pose, Shot, Spark, Stand } from './types';

export interface StrikeFacts { striker: number; /** -1: the clock ran out and nobody was named. */ target: number; merlin: number; found: boolean; evil: number[]; names: string[] }

const DARK = { moon: [.30, .085, .05] as V3, warm: .03, fog: [.017, .0035, .005] as V3, blood: 1, dawn: 0 };
const DAWN = { moon: [1.7, 1.0, .64] as V3, warm: .95, fog: [.072, .043, .036] as V3, blood: 0, dawn: 1 };
const STEP = 1.45, LIFT = 2.35, DOWN = 4.0, BLACK = 4.14, TELL = 4.70;
/** The blade over the head, and at rest beside the leg. tilt: see Pose.hold. */
const HIGH = { ar: 1.62, ary: -.30, al: 1.42, aly: -.72, tilt: 4.35 };

export function strike(c: Stand, q: StrikeFacts): Film {
  if (q.target < 0) return mercy(c, q);
  const chair = c.seat(q.target), own = c.seat(q.striker), merlin = c.seat(q.merlin);
  const spot = (u: number) => beside(chair, [mixN(2.5, 1.0, u), .14 + .03 * Math.abs(Math.sin(u * 9)) * (1 - u), mixN(-1.5, -.12, u)], mixN(-1.0, -.55, u));
  const spot1 = spot(1);
  const wake = from(own, [-.70, 1.30, 2.75], [.10, 1.78, 0], .86, .32, .02), wake2 = from(own, [-.45, 1.22, 2.30], [.12, 1.92, 0], .88, .32, .05);
  const eye = from(chair, [-.42, 1.24, 2.55], [.36, 1.80, .10], .92, .46, -.03), eye2 = from(chair, [-.30, 1.14, 2.30], [.52, 2.14, .10], 1.06, .50, -.06);
  const after = from(chair, [.70, 1.58, 2.55], [.42, 1.38, .09], .90, .52), after2 = from(chair, [.95, 1.86, 3.25], [.40, 1.32, .05], .90, .56);
  const hail = from(merlin, [-.80, 1.36, 2.75], [.08, 1.78, 0], .86, .36), hail2 = from(merlin, [-.50, 1.26, 2.55], [.12, 1.98, 0], .90, .36);
  // A great red moon stands behind the assassin, whatever seat this is; the sky turns its own moon out of the picture and lights him from behind.
  const way = [spot1[12]! - eye2.eye[0], spot1[14]! - eye2.eye[2]] as const, far = Math.hypot(...way), sky = -Math.atan2(way[0], -way[1]) - 1.1;
  const disc: Spark = [[eye2.eye[0] + (way[0] / far) * 60, 25, eye2.eye[2] + (way[1] / far) * 60], 11.5, 11.5, 5, 0, [1.05, .016, .008], 1];
  const at1 = between(c, [wake, wake2]), at2 = between(c, [eye, eye2, after, after2], .34), at3 = between(c, [hail, hail2]);
  const RISE = TELL + 1.75, len = q.found ? 8 : 8.4;

  const cues: [number, Cue][] = [[0, 'gust'], [.15, 'draw'], [STEP + .1, 'heart'], [2.1, 'heart'], [2.7, 'heart'], [3.2, 'heart'], [3.6, 'heart'], [DOWN - .05, 'swing'], [TELL, 'drum']];
  if (!q.found) cues.push([TELL, 'break'], [RISE - .2, 'dawn']); else cues.push([TELL + 1.5, 'eyes']);
  const lines: Line[] = q.found ? [{ at: TELL + .35, key: 'film.found', vars: { name: q.names[q.target]! } }] : [{ at: TELL + .35, key: 'film.missed', vars: { name: q.names[q.target]! } }, { at: RISE + .2, key: 'film.merlin', vars: { name: q.names[q.merlin]! } }];

  return {
    kind: 'strike', len, turn: BLACK + .1, cues, lines,
    frame(s) {
      const knights: Record<number, Pose> = {}, lamps: Lamp[] = [], sparks: Spark[] = [], T1 = chair;
      const spotOn = (m: Float32Array, z: number, y: number, g: number, col: V3): Lamp => [[m[12]! + m[8]! * z, y, m[14]! + m[10]! * z], .9, [col[0] * g, col[1] * g, col[2] * g]];
      if (s < TELL) { // ---- the same for everybody
        const quiet = ease(s / .5);
        for (let i = 0; i < c.n; i++) knights[i] = { hp: mixN(.1, .5, quiet), hy: 0, eyes: 1 - quiet, evil: q.evil.includes(i) ? 1 - quiet : 0, rate: 9 };
        const draw = ease(span(s, .1, .9)), go = glide(span(s, STEP, 1.5)), up = ease(span(s, LIFT, 1.0)), drop = fall(span(s, DOWN, .16)), arm = s < STEP ? track(s, [[0, .55], [.8, .86, 'out']]) : mixN(mixN(-.15, HIGH.ar, up), .30, drop);
        knights[q.striker] = {
          at: s < STEP ? chain(own, T(0, .18 * draw, .06)) : spot(go), evil: 1, eyes: 1.2, hp: s < STEP ? mixN(.40, .08, draw) : mixN(.05, .20, up), hy: s < STEP ? -.08 : .22, hr: 0, lean: mixN(0, -.07, up) + drop * .35, yaw: 0,
          ar: arm, ary: s < STEP ? .16 : mixN(.1, HIGH.ary, up), al: s < STEP ? -.12 : mixN(mixN(-.2, HIGH.al, up), .15, drop), aly: s < STEP ? 0 : mixN(0, HIGH.aly, up),
          hold: { part: 'sword', tilt: s < STEP ? arm + 2.99 : mixN(mixN(2.6, HIGH.tilt, up), 1.5, drop), glow: .12 + .18 * swell(s, 3.0, .5, 3.7, .3) },
        };
        if (q.target !== q.striker) knights[q.target] = { hp: .02, hy: s < STEP ? 0 : track(s, [[STEP + .5, -.35], [2.9, .05], [3.5, .22]]), hr: 0, eyes: 1, evil: 0, yaw: 0, rate: 8 };
        const g = s < STEP ? draw : 1; lamps.push(s < STEP ? spotOn(own, 1.35, 1.2, 4.2 * g, [1, .10, .06]) : spotOn(T1, 1.45, 1.75, 3.6, [1, .62, .46]));
        if (s >= STEP) lamps.push([[spot1[12]! - T1[8]! * .8, 2.7, spot1[14]! - T1[10]! * .8], .7, [11 * go, .9 * go, .5 * go]]);
        const shot: Shot = s < STEP ? mixShot(wake, wake2, ease(s / STEP)) : mixShot(eye, eye2, ease(span(s, STEP, 2.6)));
        return { shot: breathe(shot, s, .05 * up), k: s < STEP ? ease(s / .35) : 1, dim: s >= BLACK ? 1 : s < STEP ? mixN(.30 * quiet, .92, ease(span(s, STEP - .16, .16))) : mixN(.92, .46, ease(span(s, STEP, .20))), sparks: s < STEP ? [] : [disc], knights, lamps, away: s < STEP ? at1 : at2, hideSwords: true, sky: s < STEP ? 0 : sky, mood: { ...DARK, moon: mixV(BLOOD.moon, DARK.moon, quiet * (s < STEP ? 1 : .35)), fog: mixV(BLOOD.fog, DARK.fog, quiet * (s < STEP ? 1 : .3)) }, flame: () => 0 };
      }
      // ---- the drum, and the answer
      const t = s - TELL, blow = jolt(s, TELL, 4), back = ease(span(s, len - 1.0, 1.0));
      if (q.found) {
        for (let i = 0; i < c.n; i++) { const e = q.evil.includes(i) ? ease(span(t, 1.4, .4)) : 0; knights[i] = { hp: mixN(.42, q.evil.includes(i) ? -.04 : .30, e), hy: toward(c, i, [T1[12]!, 1.5, T1[14]!]) * (1 - back), eyes: q.evil.includes(i) ? e * 1.1 : .25, evil: e, rate: 7 }; }
        const slump = glide(span(t, -.15, .75));
        knights[q.target] = { slump, eyes: 1 - ease(span(t, .1, .7)), evil: 0, hy: 0, hp: .1 * slump, hr: .12 * slump, yaw: 0, lean: 0, ar: -.75 * slump, ary: .35 * slump, al: -.75 * slump, aly: .2 * slump };
        knights[q.striker] = { at: back > .9 ? undefined : beside(chair, [1.12, 0, -.15], mixN(-.62, -.35, ease(span(t, .8, .9)))), evil: 1, eyes: 1.15, hp: mixN(.34, -.05, ease(span(t, .8, .8))), hy: mixN(.2, -.25, ease(span(t, .8, .8))), lean: .12 * (1 - ease(span(t, .3, .7))), ar: -.35, ary: .1, al: -.5, aly: 0, hold: back > .9 ? undefined : { part: 'sword', tilt: 2.2, glow: 0 } };
        lamps.push(spotOn(T1, 1.6, 1.9, 1.5, [1, .55, .42]), [[T1[12]! * .7, 1.5, T1[14]! * .7], 1, [4 * blow, .4 * blow, .25 * blow]]);
        const rise = 1 - ease(span(t, .1, 1.6)); for (let i = 0; i < 7; i++) { const u = span(t, .1 + i * .10, 1.7); if (u > 0 && u < 1) sparks.push([[T1[12]! * .80 + (rnd(i) - .5) * .5, 1.35 + u * 1.3, T1[14]! * .80 + (rnd(i + 5) - .5) * .5], .06 * (1 - u) + .015, .06 * (1 - u) + .015, 2, 0, [.35 * rise + .1, .75 * rise + .1, 1.0 * rise + .1], 0]); }
        return { shot: breathe(mixShot(after, after2, ease(t / 2.6)), s, blow * .35), k: 1 - back, dim: 1 - ease(span(t, 0, .10)), knights, lamps, sparks, away: back < .35 ? at2 : undefined, hideSwords: back < .35, mood: { ...BLOOD, moon: mixV(DARK.moon, BLOOD.moon, .35 + .65 * ease(t / 1.5)), fog: mixV(DARK.fog, BLOOD.fog, .4 + .6 * ease(t / 1.5)), warm: mixN(.05, BLOOD.warm, ease(t / 2)), blood: 1, dawn: 0 }, flame: (i) => (i < c.onTable ? 0 : 1) };
      }
      // it was not Merlin: the sword breaks on the chair, day comes, and Merlin stands up
      const light = ease(span(s, RISE - .75, 1.7)), hero = s >= RISE;
      for (let i = 0; i < c.n; i++) { const e = q.evil.includes(i); knights[i] = { hp: e ? mixN(.2, .55, light) : mixN(.4, -.03, light), hy: hero && i !== q.merlin ? toward(c, i, [merlin[12]!, 1.7, merlin[14]!]) * (e ? 0 : 1) : 0, eyes: e ? 1 - light * .9 : mixN(.4, 1, light), evil: e ? 1 - light : 0, rate: 7 }; }
      knights[q.target] = { hp: mixN(.30, .0, ease(span(t, .4, .7))), hy: track(t, [[0, .1], [.5, .1], [1.0, .55]]), hr: 0, lean: .16 * (1 - ease(span(t, .5, .8))), yaw: 0, eyes: 1, evil: 0, al: 0, aly: 0, ar: 0, ary: 0 };
      knights[q.striker] = { at: hero ? undefined : beside(chair, [1.12, 0, -.15], -.62), evil: 1 - light, eyes: 1.1 - light, hp: mixN(.05, .45, ease(span(t, .7, .8))), hy: .25, lean: .1 * (1 - ease(span(t, .3, .6))), ar: mixN(.35, -.30, ease(span(t, .7, .9))), ary: .1, al: -.3, aly: 0, hold: hero ? undefined : { part: 'half', tilt: 2.3 } };
      if (!hero) {
        lamps.push(spotOn(T1, 1.6, 1.9, 1.6, [1, .62, .46]), [[T1[12]! * .82, 2.0, T1[14]! * .82], .9, [5 * blow, 2.2 * blow, .8 * blow]]);
        for (let i = 0; i < 20; i++) { const v = .5 + rnd(i + 3) * 1.4, y = 2.0 + (rnd(i + 8) - .2) * 2 * t - 3 * t * t, o = 1 - t / .9; if (o > 0 && y > .9) sparks.push([[T1[12]! + T1[8]! * (.1 + v * t) + (rnd(i) - .4) * t * 2 * T1[0]!, y, T1[14]! + T1[10]! * (.1 + v * t) + (rnd(i) - .4) * t * 2 * T1[2]!], .035, .035, 2, 0, [2.2 * o, .9 * o, .25 * o], 0]); }
        return { shot: breathe(mixShot(after, after2, ease(t / 3)), s, blow * .45), k: 1, dim: 1 - ease(span(t, 0, .10)) + ease(span(s, RISE - .14, .14)) * .9, knights, lamps, sparks, away: at2, hideSwords: true, mood: { moon: mixV(mixV(DARK.moon, BLOOD.moon, .5), DAWN.moon, light), fog: mixV(BLOOD.fog, DAWN.fog, light), warm: mixN(.06, DAWN.warm, light), blood: 1 - light, dawn: light }, flame: (i) => (i < c.onTable ? light * .4 : 1) };
      }
      const up = glide(span(s, RISE + .1, .9)), arm = mixN(-.05, .86, ease(span(s, RISE + .25, .8)));
      knights[q.merlin] = { at: chain(merlin, T(0, .20 * up * (1 - back), .06 * up)), hp: mixN(.30, .04, up), hy: -.14 * up, hr: 0, eyes: 1 + .9 * swell(s, RISE + .2, .4, RISE + .9, .8), evil: 0, lean: 0, yaw: 0, ar: arm * (1 - back), ary: .12, al: -.05, aly: 0, hold: s > RISE + .2 && back < .6 ? { part: 'sword', tilt: arm + 2.99, glow: ease(span(s, RISE + .4, .6)) * .9 } : undefined };
      const g = up * .8; lamps.push(spotOn(merlin, 1.2, 2.1, g, [2.2, 1.5, .9]));
      return { shot: breathe(mixShot(hail, hail2, ease(span(s, RISE, 1.8))), s), k: 1 - back, dim: .9 * (1 - ease(span(s, RISE, .16))), knights, lamps, sparks, away: back < .35 ? at3 : undefined, hideSwords: back < .35, mood: { ...DAWN, moon: mixV(mixV(DARK.moon, BLOOD.moon, .5), DAWN.moon, light), fog: mixV(BLOOD.fog, DAWN.fog, light), blood: 1 - light, dawn: light }, flame: (i) => (i < c.onTable ? .4 + .6 * light : 1) };
    },
  };
}

/** The clock ran out: the assassin raises the sword, and lets it sink. */
function mercy(c: Stand, q: StrikeFacts): Film {
  const own = c.seat(q.striker), len = 6.8, SINK = 3.0;
  const a = from(own, [-.70, 1.30, 2.75], [.10, 1.80, 0], .86, .32, .02), b = from(own, [-.30, 1.50, 3.1], [0, 1.62, 0], .88, .40), away = between(c, [a, b]);
  return {
    kind: 'strike', len, turn: 3.2,
    cues: [[0, 'gust'], [.15, 'draw'], [1.3, 'heart'], [2.0, 'heart'], [2.6, 'heart'], [SINK + .9, 'dawn']],
    lines: [{ at: SINK + .3, key: 'film.mercy' }, { at: SINK + 1.7, key: 'film.merlin', vars: { name: q.names[q.merlin]! } }],
    frame(s) {
      const draw = ease(span(s, .1, .9)), sink = ease(span(s, SINK, 1.1)), light = ease(span(s, SINK + .6, 1.8)), back = ease(span(s, len - 1, 1)), arm = mixN(mixN(.55, .86, draw), -.30, sink), knights: Record<number, Pose> = {};
      for (let i = 0; i < c.n; i++) { const e = q.evil.includes(i); knights[i] = { hp: e ? .4 : mixN(.45, -.03, light), hy: 0, eyes: e ? .1 : mixN(.2, 1, light), evil: 0, rate: 8 }; }
      knights[q.striker] = { at: back > .9 ? undefined : chain(own, T(0, .18 * draw * (1 - back), .06)), evil: 1 - light, eyes: 1.2 - light, hp: mixN(.08, .42, sink), hy: -.08, ar: arm, ary: .16, al: -.12, aly: 0, hold: back > .6 ? undefined : { part: 'sword', tilt: mixN(arm + 2.99, 2.2, sink), glow: .12 * (1 - sink) } };
      const g = 2.4 * draw * (1 - light); return {
        shot: breathe(mixShot(a, b, ease(span(s, 1.2, 4))), s), k: ease(s / .35) * (1 - back), knights, away: back < .35 ? away : undefined, hideSwords: back < .35, lamps: [[[own[12]! * .62, 1.2, own[14]! * .62], .9, [g, .10 * g, .06 * g]]],
        mood: { moon: mixV(DARK.moon, DAWN.moon, light), fog: mixV(DARK.fog, DAWN.fog, light), warm: mixN(.04, DAWN.warm, light), blood: 1 - light, dawn: light }, flame: (i) => (i < c.onTable ? light : 1),
      };
    },
  };
}
