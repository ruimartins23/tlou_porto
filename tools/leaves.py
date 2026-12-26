# Sprays of leaves for the trees, laid out from scanned leaves (ambientCG LeafSet010 and
# LeafSet027, CC0): python leaves.py <folder of 010> <folder of 027> <out.webp>
# Four sprays on one sheet: three green, one turning. Each is a twig with side shoots, the
# leaves hung on it at the size a plane tree carries them, darker the further in they sit.
import sys, glob, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

def leaves(folder):
    col = np.asarray(Image.open(glob.glob(folder + '/*_Color.jpg')[0]).convert('RGB')).astype(np.float32)
    op = np.asarray(Image.open(glob.glob(folder + '/*_Opacity.jpg')[0]).convert('L'))
    lab, n = ndimage.label(ndimage.binary_closing(op > 100, iterations=2)); out = []
    for i, s in enumerate(ndimage.find_objects(lab)):
        if (lab[s] == i + 1).sum() < 4000: continue
        # the colour is carried a little way past the edge, so no black or white rim is left
        a = np.where(lab[s] == i + 1, op[s], 0).astype(np.uint8); c = col[s].copy(); ix = ndimage.distance_transform_edt(a < 235, return_distances=False, return_indices=True); c = c[ix[0], ix[1]]
        im = Image.fromarray(np.dstack([c.astype(np.uint8), a]), 'RGBA'); w, h = im.size; out.append(im)
    return out

green, turn = leaves(sys.argv[1]), leaves(sys.argv[2]); print(len(green), 'green,', len(turn), 'turning')
T, SS = 512, 2; N = T * SS; sheet = Image.new('RGBA', (T * 2, T * 2)); rnd = random.Random(41)

def hang(im, leaf, x, y, ang, size, shade, warm):
    k = size / leaf.height; l = leaf.resize((max(2, int(leaf.width * k * rnd.uniform(0.55, 1))), max(2, int(leaf.height * k))), Image.LANCZOS)
    a = np.asarray(l).astype(np.float32); h = a.shape[0]; fold = np.linspace(1.12, 0.86, a.shape[1])[None, :, None] if rnd.random() < 0.5 else np.linspace(0.86, 1.12, a.shape[1])[None, :, None]
    g = a[..., :3].mean(2, keepdims=True); a[..., :3] = np.clip((g + (a[..., :3] - g) * 0.72) * shade * fold * np.array(warm), 0, 255); l = Image.fromarray(a.astype(np.uint8), 'RGBA')
    # the foot of the stalk is what hangs on the twig
    pad = Image.new('RGBA', (h * 2 + l.width, h * 2 + l.width)); c = pad.width // 2; pad.paste(l, (c - l.width // 2, c - l.height)); pad = pad.rotate(math.degrees(ang), Image.BICUBIC)
    im.paste(Image.alpha_composite(im.crop(b := (int(x) - c, int(y) - c, int(x) - c + pad.width, int(y) - c + pad.height)), pad), b[:2])

for q in range(4):
    im = Image.new('RGBA', (N, N)); d = ImageDraw.Draw(im); spots = []; m = N / 2
    def shoot(x, y, a, l, w, depth):
        n = max(3, int(l / (N * 0.035)))
        for i in range(n):
            x2, y2 = x + math.sin(a) * l / n, y - math.cos(a) * l / n; d.line([x, y, x2, y2], fill=(74, 62, 44, 255), width=max(2, int(w * (1 - i / n * 0.6)))); x, y = x2, y2; a += rnd.uniform(-0.12, 0.12)
            if depth < 2 and i and rnd.random() < 0.8: shoot(x, y, a + rnd.choice([-1, 1]) * rnd.uniform(0.5, 1.15), l * rnd.uniform(0.35, 0.6), w * 0.6, depth + 1)
            for _ in range(2 if depth else 1): spots.append((x, y, a + rnd.choice([-1, 1]) * rnd.uniform(0.3, 1.7)))
        spots.append((x, y, a))
    for k in range(7): a = k * 0.8976 + rnd.uniform(-0.3, 0.3); shoot(m, m, a, N * rnd.uniform(0.30, 0.37), 9, 0)
    rnd.shuffle(spots); spots = [s for s in spots if math.hypot(s[0] - m, s[1] - m) > N * 0.06][:430]; print('spray', q, len(spots))
    for i, (x, y, a) in enumerate(spots):
        t = i / len(spots); old = rnd.random() < (0.10 if q < 3 else 0.6); size = N * rnd.uniform(0.085, 0.135)
        if math.hypot(x - m, y - m) + size > m * 0.99: continue
        hang(im, rnd.choice(turn if old else green), x, y, -a, size, 0.42 + 0.62 * t ** 0.8, (rnd.uniform(0.9, 1.1), 1, rnd.uniform(0.8, 1.1)))
    # past every edge the colour goes on, so smaller copies of the picture do not darken there
    a = np.asarray(im).copy(); ix = ndimage.distance_transform_edt(a[..., 3] < 200, return_distances=False, return_indices=True); al = a[..., 3].copy(); a = a[ix[0], ix[1]]; a[..., 3] = 255; rgb = Image.fromarray(a, 'RGBA').convert('RGB').resize((T, T), Image.LANCZOS); A = Image.fromarray(al).resize((T, T), Image.LANCZOS)
    rgb.putalpha(A); sheet.paste(rgb, ((q % 2) * T, (q // 2) * T)); print('covers', round(float((np.asarray(A) > 110).mean()), 2))
sheet.save(sys.argv[3], 'WEBP', quality=88, alpha_quality=95, exact=True)
v = Image.new('RGBA', sheet.size, (150, 170, 190, 255)); v.alpha_composite(sheet); v.convert('RGB').save(sys.argv[3].replace('.webp', '_look.jpg'), quality=90)
