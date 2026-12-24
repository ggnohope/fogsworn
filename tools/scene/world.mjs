// Builds the ruins (everything that never moves), unwraps them into one texture and writes
// build/world.tri for bake.c plus build/world.json with the lights and candle flames.
import fs from 'node:fs';
import { M, hex, mix, add, sub, mulS, norm, cross, dot, rnd, reseed } from './geo.mjs';
const TAU = 6.28318530718, AW = 4096, AH = 2048;
const STONE = 8, GOLD = 2, CLOTH = 0, WAX = 10;
const stone = hex('#59626a'), dark = hex('#3a4148'), gold = hex('#c9953f');
const stack = [M.id()], charts = [];
let density = 70, group = 0; // 0 the ruins, 1 the table, 2 and up its candles
const at = (m, f) => { stack.push(M.mul(stack.at(-1), m)); f(); stack.pop(); };
const chart = (dens = density) => { const c = { dens, t: [], group }; charts.push(c); return c; };
/** Adds a triangle: local points, metres on the texture, colour, material, optional smooth normals. */
function tri(ch, p, uv, col, mat, nn) {
  const m = stack.at(-1), P = p.map((v) => M.p(m, v)), f = norm(cross(sub(P[1], P[0]), sub(P[2], P[0]))), o = M.p(m, [0, 0, 0]);
  if (!Number.isFinite(f[0]) || Math.hypot(...cross(sub(P[1], P[0]), sub(P[2], P[0]))) < 1e-9) return;
  ch.t.push({ P, N: nn ? nn.map((v) => norm(sub(M.p(m, v), o))) : [f, f, f], uv, col, mat });
}
const quad = (ch, p, uv, col, mat, nn) => { tri(ch, [p[0], p[1], p[2]], [uv[0], uv[1], uv[2]], col, mat, nn && [nn[0], nn[1], nn[2]]); tri(ch, [p[0], p[2], p[3]], [uv[0], uv[2], uv[3]], col, mat, nn && [nn[0], nn[2], nn[3]]); };
/** A stone block with worn edges; each of its six sides is one chart. */
function block(w, h, d, col, b = .05, mat = STONE) {
  const x = w / 2, z = d / 2, sides = {};
  const face = (pts) => {
    const n = norm(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]))), a = n.map(Math.abs), k = a[1] >= a[0] - 1e-6 && a[1] >= a[2] - 1e-6 ? 1 : a[0] >= a[2] ? 0 : 2, key = k + (n[k] > 0 ? '+' : '-');
    const ch = sides[key] ??= chart(), uv = pts.map((p) => (k === 1 ? [p[0], p[2]] : k === 0 ? [p[2], p[1]] : [p[0], p[1]]));
    pts.length === 4 ? quad(ch, pts, uv, col, mat) : tri(ch, pts, uv, col, mat);
  };
  face([[-x + b, 0, z], [x - b, 0, z], [x - b, h - b, z], [-x + b, h - b, z]]); face([[x - b, 0, -z], [-x + b, 0, -z], [-x + b, h - b, -z], [x - b, h - b, -z]]);
  face([[x, 0, z - b], [x, 0, -z + b], [x, h - b, -z + b], [x, h - b, z - b]]); face([[-x, 0, -z + b], [-x, 0, z - b], [-x, h - b, z - b], [-x, h - b, -z + b]]);
  face([[-x + b, h, z - b], [x - b, h, z - b], [x - b, h, -z + b], [-x + b, h, -z + b]]);
  face([[-x + b, h - b, z], [x - b, h - b, z], [x - b, h, z - b], [-x + b, h, z - b]]); face([[x - b, h - b, -z], [-x + b, h - b, -z], [-x + b, h, -z + b], [x - b, h, -z + b]]);
  face([[x, h - b, z - b], [x, h - b, -z + b], [x - b, h, -z + b], [x - b, h, z - b]]); face([[-x, h - b, -z + b], [-x, h - b, z - b], [-x + b, h, z - b], [-x + b, h, -z + b]]);
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) {
    const a = [sx * (x - b), 0, sz * z], q = [sx * x, 0, sz * (z - b)], r = [sx * x, h - b, sz * (z - b)], s = [sx * (x - b), h - b, sz * z], t = [sx * (x - b), h, sz * (z - b)];
    if (sx * sz > 0) { face([a, q, r, s]); face([s, r, t]); } else { face([q, a, s, r]); face([r, s, t]); }
  }
}
function lathe(pr, seg, col, mat = STONE, smooth = true, dens = density) {
  const ch = chart(dens), R = Math.max(...pr.map((p) => p[0])); let len = 0;
  for (let i = 0; i < pr.length - 1; i++) {
    const [r0, y0] = pr[i], [r1, y1] = pr[i + 1], l = Math.hypot(r1 - r0, y1 - y0);
    const nr = (j) => { const p = pr[Math.max(0, j - 1)], q = pr[Math.min(pr.length - 1, j + 1)]; return norm([q[1] - p[1], -(q[0] - p[0]), 0]); }, n0 = nr(i), n1 = nr(i + 1);
    for (let s = 0; s < seg; s++) {
      const a = s / seg * TAU, b = (s + 1) / seg * TAU, P = (r, y, t) => [r * Math.sin(t), y, r * Math.cos(t)], N = (n, t) => [n[0] * Math.sin(t), n[1], n[0] * Math.cos(t)];
      const nn = smooth && [N(n0, a), N(n0, b), N(n1, b), N(n1, a)], U = (t) => t * R;
      quad(ch, [P(r0, y0, a), P(r0, y0, b), P(r1, y1, b), P(r1, y1, a)], [[U(a), len], [U(b), len], [U(b), len + l], [U(a), len + l]], col, mat, nn);
    }
    len += l;
  }
}
/** Seen only from above: one flat chart, cut from the lathe profile. */
function plate(ch, pr, seg, col, mat) {
  for (let i = 0; i < pr.length - 1; i++) for (let s = 0; s < seg; s++) {
    const [r0, y0] = pr[i], [r1, y1] = pr[i + 1], a = s / seg * TAU, b = (s + 1) / seg * TAU, P = (r, y, t) => [r * Math.sin(t), y, r * Math.cos(t)];
    const p = [P(r0, y0, a), P(r0, y0, b), P(r1, y1, b), P(r1, y1, a)]; quad(ch, p, p.map((v) => [v[0], v[2]]), col, mat);
  }
}
function tube(pts, r0, r1, seg, col, mat = STONE) {
  const ch = chart(); let len = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], d = norm(sub(b, a)), u = norm(cross(d, Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), v = cross(d, u), n = pts.length - 1, ra = r0 + (r1 - r0) * i / n, rb = r0 + (r1 - r0) * (i + 1) / n, l = Math.hypot(...sub(b, a));
    for (let s = 0; s < seg; s++) {
      const q = (t) => add(mulS(u, Math.cos(t)), mulS(v, Math.sin(t))), t0 = s / seg * TAU, t1 = (s + 1) / seg * TAU, s0 = q(t0), s1 = q(t1);
      quad(ch, [add(a, mulS(s0, ra)), add(a, mulS(s1, ra)), add(b, mulS(s1, rb)), add(b, mulS(s0, rb))], [[t0 * r0, len], [t1 * r0, len], [t1 * r0, len + l], [t0 * r0, len + l]], col, mat, [s0, s1, s1, s0]);
    }
    len += l;
  }
}
// ---------------------------------------------------------------- the place
reseed(23);
const floor = chart(108); group = 1; const top = chart(205); group = 0;
plate(floor, [[8.95, -.09], [0, -.09]], 64, hex('#15191c'), STONE);
for (let r = 0; r < 9; r++) for (let a = 0, n = 6 + r * 6; a < n; a++) {
  const g = .02 / (r * .95 + .6), a0 = a / n * TAU + g, a1 = (a + 1) / n * TAU - g, r0 = r * .98 + .03, r1 = (r + 1) * .98, y = (rnd() - .5) * .05 - (r > 6 ? rnd() * .22 : 0);
  const mid = (a0 + a1) / 2, gate = Math.cos(mid) < -.93; if (r > 7 && rnd() < .4 && !gate) continue;
  const k = mix(stone, dark, rnd() * .8), Y = gate && r > 6 ? -.01 : y, P = (q, t, yy) => [Math.sin(t) * q, yy, Math.cos(t) * q], b = .035, S = r < 2 ? 4 : 2;
  const F = (p) => quad(floor, p, p.map((v) => [v[0], v[2]]), k, STONE);
  for (let s = 0; s < S; s++) {
    const u0 = a0 + (a1 - a0) * s / S, u1 = a0 + (a1 - a0) * (s + 1) / S;
    F([P(r0 + b, u0, Y), P(r1 - b, u0, Y), P(r1 - b, u1, Y), P(r0 + b, u1, Y)]); F([P(r1 - b, u0, Y), P(r1, u0, Y - b * 2), P(r1, u1, Y - b * 2), P(r1 - b, u1, Y)]); F([P(r0, u0, Y - b * 2), P(r0 + b, u0, Y), P(r0 + b, u1, Y), P(r0, u1, Y - b * 2)]);
  }
}
{ density = 26; lathe([[8.6, -3], [8.95, -.4], [8.9, -.09]], 40, dark); density = 70; }
group = 1; lathe([[.95, 0], [1.02, .06], [.92, .14], [.72, .24], [.6, .45], [.66, .62], [.95, .74], [1.5, .8]], 40, stone);
lathe([[1.5, .8], [2.26, .8], [2.36, .83], [2.4, .88], [2.4, .93]], 72, mix(stone, hex('#8a8f90'), .35));
const tc = mix(stone, hex('#8a8f90'), .35), ring = (r0, r1, y, n = 72, c = gold) => plate(top, [[r1, y], [r0, y]], n, c, GOLD);
plate(top, [[2.4, .93], [2.395, .96], [2.36, .995], [2.3, 1.01], [2.13, 1.01], [2.1, .99], [2.02, .99], [1.99, 1.005], [0, 1.005]], 96, tc, STONE);
ring(2.035, 2.095, .9935); ring(.62, .68, 1.008); ring(1.5, 1.53, 1.008);
for (let i = 0; i < 10; i++) at(M.mul(M.ry(i / 10 * TAU), M.t(0, 1.009, 1.78)), () => {
  const bar = (w, d, m = M.id()) => at(m, () => { const p = [[-w / 2, 0, d / 2], [w / 2, 0, d / 2], [w / 2, 0, -d / 2], [-w / 2, 0, -d / 2]], W = p.map((v) => M.p(stack.at(-1), v)); quad(top, p, W.map((v) => [v[0], v[2]]), gold, GOLD); });
  bar(.022, .3); bar(.02, .14, M.mul(M.t(.05, 0, .05), M.ry((i % 3 - 1) * .8 + .6))); if (i % 2) bar(.02, .12, M.mul(M.t(-.05, 0, -.06), M.ry(-.7)));
});
group = 0;
const pale = mix(stone, hex('#7a8288'), .4), worn = () => mix(stone, dark, rnd() * .5);
const column = (x, z, h, broken) => at(M.t(x, 0, z), () => {
  at(M.t(0, -1.6, 0), () => block(1.7, 1.58, 1.7, dark, .08)); block(1.35, .28, 1.35, stone); at(M.t(0, .28, 0), () => block(1.15, .16, 1.15, stone));
  // fluting is part of the profile, so the shaft is one chart
  lathe([[.5, .44], [.54, .5], [.5, .57], [.42, .64], [.41, .7]], 28, stone);
  { const ch = chart(), n = 56, hs = [.7, h * .5, h], R = [.43, .405, .4]; for (let i = 0; i < 2; i++) for (let s = 0; s < n; s++) {
      const Rr = (k, t) => R[k] - .028 * (.5 + .5 * Math.cos(t * 14)), P = (k, t) => [Math.sin(t) * Rr(k, t), hs[k], Math.cos(t) * Rr(k, t)], a = s / n * TAU, b = (s + 1) / n * TAU;
      const N = (t) => { const e = .02, p = P(0, t - e), q = P(0, t + e), v = norm([-(p[2] - q[2]), 0, p[0] - q[0]]); return dot(v, [Math.sin(t), 0, Math.cos(t)]) < 0 ? mulS(v, -1) : v; };
      quad(ch, [P(i, a), P(i, b), P(i + 1, b), P(i + 1, a)], [[a * .42, hs[i]], [b * .42, hs[i]], [b * .42, hs[i + 1]], [a * .42, hs[i + 1]]], pale, STONE, [N(a), N(b), N(b), N(a)]); } }
  if (broken) for (let i = 0; i < 8; i++) at(M.mul(M.t((rnd() - .5) * .5, h - .12, (rnd() - .5) * .5), M.mul(M.ry(rnd() * 3), M.rz((rnd() - .5) * .4))), () => block(.3, .15 + rnd() * .5, .28, stone, .04));
  else at(M.t(0, h, 0), () => { lathe([[.38, 0], [.45, .06], [.4, .12], [.52, .3], [.6, .36]], 28, stone); at(M.t(0, .36, 0), () => block(1.25, .2, 1.25, stone, .04)); at(M.t(0, .56, 0), () => block(1.05, 1.6, 1.05, dark)); });
});
const arch = (a, rad, w, h) => at(M.mul(M.ry(a), M.t(0, 0, -rad)), () => {
  for (const e of [-1, 1]) {
    at(M.t(e * w, -1.6, .1), () => block(1.5, 1.61, 1.9, dark, .08));
    for (let i = 0; i < 6; i++) at(M.t(e * w, i * h / 6, 0), () => block(.8 + .1 * (i % 2), h / 6 - .012, 1.05, worn()));
    at(M.t(e * (w - .02), h, 0), () => block(1.05, .16, 1.2, stone, .04)); tube([[e * (w - .5), 0, .45], [e * (w - .5), h, .45]], .1, .1, 10, stone);
  }
  for (let i = 0; i < 15; i++) { // a dark core, so no light shows through the joints
    const P = (i0, off, z) => { const t = Math.PI * i0 / 15, n = norm([Math.cos(t) * 1.32, Math.sin(t), 0]); return [Math.cos(t) * w + n[0] * off, h + .14 + Math.sin(t) * w * 1.32 + n[1] * off, z]; }, F = (...p) => quad(chart(20), p, [[0, 0], [.5, 0], [.5, .8], [0, .8]], dark, STONE), Z = .49;
    F(P(i + 1, -.36, Z), P(i, -.36, Z), P(i, .38, Z), P(i + 1, .38, Z)); F(P(i + 1, -.36, -Z), P(i, -.36, -Z), P(i, -.36, Z), P(i + 1, -.36, Z)); F(P(i, -.36, -Z), P(i + 1, -.36, -Z), P(i + 1, .38, -Z), P(i, .38, -Z)); F(P(i + 1, .38, Z), P(i, .38, Z), P(i, .38, -Z), P(i + 1, .38, -Z));
  }
  // the ring stones are true wedges, so the inside of the arch is one clean curve
  for (let i = 0; i < 15; i++) {
    const g = .006, t0 = Math.PI * i / 15 + g, t1 = Math.PI * (i + 1) / 15 - g, col = worn(), D = i % 2 ? .53 : .56, E = i % 2 ? .40 : .46;
    const P = (t, off, z) => { const n = norm([Math.cos(t) * 1.32, Math.sin(t), 0]); return [Math.cos(t) * w + n[0] * off, h + .16 + Math.sin(t) * w * 1.32 + n[1] * off, z]; };
    const F = (...p) => { const e = sub(p[1], p[0]), l = Math.hypot(...e), H = Math.hypot(...sub(p[3], p[0])); quad(chart(), p, [[0, 0], [l, 0], [l, H], [0, H]], col, STONE); };
    const b = .035, f = (o, z) => [P(t1, o, z), P(t0, o, z)], [a1, a0] = f(-.4 + b, D), [c1, c0] = f(E - b, D), [i1, i0] = f(-.4, D - b), [o1, o0] = f(E, D - b);
    F(a1, a0, c0, c1); F(i1, i0, a0, a1); F(c1, c0, o0, o1); F(P(t1, -.4, -D), P(t0, -.4, -D), i0, i1); F(o1, o0, P(t0, E, -D), P(t1, E, -D)); F(P(t0, -.4, -D), P(t1, -.4, -D), P(t1, E, -D), P(t0, E, -D));
    F(P(t0, -.4, -D), P(t0, E, -D), P(t0, E, D), P(t0, -.4, D)); F(P(t1, -.4, D), P(t1, E, D), P(t1, E, -D), P(t1, -.4, -D));
  }
  // three loose stones left on the crown of the arch
  for (const i of [-1, 0, 1]) at(M.mul(M.t(i * .72, h + w * 1.32 + .60 - Math.abs(i) * .17, 0), M.rz(-i * .2)), () => block(.68, .42 + .1 * (i === 0), .92, mix(stone, dark, .15 + .2 * (i + 1))));
});
arch(0, 8.1, 2.05, 3.2); arch(1.02, 8.3, 1.7, 2.6); arch(-1.02, 8.3, 1.7, 2.6);
[[.53, 6.4, 0], [-.53, 4.6, 1], [1.5, 3.4, 1], [-1.5, 5.6, 0], [2.1, 1.7, 1], [-2.15, 2.6, 1]].forEach(([a, h, b]) => column(-Math.sin(a) * 8, -Math.cos(a) * 8, h, b));
// a causeway from the middle arch into the lake: this is where a chosen team walks off
for (let i = 0; i < 9; i++) for (const e of [-1, 0, 1]) at(M.mul(M.t(e * .92 + (rnd() - .5) * .06, -.42 - (i > 5 ? rnd() * .1 : 0), -9.45 - i * 1.02), M.ry((rnd() - .5) * .05)), () => (i < 7 || rnd() < .7) && block(.9, .4, 1, worn(), .04));
for (let i = 0; i < 5; i++) for (const e of [-1, 1]) at(M.t(e * 1.55, -.6, -10 - i * 2), () => block(.34, .95 + rnd() * .25, .34, dark, .04));
for (let i = 0; i < 44; i++) { const a = rnd() * TAU, r = 5.75 + rnd() * 2.65, s = [rnd(), rnd(), rnd(), rnd(), rnd(), rnd()]; if (Math.cos(a) > .72 && r < 6.5) continue; if (Math.cos(a) < -.9) continue; density = 84; at(M.mul(M.t(Math.sin(a) * r, -.06, Math.cos(a) * r), M.mul(M.ry(s[0] * 3), M.rz((s[1] - .5) * .8))), () => block(.15 + s[2] * .5, .12 + s[3] * .35, .15 + s[4] * .4, mix(stone, dark, s[5]), .04)); }
density = 9;
for (const [x, z, w, h] of [[-17, -33, 3.2, 13], [-12.6, -35, 2.2, 8.5], [15, -37, 3.6, 17], [20, -34, 2.4, 9.5], [10, -40, 2.4, 7]]) at(M.t(x, -1, z), () => { lathe([[w * .55, 0], [w * .48, h], [w * .62, h + .3], [w * .62, h + 1]], 14, dark); at(M.t(0, h + 1, 0), () => lathe([[w * .66, 0], [0, h * .42]], 14, hex('#20262c'))); });
density = 90;
for (const [a, c] of [[.53, '#3b1420'], [-1.5, '#1b2b3f']]) at(M.mul(M.t(-Math.sin(a) * 7.35, 0, -Math.cos(a) * 7.35), M.ry(a)), () => {
  const n = 12, ch = chart(); for (let i = 0; i < n; i++) for (let j = 0; j < 8; j++) { const f = (u, v) => [(u / 8 - .5) * 1.0, 5 - v * .233 - (v === n ? .25 * Math.abs(Math.sin(u * 1.9)) : 0), .06 * Math.sin(u * 1.3 + v * .35) * (.3 + v * .07)], p = [f(j, i + 1), f(j + 1, i + 1), f(j + 1, i), f(j, i)]; quad(ch, p, p.map((v) => [v[0], v[1]]), hex(c), CLOTH); } });
// ---------------------------------------------------------------- candles
density = 130; const flames = [], wax = hex('#d8c39a');
const candle = (x, y, z, h, r) => { at(M.t(x, y, z), () => lathe([[r * 1.5, 0], [r * 1.25, .02], [r, .05], [r, h - .02], [r * .9, h], [r * .5, h - .015], [0, h - .02]], 10, wax, WAX)); flames.push([x, y + h, z, r]); };
[[0, .12, .32], [.17, -.02, .2], [-.16, .02, .25], [.02, -.13, .15], [-1.42, .72, .2], [-1.3, .6, .12], [1.36, .86, .24], [.62, 1.5, .16], [-.74, 1.42, .22], [-.62, 1.52, .13], [1.5, -.35, .17], [-1.52, -.5, .2]].forEach(([x, z, h], i) => { group = 2 + i; candle(x, 1.0, z, h, .055); }); group = 0;
const pools = [[-5.3, -4.0], [5.4, -3.7], [-6.1, 1.5], [6.1, 2.0]];
for (const [x, z] of pools) for (let k = 0; k < 6; k++) candle(x + Math.sin(k * 2.4) * .32, -.03, z + Math.cos(k * 2.4) * .32, .14 + ((k * 37) % 5) * .09, .07);
// ---------------------------------------------------------------- lights: position, strength, falloff, radius
const lights = [[0, 1.55, .02, 5.2, .42, .16], [-1.38, 1.4, .68, 1.5, 1.3, .08], [1.36, 1.42, .86, 1.5, 1.3, .08], [-.7, 1.4, 1.46, 1.3, 1.4, .08], [.62, 1.36, 1.5, 1.0, 1.5, .08], ...pools.map(([x, z]) => [x, .62, z, 3.6, .6, .22])];
// ---------------------------------------------------------------- what the camera can never see still casts shadows, but gets no texture
const eyes = []; for (const x of [-5, 0, 5]) for (const y of [1.3, 3, 8]) for (const z of [-2, 3, 8, 15]) eyes.push([x, y, z]);
let kept = 0, hidden = 0;
for (const c of charts) for (const t of c.t) { const f = norm(cross(sub(t.P[1], t.P[0]), sub(t.P[2], t.P[0]))); const mid = mulS(add(add(t.P[0], t.P[1]), t.P[2]), 1 / 3); t.see = eyes.some((e) => dot(f, sub(e, mid)) > 0) && Math.max(...t.P.map((p) => p[1])) > -1.3;  t.see ? kept++ : hidden++; }
function pack(scale) {
  const list = charts.filter((c) => c.t.some((t) => t.see)).map((c) => { const uv = c.t.filter((t) => t.see).flatMap((t) => t.uv), a = [0, 1].map((k) => Math.min(...uv.map((v) => v[k]))), b = [0, 1].map((k) => Math.max(...uv.map((v) => v[k]))), s = c.dens * scale; return { c, a, s, w: Math.ceil((b[0] - a[0]) * s) + 6, h: Math.ceil((b[1] - a[1]) * s) + 6 }; });
  for (const r of list) if (r.h > r.w * 1.01 && r.c !== floor && r.c !== top) { [r.w, r.h] = [r.h, r.w]; r.turn = true; }
  list.sort((p, q) => q.h - p.h || q.w - p.w); if (list.some((r) => r.w > AW)) return null;
  // skyline packing
  let sky = [[0, 0, AW]];
  for (const r of list) {
    let best = null;
    for (let i = 0; i < sky.length; i++) { const x = sky[i][0]; if (x + r.w > AW) break; let y = 0; for (let j = i; j < sky.length && sky[j][0] < x + r.w; j++) y = Math.max(y, sky[j][1]); if (y + r.h <= AH && (!best || y + r.h < best.y + r.h || (y === best.y && x < best.x))) best = { x, y }; }
    if (!best) return null; r.x = best.x; r.y = best.y; const e = r.x + r.w, next = [];
    for (const [x, y, w] of sky) { if (x < r.x) next.push([x, y, Math.min(w, r.x - x)]); if (x + w > e) next.push([Math.max(x, e), y, x + w - Math.max(x, e)]); }
    next.push([r.x, r.y + r.h, r.w]); next.sort((p, q) => p[0] - q[0]); sky = []; for (const s of next) { const l = sky.at(-1); l && l[1] === s[1] && l[0] + l[2] === s[0] ? (l[2] += s[2]) : sky.push(s); }
  }
  return list;
}
let lo = .3, hi = 2, best = null; for (let i = 0; i < 9; i++) { const s = (lo + hi) / 2, r = pack(s); r ? ((best = r), (lo = s)) : (hi = s); }
const place = new Map(best.map((r) => [r.c, r])), out = [];
for (const c of charts) { const r = place.get(c); for (const t of c.t) for (let k = 0; k < 3; k++) { let u = -1, v = -1; if (r && t.see) { u = (t.uv[k][0] - r.a[0]) * r.s + 3; v = (t.uv[k][1] - r.a[1]) * r.s + 3; if (r.turn) [u, v] = [v, u]; u += r.x; v += r.y; } out.push(...t.P[k], ...t.N[k], ...t.col, t.mat + 100 * c.group, u, v); } }
fs.writeFileSync('build/world.tri', Buffer.from(new Float32Array(out).buffer));
fs.writeFileSync('build/lights.txt', `${lights.length}\n` + lights.map((l) => l.join(' ')).join('\n') + '\n');
fs.writeFileSync('build/world.json', JSON.stringify({ flames, pools, onTable: 12 }));
const f = place.get(floor); console.log({ charts: charts.length, tris: kept, hidden, scale: lo.toFixed(2), floorPxPerM: f.s.toFixed(0), floorAt: [f.x, f.y, f.a] });
fs.writeFileSync('build/floor.json', JSON.stringify({ x: f.x, y: f.y, a: f.a, s: f.s }));
