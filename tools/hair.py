# Repaints the hair of the game's people.
#   python tools/hair.py <folder of MakeHuman hair, one folder each> public/people [ids...]
# The scans have a studio's light painted into them, in bands: dyed any lighter, those bands
# turn into patches. So only one thing is taken from a scan, which way the hair runs. Strands
# are combed along that, in locks, and the shine is left to whatever light there is.
import sys, os
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as blur, map_coordinates

SRC, OUT, only = sys.argv[1], sys.argv[2], sys.argv[3:]
N = 1024
# colour at the root and at its palest, how much single hairs differ, and how many have gone white
HAIR = {
    'beatriz': ('braid01', (56, 40, 29), (108, 79, 55), 1.0, 0.0),
    'amparo':  ('braid01', (88, 83, 77), (170, 163, 152), 1.0, 0.45),
    'amelia':  ('short02', (112, 106, 98), (190, 183, 171), 0.9, 0.35),
    'ines':    ('ponytail01', (30, 22, 18), (74, 53, 40), 1.0, 0.0),
}

def comb(noise, dx, dy, reach):
    """Every pixel becomes the average of the noise along the hair it lies on."""
    y0, x0 = np.mgrid[0:N, 0:N].astype(np.float32); out = noise.copy(); weight = 1.0
    for way in (1, -1):
        x, y, px, py = x0.copy(), y0.copy(), dx * way, dy * way
        for k in range(1, reach + 1):
            x += px; y += py; at = [y, x]; w = 0.5 + 0.5 * np.cos(np.pi * k / (reach + 1))
            out += w * map_coordinates(noise, at, order=1, mode='nearest'); weight += w
            i, j = np.clip(np.rint(y), 0, N - 1).astype(int), np.clip(np.rint(x), 0, N - 1).astype(int); nx, ny = dx[i, j], dy[i, j]
            s = np.where(nx * px + ny * py < 0, -1, 1); px, py = nx * s, ny * s
    return out / weight

def grade(v):                                    # flat spread, 0 to 1, whatever it was before
    v = v - blur(v, 40); v = v / np.sqrt(blur(v * v, 40) + 1e-9); return np.clip(0.5 + v * 0.22, 0, 1)

def paint(style, root, pale, spread, white, seed):
    im = Image.open(os.path.join(SRC, style, style + '_diffuse.png')).convert('RGBA'); a = np.asarray(im.resize((N, N), Image.LANCZOS)).astype(np.float32)
    L = np.log(a[..., 0] * 0.4 + a[..., 1] * 0.45 + a[..., 2] * 0.15 + 4)
    # which way it runs: across the strands the picture changes, along them it does not
    d = L - blur(L, 5); gy, gx = np.gradient(blur(d, 0.8)); A, B, wt = gx * gx - gy * gy, 2 * gx * gy, 1e-7; p = q = 0
    for s, k in ((7, 1.0), (18, 0.6), (44, 0.12), (110, 0.006)): p, q = p + k * blur(A, s), q + k * blur(B, s)
    t = 0.5 * np.arctan2(q, p) + np.pi / 2; dx, dy = np.cos(t).astype(np.float32), np.sin(t).astype(np.float32)
    r = np.random.default_rng(seed); field = lambda s: blur(r.standard_normal((N, N)).astype(np.float32), s) if s else r.standard_normal((N, N)).astype(np.float32)
    fine, lock, tone = grade(comb(field(0.5), dx, dy, 34)), grade(comb(field(2.4), dx, dy, 60)), grade(comb(field(7), dx, dy, 90))
    # folds stay a little darker than what lies on top of them, and that is all that is kept of the light
    fold = np.clip((blur(L, 9) - np.log(8)) / 1.6, 0, 1); own = np.clip((L - blur(L, 4)) * 0.5, -0.25, 0.25)
    k = np.clip((0.40 * fine + 0.36 * lock + 0.24 * tone - 0.5) * 1.35 * spread + 0.40 + 0.14 * fold + own * 0.45, 0, 1)[..., None]
    c = np.array(root, np.float32) * (1 - k) + np.array(pale, np.float32) * k
    c *= 1 + (tone[..., None] - 0.5) * np.array([1, 0, -1], np.float32) * min(0.10, 0.25 * (1 - root[2] / root[0]))      # some locks warmer than others
    if white: g = np.clip((comb(field(0.6), dx, dy, 70) * 9 - 1.2 + (tone - 0.5) * 2), 0, 1)[..., None] * white; c = c * (1 - g) + np.array((226, 222, 214), np.float32) * g
    # the relief: how far each point leans across its strand, and which way the strand runs (twice the angle, so that
    # up and down are the same thing). people.js lights the hair along that
    h = blur(lock * 1.0 + fine * 0.8, 0.6); gy, gx = np.gradient(h); lean = (gx * dy - gy * dx) * 4.2; n = np.dstack([lean / np.sqrt(1 + lean * lean), blur(np.cos(2 * t), 1.5), blur(np.sin(2 * t), 1.5)])
    # where the hair ends it ends strand by strand, not along a cut edge
    e = blur(a[..., 3] / 255, 2.2); al = np.where((e > 0.04) & (e < 0.96), np.clip(e + (0.6 * fine + 0.4 * lock - 0.5) * 1.1, 0, 1), e) * 255
    return np.dstack([np.clip(c, 0, 255), al]).astype(np.uint8), ((n * 0.5 + 0.5) * 255).astype(np.uint8)

for i, (who, (style, root, pale, spread, white)) in enumerate(HAIR.items()):
    if only and who not in only: continue
    c, n = paint(style, root, pale, spread, white, 11 + i)
    f = os.path.join(OUT, who + '_d.webp'); sheet = np.asarray(Image.open(f).convert('RGBA')).copy(); sheet[N:, :N] = c
    # brows go with the hair, a shade darker (they sit at 1280, 1536 and are 256 across)
    b = sheet[1536:1792, 1280:1536, :3].astype(np.float32); dark = np.array(root, np.float32) * (0.9 if not white else 1.0); sheet[1536:1792, 1280:1536, :3] = np.clip(dark * (0.85 + b.mean(2, keepdims=True) / 200), 0, 255).astype(np.uint8); Image.fromarray(sheet).save(f, quality=90, method=6, exact=True)
    f = os.path.join(OUT, who + '_n.webp'); sheet = np.asarray(Image.open(f).convert('RGB').resize((2 * N, 2 * N), Image.BICUBIC)).copy(); H = N; sheet[H:, :H] = np.asarray(Image.fromarray(n).resize((H, H), Image.LANCZOS)); Image.fromarray(sheet).save(f, quality=90, method=6)
    print(who, style, os.path.getsize(os.path.join(OUT, who + '_d.webp')) // 1024, 'KB +', os.path.getsize(f) // 1024, 'KB')
