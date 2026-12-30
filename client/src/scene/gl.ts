/** Small matrix and WebGL2 helpers. Matrices are column-major, 16 numbers. */
export type V3 = [number, number, number];
export type Mat = Float32Array;
export const TAU = Math.PI * 2;
export const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const mixN = (a: number, b: number, t: number) => a + (b - a) * t;
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** The shortest way round from one angle to another. */
export const turn = (from: number, to: number) => ((((to - from + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
/** Linear colour from #rrggbb. */
export const hex = (h: string): V3 => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map((c) => c ** 2.2) as V3; };

export const mul = (a: Mat, b: Mat): Mat => {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r]! * b[c * 4]! + a[4 + r]! * b[c * 4 + 1]! + a[8 + r]! * b[c * 4 + 2]! + a[12 + r]! * b[c * 4 + 3]!;
  return o;
};
export const T = (x: number, y: number, z: number): Mat => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
export const S = (x: number, y = x, z = x): Mat => new Float32Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]);
export const RX = (a: number): Mat => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); };
export const RY = (a: number): Mat => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); };
export const RZ = (a: number): Mat => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); };
export const chain = (...m: Mat[]) => m.reduce(mul);
export const at = (m: Mat, p: V3): V3 => [m[0]! * p[0] + m[4]! * p[1] + m[8]! * p[2] + m[12]!, m[1]! * p[0] + m[5]! * p[1] + m[9]! * p[2] + m[13]!, m[2]! * p[0] + m[6]! * p[1] + m[10]! * p[2] + m[14]!];
export const persp = (fov: number, aspect: number, n: number, f: number): Mat => { const k = 1 / Math.tan(fov / 2); return new Float32Array([k / aspect, 0, 0, 0, 0, k, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]); };
export const ortho = (s: number, n: number, f: number): Mat => new Float32Array([1 / s, 0, 0, 0, 0, 1 / s, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]);
export const look = (eye: V3, to: V3): Mat => { const z = norm(sub(eye, to)), x = norm(cross([0, 1, 0], z)), y = cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]); };

export interface Program { p: WebGLProgram; u: Record<string, WebGLUniformLocation> }
export function program(gl: WebGL2RenderingContext, vs: string, fs: string): Program {
  const p = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, `#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2DShadow;\n${src}`);
    gl.compileShader(s);
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    const logs = gl.getAttachedShaders(p)!.map((s) => gl.getShaderInfoLog(s)).join('\n');
    throw new Error(`shader: ${gl.getProgramInfoLog(p)} ${logs}`);
  }
  const u: Program['u'] = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i)!.name; u[n.replace('[0]', '')] = gl.getUniformLocation(p, n)!; }
  return { p, u };
}

export interface Part { vao: WebGLVertexArrayObject; n: number; tris: number; lo: V3; size: number }
/** A model file part: vertex count, index count, corner, size, 16 bytes per vertex, 16-bit indices. */
export function part(gl: WebGL2RenderingContext, buf: ArrayBuffer, at0: number, kind: 'ruins' | 'model'): Part {
  const d = new DataView(buf, at0), nv = d.getUint32(0, true), ni = d.getUint32(4, true), f = (i: number) => d.getFloat32(8 + i * 4, true);
  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(buf, at0 + 24, nv * 16), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(buf, at0 + 24 + nv * 16, ni * 2), gl.STATIC_DRAW);
  const attr = (i: number, n: number, type: number, normalized: boolean, off: number) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, type, normalized, 16, off); };
  attr(0, 3, gl.UNSIGNED_SHORT, true, 0);
  if (kind === 'ruins') { attr(1, 2, gl.UNSIGNED_SHORT, true, 8); attr(2, 4, gl.BYTE, true, 12); attr(3, 1, gl.UNSIGNED_SHORT, false, 6); }
  else { attr(1, 2, gl.UNSIGNED_BYTE, false, 6); attr(2, 4, gl.BYTE, true, 8); attr(3, 3, gl.UNSIGNED_BYTE, true, 12); }
  gl.bindVertexArray(null);
  return { vao, n: ni, tris: ni / 3, lo: [f(0), f(1), f(2)], size: f(3) };
}

/** Takes some triangles of a stored model out into a model of their own. */
export function carve(buf: ArrayBuffer, at0: number, keep: (tri: V3[]) => boolean): ArrayBuffer {
  const d = new DataView(buf, at0), nv = d.getUint32(0, true), ni = d.getUint32(4, true), f = (i: number) => d.getFloat32(8 + i * 4, true), idx = at0 + 24 + nv * 16, out: number[] = [];
  const corner = (v: number): V3 => [0, 1, 2].map((q) => f(q) + (d.getUint16(24 + v * 16 + q * 2, true) / 65535) * f(3)) as V3;
  const ids = new DataView(buf, idx);
  for (let i = 0; i < ni; i += 3) { const t = [0, 2, 4].map((o) => ids.getUint16(i * 2 + o, true)); if (keep(t.map(corner))) out.push(...t); }
  return pack(new Uint8Array(buf, at0 + 24, nv * 16), out, [f(0), f(1), f(2)], f(3));
}
/** Boxes as a model: [centre, half size, #colour, material, turned round the upright axis]. Materials as in MODEL_F. */
export function boxes(list: [V3, V3, string, number, number?][]): ArrayBuffer {
  const size = 2, lo: V3 = [-1, -1, -1], v = new DataView(new ArrayBuffer(list.length * 24 * 16)), out: number[] = [];
  let n = 0;
  for (const [c, h, colour, material, r = 0] of list) for (let axis = 0; axis < 3; axis++) for (const side of [-1, 1]) {
    const u = (axis + 1) % 3, w = (axis + 2) % 3, first = n, col = hex(colour);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      const p = [...c] as V3; p[axis] = p[axis]! + side * h[axis]!; p[u] = p[u]! + a * h[u]!; p[w] = p[w]! + b * h[w]!;
      const m = [0, 0, 0]; m[axis] = side; const cr = Math.cos(r), sr = Math.sin(r); [p[0], p[2]] = [p[0] * cr + p[2] * sr, p[2] * cr - p[0] * sr]; [m[0], m[2]] = [m[0]! * cr + m[2]! * sr, m[2]! * cr - m[0]! * sr];
      for (let q = 0; q < 3; q++) { v.setUint16(n * 16 + q * 2, Math.round(((p[q]! - lo[q]!) / size) * 65535), true); v.setInt8(n * 16 + 8 + q, Math.round(m[q]! * 127)); v.setUint8(n * 16 + 12 + q, Math.round(Math.sqrt(col[q]!) * 255)); }
      v.setUint8(n * 16 + 6, 255); v.setUint8(n * 16 + 7, material);
      n++;
    }
    out.push(...(side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((i) => first + i));
  }
  return pack(new Uint8Array(v.buffer), out, lo, size);
}
/** The layout part() reads. */
function pack(verts: Uint8Array, ids: number[], lo: V3, size: number): ArrayBuffer {
  const o = new ArrayBuffer(24 + verts.length + ids.length * 2), d = new DataView(o);
  d.setUint32(0, verts.length / 16, true); d.setUint32(4, ids.length, true); [...lo, size].forEach((x, i) => d.setFloat32(8 + i * 4, x, true));
  new Uint8Array(o, 24, verts.length).set(verts); new Uint16Array(o, 24 + verts.length).set(ids);
  return o;
}

export async function picture(url: string): Promise<ImageBitmap | HTMLImageElement> {
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  await img.decode();
  return img;
}
export function texture(gl: WebGL2RenderingContext, src: ImageBitmap | HTMLImageElement, o: { mips?: number; repeat?: boolean } = {}): WebGLTexture {
  const t = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, src);
  const wrap = o.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  if (o.mips) {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, o.mips);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const an = gl.getExtension('EXT_texture_filter_anisotropic');
    if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  } else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  return t;
}
/** A seamless grain texture: clouds, fine grain, fur strands, hammered dents. */
export function grain(gl: WebGL2RenderingContext): WebGLTexture {
  const N = 256, px = new Uint8Array(N * N * 4), h = (x: number, y: number, s: number) => { let n = (x * 374761393 + y * 668265263 + s * 1274126177) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const noise = (x: number, y: number, fx: number, fy: number, s: number) => { const u = (x / N) * fx, v = (y / N) * fy, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b), i1 = (i + 1) % fx, j1 = (j + 1) % fy; return mixN(mixN(h(i, j, s), h(i1, j, s), p), mixN(h(i, j1, s), h(i1, j1, s), p), q); };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = (y * N + x) * 4;
    px[o] = 255 * (noise(x, y, 4, 4, 1) * .5 + noise(x, y, 9, 9, 2) * .28 + noise(x, y, 20, 20, 3) * .22);
    px[o + 1] = 255 * (noise(x, y, 40, 40, 4) * .5 + noise(x, y, 90, 90, 5) * .5);
    px[o + 2] = 255 * (noise(x, y, 64, 9, 6) * .65 + noise(x, y, 120, 20, 7) * .35);
    px[o + 3] = 255 * noise(x, y, 22, 22, 8);
  }
  const t = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  return t;
}
