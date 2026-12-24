// Bakes moonlight and candlelight for the ruins into two textures. gcc -O3 -march=native -ffast-math -pthread bake.c -lm -o build/bake
#include <math.h>
#include <pthread.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#define W 4096
#define H 2048
#define STEP 4
#include "bvh.h"
// ---- noise
static inline float hs(int x, int y, int z) { uint32_t h = (uint32_t)x * 374761393u + (uint32_t)y * 668265263u + (uint32_t)z * 2147483647u; h = (h ^ (h >> 13)) * 1274126177u; return (float)((h ^ (h >> 16)) & 0xffffff) / 16777215.f; }
static float n3(V p) { float fx = floorf(p.x), fy = floorf(p.y), fz = floorf(p.z); int i = fx, j = fy, k = fz; float a = p.x - fx, b = p.y - fy, c = p.z - fz; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c);
#define L(p, q, t) ((p) + ((q) - (p)) * (t))
  return L(L(L(hs(i, j, k), hs(i + 1, j, k), a), L(hs(i, j + 1, k), hs(i + 1, j + 1, k), a), b), L(L(hs(i, j, k + 1), hs(i + 1, j, k + 1), a), L(hs(i, j + 1, k + 1), hs(i + 1, j + 1, k + 1), a), b), c); }
static float fb(V p, int o) { float a = .5f, s = 0; while (o--) { s += a * n3(p); p = v(p.x * 2.07f + 3.1f, p.y * 2.07f + 1.7f, p.z * 2.07f + 5.3f); a *= .5f; } return s; }
static float crack(V p) { return ss(.015f, 0, fabsf(fb(ml(p, 1.35f), 4) - .47f)); }
static float hgt(V p, int m) { if (m == 8) return .035f * fb(ml(p, 5), 4) + .016f * fb(ml(p, 23), 3) - .018f * crack(p); if (m == 0) return .012f * fb(v(p.x * 9, p.y * 2, p.z * 9), 3); if (m == 2) return .003f * fb(ml(p, 40), 2); return 0; }
// ---- light
#define NL 9
static float LT[NL][6]; static V mD, mC = {1.9f * .397f, 1.9f * .597f, 1.9f * .763f};
static inline float rf(uint32_t *s) { *s ^= *s << 13; *s ^= *s >> 17; *s ^= *s << 5; return (*s >> 8) / 16777216.f; }
static V sphere(uint32_t *s) { float z = 1 - 2 * rf(s), a = 6.28318f * rf(s), r = sqrtf(fmaxf(0, 1 - z * z)); return v(r * cosf(a), z, r * sinf(a)); }
static V sky(V d) { V c = lerp(v(.055f, .092f, .125f), v(.022f, .038f, .060f), ss(0, .9f, d.y)); if (d.y < 0) c = v(.012f, .020f, .028f); return ad(c, ml(mC, .16f * powf(fmaxf(dt(d, mD), 0), 3))); }
typedef struct { float px, py, pz; V n, c; int m, g; } Tx; // one texel of the texture
static Tx *G; static uint8_t *cov;
typedef struct { float vis[NL], moon; V im, iw; } Lo; static Lo *Lw; static uint8_t *lok;
static void gather(V p, V n, int table, Lo *o, uint32_t *s) {
  memset(o, 0, sizeof *o); skipTable = !table; V q = ad(p, ml(n, .006f)); float th; const int R = 24, B = 72;
  for (int i = 0; i < R; i++) { V d = nm(ad(mD, ml(sphere(s), .035f))); if (dt(d, n) > -.2f && trace(q, d, 1e6, &th, 1) < 0) o->moon += 1.f / R; }
  for (int l = 0; l < NL; l++) { V L = v(LT[l][0], LT[l][1], LT[l][2]); V dd = sb(L, p); float at = LT[l][3] / (1 + dt(dd, dd) * LT[l][4] * 2.2f); int r = at < .01f ? 0 : at < .08f ? 6 : R; if (!table && l < 5 && p.y < .95f) { float k = (1 - p.y) / (L.y - p.y), hx = p.x + (L.x - p.x) * k, hz = p.z + (L.z - p.z) * k; if (hx * hx + hz * hz < 3.3f * 3.3f) r = 0; } for (int i = 0; i < r; i++) { V t = sb(ad(L, ml(sphere(s), LT[l][5])), q); float len = sqrtf(dt(t, t)); if (trace(q, ml(t, 1 / len), len - .02f, &th, 1) < 0) o->vis[l] += 1.f / r; } }
  V u = nm(fabsf(n.y) < .9f ? cr(n, v(0, 1, 0)) : cr(n, v(1, 0, 0))), w = cr(n, u);
  for (int i = 0; i < B; i++) {
    float a = 6.28318f * (i + rf(s)) / B, r2 = rf(s), r = sqrtf(r2); V d = ad(ad(ml(u, r * cosf(a)), ml(w, r * sinf(a))), ml(n, sqrtf(1 - r2))); int h = trace(q, d, 60, &th, 0);
    if (h < 0) { o->im = ad(o->im, sky(d)); continue; }
    Tri *t = &T[h]; V g = nm(cr(sb(t->p[1], t->p[0]), sb(t->p[2], t->p[0]))); if (dt(g, d) > 0) g = ml(g, -1); V x = ad(ad(q, ml(d, th)), ml(g, .006f)), al = ml(t->c, .85f); float mx, nl = dt(g, mD);
    if (nl > 0 && trace(x, mD, 1e6, &mx, 1) < 0) o->im = ad(o->im, ml(mv(al, mC), nl));
    o->im = ad(o->im, ml(al, .05f));
    int l = (int)(rf(s) * NL) % NL; V L = sb(v(LT[l][0], LT[l][1], LT[l][2]), x); float len = sqrtf(dt(L, L)); L = ml(L, 1 / len); nl = dt(g, L); if (nl > 0) { float e = LT[l][3] / (1 + len * len * LT[l][4] * 2.2f); if (e > .01f && trace(x, L, len - .02f, &mx, 1) < 0) o->iw = ad(o->iw, ml(al, nl * e * NL)); }
  }
  o->im = ml(o->im, 1.f / B); o->iw = ml(o->iw, 1.f / B);
}
static float *OM, *OW, *FN; static int phase, nextRow; static pthread_mutex_t mu = PTHREAD_MUTEX_INITIALIZER; static float FX, FY, FA0, FA1, FS;
static const V warm = {1.f, .332f, .0632f};
static void *work(void *arg) {
  for (;;) {
    pthread_mutex_lock(&mu); int y = nextRow; nextRow += phase ? 8 : STEP; pthread_mutex_unlock(&mu); if (y >= H) return 0;
    if (!phase) { uint32_t s = y * 7919u + 13; for (int x = 0; x < W; x += STEP) { int bx = -1, by = 0; // the first covered texel of this cell
        for (int j = 0; j < STEP && bx < 0; j++) for (int i = 0; i < STEP; i++) if (cov[(y + j) * W + x + i]) { bx = x + i; by = y + j; break; }
        if (bx < 0) continue; Tx *g = &G[by * W + bx]; int k = (y / STEP) * (W / STEP) + x / STEP; gather(v(g->px, g->py, g->pz), g->n, g->g, &Lw[k], &s); lok[k] = 1; } continue; }
    for (int yy = y; yy < y + 8 && yy < H; yy++) for (int x = 0; x < W; x++) {
      if (!cov[yy * W + x]) continue; Tx *g = &G[yy * W + x]; V p = v(g->px, g->py, g->pz), n = g->n; Lo s; memset(&s, 0, sizeof s); float tw = 0;
      for (int j = -1; j <= 2; j++) for (int i = -1; i <= 2; i++) { int cx = (x - 2) / STEP + i, cy = (yy - 2) / STEP + j; if (cx < 0 || cy < 0 || cx >= W / STEP || cy >= H / STEP) continue; int k = cy * (W / STEP) + cx; if (!lok[k]) continue; int bx = -1; for (int b = 0; b < STEP && bx < 0; b++) for (int a = 0; a < STEP; a++) if (cov[(cy * STEP + b) * W + cx * STEP + a]) { bx = (cy * STEP + b) * W + cx * STEP + a; break; }
        Tx *q = &G[bx]; V e = sb(v(q->px, q->py, q->pz), p); float nd = dt(q->n, n); if (nd < .75f || !q->g != !g->g) continue; float dx = (bx % W) - x, dy = (bx / W) - yy, w = expf(-(dx * dx + dy * dy) / 26.f) * powf(nd, 8) * (dt(e, e) > .12f && g->m != 8 ? 0 : 1) * (fabsf(dt(e, n)) > .12f ? .001f : 1); if (dt(e, e) > 2.5f) continue; if (w <= 0) continue;
        Lo *o = &Lw[k]; tw += w; s.moon += w * o->moon; s.im = ad(s.im, ml(o->im, w)); s.iw = ad(s.iw, ml(o->iw, w)); for (int l = 0; l < NL; l++) s.vis[l] += w * o->vis[l]; }
      if (tw < 1e-6f) { uint32_t r = yy * W + x + 1; gather(p, n, g->g, &s, &r); tw = 1; }
      s.moon /= tw; s.im = ml(s.im, 1 / tw); s.iw = ml(s.iw, 1 / tw); for (int l = 0; l < NL; l++) s.vis[l] /= tw;
      // surface: relief, dirt, moss and puddles
      V a = g->c, nn = n; int m = g->m; float e = m == 8 ? .012f : .005f, h0 = hgt(p, m); if (m != 10) { V gr = v(hgt(ad(p, v(e, 0, 0)), m) - h0, hgt(ad(p, v(0, e, 0)), m) - h0, hgt(ad(p, v(0, 0, e)), m) - h0); gr = ml(gr, 1 / e); gr = sb(gr, ml(n, dt(gr, n))); nn = nm(sb(n, ml(gr, .95f))); }
      float w = fb(ml(p, 4), 4), wet = 0; if (m == 8) { float ms = ss(.5f, .64f, fb(ad(ml(p, 1.3f), v(7, 7, 7)), 4)) * ss(.2f, .95f, n.y); a = ml(a, .45f + 1.05f * fb(ml(p, 2.3f), 4)); a = lerp(a, ml(v(.035f, .052f, .026f), .6f + w), ms * .75f); a = ml(a, 1 - .6f * crack(p)); a = ml(a, .8f + .4f * n3(ml(p, 60))); if (p.y < .1f && p.y > -.5f) wet = ss(.45f, .6f, fb(v(p.x * .7f + 11, 0, p.z * .7f + 11), 4)) * ss(.6f, .95f, n.y); a = ml(a, 1 - .45f * wet); }
      if (m == 2) a = ml(a, .55f + .5f * w); if (m == 0) a = ml(a, .45f + .9f * w);
      V moon, wm = v(0, 0, 0); if (m == 10) { // wax glows from its own flame
        moon = ml(mv(a, mC), .12f); float up = g->n.y; wm = mv(a, ml(v(1.f, .42f, .13f), .55f + (up > .5f ? 1.1f : 0))); }
      else { moon = ml(mC, fmaxf(0, dt(nn, mD)) * s.moon); float ao = .75f + .5f * (dt(nn, n)) - .25f; moon = ad(moon, ml(s.im, 1.5f * ao)); moon = mv(moon, a);
        float ir = 0; for (int l = 0; l < NL; l++) { V L = sb(v(LT[l][0], LT[l][1], LT[l][2]), p); float d2 = dt(L, L); L = ml(L, 1 / sqrtf(d2)); ir += s.vis[l] * (fmaxf(0, dt(nn, L)) + .03f) * LT[l][3] / (1 + d2 * LT[l][4] * 2.2f); }
        wm = mv(ad(ml(warm, ir), mv(s.iw, warm)), a); if (m == 2) { moon = ml(moon, 1.2f); wm = ml(wm, .95f); } }
      int k = (yy * W + x) * 3; OM[k] = moon.x; OM[k + 1] = moon.y; OM[k + 2] = moon.z; OW[k] = wm.x; OW[k + 1] = wm.y; OW[k + 2] = wm.z;
      if (x < (int)(FX + 17.9f * FS) + 6 && yy < (int)(FY + 17.9f * FS) + 6) { FN[k] = nn.x; FN[k + 1] = nn.z; FN[k + 2] = wet; }
    }
  }
}
static void run(int ph) { phase = ph; nextRow = 0; pthread_t t[2]; for (int i = 0; i < 2; i++) pthread_create(&t[i], 0, work, 0); for (int i = 0; i < 2; i++) pthread_join(t[i], 0); }
static void dilate(float *o, uint8_t *c0) { uint8_t *c = malloc(W * H), *d = malloc(W * H); memcpy(c, c0, W * H); for (int it = 0; it < 5; it++) { memcpy(d, c, W * H); for (int y = 1; y < H - 1; y++) for (int x = 1; x < W - 1; x++) { int k = y * W + x; if (c[k]) continue; float s[3] = {0}, n = 0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { int q = k + j * W + i; if (c[q]) { for (int z = 0; z < 3; z++) s[z] += o[q * 3 + z]; n++; } } if (n) { for (int z = 0; z < 3; z++) o[k * 3 + z] = s[z] / n; d[k] = 1; } } memcpy(c, d, W * H); } free(c); free(d); }
static void save(const char *f, float *o, float sc) { uint8_t *b = malloc(W * H * 3); for (int i = 0; i < W * H * 3; i++) b[i] = (uint8_t)(sqrtf(sat(o[i] / sc)) * 255 + .5f); FILE *h = fopen(f, "wb"); fwrite(b, 1, W * H * 3, h); fclose(h); free(b); }
int main(void) {
  FILE *f = fopen("build/world.tri", "rb"); fseek(f, 0, 2); long sz = ftell(f); rewind(f); float *d = malloc(sz); if (fread(d, 1, sz, f) != (size_t)sz) return 1; fclose(f); nT = sz / (36 * 4); T = malloc(nT * sizeof *T); ix = malloc(nT * 4); ce = malloc(nT * sizeof(V)); N = malloc(nT * 2 * sizeof *N);
  for (int i = 0; i < nT; i++) { float *q = d + i * 36; for (int k = 0; k < 3; k++, q += 12) { T[i].p[k] = v(q[0], q[1], q[2]); T[i].n[k] = v(q[3], q[4], q[5]); T[i].c = v(q[6], q[7], q[8]); { int mg = q[9] + .5f; T[i].m = mg % 100; T[i].g = mg / 100; } T[i].uv[k][0] = q[10]; T[i].uv[k][1] = q[11]; } ce[i] = ml(ad(ad(T[i].p[0], T[i].p[1]), T[i].p[2]), 1 / 3.f); ix[i] = i; }
  build(0, nT); f = fopen("build/lights.txt", "r"); int nl; if (fscanf(f, "%d", &nl) != 1 || nl != NL) return 2; for (int i = 0; i < NL; i++) for (int k = 0; k < 6; k++) if (fscanf(f, "%f", &LT[i][k]) != 1) return 2; fclose(f);
  mD = nm(v(-.42f, .60f, -.68f)); FX = 3; FY = 3; FS = 104;
  G = calloc(W * H, sizeof *G); cov = calloc(W * H, 1); Lw = calloc((W / STEP) * (H / STEP), sizeof *Lw); lok = calloc((W / STEP) * (H / STEP), 1); OM = calloc(W * H * 3, 4); OW = calloc(W * H * 3, 4); FN = calloc(W * H * 3, 4);
  long nc = 0; for (int i = 0; i < nT; i++) { Tri *t = &T[i]; if (t->uv[0][0] < 0) continue; float *a = t->uv[0], *b = t->uv[1], *c = t->uv[2], ar = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (fabsf(ar) < 1e-6f) continue;
    float top = t->m == 10 ? 0 : 0; (void)top; int x0 = floorf(fminf(a[0], fminf(b[0], c[0])) - 1), x1 = ceilf(fmaxf(a[0], fmaxf(b[0], c[0])) + 1), y0 = floorf(fminf(a[1], fminf(b[1], c[1])) - 1), y1 = ceilf(fmaxf(a[1], fmaxf(b[1], c[1])) + 1);
    for (int y = y0 < 0 ? 0 : y0; y <= y1 && y < H; y++) for (int x = x0 < 0 ? 0 : x0; x <= x1 && x < W; x++) { float px = x + .5f, py = y + .5f, w1 = ((px - a[0]) * (c[1] - a[1]) - (py - a[1]) * (c[0] - a[0])) / ar, w2 = ((b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0])) / ar, w0 = 1 - w1 - w2, e = -.02f; if (w0 < e || w1 < e || w2 < e) continue; Tx *g = &G[y * W + x]; V p = ad(ad(ml(t->p[0], w0), ml(t->p[1], w1)), ml(t->p[2], w2)); if (cov[y * W + x] && p.y < g->py) continue; if (!cov[y * W + x]) nc++; cov[y * W + x] = 1; g->px = p.x; g->py = p.y; g->pz = p.z; g->n = nm(ad(ad(ml(t->n[0], w0), ml(t->n[1], w1)), ml(t->n[2], w2))); g->c = t->c; g->m = t->m; g->g = t->g; } }
  printf("%d triangles, %.1fM texels\n", nT, nc / 1e6); run(0); puts("light gathered"); run(1);
  uint8_t *c2 = malloc(W * H); memcpy(c2, cov, W * H); dilate(OM, cov); dilate(OW, cov); save("build/moon.rgb", OM, 1.2f); save("build/warm.rgb", OW, 2.f);
  int S = (int)(17.9f * FS) + 6; f = fopen("build/floor.rgb", "wb"); uint8_t *b = malloc(S * S * 3); for (int y = 0; y < S; y++) for (int x = 0; x < S; x++) for (int z = 0; z < 3; z++) { float q = FN[(y * W + x) * 3 + z]; b[(y * S + x) * 3 + z] = z == 2 ? sat(q) * 255 : sat(q * .5f + .5f) * 255; } fwrite(b, 1, S * S * 3, f); fclose(f); printf("floor %d\n", S);
  return 0;
}
