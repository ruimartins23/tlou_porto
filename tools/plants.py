# Long grass, vine shoots and scrub, laid out from scans (ambientCG Foliage001, 002, 007 and
# LeafSet017, 024, CC0):
#   python plants.py <folder holding the five sets> <the four tree sprays, leaves.webp> <out folder>
# grass.webp   2 x 2 clumps: green, turning, straw, gone to seed. Every blade is drawn along its
#              own bend with the colours of a scanned one, dark where it stands among the others.
# leaves.webp  4 x 2: the tree sprays on the left; on the right three lengths of vine and one of scrub.
# Nobody has scanned a vine leaf. An ivy leaf has the same veins, so the scan is drawn out to a
# vine's five toothed lobes, and turned the way vines turn: from the edge in, green along the veins.
import sys, glob, math, random
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

SRC, TREES, OUT = sys.argv[1:4]; T = 512; rnd = random.Random(77); npr = np.random.default_rng(77)

def scan(name, least):
    col = np.asarray(Image.open(glob.glob(f'{SRC}/{name}*/*_Color.jpg')[0]).convert('RGB')).astype(np.float32); op = np.asarray(Image.open(glob.glob(f'{SRC}/{name}*/*_Opacity.jpg')[0]).convert('L')).astype(np.float32)
    lab, n = ndimage.label(ndimage.binary_closing(op > 100, iterations=3)); out = []
    for i, s in enumerate(ndimage.find_objects(lab)):
        if (lab[s] == i + 1).sum() < least: continue
        a = np.where(lab[s] == i + 1, op[s], 0); ix = ndimage.distance_transform_edt(a < 235, return_distances=False, return_indices=True); out.append((col[s][ix[0], ix[1]], a))
    return out
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def finish(im):      # past every edge the colour goes on, so the smaller copies do not darken there
    a = np.asarray(im).copy(); ix = ndimage.distance_transform_edt(a[..., 3] < 200, return_distances=False, return_indices=True); al = Image.fromarray(a[..., 3]).resize((T, T), Image.LANCZOS)
    rgb = Image.fromarray(a[ix[0], ix[1]][..., :3]).resize((T, T), Image.LANCZOS).convert('RGBA'); rgb.putalpha(al); return rgb

# ------------------------------------------------------------------ grass
blades = []
for c, a in scan('Foliage001', 3000):
    rows = []
    for y in range(a.shape[0] - 1, -1, -1):      # from the foot up, three samples across
        x = np.flatnonzero(a[y] > 120)
        if len(x) > 3: l, r = x[0], x[-1]; rows.append([c[y, int(l + (r - l) * k)] for k in (0.2, 0.5, 0.8)])
    blades.append(ndimage.uniform_filter1d(np.array(rows), 9, axis=0))
heads = scan('Foliage002', 9000); strands = scan('Foliage007', 900); print(len(blades), 'blades,', len(heads), 'heads,', len(strands), 'strands')
STRAW = np.array([148, 138, 104.])

def clump(n, lush, seeds, tall):
    N = T * 3; im = Image.new('RGBA', (N, N)); d = ImageDraw.Draw(im); todo = []
    for i in range(n): todo.append(('b', rnd.random()))
    for i in range(seeds): todo.append(('s', 0.25 + rnd.random() * 0.75))
    for kind, front in sorted(todo, key=lambda k: k[1]):
        off = max(-0.25, min(0.25, rnd.gauss(0, 0.12))); x, y = N * (0.5 + off), N * 1.0; a = off * 2.1 + rnd.gauss(0, 0.15); shade = 0.60 + 0.44 * front
        if kind == 'b':
            src = rnd.choice(blades); dry = min(1, max(0, rnd.gauss(1 - lush, 0.28))); L = N * tall * (0.38 + 0.6 * rnd.random() ** 0.8) * (0.82 + 0.18 * front); bend = (1 if a + rnd.gauss(0, 0.25) > 0 else -1) * abs(rnd.gauss(0.55, 0.55)); w = N * rnd.uniform(0.0034, 0.0066); S = 26; X, Y, A = x, y, a
            for go in range(6):      # none may run off the side of the picture: it would be cut there
                pts = []; x, y, a = X, Y, A
                for s in range(S + 1): t = s / S; pts.append((x, y, a, w * (1 - t ** 2.2) * (0.75 + 0.6 * t if t < 0.4 else 0.99) + 0.9)); g = a + bend * t * t * 1.5; x += math.sin(g) * L / S; y -= math.cos(g) * L / S; a += bend / S * 0.6
                if all(N * 0.015 < q[0] < N * 0.985 for q in pts): break
                if go % 2: L *= 0.8
                else: bend = -bend * 0.7; A *= 0.5
            else: continue
            flip = rnd.random() < 0.5; tone = rnd.uniform(0.86, 1.16)
            for s in range(S):
                (x0, y0, a0, w0), (x1, y1, a1, w1) = pts[s], pts[s + 1]; t = s / S; row = src[int(t * 0.96 * (len(src) - 1))]; up = 1 - y0 / N; sh = shade * (0.50 + 0.50 * float(smooth(0, 0.34, up))) * tone
                for k in range(3):
                    c = row[2 - k if flip else k]; g = c.mean(); c = c * np.array([1.05, 0.98, 0.9]); q = min(1, dry + 0.55 * max(0, t - 0.55)); c = c * (1 - q) + STRAW * (0.45 + 0.55 * g / 95) * q; c = np.clip(c * sh * (0.88, 1.06, 0.96)[k], 0, 255)
                    e0, e1 = (k / 3 - 0.5) * 2, ((k + 1) / 3 - 0.5) * 2; nx, ny = math.cos(a0), math.sin(a0); mx, my = math.cos(a1), math.sin(a1)
                    d.polygon([(x0 + nx * w0 * e0, y0 + ny * w0 * e0), (x0 + nx * w0 * e1, y0 + ny * w0 * e1), (x1 + mx * w1 * e1, y1 + my * w1 * e1), (x1 + mx * w1 * e0, y1 + my * w1 * e0)], fill=(*[int(v) for v in c], 255))
        else:
            c, al = rnd.choice(heads); L = N * rnd.uniform(0.62, 0.94); k = L / c.shape[0]; h = np.linspace(1, 0, c.shape[0])[:, None, None]; px = np.dstack([np.clip(c * 1.12 * shade * (0.4 + 0.6 * smooth(0, 0.4, h)), 0, 255), np.clip(al * 1.2, 0, 255)]).astype(np.uint8)
            g = Image.fromarray(px, 'RGBA').resize((max(3, int(c.shape[1] * k * 1.25)), int(L)), Image.LANCZOS); R = int(L * 1.05); pad = Image.new('RGBA', (R * 2, R * 2)); foot = np.flatnonzero(al[-12:].max(0) > 100).mean() / al.shape[1] * g.width; pad.paste(g, (int(R - foot), R - g.height)); pad = pad.rotate(-math.degrees(a * 0.8), Image.BICUBIC)
            if abs(x - N / 2) + abs(math.sin(a * 0.8)) * L > N * 0.47: continue
            full = Image.new('RGBA', (N, N)); full.paste(pad, (int(x) - R, int(y) - R)); im.alpha_composite(full); d = ImageDraw.Draw(im)
    o = finish(im); print('grass covers', round(float((np.asarray(o)[..., 3] > 110).mean()), 2)); return o

sheet = Image.new('RGBA', (T * 2, T * 2))
for q, o in enumerate([clump(270, 0.86, 0, 0.74), clump(250, 0.5, 2, 0.88), clump(230, 0.12, 4, 0.92), clump(160, 0.3, 10, 0.7)]): sheet.paste(o, ((q % 2) * T, (q // 2) * T))
sheet.save(OUT + '/grass.webp', 'WEBP', quality=88, alpha_quality=95, exact=True)

# ------------------------------------------------------------------ vine leaves
TH = np.radians([0, 13, 27, 50, 63, 78, 104, 124, 150, 168, 180]); RR = np.array([1, 0.9, 0.74, 0.95, 0.80, 0.66, 0.80, 0.70, 0.60, 0.40, 0.13])
def recut(c, a, seed):
    r0 = np.random.default_rng(seed); h, w = a.shape; ys, xs = np.nonzero(a > 128); foot = xs[ys > ys.max() - h * 0.06].mean(); cy, cx = ys.max() - h * 0.13, foot      # where the veins meet
    ang = np.linspace(-math.pi, math.pi, 720, endpoint=False); reach = np.zeros(720)
    for i, t in enumerate(ang):
        k = np.arange(2, max(h, w)); X, Y = (cx + np.sin(t) * k).astype(int), (cy - np.cos(t) * k).astype(int); ok = (X >= 0) & (X < w) & (Y >= 0) & (Y < h); ins = np.zeros(len(k), bool); ins[ok] = a[Y[ok], X[ok]] > 128; reach[i] = k[ins].max() if ins.any() else 3
    reach = ndimage.uniform_filter1d(ndimage.minimum_filter1d(reach, 5, mode='wrap'), 9, mode='wrap'); M = 460; R = M * 0.47; yy, xx = np.mgrid[0:M, 0:M].astype(np.float32); dx, dy = xx - M / 2, M * 0.60 - yy; r = np.hypot(dx, dy); th = np.arctan2(dx, dy); side = np.where(th < 0, r0.uniform(0.93, 1.05), 1.0)
    edge = np.interp(np.abs(th), TH * r0.uniform(0.96, 1.04), RR) * side; saw = (np.abs(th) * 7.2 + r0.uniform(0, 1)) % 1; edge = edge * (1 - 0.085 * saw * (np.abs(th) < 2.75)) + 0.02 * np.sin(th * 9 + seed); e = r / (R * edge)
    s = e * np.interp(th, ang, reach) * 0.94; sx, sy = cx + np.sin(th) * s, cy - np.cos(th) * s; col = np.dstack([ndimage.map_coordinates(c[..., k], [sy, sx], order=1, mode='nearest') for k in range(3)]); al = np.clip((1 - e) * R * edge / 1.6 + 0.5, 0, 1) * 255; return col, al, np.clip(e, 0, 1.2)
ivy = sorted(scan('LeafSet017', 60000), key=lambda l: -l[1].size); base = [recut(c, a, 5 + i) for i, (c, a) in enumerate(ivy[:5])]; print(len(ivy), 'ivy leaves')
G, Y, O, C, B = [np.array(v, float) for v in ([100, 116, 54], [190, 156, 62], [180, 106, 46], [132, 42, 38], [112, 78, 48])]

def turned(kind):
    c, al, e = rnd.choice(base); g = c.mean(2); soft = ndimage.gaussian_filter(g, 26); d = np.clip(g / np.maximum(soft, 20), 0.6, 1.6); vein = smooth(1.02, 1.30, d); n = ndimage.zoom(npr.random((7, 7)), 460 / 7, order=3)[:460, :460] - 0.5; fine = 1 + (ndimage.gaussian_filter(npr.random(g.shape), 1.6) - 0.5) * 0.5; t = rnd.random()
    far = e + n * 0.75 - vein * 0.35; a = {'green': (1.15 - 0.35 * t, 1.6, 2), 'gold': (0.25 + 0.5 * t, 1.05 + 0.4 * t, 2), 'red': (0.05 + 0.25 * t, 0.35 + 0.4 * t, 0.42 + 0.75 * t)}[kind]
    out = G * rnd.uniform(0.86, 1.12)
    for col, at in zip((Y, O, C), a): m = smooth(at - 0.28, at + 0.28, far)[..., None]; out = out * (1 - m) + col * m
    m = smooth(0.98, 1.16, e + n * 0.5)[..., None] * rnd.random(); out = out * (1 - m) + B * m; out = out * (0.55 + 0.45 * d[..., None]) * (1 - vein[..., None] * 0.30) + np.array([176, 170, 108.]) * vein[..., None] * 0.30
    return Image.fromarray(np.dstack([np.clip(out * fine[..., None], 0, 255), al]).astype(np.uint8), 'RGBA')

def lay(im, leaf, x, y, ang, size, shade, squash):      # by the foot of its stalk, tip pointing along `ang` (0 = up)
    l = leaf.resize((max(2, int(size * squash)), int(size)), Image.LANCZOS); a = np.asarray(l).astype(np.float32).copy(); f = np.linspace(1.14, 0.86, a.shape[1]); f = np.where(np.arange(len(f)) < len(f) / 2, f.max(), f.min()) * 0.5 + f * 0.5; f = f if rnd.random() < 0.5 else f[::-1]; a[..., :3] = np.clip(a[..., :3] * shade * f[None, :, None], 0, 255); l = Image.fromarray(a.astype(np.uint8), 'RGBA'); R = int(size * 1.2); pad = Image.new('RGBA', (R * 2, R * 2)); pad.paste(l, (R - l.width // 2, R - int(size * 0.62))); pad = pad.rotate(-math.degrees(ang), Image.BICUBIC)
    N = im.width; full = Image.new('RGBA', (N, N)); full.paste(pad, (int(x) - R, int(y) - R)); im.alpha_composite(full)

def bunch(im, x, y, size, shade):      # what nobody picked: small, dark, half of it raisins
    d = ImageDraw.Draw(im); d.line([x, y - size * 0.18, x, y + size * 0.5], fill=(84, 66, 40, 255), width=5); g = []
    for i in range(46): t = rnd.random() ** 0.8; w = size * 0.24 * (1 - t * 0.78); g.append((rnd.random(), x + rnd.uniform(-w, w), y + t * size * 0.9, size * rnd.uniform(0.042, 0.066)))
    for z, gx, gy, r in sorted(g): k = shade * (0.45 + 0.65 * z); d.ellipse([gx - r, gy - r, gx + r, gy + r], fill=(int(38 * k), int(26 * k), int(46 * k), 255)); d.ellipse([gx - r * 0.72, gy - r * 0.8, gx + r * 0.6, gy + r * 0.45], fill=(int(62 * k), int(48 * k), int(78 * k), 255)); d.ellipse([gx - r * 0.45, gy - r * 0.62, gx + r * 0.05, gy - r * 0.12], fill=(int(118 * k), int(108 * k), int(134 * k), 255))

def vine(mix, grapes):
    N = T * 2; im = Image.new('RGBA', (N, N)); d = ImageDraw.Draw(im); spots = []
    for k in range(6):      # canes: up from the wire, then over with their own weight
        x, y = N * (0.5 + rnd.uniform(-0.24, 0.24)), N * rnd.uniform(0.62, 0.80); a = (k - 2.5) * 0.36 + rnd.gauss(0, 0.15); L = N * rnd.uniform(0.5, 0.72); S = 22; way = 1 if a > 0 else -1
        for s in range(S):
            x2, y2 = x + math.sin(a) * L / S, y - math.cos(a) * L / S; d.line([x, y, x2, y2], fill=(96, 70, 44, 255), width=max(3, int(8 * (1 - s / S * 0.7)))); x, y = x2, y2; a += way * (0.045 + 0.09 * s / S) + rnd.gauss(0, 0.05)
            if s % 2 == 0: spots.append((x, y))
    for i in range(70): t, r = rnd.random() * 6.283, math.sqrt(rnd.random()) * N * 0.38; spots.append((N * 0.5 + math.cos(t) * r * 1.04, N * 0.45 + math.sin(t) * r * 0.96))
    rnd.shuffle(spots); hung = 0
    for i, (x, y) in enumerate(spots):
        t = i / len(spots); size = N * rnd.uniform(0.135, 0.215); ang = math.pi + rnd.gauss(0, 0.62)      # they hang tip down, one over the next, like tiles
        if t > 0.55 and hung < grapes and abs(x - N / 2) < N * 0.27 and 0.35 * N < y < 0.62 * N: bunch(im, x, y, N * rnd.uniform(0.20, 0.25), 0.5 + 0.5 * t); hung += 1
        tx, ty = x + math.sin(ang) * size * 0.6, y - math.cos(ang) * size * 0.6
        if not (N * 0.09 < tx < N * 0.91 and N * 0.09 < ty < N * 0.92 and N * 0.1 < x < N * 0.9 and N * 0.07 < y < N * 0.9): continue
        fx, fy = x + rnd.uniform(-1, 1) * N * 0.03, y - N * 0.03; ImageDraw.Draw(im).line([fx, fy, x, y], fill=(120, 74, 52, 255), width=3); lay(im, turned(rnd.choices(('green', 'gold', 'red'), mix)[0]), x, y, ang, size, 0.40 + 0.66 * t ** 0.8, rnd.uniform(0.62, 1))
    o = finish(im); print('vine covers', round(float((np.asarray(o)[..., 3] > 110).mean()), 2)); return o

def scrub():
    N = T * 2; im = Image.new('RGBA', (N, N)); d = ImageDraw.Draw(im); m = N / 2; spots = []; small = []
    for c, a in scan('LeafSet024', 6000): k = c.mean(2, keepdims=True); c = (k + (c - k) * 0.72) * np.array([0.80, 0.80, 0.86]); small.append(Image.fromarray(np.dstack([np.clip(c, 0, 255), a]).astype(np.uint8), 'RGBA').resize((130, int(130 * a.shape[0] / a.shape[1])), Image.LANCZOS))
    def shoot(x, y, a, l, w, depth):
        n = max(3, int(l / (N * 0.03)))
        for i in range(n):
            x2, y2 = x + math.sin(a) * l / n, y - math.cos(a) * l / n; d.line([x, y, x2, y2], fill=(82, 62, 44, 255), width=max(2, int(w * (1 - i / n * 0.6)))); x, y = x2, y2; a += rnd.uniform(-0.14, 0.14)
            if depth < 2 and i and rnd.random() < 0.7: shoot(x, y, a + rnd.choice([-1, 1]) * rnd.uniform(0.4, 1.0), l * rnd.uniform(0.35, 0.62), w * 0.6, depth + 1)
            for s in (-1, 1): spots.append((x, y, a + s * rnd.uniform(0.5, 1.3)))
        spots.append((x, y, a))
    for k in range(8): shoot(m, m, k * 0.785 + rnd.uniform(-0.3, 0.3), N * rnd.uniform(0.30, 0.36), 8, 0)
    rnd.shuffle(spots); spots = spots[:760]
    for i, (x, y, a) in enumerate(spots):
        size = N * rnd.uniform(0.045, 0.078)
        if math.hypot(x - m, y - m) + size > m * 0.97: continue
        l = rnd.choice(small); dry = rnd.random() < 0.13; k = size / l.height; l = l.resize((max(2, int(l.width * k * rnd.uniform(0.5, 1))), int(size)), Image.LANCZOS); p = np.asarray(l).astype(np.float32).copy(); p[..., :3] = np.clip(p[..., :3] * (0.42 + 0.72 * (i / len(spots)) ** 0.8) * np.array((1.45, 1.02, 0.72) if dry else (rnd.uniform(0.86, 1.16), 1, rnd.uniform(0.8, 1.1))), 0, 255); l = Image.fromarray(p.astype(np.uint8), 'RGBA')
        R = int(size * 1.3); pad = Image.new('RGBA', (R * 2, R * 2)); pad.paste(l, (R - l.width // 2, R - l.height)); pad = pad.rotate(-math.degrees(a), Image.BICUBIC); full = im.crop((int(x) - R, int(y) - R, int(x) + R, int(y) + R)); full.alpha_composite(pad); im.paste(full, (int(x) - R, int(y) - R))
    o = finish(im); print('scrub covers', round(float((np.asarray(o)[..., 3] > 110).mean()), 2)); return o

old = Image.open(TREES).convert('RGBA'); assert old.size[1] == T * 2; sheet = Image.new('RGBA', (T * 4, T * 2)); sheet.paste(old.crop((0, 0, T * 2, T * 2)), (0, 0))
for q, o in enumerate([vine((6, 3, 0.4), 2), vine((1.5, 6, 1.5), 1), vine((0.6, 2, 6), 2), scrub()]): sheet.paste(o, (T * 2 + (q % 2) * T, (q // 2) * T))
sheet.save(OUT + '/leaves.webp', 'WEBP', quality=90, alpha_quality=95, exact=True)
