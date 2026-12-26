# Draws the washing that was never taken in: a sheet, a shirt, a pair of trousers and a towel,
# four to a picture, bleached, stained and frayed. The colour of each is given in the game.
#   python tools/washing.py public/tex/washing.webp
import sys
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter as blur, distance_transform_edt as away

S, K = 512, 3; r = np.random.default_rng(8)
field = lambda sy, sx: (lambda f: (f - f.mean()) / f.std())(blur(r.standard_normal((S, S)), (sy, sx), mode='wrap'))
def shape(*polys):
    i = Image.new('L', (S * K, S * K)); d = ImageDraw.Draw(i)
    for p in polys: d.polygon([(x * S * K, y * S * K) for x, y in p], fill=255)
    return np.asarray(i.resize((S, S), Image.LANCZOS)).astype(np.float32) / 255
def ink(lines, w):
    i = Image.new('L', (S * K, S * K)); d = ImageDraw.Draw(i)
    for l in lines: d.line([(x * S * K, y * S * K) for x, y in l], fill=255, width=int(w * K), joint='curve')
    return np.asarray(i.resize((S, S), Image.LANCZOS)).astype(np.float32) / 255
def side(p): return [(1 - x, y) for x, y in p]

SLEEVE = [(0.30, 0.44), (0.235, 0.50), (0.150, 0.93), (0.275, 0.955), (0.335, 0.66)]
LEG = [(0.27, 0.02), (0.505, 0.02), (0.505, 0.40), (0.455, 0.965), (0.265, 0.965)]
THINGS = [
    (shape([(0.03, 0.01), (0.97, 0.01), (0.965, 0.97), (0.035, 0.965)]), [[(0.03, 0.05), (0.97, 0.05)], [(0.03, 0.925), (0.97, 0.925)]], 0.9),
    (shape([(0.27, 0.015), (0.73, 0.015), (0.72, 0.50), (0.66, 0.70), (0.57, 0.735), (0.50, 0.70), (0.43, 0.735), (0.34, 0.70), (0.28, 0.50)], SLEEVE, side(SLEEVE)), [[(0.50, 0.02), (0.50, 0.70)], [(0.272, 0.045), (0.728, 0.045)], [(0.43, 0.735), (0.50, 0.665), (0.57, 0.735)], [(0.30, 0.45), (0.345, 0.69)], [(0.70, 0.45), (0.655, 0.69)], [(0.57, 0.44), (0.66, 0.44), (0.66, 0.55), (0.57, 0.55), (0.57, 0.44)], [(0.155, 0.89), (0.28, 0.915)], [(0.845, 0.89), (0.72, 0.915)]], 0.45),
    (shape(LEG, side(LEG)), [[(0.27, 0.075), (0.73, 0.075)], [(0.50, 0.02), (0.50, 0.40)], [(0.30, 0.08), (0.285, 0.19)], [(0.70, 0.08), (0.715, 0.19)], [(0.268, 0.93), (0.455, 0.93)], [(0.545, 0.93), (0.732, 0.93)]], 0.45),
    (shape([(0.10, 0.01), (0.90, 0.01), (0.89, 0.93), (0.11, 0.94)]), [[(0.10, 0.80), (0.90, 0.80)], [(0.10, 0.83), (0.90, 0.83)], [(0.10, 0.88), (0.90, 0.88)]], 0.7),
]
sheet = np.zeros((2 * S, 2 * S, 4), np.float32); yy, xx = np.mgrid[0:S, 0:S] / S
for n, (a, seams, torn) in enumerate(THINGS):
    # the lower edge has gone to threads, and there are holes
    inside = away(a > 0.5); wear = field(5, 5) * 0.6 + field(22, 1.6) * 0.7 + field(1.2, 1.2) * 0.25
    a = a * np.clip((inside - np.clip(yy - 0.42, 0, 1) * 30 * torn * np.clip(wear + 0.5, 0, 3)) * 0.6, 0, 1) * np.clip((2.55 + 0.5 * (1 - torn) - (field(9, 7) + field(2, 2) * 0.2)) * 7, 0, 1)
    fold = field(90, 9) * 0.55 + field(45, 20) * 0.4 + field(12, 14) * 0.25; fold += np.cos(xx * 6.283 * 5) * np.exp(-yy * 7) * 0.8          # gathered where it is pegged
    slope = np.gradient(blur(fold, 2), axis=1) * 9
    v = 0.80 + 0.085 * np.clip(fold, -2.2, 2.2) + 0.17 * np.clip(slope, -1, 1) + (np.indices((S, S)).sum(0) % 2 - 0.5) * 0.035 + r.standard_normal((S, S)) * 0.02
    line = ink(seams, 3.2); v = v * (1 - 0.34 * line) * (1 + 0.10 * np.roll(line, 3, 0)); v *= 1 - 0.22 * np.exp(-inside / 3.0)
    dirt = np.clip(field(50, 26) * 0.5 + field(14, 6) * 0.35 + (yy - 0.62) * 1.3 - 0.25, 0, 1.0)[..., None]; rust = np.clip(field(34, 4) * 0.8 - 1.0 - yy * 1.6, 0, 0.8)[..., None]
    c = np.repeat(v[..., None], 3, 2); c *= 1 - dirt * np.array([0.26, 0.33, 0.44]); c = c * (1 - rust * 0.6) + np.array([0.42, 0.24, 0.12]) * rust * 0.6
    y, x = divmod(n, 2); sheet[y * S:(y + 1) * S, x * S:(x + 1) * S] = np.dstack([np.clip(c, 0.02, 1), a])
Image.fromarray((sheet * 255).astype(np.uint8), 'RGBA').save(sys.argv[1], quality=88, method=6, exact=True); print(sys.argv[1])
