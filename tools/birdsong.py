"""Birds, cut from recordings in the public domain (CC0) from OpenGameArt: crow (crow-caw), gull (solo-seagull-
sound-effects), wings (large-wings-flap). Adds to public/sound and its list.json.

  python -I tools/birdsong.py DOWNLOADS public/sound
"""
import sys, json, numpy as np, soundfile as sf, scipy.signal as ss
D, OUT = sys.argv[1:3]; SR = 44100; LIST = json.load(open(f'{OUT}/list.json')); r = np.random.default_rng(5)
def read(p): x, sr = sf.read(f'{D}/{p}', always_2d=True); g = np.gcd(sr, SR); return ss.resample_poly(x.mean(1), SR // g, sr // g)
def band(x, lo=None, hi=None):
    if lo: x = ss.sosfiltfilt(ss.butter(3, lo, 'high', fs=SR, output='sos'), x)
    if hi: x = ss.sosfiltfilt(ss.butter(3, hi, 'low', fs=SR, output='sos'), x)
    return x
def speed(x, k): return np.interp(np.arange(0, len(x) - 1, k), np.arange(len(x)), x)
def fade(x, a=.012, b=.12): n, m = int(a * SR), int(b * SR); x = x.copy(); x[:n] *= np.linspace(0, 1, n); x[-m:] *= np.linspace(1, 0, m) ** 1.5; return x
def quiet(x, floor=.06):      # what is not the bird goes down
    e = np.sqrt(np.convolve(x * x, np.hanning(1800) / 900, 'same')); return x * np.clip((e / e.max() - floor) / floor, 0, 1) ** .7
def save(kind, i, x, peak):
    x = x * peak / np.abs(x).max(); sf.write(f'{OUT}/{kind}{i}.mp3', x.astype(np.float32), SR, format='MP3', subtype='MPEG_LAYER_III', compression_level=.5); LIST[kind] = max(LIST.get(kind, 0), i + 1); print(f'{kind}{i} {len(x) / SR:.2f}s')
at = lambda x, a, b: x[int(a * SR):int(b * SR)]
g = lambda k: band(read(f'gull/{k}.wav'), 650, 9500)
for i, x in enumerate([at(g('a2'), .1, 1.5), at(g('a3'), .05, .95), at(g('a4'), .05, .85), at(g('a5'), .05, 1.25), at(g('a6'), .25, .85), at(g('a1'), .55, 1.45), at(g('big2'), 2.2, 3.4)]): save('gull', i, fade(quiet(x)), .5)
c = quiet(band(read('crow/caw.wav'), 420, 8000), .1); gap = lambda s: np.zeros(int(s * SR))
save('crow', 0, fade(np.concatenate([c, gap(.16), speed(c, 1.03) * .9])), .5); save('crow', 1, fade(np.concatenate([speed(c, .94), gap(.2), speed(c, .97) * .85, gap(.18), c * .7])), .5); save('crow', 2, fade(speed(c, 1.08)), .5)
w = band(read('wings/x/wings_flap_large.flac'), 90, 11000); beats = [fade(at(w, a, a + .34), .01, .1) for a in (.0, 1.02, 2.08)]
for i in range(3):      # nine birds, each beating as fast as it can and then settling to it, going away
    o = np.zeros(int(2.7 * SR)); 
    for b in range(9):
        t, k = r.random() * .32, 1.75 + r.random() * .5
        for n in range(16):
            x = speed(beats[r.integers(3)], k * (1 + r.random() * .08)); j = int(t * SR); v = (0.55 + .45 * r.random()) * np.exp(-t * 1.25); m = min(len(x), len(o) - j)
            if m > 0: o[j:j + m] += x[:m] * v
            t += (.088 + .055 * min(1, n / 10)) * (.92 + r.random() * .16)
    save('wings', i, fade(band(o, 180), .005, .5), .6)
json.dump(LIST, open(f'{OUT}/list.json', 'w'))
