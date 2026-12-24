"""Packs build/ into client/public/scene: two baked textures in two sizes, the sky, the floor relief and one model file."""
import json, os, struct
import numpy as np
from PIL import Image
OUT = '../../client/public/scene/'
os.makedirs(OUT, exist_ok=True)
def img(name, w, h): return Image.frombytes('RGB', (w, h), open(f'build/{name}.rgb', 'rb').read())
for name, q in (('moon', 80), ('warm', 80)):
    im = img(name, 4096, 2048)
    im.save(f'{OUT}{name}.webp', quality=q, method=6)
    im.resize((2048, 1024), Image.LANCZOS).save(f'{OUT}{name}-s.webp', quality=q, method=6)
img('sky', 2048, 640).save(f'{OUT}sky.webp', quality=96, method=6)
fl = json.load(open('build/floor.json')); S = int(17.9 * 104) + 6
img('floor', S, S).resize((1024, 1024), Image.LANCZOS).save(f'{OUT}floor.webp', quality=82, method=6)
# the ruins: weld corners that agree, then the same 16 bytes per vertex as the models
t = np.fromfile('build/world.tri', np.float32).reshape(-1, 12); t = t[t[:, 10].reshape(-1, 3).min(1).repeat(3) >= 0]
group = (t[:, 9] // 100).astype(int)
def weld(t, ids_):
    lo = t[:, :3].min(0); hi = float((t[:, :3] - lo).max())
    v = np.zeros((len(t), 8), np.uint16); v[:, :3] = np.round((t[:, :3] - lo) / hi * 65535); v[:, 3] = ids_
    v[:, 4] = np.round(t[:, 10] / 4096 * 65535); v[:, 5] = np.round(t[:, 11] / 2048 * 65535)
    n = np.zeros((len(t), 4), np.int8); n[:, :3] = np.round(t[:, 3:6] * 127); v[:, 6:8] = n.view(np.uint16)
    u, inv = np.unique(v, axis=0, return_inverse=True); inv = inv.ravel(); assert len(u) < 65536
    order = np.full(len(u), -1); nxt = 0; ids = []
    for i in inv:
        if order[i] < 0: order[i] = nxt; nxt += 1
        ids.append(order[i])
    vv = np.zeros_like(u); vv[order] = u
    print(len(vv), 'verts', len(ids) // 3, 'tris')
    return struct.pack('<II4f', len(vv), len(ids), *lo, hi) + vv.tobytes() + np.array(ids, np.uint16).tobytes()
# vertices of a table candle carry its number, so it can move with the table without being stretched
parts = {'ruins': weld(t[group == 0], 0 * group[group == 0]), 'table': weld(t[group > 0], np.maximum(group[group > 0] - 1, 0))}
for f in sorted(os.listdir('build')):
    if f.endswith('.m'): parts[f[:-2]] = open('build/' + f, 'rb').read()
head, body = {}, b''
for k, b in parts.items(): b += b'\0' * (-len(b) % 4); head[k] = [len(body), len(b)]; body += b
w = json.load(open('build/world.json')); js = json.dumps({'parts': head, 'flames': [[round(x, 3) for x in f] for f in w['flames']], 'pools': w['pools'], 'onTable': w['onTable'], 'floor': [-fl['a'][0], S / fl['s']]}).encode(); js += b' ' * (-len(js) % 4)
open(OUT + 'models.bin', 'wb').write(struct.pack('<I', len(js)) + js + body)
os.system(f'ls -la {OUT}')
