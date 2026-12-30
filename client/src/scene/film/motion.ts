/** Timing and camera tools shared by the cutscenes. Every film is a function of its own clock only, so any second of it can be drawn again. */
import { at, chain, clamp, mixN, RX, RY, S, T, turn, type Mat, type V3 } from '../gl';
import type { Shot, Stand } from './types';

/** Slow start, slow end. */
export const ease = (x: number) => { const t = clamp(x); return t * t * t * (t * (t * 6 - 15) + 10); };
/** Fast start, long settling. */
export const glide = (x: number) => 1 - (1 - clamp(x)) ** 3;
/** Gathers speed: things that fall. */
export const fall = (x: number) => clamp(x) ** 2.4;
/** How far second s is into a movement that starts at a and takes d seconds, 0 to 1. */
export const span = (s: number, a: number, d: number) => clamp((s - a) / d);
/** 0, up from a in `up` seconds, 1, down from b in `down` seconds, 0. */
export const swell = (s: number, a: number, up: number, b: number, down: number) => ease(span(s, a, up)) * (1 - ease(span(s, b, down)));
/** A blow at second a that dies away. */
export const jolt = (s: number, a: number, k = 6) => (s < a ? 0 : Math.exp(-(s - a) * k));

const EASES = { io: ease, out: glide, in: fall, line: (x: number) => clamp(x) };
/** [second, value, how it gets there] */
export type Key = readonly [number, number, (keyof typeof EASES)?];
/** The value at second s of a list of keys. */
export function track(s: number, keys: readonly Key[]): number {
  if (s <= keys[0]![0]) return keys[0]![1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1, how] = keys[i]!, [t0, v0] = keys[i - 1]!;
    if (s < t1) return mixN(v0, v1, EASES[how ?? 'io']((s - t0) / (t1 - t0)));
  }
  return keys[keys.length - 1]![1];
}

export const mixV = (a: V3, b: V3, t: number): V3 => [mixN(a[0], b[0], t), mixN(a[1], b[1], t), mixN(a[2], b[2], t)];
export const mixShot = (a: Shot, b: Shot, t: number): Shot => ({ eye: mixV(a.eye, b.eye, t), to: mixV(a.to, b.to, t), fov: mixN(a.fov, b.fov, t), w: mixN(a.w ?? 0, b.w ?? 0, t), roll: mixN(a.roll ?? 0, b.roll ?? 0, t) });
/** A hand-held breath, and a jolt of the ground when something lands. */
export function breathe(shot: Shot, s: number, shake = 0): Shot {
  const x = Math.sin(s * 1.1) * .012 + Math.sin(s * 47) * .05 * shake, y = Math.sin(s * .8 + 1) * .010 + Math.sin(s * 61 + 2) * .06 * shake;
  return { ...shot, eye: [shot.eye[0] + x, shot.eye[1] + y, shot.eye[2]], to: [shot.to[0] + x * .4, shot.to[1] + y * .4, shot.to[2]] };
}

/** A shot told from a chair: x to that knight's left, y up, z towards the table. */
export const from = (seat: Mat, eye: V3, to: V3, fov: number, w = .45, roll = 0): Shot => ({ eye: at(seat, eye), to: at(seat, to), fov, w, roll });
/** Candles of the table that stand between a lens and what it looks at: closer to that line than `room`. */
export function between(c: Stand, shots: readonly Shot[], room = .30): number[] {
  return Array.from({ length: c.onTable }, (_, i) => i).filter((i) => shots.some(({ eye, to }) => {
    const p = c.candle(i), dx = to[0] - eye[0], dz = to[2] - eye[2], l = dx * dx + dz * dz || 1, u = clamp(((p[0] - eye[0]) * dx + (p[2] - eye[2]) * dz) / l);
    return Math.hypot(eye[0] + dx * u - p[0], eye[2] + dz * u - p[2]) < room + .12 * u;
  }));
}
/** Somebody standing in the space of a chair. */
export const beside = (seat: Mat, p: V3, heading: number): Mat => chain(seat, T(...p), RY(heading));
/** How far a seated knight turns the head to look at a point, within what a neck allows. */
export function toward(c: Stand, seat: number, p: V3): number {
  const m = c.seat(seat), a = Math.atan2(m[8]!, m[10]!);
  return clamp(turn(a, Math.atan2(p[0] - m[12]!, p[2] - m[14]!)), -1.2, 1.2) * .85;
}
/** The same numbers every time, from a seed. */
export const rnd = (k: number) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
/** Where the right hand of a seated knight is when the arm is turned so: see bend() in shaders.ts. */
export const hand = (seat: Mat, ar: number, ary = 0): V3 => at(chain(seat, S(.94, 1, .97), T(.40, 1.14, 0), RY(ary), RX(-ar)), [-.09, -.08, .92]);
/** The eyes of a seated knight. */
export const eyesOf = (seat: Mat): V3 => at(seat, [0, 1.86, .34]);
