# Puts the pictures tools/wild.mjs takes onto one sheet: python -I wild.py <folder of raw pictures> <out, without ending>
# Leaves deeper in than what is round them lie in its shade; colour goes on a little way past every edge.
import sys
import numpy as np
from PIL import Image
from scipy import ndimage
src, out = sys.argv[1:3]; T = 512; D = np.zeros((T * 4, T * 4, 4), np.float32); N = np.zeros((T * 4, T * 4, 3), np.float32); N[...] = (0.5, 0.5, 1)
def small(a): k = a.shape[0] // T; return a.reshape(T, k, T, k, -1).mean((1, 3))
for i in range(16):
    d, n, z = (np.asarray(Image.open(f'{src}/{i}_{k}.png')).astype(np.float32) / 255 for k in 'dnz'); a = small(d[..., 3:]); s = np.maximum(a, 1e-4)
    col = small((d[..., :3] ** 2.2) * d[..., 3:]) / s; nor = small(n[..., :3] * n[..., 3:]) / s; dep = (small(z[..., :1] * z[..., 3:]) / s)[..., 0]; m = a[..., 0]
    # how much of what is near stands in front of it: once close by, once further round
    shade = 1.0
    for r, k, w in ((5, 9.0, 0.5), (18, 6.0, 0.58)): b = ndimage.gaussian_filter(dep * m, r) / np.maximum(ndimage.gaussian_filter(m, r), 1e-3); shade = shade * (1 - np.clip((b - dep) * k * (1 if i < 8 else 0.7), 0, w))
    col = np.clip(col * shade[..., None] * 1.12, 0, 1); ix = ndimage.distance_transform_edt(m < 0.6, return_distances=False, return_indices=True); col = col[ix[0], ix[1]]; nor = nor[ix[0], ix[1]]
    y, x = (i // 4) * T, (i % 4) * T; edge = np.ones((T, T), np.float32); edge[:3] = edge[-3:] = 0; edge[:, :3] = edge[:, -3:] = 0
    if 4 <= i < 8 and i != 7: edge[:3, 3:-3] = 1
    if i >= 7: edge[-3:, 3:-3] = 1
    D[y:y + T, x:x + T, :3] = col ** (1 / 2.2); D[y:y + T, x:x + T, 3] = m * edge; N[y:y + T, x:x + T] = nor
    print(i, 'covers', round(float((m > 0.5).mean()), 2), 'mean', (col[m > 0.5].mean(0)).round(3))
Image.fromarray((D * 255 + 0.5).clip(0, 255).astype(np.uint8), 'RGBA').save(out + '_d.webp', quality=86, method=6, exact=True); Image.fromarray((N * 255 + 0.5).clip(0, 255).astype(np.uint8), 'RGB').resize((T * 3, T * 3), Image.LANCZOS).save(out + '_n.webp', quality=88, method=6)
v = Image.new('RGBA', (T * 4, T * 4), (120, 130, 145, 255)); v.alpha_composite(Image.fromarray((D * 255).clip(0, 255).astype(np.uint8), 'RGBA')); v.convert('RGB').resize((1400, 1400), Image.LANCZOS).save(src + '/view.jpg', quality=90)
