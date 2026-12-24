// Vectors and a ray tracer, shared by bake.c and lod.c.
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
typedef struct { float x, y, z; } V;
static inline V v(float x, float y, float z) { return (V){x, y, z}; }
static inline V ad(V a, V b) { return v(a.x + b.x, a.y + b.y, a.z + b.z); }
static inline V sb(V a, V b) { return v(a.x - b.x, a.y - b.y, a.z - b.z); }
static inline V ml(V a, float s) { return v(a.x * s, a.y * s, a.z * s); }
static inline V mv(V a, V b) { return v(a.x * b.x, a.y * b.y, a.z * b.z); }
static inline float dt(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V cr(V a, V b) { return v(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
static inline V nm(V a) { return ml(a, 1.f / sqrtf(dt(a, a) + 1e-20f)); }
static inline float sat(float x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
static inline float ss(float a, float b, float x) { float t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); }
static inline V lerp(V a, V b, float t) { return ad(ml(a, 1 - t), ml(b, t)); }
typedef struct { V p[3], n[3], c; int m, g; float uv[3][2]; } Tri;
static _Thread_local int skipTable; // light on the floor is baked as if the table were not there: it changes size
static Tri *T; static int nT;
// ---- bounding volumes
typedef struct { V lo, hi; int a, n; } Node;
static Node *N; static int nN, *ix; static V *ce;
static int build(int a, int n) {
  int me = nN++; V lo = v(1e9, 1e9, 1e9), hi = v(-1e9, -1e9, -1e9), cl = lo, ch = hi;
  for (int i = a; i < a + n; i++) { for (int k = 0; k < 3; k++) { V p = T[ix[i]].p[k]; lo = v(fminf(lo.x, p.x), fminf(lo.y, p.y), fminf(lo.z, p.z)); hi = v(fmaxf(hi.x, p.x), fmaxf(hi.y, p.y), fmaxf(hi.z, p.z)); } V c = ce[ix[i]]; cl = v(fminf(cl.x, c.x), fminf(cl.y, c.y), fminf(cl.z, c.z)); ch = v(fmaxf(ch.x, c.x), fmaxf(ch.y, c.y), fmaxf(ch.z, c.z)); }
  N[me].lo = lo; N[me].hi = hi; N[me].a = a; N[me].n = n; if (n <= 4) return me;
  V e = sb(ch, cl); int ax = e.x > e.y ? (e.x > e.z ? 0 : 2) : (e.y > e.z ? 1 : 2); float mid = ((float *)&cl)[ax] + ((float *)&e)[ax] * .5f; int i = a, j = a + n - 1;
  while (i <= j) { if (((float *)&ce[ix[i]])[ax] < mid) i++; else { int t = ix[i]; ix[i] = ix[j]; ix[j--] = t; } }
  if (i == a || i == a + n) i = a + n / 2;
  build(a, i - a); int r = build(i, a + n - i); N[me].n = 0; N[me].a = r; return me;
}
static int trace(V o, V d, float tm, float *th, int any) {
  V id = v(1 / (fabsf(d.x) < 1e-8f ? 1e-8f : d.x), 1 / (fabsf(d.y) < 1e-8f ? 1e-8f : d.y), 1 / (fabsf(d.z) < 1e-8f ? 1e-8f : d.z)); int st[64], sp = 0, cur = 0, hit = -1;
  for (;;) {
    Node *q = &N[cur]; float a = (q->lo.x - o.x) * id.x, b = (q->hi.x - o.x) * id.x, c = (q->lo.y - o.y) * id.y, e = (q->hi.y - o.y) * id.y, f = (q->lo.z - o.z) * id.z, g = (q->hi.z - o.z) * id.z;
    float t0 = fmaxf(fmaxf(fminf(a, b), fminf(c, e)), fmaxf(fminf(f, g), 0)), t1 = fminf(fminf(fmaxf(a, b), fmaxf(c, e)), fminf(fmaxf(f, g), tm));
    if (t0 <= t1) {
      if (q->n) { for (int i = q->a; i < q->a + q->n; i++) { Tri *t = &T[ix[i]]; if (t->m == 10 || (skipTable && t->g)) continue; V e1 = sb(t->p[1], t->p[0]), e2 = sb(t->p[2], t->p[0]), p = cr(d, e2); float det = dt(e1, p); if (fabsf(det) < 1e-12f) continue; float iv = 1 / det; V s = sb(o, t->p[0]); float u = dt(s, p) * iv; if (u < 0 || u > 1) continue; V qv = cr(s, e1); float w = dt(d, qv) * iv; if (w < 0 || u + w > 1) continue; float tt = dt(e2, qv) * iv; if (tt > 1e-4f && tt < tm) { tm = tt; hit = ix[i]; if (any) return hit; } } }
      else { st[sp++] = q->a; cur = cur + 1; continue; }
    }
    if (!sp) break; cur = st[--sp];
  }
  *th = tm; return hit;
}
