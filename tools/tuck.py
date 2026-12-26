# Takes away the skin that clothes always cover, so it can never show through them.
#   python tools/tuck.py public/people [ids...]
# Triangles of body wholly under cloth are dropped from <id>.bin, and the parts of the skin
# picture that nothing points at any more are painted over with one plain tone.
import sys, os, json
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import binary_dilation

OUT, only = sys.argv[1], sys.argv[2:]; file = os.path.join(OUT, 'people.json'); PEOPLE = json.load(open(file)); R = 1.3
BARE = ('head', 'neck', 'jaw', 'hand', 'grip', 'tips', 'thumb')             # never touched: it is meant to be seen

def hits(o, d, tri, far):
    """Does a ray from each point meet any of these triangles within `far`?"""
    a, e1, e2 = tri[:, 0], tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]; out = np.zeros(len(o), bool)
    for i in range(0, len(o), 200):
        O, D = o[i:i + 200, None], d[i:i + 200, None]; h = np.cross(D, e2[None]); det = (h * e1[None]).sum(2); ok = np.abs(det) > 1e-12; inv = 1 / np.where(ok, det, 1)
        s = O - a[None]; u = (s * h).sum(2) * inv; q = np.cross(s, e1[None]); v = (q * D).sum(2) * inv; t = (q * e2[None]).sum(2) * inv
        out[i:i + 200] = (ok & (u >= 0) & (v >= 0) & (u + v <= 1) & (t > -1e-4) & (t < far)).any(1)
    return out

for who, meta in PEOPLE.items():
    if (only and who not in only) or not os.path.exists(os.path.join(OUT, who + '.bin')): continue
    raw = open(os.path.join(OUT, who + '.bin'), 'rb').read(); n, m = meta['verts'], meta['indices']
    P = np.frombuffer(raw, '<i2', n * 4).reshape(n, 4)[:, :3] / 32767 * R; M = np.frombuffer(raw, 'i1', n * 4, n * 8).reshape(n, 4)[:, :3] / 127.0; T = np.frombuffer(raw, '<u2', n * 2, n * 12).reshape(n, 2) / 65535
    B = np.frombuffer(raw, 'u1', n * 4, n * 16).reshape(n, 4); I = np.frombuffer(raw, '<u2', m, n * 24).reshape(-1, 3)
    M = M / np.maximum(np.linalg.norm(M, axis=1, keepdims=True), 1e-6); skin = (T[:, 0] < 0.5) & (T[:, 1] < 0.5); cloth = (T[:, 0] > 0.5) & (T[:, 1] < 0.75)
    names = [b['name'] for b in meta['bones']]; bare = np.array([any(k in names[j] for k in BARE) for j in B[:, 0]])
    C = P[I[cloth[I].all(1)]]; ask = np.where(skin & ~bare)[0]; under = np.zeros(n, bool); poke = hits(P[ask], -M[ask], C, 0.025); under[ask] = poke | hits(P[ask], M[ask], C, 0.08)
    # corners split along a texture seam are one corner; and the last ring inside a hem is kept
    key = np.unique(np.round(P * 4000).astype(int), axis=0, return_inverse=True)[1].ravel(); S = skin[I].all(1)
    for _ in range(2):
        open_ = np.zeros(key.max() + 1, bool); open_[key[skin & ~under]] = True; edge = open_[key[I]].any(1) & S; near = np.zeros(key.max() + 1, bool); near[key[I[edge]].ravel()] = True; under &= ~near[key]
    out_ = np.zeros(key.max() + 1, bool); out_[key[ask[poke]]] = True; drop = S & (under[I].all(1) | out_[key[I]].any(1)); J = I[~drop]
    out = raw[:n * 24] + J.astype('<u2').tobytes(); open(os.path.join(OUT, who + '.bin'), 'wb').write(out); meta['indices'] = int(J.size)
    f = os.path.join(OUT, who + '_d.webp'); im = Image.open(f).convert('RGBA'); use = Image.new('L', (1024, 1024)); dr = ImageDraw.Draw(use)
    for t in J[skin[J].all(1)]: dr.polygon([tuple(T[k] * 2048) for k in t], fill=255, outline=255)
    keep = binary_dilation(np.asarray(use) > 0, iterations=6); a = np.asarray(im).copy(); s = a[:1024, :1024]; s[~keep, :3] = np.median(s[keep][:, :3], axis=0).astype(np.uint8); Image.fromarray(a).save(f, quality=92, method=6, exact=True)
    print(who.ljust(8), 'skin outside its clothes at', int(poke.sum()), 'corners;', int(drop.sum()), 'of', int(S.sum()), 'triangles of skin gone;', round(100 * (~keep).mean()), '% of the picture plain')
json.dump(PEOPLE, open(file, 'w'), separators=(',', ':'))
