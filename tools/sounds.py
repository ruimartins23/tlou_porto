"""Everything that is fired, loaded, trodden on, dropped or broken, cut from recordings that are
in the public domain (CC0). Into public/sound, with list.json saying how many there are of each.

  WORK/venv/bin/python -I tools/sounds.py DOWNLOADS public/sound

DOWNLOADS holds one folder to a source: guns (The Free Firearm Sound Library), sgreload, reload1,
clip1, clip2, cock, bullet1, clicks2, clicks3 (reloads and clicks), fantozzi (steps), steps,
o_kenney (50 RPG sound effects), o_rpg_sound_pack, o_swishes, breaking (75 breaking, falling and
hit sounds), cc100 (100 sounds).
"""
import sys, os, glob, json, numpy as np, soundfile as sf, scipy.signal as ss
D, OUT = sys.argv[1:3]; os.makedirs(OUT, exist_ok=True); SR = 44100; LIST = {}
GUN = f'{D}/guns/x/Prepared SFX Library'

def read(path, stereo=False):
    hit = glob.glob(path) or glob.glob(f'{D}/{path}') or [p for p in glob.glob(f'{D}/{path.split("/")[0]}/x/**/{path.split("/", 1)[1]}', recursive=True) if '/._' not in p]
    x, sr = sf.read(sorted(hit)[0], always_2d=True); g = np.gcd(sr, SR); x = x if sr == SR else ss.resample_poly(x, SR // g, sr // g, axis=0)
    if not stereo: return x.mean(1)
    return x[:, :2] if x.shape[1] > 1 else np.repeat(x, 2, 1)
def band(x, lo=None, hi=None, order=2):
    if lo: x = ss.sosfilt(ss.butter(order, lo, 'high', fs=SR, output='sos'), x, axis=0)
    if hi: x = ss.sosfilt(ss.butter(order, hi, 'low', fs=SR, output='sos'), x, axis=0)
    return x
def level(x, ms=4): m = np.abs(x) if x.ndim == 1 else np.abs(x).max(1); n = max(1, int(SR * ms / 1000)); return np.sqrt(np.convolve(m * m, np.ones(n) / n, 'same'))
def onset(x, k=.18, from_=0):       # where the sound begins, a hair early
    e = level(x[from_:], 2); i = np.argmax(e > e.max() * k); return from_ + max(0, i - int(.0015 * SR))
def cut(x, hold, fall, at=None, k=.18):
    a = onset(x, k) if at is None else int(at * SR); n = int((hold + fall) * SR); y = x[a:a + n]; y = np.concatenate([y, np.zeros((n - len(y),) + x.shape[1:])]) if len(y) < n else y.copy()
    g = np.ones(n); m = int(fall * SR); g[-m:] = np.linspace(1, 0, m) ** 2; g[:32] = np.linspace(0, 1, 32); return y * (g if y.ndim == 1 else g[:, None])
def speed(x, r): t = np.arange(0, len(x) - 1, r); return np.interp(t, np.arange(len(x)), x) if x.ndim == 1 else np.stack([np.interp(t, np.arange(len(x)), x[:, c]) for c in range(2)], 1)
def lay(*q):                        # (sound, loudness, seconds late)
    st = any(x.ndim == 2 for x, *_ in q); q = [(np.repeat(x[:, None], 2, 1) if st and x.ndim == 1 else x, g, int((late[0] if late else 0) * SR)) for x, g, *late in q]
    o = np.zeros((max(len(x) + d for x, _, d in q),) + ((2,) if st else ()))
    for x, g, d in q: o[d:d + len(x)] += x / (np.abs(x).max() + 1e-9) * g
    return o
def thump(f0, f1, dur): t = np.arange(int(dur * SR)) / SR; f = f1 + (f0 - f1) * np.exp(-t * 26); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / dur * 5) * np.minimum(1, t / .002)
def save(kind, i, x, peak, drive=1.0, low=32, q=.45):
    x = band(x, low); x = np.tanh(x / np.abs(x).max() * drive) if drive > 1 else x; x = x * peak / np.abs(x).max(); name = f'{kind}{i}'
    sf.write(f'{OUT}/{name}.mp3', x.astype(np.float32), SR, format='MP3', subtype='MPEG_LAYER_III', compression_level=q); LIST[kind] = max(LIST.get(kind, 0), i + 1)
    m = x if x.ndim == 1 else x.mean(1); e = level(x, 4); F = np.abs(np.fft.rfft(m)) ** 2; f = np.fft.rfftfreq(len(m), 1 / SR)
    print(f'{name:12s} {len(x)/SR:.2f}s  loudest at {1000*e.argmax()/SR:4.0f}ms  low {100*F[f<150].sum()/F.sum():3.0f}% body {100*F[(f>=150)&(f<1000)].sum()/F.sum():3.0f}% crack {100*F[(f>=1000)&(f<5000)].sum()/F.sum():3.0f}% air {100*F[f>=5000].sum()/F.sum():3.0f}%  level {20*np.log10(e.max()):5.1f}dB')

# ---- guns: the crack from the microphone beside the barrel, the roll off the houses from the one
# down the range, and the push in the chest that no microphone at a range keeps
def shot(near, na, far, fa, long, r=1.0, deep=(120, 42, .22), body=.30, tail=.62):
    n = cut(read(near, True), .05, .30, na); f = cut(read(far, True), long * .35, long * .65, fa)
    n = n[onset(n):]; f = f[onset(f):]
    crack = ss.sosfilt(ss.butter(2, (900, 5200), 'band', fs=SR, output='sos'), n, axis=0)     # small speakers have to be able to tell it is a gun
    return speed(lay((n, 1), (crack, .55), (band(f, 70), tail), (thump(*deep), body)), r)
p = lambda g, f: f'{GUN}/{g}/{f}.wav'
for i, a in enumerate(((p('Smith & Wesson 642', 'V_27P'), .70, p('Smith & Wesson 642', 'V_22P'), .60, 1.7, .95), (p('Smith & Wesson 642', 'V_27P'), 6.12, p('Smith & Wesson 642', 'V_22P'), 5.42, 1.7, .93), (p('1917', 'B_24P'), 1.22, p('1917', 'B_16P'), .52, 1.8, .97))):
    save('revolver', i, shot(*a), .97, 2.3)
for i, a in enumerate(((p('Mossberg', 'N_30P'), 1.62, p('Mossberg', 'N_26P'), .71, 2.4, .92), (p('Mossberg', 'N_30P'), 4.88, p('Mossberg', 'N_26P'), 4.50, 2.4, .90), (p('Model 12', 'K_22P'), .76, p('Model 12', 'K_17P'), .84, 2.3, .90))):
    save('shotgun', i, shot(*a, deep=(105, 34, .34), body=.48, tail=.74), .98, 2.8)
for i, (f, a, r) in enumerate(((p('Ruger Single Six', 'S_14P'), .60, .82), (p('1917', 'B_16P'), 5.92, .96), (p('Smith & Wesson 642', 'V_22P'), .60, 1.04))):
    y = cut(read(f, True), .5, 1.2, a); save('pistol', i, speed(lay((y[onset(y):], 1), (thump(130, 50, .16), .4)), r), .95, 1.8)

# ---- hands on a gun
c2, c3 = read('clicks2/src.wav'), read('clicks3/src.wav'); clk = lambda s, t, d=.16, r=1.0: speed(cut(s, d * .4, d * .6, t - .01), r)
cock, clip1, clip2, rnd, rel = (read(f'{k}/src.wav') for k in ('cock', 'clip1', 'clip2', 'bullet1', 'reload1')); hr = read('hreload/src.wav')
leather = [read(f'o_kenney/{k}.ogg') for k in ('handleSmallLeather', 'dropLeather', 'cloth2', 'cloth3')]; tin = [read(f'o_rpg_sound_pack/metal-small{k}.wav') for k in (1, 2, 3)]
for i, r in enumerate((1.0, .93)): save('dry', i, lay((cut(clip2, .05, .09), 1), (speed(cut(rnd, .04, .08), r * .8), .5, .018)), .42)
save('open', 0, lay((speed(cut(cock, .1, .15), .86), .8), (cut(leather[0], .1, .15), .35)), .50)
save('eject', 0, lay(*[(speed(cut(tin[k % 3], .03, .16), .92 + .07 * k), g, d) for k, (g, d) in enumerate(((.8, 0), (.6, .055), (.9, .11), (.45, .19), (.35, .29)))]), .42)
for i, r in enumerate((.92, 1.0, 1.07)): save('round', i, lay((speed(cut(rnd, .06, .1), r), 1), (speed(cut(clip2, .03, .08), r * .9), .45, .05)), .40)
save('close', 0, lay((speed(cut(clip1, .06, .12), .9), 1), (thump(210, 120, .05), .35), (cut(cock, .05, .1), .35, .07)), .62)
sg = lambda f: read(f'sgreload/{f}.mp3'); rack, first, more, chamber = sg('Rack'), sg('First Shell'), sg('Subsequent Shells'), sg('Shell in Chamber')
save('break', 0, lay((speed(cut(rack, .10, .16, .56), .78), 1), (thump(170, 80, .08), .5), (cut(leather[1], .1, .2), .3, .06)), .66)
for i, (s, a) in enumerate(((first, .35), (more, .67))): save('shell', i, speed(cut(s, .22, .16, a), .94), .50)
save('shut', 0, lay((speed(cut(rack, .10, .15, .84), .74), 1), (thump(190, 70, .10), .7)), .72)
for i, k in enumerate(('beltHandle1', 'clothBelt', 'beltHandle2')): save('strap', i, lay((band(cut(read(f'o_kenney/{k}.ogg'), .25, .2), None, 6500), .7), (cut(leather[2 + i % 2], .2, .25), .8)), .36)
for i, k in enumerate(('cloth1', 'cloth2', 'cloth3', 'cloth4')): save('cloth', i, cut(read(f'o_kenney/{k}.ogg'), .25, .25), .22)

# ---- a length of wood through the air: slower and lower than the canes these were made with
sw = lambda n: read(f'o_swishes/swish-{n}.wav')
for i, (a, r, b, q) in enumerate(((9, .52, 7, .44), (7, .50, 3, .42), (6, .46, 9, .47), (4, .48, 8, .40))): save('swing', i, lay((band(speed(sw(a), r * 1.45), 260, 5200), 1), (band(speed(sw(b), q * 1.25), 180, 2200), .8, .015), (band(np.random.default_rng(i).standard_normal(int(.26 * SR)), 700, 2600) * np.sin(np.linspace(0, np.pi, int(.26 * SR))) ** 3, .22)), .50)
for i, (a, r) in enumerate(((13, .55), (11, .6), (1, .6))): save('toss', i, lay((band(speed(sw(a), r * 1.3), 240), .8), (cut(leather[2], .1, .2), .6)), .34)

# ---- feet. A boot on granite is the heel, the stone and a little grit; on a floor it is the floor
kf = lambda n: read(f'o_kenney/footstep0{n}.ogg'); fz = lambda k: read(f'fantozzi/Fantozzi-{k}.ogg')
for i, k in enumerate(('StoneL1', 'StoneR1', 'StoneL2', 'StoneR2', 'StoneL3', 'StoneR3')):
    save('stone', i, lay((band(cut(fz(k), .10, .18, k=.55), 60, 5200), 1), (band(cut(kf((0, 2, 4, 6, 9, 1)[i]), .03, .05, k=.7), 55, 900), .62), (thump(95, 60, .07), .28)), .50)
for i, k in enumerate(('SandL1', 'SandR1', 'SandL2', 'SandR2', 'SandL3', 'SandR3')):
    save('earth', i, lay((band(cut(fz(k), .12, .18, k=.55), 50, 3600), 1), (band(cut(kf((4, 9, 2, 5, 6, 0)[i]), .03, .05, k=.7), 50, 500), .55)), .44)
for i, n in enumerate((1, 3, 7, 8, 0)): save('floor', i, lay((band(cut(kf(n), .06, .1, k=.7), 60, 3800), 1), (thump(120, 82, .09), .4)), .50)
mt = lambda k: read(f'cc100/metal_{k:02d}.ogg')
for i, (n, m) in enumerate(((0, 10), (2, 5), (4, 4), (6, 1))): save('iron', i, lay((band(cut(kf(n), .05, .1, k=.7), 60, 3400), 1), (band(speed(cut(mt(m), .12, .35), .8), 80, 2400), .34)), .46)
for i, k in enumerate(('SandR1', 'SandL2', 'SandL3', 'SandR3')): save('drag', i, band(speed(lay((cut(fz(k), .16, .2), 1), (cut(fz('SandL1'), .1, .3), .5, .08)), .62), 60, 2200), .42)
for i, k in enumerate(('01', '02')): save('puddle', i, band(cut(read(f'cc100/splash_{k}.ogg'), .2, .35), 120, 5200), .40)

# ---- landing, climbing, and a body going down
heavy, soft = read('o_rpg_sound_pack/cloth-heavy.wav'), read('o_rpg_sound_pack/cloth.wav'); bh = lambda k: read(f'breaking/bfh1_{k}.ogg')
for i, n in enumerate((2, 8)): save('land', i, lay((band(cut(kf(n), .08, .12), 45, 1800), 1), (cut(fz(('StoneL1', 'StoneR2')[i]), .1, .2), .6), (thump(88, 40, .16), .7), (cut(heavy, .1, .25), .4, .02)), .72, 1.4)
for i in range(2): save('climb', i, lay((cut((heavy, soft)[i], .2, .25), .9), (band(cut(kf(9 - i * 4), .06, .1), 60, 1500), .7), (cut(fz(('SandL2', 'SandR2')[i]), .12, .2), .5, .09)), .44)
for i, (a, b) in enumerate((('hit_02', 'cc100/hit_03.ogg'), ('hit_07', 'cc100/hit_04.ogg'), ('hit_06', 'cc100/slam_03.ogg'))):
    save('fall', i, lay((band(cut(heavy, .15, .3), 60, 3000), .8), (band(speed(cut(bh(a), .12, .25), .8), 40, 1100), 1, .015), (band(cut(read(b), .08, .2), 50, 900), .6, .13), (thump(74, 36, .2), .7, .015)), .74, 1.4)

# ---- what a bullet or a brick does to the thing it meets
for i, (a, b) in enumerate((('rock_hit_01', 'rock_falling_04'), ('rock_falling_06', 'rock_breaking_03'), ('rock_breaking_01', 'rock_falling_08'), ('rock_falling_07', 'rock_falling_05'))): save('chip', i, lay((cut(bh(a), .08, .25), 1), (cut(bh(b), .15, .35), .4, .04)), .62)
for i, k in enumerate(('metal_hit_01', 'metal_hit_03', 'metal_falling_04')): save('clang', i, cut(bh(k), .15, .3), .60)
for i, k in enumerate(('wood_breaking_03', 'wood_breaking_04', 'wood_hit_01')): save('splinter', i, cut(bh(k), .15, .2), .62)
for i, (a, b) in enumerate((('rock_falling_02', 'rock_hit_01'), ('rock_falling_01', 'rock_falling_04'), ('rock_falling_09', 'rock_falling_07'))): save('brick', i, lay((cut(bh(a), .25, .3), 1), (cut(bh(b), .05, .1), .8)), .66)
for i, k in enumerate(('glass_breaking_06', 'glass_breaking_04', 'glass_breaking_03')): save('glass', i, lay((cut(bh(k), .45, .3), 1), (cut(read(f'cc100/glass_0{3 + i}.ogg'), .2, .2), .7)), .72)
rng = np.random.default_rng(4); t = np.arange(int(2.6 * SR)) / SR; air = rng.standard_normal(len(t)); roar = band(air, 70, 620) * np.exp(-t * 1.5) * np.minimum(1, t / .09); hiss = band(rng.standard_normal(len(t)), 900, 4200) * np.exp(-t * 2.6) * np.minimum(1, t / .05)
crackle = band((rng.random(len(t)) > .9993) * rng.standard_normal(len(t)), 900, 7000) * np.minimum(1, t / .3) * np.exp(-t * .9)
save('blaze', 0, lay((roar, 1), (hiss, .34), (crackle, .5), (thump(110, 45, .3), .5)), .80, 1.5)
json.dump(LIST, open(f'{OUT}/list.json', 'w')); print(LIST, sum(LIST.values()), 'files', sum(os.path.getsize(f) for f in glob.glob(f'{OUT}/*.mp3')) // 1024, 'KB')
