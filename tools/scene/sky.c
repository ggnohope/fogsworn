// The night sky over the lake: clouds, moon and three rows of hills, 200 degrees wide. Writes build/sky.rgb (2048 x 640).
#include "bvh.h"
static inline float hs(int x, int y, int z) { uint32_t h = (uint32_t)x * 374761393u + (uint32_t)y * 668265263u + (uint32_t)z * 2147483647u; h = (h ^ (h >> 13)) * 1274126177u; return (float)((h ^ (h >> 16)) & 0xffffff) / 16777215.f; }
#define L(p, q, t) ((p) + ((q) - (p)) * (t))
static float n3(V p) { float fx = floorf(p.x), fy = floorf(p.y), fz = floorf(p.z); int i = fx, j = fy, k = fz; float a = p.x - fx, b = p.y - fy, c = p.z - fz; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c);
  return L(L(L(hs(i, j, k), hs(i + 1, j, k), a), L(hs(i, j + 1, k), hs(i + 1, j + 1, k), a), b), L(L(hs(i, j, k + 1), hs(i + 1, j, k + 1), a), L(hs(i, j + 1, k + 1), hs(i + 1, j + 1, k + 1), a), b), c); }
static float fb(V p, int o) { float a = .5f, s = 0; while (o--) { s += a * n3(p); p = v(p.x * 2.07f + 3.1f, p.y * 2.07f + 1.7f, p.z * 2.07f + 5.3f); a *= .5f; } return s; }
int main(void) {
  enum { W = 2048, H = 640 }; uint8_t *o = malloc(W * H * 3); V mV = nm(v(-.004f, .088f, -1)), mC = v(1.9f * .397f, 1.9f * .597f, 1.9f * .763f);
  for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
    float az = ((x + .5f) / W - .5f) * 3.4907f, el = (1 - (y + .5f) / H) * .95f - .015f; V d = v(sinf(az) * cosf(el), sinf(el), -cosf(az) * cosf(el)); float Y = d.y;
    V c = lerp(v(.036f, .070f, .096f), v(.0045f, .0085f, .018f), ss(-.04f, .55f, Y)); float a = acosf(fminf(1, dt(d, mV))), R = .085f, disc = ss(R, R - .003f, a), cl = fb(v(d.x * 3.2f + 2, Y * 9 + 2, d.z * 3.2f + 2), 6), cloud = ss(.40f, .72f, cl);
    c = ad(c, ml(mC, .07f * expf(-a * 4.2f) + .06f * expf(-a * 13)));
    float st = hs((int)floorf(az * 420), (int)floorf(el * 420), 3); if (st > .9975f) c = ad(c, ml(v(.5f, .6f, .7f), (st - .9975f) * 160 * (1 - cloud) * ss(.1f, .35f, Y)));
    c = lerp(c, ml(mC, (.5f + .55f * ss(.35f, .62f, fb(ml(d, 22), 5))) * (.82f + .25f * fb(ml(d, 60), 4))), disc);
    c = lerp(c, lerp(v(.016f, .031f, .043f), ml(mC, .13f), expf(-a * 4)), cloud * .72f * ss(-.02f, .12f, Y));
    for (int i = 0; i < 3; i++) { float f = i, rg = .075f - .021f * f + (.075f - .012f * f) * (fb(v(az * (2.2f + f * 1.6f) + f * 9 + 40, f, 1), 5) - .42f) + .006f * fb(v(az * 40 + 90, f, 2), 3), mk = ss(rg + .002f, rg - .001f, Y); V hc = lerp(v(.032f, .062f, .084f), v(.010f, .021f, .030f), f * .5f); hc = ad(hc, ml(mC, .035f * expf(-fabsf(az) * 5) * (1 - .35f * f))); hc = lerp(v(.026f, .052f, .070f), hc, ss(-.005f, .05f, Y + .01f * f)); c = lerp(c, hc, mk); }
    float q[3] = {c.x, c.y, c.z}; for (int k = 0; k < 3; k++) o[(y * W + x) * 3 + k] = sqrtf(sat(q[k] / 1.6f)) * 255 + hs(x, y, k + 9) * .99f;
  }
  FILE *f = fopen("build/sky.rgb", "wb"); fwrite(o, 1, W * H * 3, f); fclose(f); return 0;
}
