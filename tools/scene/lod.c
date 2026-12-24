// Cuts a sculpted mesh down to a game mesh, keeps the material borders, bakes contact shade into the vertices.
// lod in.bin out.bin triangles aoRadius [arms]
#include "bvh.h"
#include <float.h>
typedef struct { double a[10]; } Q;
typedef struct { float p[3], n[3], c[3], m; } In;
static In *vi; static uint32_t *id; static int nv, nt; static Q *q; static int *mat, *alive, *par; static uint32_t *mset;
static void qadd(Q *o, V n, float d, double w) { double v4[4] = {n.x, n.y, n.z, d}; int k = 0; for (int i = 0; i < 4; i++) for (int j = i; j < 4; j++) o->a[k++] += w * v4[i] * v4[j]; }
static double qev(Q *a, Q *b, float *p) { double x = p[0], y = p[1], z = p[2], *s = a->a, *t = b->a;
#define E(i) (s[i] + t[i])
  return E(0) * x * x + 2 * E(1) * x * y + 2 * E(2) * x * z + 2 * E(3) * x + E(4) * y * y + 2 * E(5) * y * z + 2 * E(6) * y + E(7) * z * z + 2 * E(8) * z + E(9); }
static V P(int i) { return v(vi[i].p[0], vi[i].p[1], vi[i].p[2]); }
typedef struct { float e; int a, b, va, vb; } H; static H *hp; static int hn, hc; static int *ver;
static void push(H h) { if (hn == hc) hp = realloc(hp, (hc = hc ? hc * 2 : 1 << 20) * sizeof *hp); int i = hn++; while (i) { int p = (i - 1) / 2; if (hp[p].e <= h.e) break; hp[i] = hp[p]; i = p; } hp[i] = h; }
static H pop(void) { H r = hp[0], l = hp[--hn]; int i = 0; for (;;) { int c = i * 2 + 1; if (c >= hn) break; if (c + 1 < hn && hp[c + 1].e < hp[c].e) c++; if (hp[c].e >= l.e) break; hp[i] = hp[c]; i = c; } hp[i] = l; return r; }
static int **adj, *an, *ac; static void link(int a, int t) { if (an[a] == ac[a]) adj[a] = realloc(adj[a], (ac[a] = ac[a] ? ac[a] * 2 : 8) * 4); adj[a][an[a]++] = t; }
static int border(int a, int b) { int m = -1; for (int i = 0; i < an[a]; i++) { int t = adj[a][i]; if (!alive[t]) continue; uint32_t *f = id + t * 3; if (f[0] != (uint32_t)b && f[1] != (uint32_t)b && f[2] != (uint32_t)b) continue; if (m < 0) m = mat[t]; else if (m != mat[t]) return 1; } return 0; }
static void cand(int a, int b) { // move a onto b
  if ((mset[a] & ~mset[b]) || (mset[a] & (mset[a] - 1) && !border(a, b))) return; if (__builtin_popcount(mset[a]) > 2) return;
  float len = sqrtf(dt(sb(P(a), P(b)), sb(P(a), P(b)))); float nd = 1 - (vi[a].n[0] * vi[b].n[0] + vi[a].n[1] * vi[b].n[1] + vi[a].n[2] * vi[b].n[2]);
  push((H){(float)fmax(0, qev(&q[a], &q[b], vi[b].p)) + 1e-7f * len + nd * len * len * 2e-3f, a, b, ver[a], ver[b]}); }
static int ok(int a, int b) { for (int i = 0; i < an[a]; i++) { int t = adj[a][i]; if (!alive[t]) continue; uint32_t *f = id + t * 3; if (f[0] == (uint32_t)b || f[1] == (uint32_t)b || f[2] == (uint32_t)b) continue; V o[3], w[3]; for (int k = 0; k < 3; k++) { o[k] = P(f[k]); w[k] = f[k] == (uint32_t)a ? P(b) : o[k]; } V n0 = cr(sb(o[1], o[0]), sb(o[2], o[0])), n1 = cr(sb(w[1], w[0]), sb(w[2], w[0])); float l0 = sqrtf(dt(n0, n0)), l1 = sqrtf(dt(n1, n1)); if (l1 < 1e-9f || dt(n0, n1) < .35f * l0 * l1) return 0; } return 1; }
static inline float rf(uint32_t *s) { *s ^= *s << 13; *s ^= *s >> 17; *s ^= *s << 5; return (*s >> 8) / 16777216.f; }
static float seg(V p, V a, V b, float *t) { V ab = sb(b, a), ap = sb(p, a); *t = sat(dt(ab, ap) / dt(ab, ab)); V d = sb(ap, ml(ab, *t)); return sqrtf(dt(d, d)); }
int main(int c, char **g) {
  (void)c; FILE *f = fopen(g[1], "rb"); uint32_t h[2]; if (fread(h, 4, 2, f) != 2) return 1; nv = h[0]; nt = h[1] / 3; vi = malloc(nv * sizeof *vi); id = malloc(nt * 12); if (fread(vi, sizeof *vi, nv, f) != (size_t)nv || fread(id, 12, nt, f) != (size_t)nt) return 1; fclose(f);
  // some hand-made props are wound the wrong way round; trust the normals
  for (int i = 0; i < nt; i++) { uint32_t *w = id + i * 3; V a = v(vi[w[0]].p[0], vi[w[0]].p[1], vi[w[0]].p[2]), b = v(vi[w[1]].p[0], vi[w[1]].p[1], vi[w[1]].p[2]), d = v(vi[w[2]].p[0], vi[w[2]].p[1], vi[w[2]].p[2]), n = cr(sb(b, a), sb(d, a)); float s = 0; for (int k = 0; k < 3; k++) s += n.x * vi[w[k]].n[0] + n.y * vi[w[k]].n[1] + n.z * vi[w[k]].n[2]; if (s < 0) { uint32_t t = w[1]; w[1] = w[2]; w[2] = t; } }
  int target = atoi(g[3]); float R = atof(g[4]); int arms = c > 5;
  // full mesh for the shade rays
  nT = nt; T = calloc(nT, sizeof *T); ix = malloc(nT * 4); ce = malloc(nT * sizeof(V)); N = malloc(nT * 2 * sizeof *N); for (int i = 0; i < nt; i++) { for (int k = 0; k < 3; k++) T[i].p[k] = P(id[i * 3 + k]); ce[i] = ml(ad(ad(T[i].p[0], T[i].p[1]), T[i].p[2]), 1 / 3.f); ix[i] = i; } build(0, nT);
  mat = malloc(nt * 4); alive = malloc(nt * 4); for (int i = 0; i < nt; i++) { int a = vi[id[i * 3]].m + .5f, b = vi[id[i * 3 + 1]].m + .5f, d = vi[id[i * 3 + 2]].m + .5f; mat[i] = a == b || a == d ? a : b == d ? b : a; alive[i] = 1; }
  // colours belong to materials; two parts of one material can differ, so split by colour as well
  { uint32_t seen[64]; int ns = 0; int *key = malloc(nt * 4); for (int i = 0; i < nt; i++) { int pick = 0; for (int k = 0; k < 3; k++) if ((int)(vi[id[i * 3 + k]].m + .5f) == mat[i]) { pick = id[i * 3 + k]; break; } In *p = &vi[pick]; uint32_t u = (uint32_t)mat[i] << 24 | (uint32_t)(sqrtf(p->c[0]) * 255) << 16 | (uint32_t)(sqrtf(p->c[1]) * 255) << 8 | (uint32_t)(sqrtf(p->c[2]) * 255); int j = 0; while (j < ns && seen[j] != u) j++; if (j == ns) seen[ns++] = u; key[i] = j; } if (ns > 30) return 3;
    mset = calloc(nv, 4); an = calloc(nv, 4); ac = calloc(nv, 4); adj = calloc(nv, sizeof *adj); q = calloc(nv, sizeof *q); ver = calloc(nv, 4); par = malloc(nv * 4);
    int *old = mat; mat = key; for (int i = 0; i < nt; i++) for (int k = 0; k < 3; k++) { mset[id[i * 3 + k]] |= 1u << key[i]; link(id[i * 3 + k], i); }
    int left = nt; if (target && target < nt) {
      for (int i = 0; i < nt; i++) { V a = P(id[i * 3]), b = P(id[i * 3 + 1]), d = P(id[i * 3 + 2]), n = cr(sb(b, a), sb(d, a)); float ar = sqrtf(dt(n, n)); if (ar < 1e-12f) continue; n = ml(n, 1 / ar); for (int k = 0; k < 3; k++) qadd(&q[id[i * 3 + k]], n, -dt(n, a), ar * .5);
        for (int k = 0; k < 3; k++) { int x = id[i * 3 + k], y = id[i * 3 + (k + 1) % 3]; if ((mset[x] & (mset[x] - 1)) && (mset[y] & (mset[y] - 1)) && border(x, y)) { V e = nm(sb(P(y), P(x))), m = nm(cr(e, n)); float l2 = dt(sb(P(y), P(x)), sb(P(y), P(x))); qadd(&q[x], m, -dt(m, P(x)), l2 * .6); qadd(&q[y], m, -dt(m, P(x)), l2 * .6); } } }
      for (int i = 0; i < nt; i++) for (int k = 0; k < 3; k++) { int x = id[i * 3 + k], y = id[i * 3 + (k + 1) % 3]; cand(x, y); cand(y, x); }
      while (left > target && hn) { H e = pop(); int a = e.a, b = e.b; if (ver[a] != e.va || ver[b] != e.vb || ver[a] < 0) continue; if (!ok(a, b)) continue;
        for (int i = 0; i < 10; i++) q[b].a[i] += q[a].a[i]; for (int i = 0; i < an[a]; i++) { int t = adj[a][i]; if (!alive[t]) continue; uint32_t *w = id + t * 3; if (w[0] == (uint32_t)b || w[1] == (uint32_t)b || w[2] == (uint32_t)b) { alive[t] = 0; left--; continue; } for (int k = 0; k < 3; k++) if (w[k] == (uint32_t)a) w[k] = b; link(b, t); }
        ver[a] = -1000000; ver[b]++; int m = 0; for (int i = 0; i < an[b]; i++) if (alive[adj[b][i]]) adj[b][m++] = adj[b][i]; an[b] = m;
        for (int i = 0; i < m; i++) for (int k = 0; k < 3; k++) { int o = id[adj[b][i] * 3 + k]; if (o != b) { cand(o, b); cand(b, o); } } } }
    // write: one vertex per (vertex, material)
    int no = 0, ni = 0; typedef struct { int v, k; } Ov; Ov *ov = malloc(nt * 3 * sizeof *ov); uint16_t *oi = malloc(nt * 6); int *first = malloc(nv * 4), *nxt = malloc(nt * 12); memset(first, -1, nv * 4);
    for (int i = 0; i < nt; i++) { if (!alive[i]) continue; for (int k = 0; k < 3; k++) { int x = id[i * 3 + k], o = first[x]; while (o >= 0 && ov[o].k != mat[i]) o = nxt[o]; if (o < 0) { o = no++; ov[o] = (Ov){x, mat[i]}; nxt[o] = first[x]; first[x] = o; } oi[ni++] = o; } }
    if (no > 65535) return 4; float lo[3] = {1e9, 1e9, 1e9}, hi = 0; for (int i = 0; i < no; i++) for (int k = 0; k < 3; k++) lo[k] = fminf(lo[k], vi[ov[i].v].p[k]); for (int i = 0; i < no; i++) for (int k = 0; k < 3; k++) hi = fmaxf(hi, vi[ov[i].v].p[k] - lo[k]);
    f = fopen(g[2], "wb"); uint32_t hd[2] = {no, ni}; fwrite(hd, 4, 2, f); fwrite(lo, 4, 3, f); fwrite(&hi, 4, 1, f); uint32_t s = 77;
    for (int i = 0; i < no; i++) { In *p = &vi[ov[i].v]; V n = nm(v(p->n[0], p->n[1], p->n[2])), x = ad(P(ov[i].v), ml(n, .008f)), u = nm(fabsf(n.y) < .9f ? cr(n, v(0, 1, 0)) : cr(n, v(1, 0, 0))), w = cr(n, u); float open = 0; const int B = 96;
      for (int r = 0; r < B; r++) { float a = 6.28318f * (r + rf(&s)) / B, r2 = rf(&s), rr = sqrtf(r2), th; V d = ad(ad(ml(u, rr * cosf(a)), ml(w, rr * sinf(a))), ml(n, sqrtf(1 - r2))); int hit = trace(x, d, R, &th, 0); open += hit < 0 ? 1 : .6f * th / R; }
      uint8_t b[16]; uint16_t *b16 = (uint16_t *)b; for (int k = 0; k < 3; k++) b16[k] = (p->p[k] - lo[k]) / hi * 65535 + .5f; b[6] = sat(open / B) * 255; uint32_t key2 = seen[ov[i].k]; b[7] = key2 >> 24; b[8] = (int8_t)(n.x * 127); b[9] = (int8_t)(n.y * 127); b[10] = (int8_t)(n.z * 127);
      float arm = 0; if (arms) { V z = v(fabsf(p->p[0]), p->p[1], p->p[2]); float t0, t1, t2; float d0 = seg(z, v(.40f, 1.16f, 0), v(.53f, .95f, .2f), &t0), d1 = seg(z, v(.53f, .95f, .2f), v(.45f, .99f, .48f), &t1), d2 = seg(z, v(.45f, .99f, .48f), v(.31f, 1.04f, .9f), &t2); float along = d0 < d1 && d0 < d2 ? t0 * .5f : 1, d = fminf(d0, fminf(d1, d2)); arm = ss(.2f, .13f, d) * ss(.12f, .5f, along) * ss(.86f - .1f * (z.z > .3f), .9f - .1f * (z.z > .3f), z.y + .06f); if ((key2 >> 24) == 1 && z.z < .3f && z.y > 1.0f) arm *= .35f; if (p->p[0] < 0) arm = -arm; }
      b[11] = (int8_t)(arm * 127); b[12] = key2 >> 16; b[13] = key2 >> 8; b[14] = key2; b[15] = 0; fwrite(b, 1, 16, f); }
    fwrite(oi, 2, ni, f); fclose(f); printf("%s %d tris -> %d tris, %d verts, %d parts\n", g[2], nt, ni / 3, no, ns); (void)old; }
  return 0;
}
