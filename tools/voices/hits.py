"""What a blow sounds like, from CC0 recordings by Independent.nu (OpenGameArt): "37 hits/punches"
and "35 wooden cracks/hits/destructions". A body with a plank on it, a body without one, and
the same thing from the inside, when the body is yours. Into public/voice/hit.

  WORK/venv/bin/python -I tools/voices/hits.py HITS_DIR WOOD_DIR public/voice/hit
"""
import sys, os, numpy as np, soundfile as sf, scipy.signal as ss
H, W, OUT = sys.argv[1:4]; os.makedirs(OUT, exist_ok=True); SR = 44100
def read(d, f):
    x, sr = sf.read(os.path.join(d, f + '.mp3.flac'), always_2d=True); x = x.mean(1); return x if sr == SR else ss.resample_poly(x, SR, sr)
def env(x, ms): n = int(SR * ms / 1000); return np.sqrt(np.convolve(x * x, np.ones(n) / n, 'same'))
def strike(x):                      # begin where it lands, not where the arm starts to move
    e = env(x, 3); pk = e.argmax(); a = pk
    while a > 0 and e[a] > e[pk] * .32 and pk - a < .014 * SR: a -= 1
    return x[max(0, a - int(.002 * SR)):]
def cut(x, hold, fall): n = int((hold + fall) * SR); x = np.pad(x[:n], (0, max(0, n - len(x)))); g = np.ones(n); m = int(fall * SR); g[-m:] = np.linspace(1, 0, m) ** 2; g[:44] = np.linspace(0, 1, 44); return x * g
def band(x, lo=None, hi=None):
    if lo: x = ss.sosfilt(ss.butter(2, lo, 'high', fs=SR, output='sos'), x)
    if hi: x = ss.sosfilt(ss.butter(2, hi, 'low', fs=SR, output='sos'), x)
    return x
def speed(x, r): return np.interp(np.arange(0, len(x) - 1, r), np.arange(len(x)), x)
def mix(*q): n = max(len(x) for x, _ in q); o = np.zeros(n); [o.__setitem__(slice(0, len(x)), o[:len(x)] + x / np.abs(x).max() * g) for x, g in q]; return o
def save(name, x, peak):
    x = band(x, 38); x = np.tanh(x / np.abs(x).max() * 1.25); x *= peak / np.abs(x).max(); sf.write(f'{OUT}/{name}.mp3', x.astype(np.float32), SR, format='MP3', subtype='MPEG_LAYER_III', compression_level=0.45)
    e = env(x, 3); F = np.abs(np.fft.rfft(x)) ** 2; f = np.fft.rfftfreq(len(x), 1 / SR); print(f'{name:8s} {len(x)/SR:.2f}s strike {1000*e.argmax()/SR:4.0f}ms  centre {(F*f).sum()/F.sum():5.0f}Hz  loudness {np.sqrt((x**2).mean()):.3f}')
body = lambda n, r=1: speed(strike(read(H, f'hit{n:02d}')), r); wood = lambda n, r=1: speed(strike(read(W, f'impactwood{n:02d}')), r)
for i, (b, br, w, wr) in enumerate(((21, .94, 10, .92), (22, .92, 14, .9), (28, .9, 12, .86), (25, .9, 11, .88), (17, .88, 10, .84), (30, .92, 14, .82))):
    save(f'plank{i}', mix((cut(band(body(b, br), hi=5200), .10, .20), 1), (cut(band(wood(w, wr), 260, 4200), .025, .075), .42)), .82)
for i, (b, r) in enumerate(((29, 1), (34, 1.05), (27, 1), (20, 1.06))): save(f'shot{i}', cut(band(body(b, r), hi=6500), .07, .16), .66)
for i, (b, r) in enumerate(((22, .8), (33, .84), (21, .8), (2, .86))): save(f'hurt{i}', cut(band(body(b, r), hi=1500), .10, .24), .74)
