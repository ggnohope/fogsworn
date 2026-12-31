/**
 * The quest is over: its cards rise from the table and turn over one by one, Success first and Fail last, never in the
 * order they were played. Every Fail makes the sword shudder; then it blazes up or snaps in two.
 */
import { chain, mixN, RX, RY, RZ, S, T, TAU, type V3 } from '../gl';
import type { SwordLook } from '../scene';
import type { Cue } from '../../shared/sound';
import { between, breathe, ease, glide, jolt, mixShot, rnd, span, swell, toward, track } from './motion';
import type { Film, Lamp, Line, Pose, Shot, Spark, Stand, Thing } from './types';

export interface QuestFacts { quest: number; team: number[]; fails: number; needs: number; success: boolean; /** The five swords before this quest was decided. */ before: SwordLook[] }

const GAP = .42;
export function quest(c: Stand, q: QuestFacts): Film {
  // seen from the near side of the table, a little from where the sword faces: so no other sword stands in the way
  const n = q.team.length, [x, , z] = c.sword(q.quest), a = Math.PI - (q.quest - 2) * .35, d: V3 = [Math.sin(a), 0, Math.cos(a)], right: V3 = [-d[2], 0, d[0]], turnTo = Math.atan2(-d[0], -d[2]);
  /** A point counted from the sword: to the right, up, and back towards the camera. */
  const by = (side: number, y: number, back: number): V3 => [x + right[0] * side - d[0] * back, y, z + right[2] * side - d[2] * back];
  const GAPS = Math.min(.72, 3.1 / n), flipAt = (i: number) => 1.25 + i * GAPS + (i === n - 1 ? .22 : 0), last = flipAt(n - 1), tell = last + .75, len = tell + 2.7;
  const bad = (i: number) => i >= n - q.fails, hurt = Array.from({ length: n }, (_, i) => i).filter(bad).map(flipAt);
  const wide: Shot = { eye: by(.34, 1.80, 2.62), to: by(0, 1.60, .2), fov: .86, w: Math.max(.36, (n * GAP * .5 + .12) / 2) };
  const near: Shot = q.success ? { eye: by(-.34, 1.62, 1.86), to: by(0, 1.80, 0), fov: .84, w: .30 } : { eye: by(-.40, 1.70, 1.56), to: by(.06, 1.36, 0), fov: .84, w: .32 };
  const away = between(c, [near], .26), clear = between(c, [wide], .16).filter((i) => away.includes(i));
  const swords = (s: number): SwordLook[] => q.before.map((b, i) => (i !== q.quest ? b : s < tell ? 'now' : q.success ? 'won' : 'lost'));

  const cues: [number, Cue][] = [[.3, 'card'], [last - .30, 'heart']];
  for (let i = 0; i < n; i++) cues.push([flipAt(i), 'card'], [flipAt(i) + .2, bad(i) ? 'crack' : 'good']);
  cues.push([tell, q.success ? 'blaze' : 'break']);
  const lines: Line[] = [{ at: tell + .25, key: q.success ? 'result.ok' : 'result.bad' }];
  if (q.success && q.fails) lines.push({ at: tell + 1.1, key: 'film.held' });
  else lines.push({ at: tell + 1.1, key: q.fails ? 'result.fails' : 'result.none', vars: { n: q.fails } });

  return {
    kind: 'quest', len, turn: 0, cues, lines,
    frame(s) {
      const rise = ease(s / .9), k = rise * (1 - ease(span(s, len - .9, .9))), closer = ease(span(s, tell - .30, .8));
      const shaken = hurt.reduce((a, t) => a + jolt(s, t + .2, 5), 0), blow = jolt(s, tell, q.success ? 3 : 5);
      const things: Thing[] = [], lamps: Lamp[] = [], sparks: Spark[] = [];
      const gone = ease(span(s, tell - .32, .34));
      if (gone < 1) for (let i = 0; i < n; i++) {
        const up = glide(span(s, .30 + i * .09, .75)), u = ease(span(s, flipAt(i), .40)), hop = Math.sin(u * Math.PI) * .09, side = (i - (n - 1) / 2) * GAP;
        const y = mixN(1.02, 1.565 + Math.sin(s * 1.7 + i * 1.3) * .008 + hop, up) - gone * .25, back = mixN(.30, .66 - Math.abs(side) * .10, up) + hop * .6;
        // face down on the table, and with its back to everybody until it is turned over
        const m = chain(T(...by(side * mixN(.3, 1, up), y, back)), RY(turnTo - side * .10 + Math.PI * (1 - u)), RX(mixN(1.5, .04, up)), S(mixN(.6, 1, up)));
        things.push({ part: bad(i) ? 'fail' : 'success', m, fade: 1 - gone });
        if (u > .45) {
          if (bad(i)) things.push({ part: 'stump', m: chain(m, T(-.02, -.19, .022), RZ(.10), S(.42, .42, .16)), fade: 1 - gone }, { part: 'half', m: chain(m, T(.035, .03, .024), RZ(-.42), S(.30, .30, .12)), fade: 1 - gone });
          else things.push({ part: 'sword', m: chain(m, T(0, -.205, .022), S(.33, .33, .13)), glow: .55 + jolt(s, flipAt(i) + .2, 2.5) * .7, fade: 1 - gone });
        }
        const lit = jolt(s, flipAt(i) + .15, 4.5), at: V3 = by(side, 1.6, 1.0);
        if (lit > .03) { lamps.push([at, 1.6, bad(i) ? [4.2 * lit, .18 * lit, .11 * lit] : [1.2 * lit, .66 * lit, .21 * lit]]); sparks.push([by(side, 1.56, .55), .5, .55, 2, 0, bad(i) ? [.85 * lit, .05 * lit, .03 * lit] : [.42 * lit, .26 * lit, .08 * lit], 0]); }
      }
      // the sword gives its answer
      if (q.success) {
        const g = ease(span(s, tell, .5)) * (1 - .35 * ease(span(s, tell + 1.2, 1)));
        if (g > .01) {
          const f = g * (q.fails ? .75 : 1);
          lamps.unshift([[x, 2.0, z], .8, [3.4 * f, 1.75 * f, .5 * f]]);
          sparks.push([[x, 1.62, z], .75 + blow * .7, 1.2 + blow * .6, 2, 0, [.62 * f, .36 * f, .12 * f], 0]);
          for (let i = 0; i < 16; i++) { const age = s - tell - .08 - rnd(i) * .9, life = .8 + rnd(i + 40) * .7; if (age > 0 && age < life) { const o = 1 - age / life; sparks.push([[x + (rnd(i + 9) - .5) * .5 * (1 + age), 1.1 + rnd(i + 20) * .9 + age * .75, z + (rnd(i + 30) - .5) * .5], .045 * o + .01, .045 * o + .01, 2, 0, [1.6 * o, .85 * o, .25 * o], 0]); } }
        }
      } else if (s > tell) {
        lamps.unshift([[x - d[0] * .5, 1.7, z - d[2] * .5], 1.0, [6.5 * blow, .5 * blow, .25 * blow]]);
        sparks.push([[x, 1.42, z], .9 * blow + .05, .9 * blow + .05, 2, 0, [1.3 * blow, .42 * blow, .16 * blow], 0]);
        for (let i = 0; i < 22; i++) { const age = s - tell, a = rnd(i) * TAU, v = .5 + rnd(i + 50) * 1.3, y = 1.42 + (.6 + rnd(i + 70)) * 1.6 * age - 3.4 * age * age; if (y > 1 && age < .9) { const o = 1 - age / .9; sparks.push([[x + Math.cos(a) * v * age, y, z + Math.sin(a) * v * age], .03, .03, 2, 0, [2.0 * o, .6 * o, .15 * o], 0]); } }
      }
      // heads: at the sword; after a Fail everybody else looks at those who went
      const knights: Record<number, Pose> = {}, doubt = !q.success && s > tell + .55;
      for (let i = 0; i < c.n; i++) {
        const there = q.team.filter((t) => t !== i), who = there[Math.floor(rnd(i + n) * there.length)]!, m = c.seat(who);
        knights[i] = { hy: doubt ? toward(c, i, [m[12]!, 1.7, m[14]!]) : toward(c, i, [x, 1.6, z]), hp: q.success && s > tell ? -.06 : .02, rate: 5 };
      }
      const dip = q.success ? 0 : swell(s, tell + .05, .3, len - 1.3, 1.1);
      return {
        shot: breathe(mixShot(wide, near, closer), s, shaken * .22 + (q.success ? blow * .10 : blow * .55)), k, knights, swords: swords(s), away: s > tell - .1 && s < len - .6 ? away : clear, things, lamps, sparks,
        glow: q.before.map((b, i) => (i !== q.quest ? (b === 'won' ? 1 : 0) : s < tell ? 0 : q.success ? ease(span(s, tell, .5)) * (q.fails ? .8 : 1) : 0)),
        sword: { i: q.quest, shake: shaken * .05 * Math.sin(s * 70) + (s > last + .1 && s < tell ? .010 * Math.sin(s * 58) : 0), drop: !q.success && s >= tell ? track(s, [[tell, 0], [tell + .42, 1, 'in']]) : undefined },
        // the candles come up again for the cards; only the answer makes the light brighter or lets it sink
        mood: { ...c.now, warm: mixN(mixN(c.now.warm, 1, rise), s < tell ? 1 : c.then.warm, ease(span(s, tell, .8))) },
        flame: (i) => (i < c.onTable ? mixN(c.lit(i), 1, rise) : 1) - dip * (i < c.onTable && i % 3 !== 0 ? 1 : .25) - shaken * .3 * rnd(i + Math.floor(s * 20)) + (q.success && s > tell ? .25 * ease(span(s, tell, .5)) : 0),
      };
    },
  };
}
