# python tools/marks.py marks.png public/tex/marks.webp
# Carries the colour of the paint out past its own edge, so that nothing dark rims it when it is drawn small.
import sys
import numpy as np
from PIL import Image

a = np.asarray(Image.open(sys.argv[1]).convert('RGBA')).astype(np.float32); al = a[..., 3:] / 255
def spread(c, w):
    if c.shape[0] == 1: return c / np.maximum(w, 1e-6)
    f = lambda z: z.reshape(z.shape[0] // 2, 2, z.shape[1] // 2, 2, -1).sum((1, 3))
    up = spread(f(c), f(w)).repeat(2, 0).repeat(2, 1); return np.where(w > 0.35, c / np.maximum(w, 1e-6), np.where(w > 0, (c + up * 0.35) / (w + 0.35), up))
out = np.concatenate([spread(a[..., :3] * al, al), a[..., 3:]], -1).clip(0, 255).astype(np.uint8)
Image.fromarray(out, 'RGBA').save(sys.argv[2], quality=86, method=6, exact=True)
if len(sys.argv) > 3:
    bg = Image.new('RGBA', (2048, 2048), (142, 128, 104, 255)); bg.alpha_composite(Image.fromarray(out, 'RGBA')); bg.convert('RGB').resize((1400, 1400)).save(sys.argv[3], quality=88)
