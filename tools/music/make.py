"""The music, worked out string by string into public/music. Nothing in it is a recording.

  WORK/venv/bin/python tools/music/make.py public/music [piece…]

A guitarra portuguesa (steel courses in pairs, bright, with that slow wide vibrato), a
nylon guitar under it, a few bowed strings, and for when you are hunted, skins and iron.
"""
import sys, os, numpy as np, soundfile as sf, scipy.signal as ss
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True); SR = 44100; rng = np.random.default_rng(1910)
STEP = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)
def hz(n): i = 2 if n[1] in '#b' else 1; return 440 * 2 ** ((STEP[n[0]] + {'#': 1, 'b': -1}.get(n[1:i], 0) + 12 * (int(n[i:]) - 4) - 9) / 12)
def filt(x, f, kind='low', n=2): return ss.sosfilt(ss.butter(n, f, kind, fs=SR, output='sos'), x)

# ---- one string, plucked: a burst of noise going round a loop as long as the note -----------
def string(f, dur, vel=0.7, bright=0.5, ring=3.5, where=0.17):     # ring: seconds to silence for the E above middle C; higher notes are shorter
    n = int(dur * SR); N = SR / f - 1; i = int(N) - 1; d = N - i; h = [-(d - 1) * (d - 2) * (d - 3) / 6, d * (d - 2) * (d - 3) / 2, -d * (d - 1) * (d - 3) / 2, d * (d - 1) * (d - 2) / 6]     # the note falls between two samples: interpolate
    b = 0.5 * (1 - bright); a = np.zeros(i + 7); g = 10 ** (-3 / (f * ring * (330 / f) ** 0.5)); loop = np.convolve(h, [b / 2, 1 - b, b / 2]) * g; a[0] = 1; a[i:i + len(loop)] -= loop
    p = int(SR / f); x = np.zeros(n); e = filt(rng.standard_normal(p + 60), min(9000, 900 + 7500 * vel * bright), n=1)[60:]; e -= e.mean(); x[:p] = e[:n] / (np.abs(e).max() + 1e-9); k = max(1, int(where * p)); y = x.copy(); y[k:] -= 0.92 * x[:-k]; y = ss.lfilter([1], a, y); t = np.arange(n) / SR; end = min(n, int(0.09 * SR)); y[-end:] *= np.linspace(1, 0, end) ** 2; return y * vel
def shake(x, cents, rate=5.3, after=0.32): t = np.arange(len(x)) / SR; m = np.clip((t - after) / 0.4, 0, 1) * cents * np.sin(2 * np.pi * rate * (t - after)); return np.interp(np.cumsum(2 ** (m / 1200)), np.arange(len(x)), x)
def guitarra(n, dur, vel=0.7, vib=9):       # two strings to every note; the low courses an octave apart
    f = hz(n); long = dur + 1.4; a = string(f, long, vel, 0.86, 6.8, 0.12); b = string(f * 2 ** (3.2 / 1200) * (2 if f < 240 else 1), long, vel * (0.6 if f < 240 else 0.9), 0.86, 6.2, 0.12); k = int(0.004 * SR); a[k:] += b[:-k]; return shake(a, vib if dur > 0.7 else 0)
def viola(n, dur, vel=0.5): return string(hz(n), dur + 1.1, vel, 0.42, 3.4, 0.24)
def bowed(n, dur, vel=0.4, players=3, dark=1800, swell=0.45):
    f = hz(n); m = int((dur + 0.7) * SR); t = np.arange(m) / SR; o = np.zeros(m)
    for _ in range(players): v = 2 ** ((np.clip(t - 0.4, 0, 1) * 11 * np.sin(2 * np.pi * (4.9 + rng.random() * 0.8) * t + rng.random() * 6) + rng.normal(0, 4) + 5 * np.sin(2 * np.pi * 0.31 * t + rng.random() * 6)) / 1200); ph = np.cumsum(f * v) / SR + rng.random(); o += 2 * (ph % 1) - 1
    o = filt(o, dark, n=2) + 0.05 * filt(rng.standard_normal(m), (900, 3200), 'band'); o += 0.7 * filt(o, (240, 420), 'band', 1) + 0.4 * filt(o, (900, 1300), 'band', 1); env = np.minimum(1, t / (swell * dur + 0.05)) ** 1.4 * np.clip((dur + 0.6 - t) / 0.75, 0, 1); return o * env * vel / players
def skin(f, vel, dur=0.9, slack=0.55): t = np.arange(int(dur * SR)) / SR; s = np.sin(2 * np.pi * np.cumsum(f * (slack + (1 - slack) * np.exp(-t * 0.1) + 0.9 * np.exp(-t * 34))) / SR) * np.exp(-t * 5.2); return (s + 0.25 * filt(rng.standard_normal(len(t)), 900) * np.exp(-t * 42)) * vel
def iron(f, vel, dur=2.2): t = np.arange(int(dur * SR)) / SR; return sum(np.sin(2 * np.pi * f * r * t + rng.random() * 6) * np.exp(-t * k) * g for r, k, g in ((1, 2.2, 1), (2.76, 3.4, 0.6), (5.4, 6, 0.35), (8.93, 9, 0.18))) * vel * 0.4

# ---- the room it is played in, and the desk -----------------------------------------------
class Tape:
    def __init__(s, sec): s.d = {}; s.n = int((sec + 6) * SR)
    def put(s, bus, x, at, pan=0.0, g=1.0): a = max(0, int(at * SR)); L = s.d.setdefault(bus, np.zeros((2, s.n))); x = x[:s.n - a] * g; L[0, a:a + len(x)] += x * np.cos((pan + 1) * np.pi / 4); L[1, a:a + len(x)] += x * np.sin((pan + 1) * np.pi / 4)
def body(x, peaks): return x + sum(g * ss.sosfilt(ss.butter(1, (f * 0.86, f * 1.16), 'band', fs=SR, output='sos'), x) for f, g in peaks)
def room(x, sec=2.6, wet=0.28, pre=0.024):
    n = int(sec * SR); t = np.arange(n) / SR; o = x.copy()
    for c in (0, 1): h = filt(rng.standard_normal(n), 5200, n=1) * np.exp(-6.9 * t / sec); h[:int(pre * SR)] = 0; h /= np.sqrt((h ** 2).sum()); o[c] += wet * filt(ss.fftconvolve(x[c] * 0.75 + x[1 - c] * 0.25, h)[:x.shape[1]], 160, 'high', 1)
    return o
WOOD = { 'gp': ((280, 0.9), (520, 0.7), (1150, 0.5), (2400, 0.35)), 'vi': ((105, 1.1), (210, 0.8), (430, 0.4)) }
def finish(name, T, sec, loop=False, rms=0.09, sec_room=2.6, wet=0.28, fade=2.5):
    m = 0
    for bus, x in T.d.items(): m = m + np.stack([body(c, WOOD.get(bus, ())) for c in x])
    m = room(m, sec_room, wet); n = int(sec * SR)
    if loop: tail = m[:, n:n + int(5 * SR)]; m = m[:, :n].copy(); m[:, :tail.shape[1]] += tail[:, :n]       # what is still ringing at the end is there at the beginning
    else: m = m[:, :n].copy(); k = int(fade * SR); m[:, -k:] *= np.linspace(1, 0, k) ** 1.5
    m = np.stack([filt(c, 38, 'high') for c in m]); m *= rms / np.sqrt((m ** 2).mean()); m = np.where(np.abs(m) > 0.62, np.sign(m) * (0.62 + 0.33 * np.tanh((np.abs(m) - 0.62) / 0.33)), m)
    f = f'{OUT}/{name}.mp3'; sf.write(f, m.T.astype(np.float32), SR, format='MP3', subtype='MPEG_LAYER_III', compression_level=0.55); print(f'{name:8s} {sec:5.1f}s peak {np.abs(m).max():.2f} rms {np.sqrt((m ** 2).mean()):.3f} {os.path.getsize(f) // 1024} kB', flush=True)

# ---- what is played -------------------------------------------------------------------------
# The tune: sixteen bars in A minor, the first eight going down the stairs and the second
# looking at the river.
TUNE = [[('E5', 1.5), ('D5', .5), ('C5', 1), ('B4', .5), ('C5', .5)], [('A4', 3), (None, .5), ('A4', .25), ('B4', .25)], [('D5', 1.5), ('C5', .5), ('B4', 1), ('A4', .5), ('B4', .5)], [('G#4', 3), ('G#4', .5), ('A4', .5)],
  [('F5', 1.5), ('E5', .5), ('D5', 1), ('C5', .5), ('D5', .5)], [('E5', 2), ('C5', 1), ('A4', 1)], [('B4', 1), ('C5', .5), ('B4', .5), ('A4', .5), ('G#4', .5), ('F4', .5), ('G#4', .5)], [('A4', 4)],
  [('G5', 1.5), ('E5', .5), ('G5', 1), ('A5', .5), ('G5', .5)], [('F5', 1), ('D5', 2), ('B4', .5), ('D5', .5)], [('A5', 1.5), ('G5', .5), ('F5', 1), ('E5', .5), ('F5', .5)], [('E5', 3), ('E5', .5), ('F5', .5)],
  [('D5', .5), ('E5', .5), ('F5', 1), ('A5', 1), ('F5', 1)], [('E5', 1.5), ('D5', .5), ('C5', 1), ('A4', 1)], [('B4', .5), ('C5', .5), ('D5', .5), ('C5', .5), ('B4', 1), ('G#4', 1)], [('A4', 4)]]
CH = { 'Am': ('A2', 'E3', 'A3', 'C4', 'E4'), 'E7': ('E2', 'B2', 'G#3', 'D4', 'E4'), 'Dm': ('D3', 'A2', 'A3', 'D4', 'F4'), 'C': ('C3', 'G2', 'G3', 'C4', 'E4'), 'G': ('G2', 'D3', 'G3', 'B3', 'D4'), 'F': ('F2', 'C3', 'A3', 'C4', 'F4'), 'A': ('A2', 'E3', 'A3', 'C#4', 'E4'), 'G7': ('G2', 'D3', 'F3', 'B3', 'D4') }
SONG = ['Am', 'Am', 'E7', 'E7', 'Dm', 'Am', 'E7', 'Am', 'C', 'G', 'F', 'C', 'Dm', 'Am', 'E7', 'Am']
def sing(T, bars, bpm, at=0, vel=0.62, pan=-0.12, orn=0.5, up=0, bus='gp', play=guitarra):
    b = 60 / bpm; t = at
    for i, bar in enumerate(bars):
        u = i * 4 * b + at
        for n, d in bar:
            if n:
                m = n[:-1] + str(int(n[-1]) + up); late = rng.normal(0, 0.012) + (0.03 if d >= 1.5 else 0); v = vel * (1.08 if d >= 1 else 0.86) * rng.uniform(0.92, 1.06)
                if d >= 1.5 and rng.random() < orn:      # the turn every fadista puts on a long note
                    nx = 'ABCDEFG'['ABCDEFG'.index(m[0]) - 6]; o = int(m[-1]) + (1 if m[0] == 'B' else 0); T.put(bus, play(m, 0.08, v * 0.7), u + late - 0.13, pan); T.put(bus, play(f'{nx}{o}', 0.07, v * 0.6), u + late - 0.065, pan)
                T.put(bus, play(m, d * b, v), u + late, pan)
                if d >= 3 and orn: [T.put(bus, play(m, 0.12, v * (0.2 + 0.24 * k / 9)), u + (1.5 + k * 0.125) * b, pan) for k in range(9)]       # and the shiver that keeps it alive
            u += d * b
def comp(T, chords, bpm, at=0, vel=0.36, pan=0.2, pattern=(0, 2, 3, 4, 1, 3, 4, 3)):
    b = 60 / bpm
    for i, c in enumerate(chords):
        for k, s in enumerate(pattern):
            if s is not None: T.put('vi', viola(CH[c][s], b * (1.6 if s < 2 else 0.7), vel * (1.25 if s < 2 else 0.8) * rng.uniform(0.88, 1.08)), at + (i * 4 + k / 2) * b + rng.normal(0, 0.008), pan)
def pad(T, chords, bpm, at=0, vel=0.2, notes=(0, 3), pan=0.0, **k): b = 60 / bpm; [T.put('st', bowed(CH[c][s], 4 * b, vel, **k), at + i * 4 * b, pan + (0.25 if j else -0.25)) for i, c in enumerate(chords) for j, s in enumerate(notes)]

def title(): q = 63; n = 64 * 60 / q; T = Tape(n + 2); sing(T, TUNE, q); comp(T, SONG, q); pad(T, SONG[8:], q, at=32 * 60 / q, vel=0.13); finish('title', T, n, loop=True)
def phrase(name, bars, chords, q, seed, sec, **k): global rng; rng = np.random.default_rng(seed); T = Tape(sec); sing(T, bars, q, at=0.4, vel=0.5, **k); [T.put('vi', viola(CH[c][0], 5 * 60 / q, 0.34), 0.4 + i * 240 / q, 0.2) for i, c in enumerate(chords)]; [T.put('vi', viola(CH[c][3], 3 * 60 / q, 0.2), 0.4 + (i * 4 + 2) * 60 / q, 0.25) for i, c in enumerate(chords)]; finish(name, T, sec, rms=0.05, sec_room=3.4, wet=0.42, fade=4)
def walk1(): phrase('walk1', TUNE[:2] + [[('B4', 1), ('G#4', 3)]], ['Am', 'Am', 'E7'], 52, 3, 19)
def walk2(): phrase('walk2', [[('A4', .5), ('C5', .5), ('E5', 3)], [('F5', 1), ('E5', .5), ('D5', .5), ('E5', 2)], [('C5', 1), ('B4', 1), ('A4', 2)]], ['Am', 'Dm', 'Am'], 50, 5, 20)
def walk3(): phrase('walk3', [[('E4', 1), ('A4', 1), ('B4', 2)], [('C5', 1.5), ('B4', .5), ('G4', 2)], [('A4', 1), ('F4', 1), ('E4', 2)]], ['Am', 'C', 'F'], 48, 8, 21)
def walk4(): phrase('walk4', [[('G5', 1.5), ('E5', .5), ('D5', 2)], [('E5', 1), ('C5', 3)]], ['C', 'Am'], 50, 13, 17)
def hill(): q = 54; n = 32 * 60 / q; T = Tape(n + 5); sing(T, TUNE[8:], q, at=0.5, vel=0.55); comp(T, SONG[8:], q, at=0.5, vel=0.28, pattern=(0, None, 3, None, 1, None, 4, None)); pad(T, SONG[8:], q, at=0.5, vel=0.24, notes=(0, 2, 3), dark=1400); finish('hill', T, n + 4.5, rms=0.075, sec_room=3.2, wet=0.36)
def river():        # in the major, high up, like something small going a long way off
    q = 58; bars = [[('E5', 1), ('G5', 1), ('C6', 2)], [('B5', 1.5), ('A5', .5), ('G5', 2)], [('A5', 1), ('F5', 1), ('C5', 1), ('F5', 1)], [('E5', 4)], [('E5', 1), ('G5', 1), ('C6', 1.5), ('D6', .5)], [('B5', 1), ('G5', 1), ('D5', 2)], [('F5', 1), ('E5', 1), ('D5', 1), ('B4', 1)], [('C5', 4)]]; ch = ['C', 'G', 'F', 'C', 'C', 'G', 'G7', 'C']
    n = 32 * 60 / q; T = Tape(n + 5); sing(T, bars, q, at=0.5, vel=0.42, orn=0.2); comp(T, ch, q, at=0.5, vel=0.22, pattern=(0, None, 2, 3, None, 4, 3, None)); pad(T, ch, q, at=0.5, vel=0.2, notes=(2, 3, 4), dark=1500); finish('river', T, n + 4.5, rms=0.06, sec_room=3.6, wet=0.42)
def ending():       # the tune once more, and at the last chord the light left on
    q = 60; n = 64 * 60 / q; T = Tape(n + 9); sing(T, TUNE[:15] + [[('A4', 1), ('C#5', 1), ('E5', 2)]], q, at=0.5, vel=0.58); comp(T, SONG[:15] + ['A'], q, at=0.5, vel=0.34); pad(T, SONG[:15] + ['A'], q, at=0.5, vel=0.24, notes=(0, 2, 3), dark=1700); T.put('st', bowed('A3', 6, 0.2), n + 0.5); T.put('st', bowed('C#4', 6, 0.17), n + 0.5, 0.3); T.put('st', bowed('E4', 6, 0.15), n + 0.5, -0.3); T.put('gp', guitarra('A5', 5, 0.35), n + 0.6); finish('ending', T, n + 8.5, rms=0.085, wet=0.32, fade=4)
def hunted():       # eight bars that go round: two skins arguing, iron, and strings that will not settle
    q = 132; b = 60 / q; n = 32 * b; T = Tape(n + 2)
    for bar in range(8):
        for k, v in ((0, 1), (1.5, .55), (2, .3), (2.5, .8), (3.5, .45)): T.put('dr', skin(52, v), (bar * 4 + k) * b + rng.normal(0, 0.004), -0.1)
        for k in range(8): (k % 2 or bar % 4 == 3) and T.put('dr', skin(148, 0.2 + 0.14 * rng.random() + (0.16 if bar % 4 == 3 else 0), 0.3), (bar * 4 + k / 2) * b + rng.normal(0, 0.005), 0.35)
        if bar % 2: T.put('dr', iron(210 + 40 * (bar % 4), 0.26), (bar * 4 + 3) * b, 0.5)
        for k in range(16): T.put('st', bowed(('A2', 'A2', 'Bb2', 'A2', 'A2', 'A2', 'D#3', 'D3')[(k // 2 + bar) % 8], b * 0.13, 0.3 + 0.14 * (k % 4 == 0), 2, 1500, 0.1)[:int(b * 0.3 * SR)], (bar * 4 + k / 4) * b, -0.3)
        T.put('st', bowed(('A4', 'Bb4', 'A4', 'G#4')[bar // 2], 4 * b, 0.09, 4, 2600), bar * 4 * b, 0.1); T.put('st', bowed(('E4', 'E4', 'D#4', 'D4')[bar // 2], 4 * b, 0.09, 4, 2200), bar * 4 * b, 0.4)
    finish('hunted', T, n, loop=True, rms=0.105, sec_room=1.5, wet=0.2)
def wary():         # something has heard you
    n = 24; T = Tape(n + 2); [T.put('st', bowed(p, 12, 0.24, 4, d), at, pan) for p, at, pan, d in (('A1', 0, 0, 500), ('A1', 12, 0, 500), ('E2', 0, -0.4, 700), ('D#2', 12, -0.4, 700), ('Bb3', 5, 0.4, 900), ('A3', 17, 0.4, 900))]; [T.put('dr', skin(44, v, 1.4), at) for at, v in ((0, .7), (0.55, .4), (6, .55), (6.55, .32), (12, .7), (12.55, .4), (18, .55), (18.55, .32))]; [T.put('dr', iron(f, 0.1, 4), at, p) for f, at, p in ((311, 3.4, .6), (277, 15.1, -.6))]; finish('wary', T, n, loop=True, rms=0.07, sec_room=3.5, wet=0.4)
PIECES = [title, walk1, walk2, walk3, walk4, hill, river, ending, hunted, wary]
for p in PIECES:
    if len(sys.argv) < 3 or p.__name__ in sys.argv[2:]: rng = np.random.default_rng(1910); p()
