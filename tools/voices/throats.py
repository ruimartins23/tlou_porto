"""The infected, from CC0 recordings (OpenGameArt): zombies.zip by artisticdude and
zombie-moans by Darsycho. Slowed, deepened and layered, into public/voice/throat.

  WORK/venv/bin/python -I tools/voices/throats.py WORK public/voice/throat
"""
import sys, os, numpy as np, soundfile as sf, scipy.signal as ss
W, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True); SR = 24000; rng = np.random.default_rng(7)
def read(f): x, sr = sf.read(os.path.join(W, 'zombie', f), always_2d=True); return ss.resample_poly(x.mean(1), SR, sr)
def z(n): return read(f'z1/zombies/zombie-{n}.wav')
def slow(x, r0, r1=None):      # played at r0 of its speed, sliding to r1
    r1 = r0 if r1 is None else r1; n = int(len(x) / ((r0 + r1) / 2)); p = np.cumsum(np.linspace(r0, r1, n)); return np.interp(p, np.arange(len(x)), x)
def mix(*parts): n = max(int(at * SR) + len(x) for x, g, at in parts); o = np.zeros(n); [o.__setitem__(slice(int(at * SR), int(at * SR) + len(x)), o[int(at * SR):int(at * SR) + len(x)] + x * g / (np.sqrt((x ** 2).mean()) + 1e-9)) for x, g, at in parts]; return o
def low(x, f): return ss.sosfilt(ss.butter(2, f, 'low', fs=SR, output='sos'), x)
def save(name, x, want):
    x = ss.sosfilt(ss.butter(2, 60, 'high', fs=SR, output='sos'), x); e = np.sqrt(np.convolve(x * x, np.ones(480) / 480, 'same')); on = np.where(e > e.max() * 0.04)[0]; x = x[on[0]:on[-1]].copy(); a, b = int(0.012 * SR), min(len(x) // 3, int(0.18 * SR)); x[:a] *= np.linspace(0, 1, a); x[-b:] *= np.linspace(1, 0, b) ** 1.5
    x *= want / np.sqrt((x ** 2).mean()); x = np.where(np.abs(x) > 0.6, np.sign(x) * (0.6 + 0.36 * np.tanh((np.abs(x) - 0.6) / 0.36)), x); sf.write(f'{OUT}/{name}.mp3', x.astype(np.float32), SR, format='MP3', subtype='MPEG_LAYER_III', compression_level=0.6); print(f'{name:8s} {len(x) / SR:.2f}s peak {np.abs(x).max():.2f} rms {np.sqrt((x ** 2).mean()):.3f}')
m = read('moans.ogg'); e = np.sqrt(np.convolve(m * m, np.ones(1200) / 1200, 'same')); on = e > e.max() * 0.05; edge = np.flatnonzero(np.diff(np.r_[0, on.astype(int), 0])); segs = [(a, b) for a, b in zip(edge[::2], edge[1::2]) if b - a > 0.9 * SR]; segs.sort(key=lambda s: s[0] - s[1])
moans = [slow(z(16), 0.78, 0.7), slow(z(17), 0.72), slow(z(18), 0.7, 0.62), slow(z(21), 0.74, 0.66)] + [slow(m[a:b], 0.86, 0.8) for a, b in segs[:3]]
for i, x in enumerate(moans): save(f'moan{i}', low(x, 4200), 0.11)
for i, n in enumerate((10, 12, 4, 5, 8, 13)): save(f'snarl{i}', mix((slow(z(n), 0.86), 1, 0), (slow(z(7), 0.6), 0.45, 0.02)), 0.17)
for i, (a, b, c) in enumerate(((9, 12, 17), (2, 10, 21), (14, 8, 16), (15, 12, 18))): save(f'roar{i}', mix((slow(z(a), 0.62, 0.86), 1, 0.1), (slow(z(b), 0.6, 0.95), 0.9, 0), (slow(z(c), 0.95, 0.8), 0.7, 0.32)), 0.2)
for i, (a, b) in enumerate(((20, 1), (22, 16), (19, 3), (1, 21))): save(f'die{i}', mix((slow(z(a), 0.84, 0.5), 1, 0), (slow(z(b), 0.6, 0.42), 0.5, 0.4)), 0.12)
