/**
 * The votes are turned over. Until the hands go up every version is the same; they go up together, so nobody is seen to
 * follow anybody. Then the lanterns of the team flare up, or go out together with a candle of the table.
 */
import { at, mixN, type V3 } from '../gl';
import type { Cue } from '../../shared/sound';
import { between, breathe, ease, glide, hand, jolt, mixShot, span, swell } from './motion';
import type { Film, Lamp, Line, Pose, Shot, Spark, Stand } from './types';

export interface VoteFacts { votes: boolean[]; team: number[]; approved: boolean; /** Teams turned down in a row, this one included. */ rejects: number; /** The candle that goes out with it. */ candle: number; /** Not the first vote of the game. */ short: boolean }

export function vote(c: Stand, q: VoteFacts): Film {
  const UP = q.short ? .75 : 1.55, TELL = UP + (q.short ? .55 : .95), len = q.short ? 2.5 : 4, ring = Math.hypot(c.seat(0)[12]!, c.seat(0)[14]!);
  const low: Shot = { eye: [-1.55 * c.wide, 1.36, 1.85 * c.wide], to: [.5, 1.62, -2.6], fov: .92, w: .50 }, low2: Shot = { eye: [-.75 * c.wide, 1.42, 1.62 * c.wide], to: [.25, 1.72, -2.6], fov: .92, w: .50 };
  const high: Shot = { eye: [0, 3.85, ring + 2.7], to: [0, 1.02, .25], fov: .84, w: (ring + .7) / (ring + 2.9) }, away = between(c, [low, low2], .30);
  const cues: [number, Cue][] = [[0, 'gust'], [UP - .05, 'flip'], [TELL, q.approved ? 'lantern' : 'puff']];
  if (!q.short) cues.push([UP - 1.0, 'heart'], [UP - .45, 'heart']);
  if (!q.approved && q.rejects >= 4) cues.push([TELL + .25, 'low']);
  const lines: Line[] = [{ at: TELL + .05, key: q.approved ? 'vote.passed' : 'vote.failed' }], yes = q.votes.filter(Boolean).length;
  if (!q.short) lines.push({ at: TELL + .85, key: 'vote.tally', vars: { y: yes, n: c.n - yes } });
  return {
    kind: 'vote', len, turn: TELL, tail: q.short ? .7 : .9, cues: cues.sort((a, b) => a[0] - b[0]), lines,
    frame(s) {
      const lift = glide(span(s, UP, .30)), back = q.short ? .7 : .9, knights: Record<number, Pose> = {}, lamps: Lamp[] = [], sparks: Spark[] = [], told = ease(span(s, TELL, .3)), flare = swell(s, TELL, .18, TELL + .35, 1.1);
      for (let i = 0; i < c.n; i++) {
        const yes = s >= UP && q.votes[i]!, still = ease(s / .5), ar = yes ? 1.60 * lift : s >= UP ? -.05 * lift : 0;
        knights[i] = { ar, ary: yes ? .16 * lift : 0, al: s >= UP && !yes ? -.05 * lift : 0, aly: 0, hr: 0, hp: mixN(.06, .24, still) * (yes ? 1 - 1.1 * lift : 1), hy: s >= UP && !yes ? Math.sin((s - UP) * 8.5) * .20 * lift * Math.exp(-(s - UP) * 1.1) : 0, lantern: q.team.includes(i) ? (q.approved ? 1 : 1 - told) : undefined, rate: s < UP ? 7 : undefined };
        if (yes) { const g = .75 * lift + 1.1 * jolt(s, UP + .1, 4), p = hand(c.seat(i), ar, .16 * lift); sparks.push([[p[0], p[1] + .06, p[2]], .46, .46, 2, 0, [.95 * g, .55 * g, .17 * g], 0]); }
      }
      if (q.approved && flare > .02) for (const i of q.team) { const p = at(c.seat(i), [.74, 1.22, 1.06]); lamps.push([p, 1.0, [4.6 * flare, 1.7 * flare, .4 * flare]]); sparks.push([p, 1.0, 1.0, 2, 0, [.85 * flare, .46 * flare, .15 * flare], 0]); }
      if (!q.approved && s > TELL) { // smoke from the wick
        const p = c.candle(q.candle); for (let i = 0; i < 5; i++) { const u = span(s, TELL + i * .10, 1.1); if (u > 0 && u < 1) sparks.push([[p[0] + Math.sin(u * 5 + i) * .05 * u, p[1] + .05 + u * .55, p[2]], .07 + u * .12, .07 + u * .12, 2, 0, [.10 * (1 - u), .13 * (1 - u), .16 * (1 - u)] as V3, 0]); }
      }
      const shot = mixShot(mixShot(low, low2, ease(s / UP)), high, ease(span(s, UP - .12, q.short ? .7 : 1.0)));
      return {
        shot: breathe(shot, s, jolt(s, UP + .1, 7) * .25), k: ease(s / .6) * (1 - ease(span(s, len - back, back))), knights, lamps, sparks, away: s > .15 && s < UP + .2 ? away : undefined,
        mood: { ...c.now, warm: mixN(c.now.warm, c.then.warm, ease(span(s, UP, .6))) },
        flame: (i) => (i < c.onTable ? (mixN(c.lit(i), 1, ease(span(s, UP, .4))) + (q.approved ? .2 : -.25) * flare) * (i === q.candle && !q.approved ? 1 - span(s, TELL, .15) : 1) : 1),
      };
    },
  };
}
