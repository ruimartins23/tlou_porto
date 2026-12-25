"""Speaks every line in the game aloud, once, into public/voice.

  node tools/voices/lines.mjs > WORK/lines.json
  WORK/venv/bin/python tools/voices/make.py WORK en   (and again with pt)
  WORK/venv/bin/python tools/voices/make.py WORK list

WORK holds the speech models and is not part of the game: Kokoro-82M (Apache-2.0) with its
voice packs in m_kokoro, its European Portuguese fine-tune kokoro_tts_eu_pt (Apache-2.0) in
m_tuga, and CC0 recordings of throats in zombie. A line is only spoken again if its words or
the way it is cast have changed. Every line is then listened back to by a speech recogniser,
and one it cannot make out is tried again more slowly.
"""
from loguru import logger; logger.remove()
import warnings; warnings.filterwarnings('ignore')
import sys, os, re, json, glob, hashlib, unicodedata, numpy as np, soundfile as sf, scipy.signal as ss
WORK, LANG = sys.argv[1], sys.argv[2]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/voice'); os.makedirs(OUT, exist_ok=True)
SR = 24000; only = sys.argv[3] if len(sys.argv) > 3 else None
rng = np.random.default_rng(1886)
CAST = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cast.json')))

# ---- what is done to a voice after it has spoken ------------------------------------------
def rms(a): 
    f = np.sqrt(np.convolve(a * a, np.ones(480) / 480, 'same')); on = f > max(0.004, f.max() * 0.12); return float(np.sqrt((a[on] ** 2).mean())) if on.any() else 1e-6
def trim(a, pad=0.03):
    f = np.sqrt(np.convolve(a * a, np.ones(240) / 240, 'same')); on = np.where(f > max(0.002, f.max() * 0.03))[0]
    if not len(on): return a
    p = int(pad * SR); a = a[max(0, on[0] - p):on[-1] + p * 2].copy(); n = min(len(a) // 4, 240); a[:n] *= np.linspace(0, 1, n); a[-n:] *= np.linspace(1, 0, n); return a
def stretch(a, r): n = int(len(a) / r); return np.interp(np.arange(n) * r, np.arange(len(a)), ss.sosfiltfilt(ss.butter(6, min(0.97, 0.95 / r), output='sos'), a) if r > 1.02 else a)
def breath(a, k):    # the same mouth with less voice in it: noise put through the shape of each moment
    _, _, Z = ss.stft(a, SR, nperseg=512, noverlap=384); m = np.log(np.abs(Z) + 1e-5); c = np.fft.irfft(m, axis=0); c[26:-26] = 0; e = np.exp(np.fft.rfft(c, axis=0).real); n = e * np.exp(2j * np.pi * rng.random(Z.shape)); hp = np.clip(np.arange(Z.shape[0]) * SR / 512 / 900, 0.15, 1)[:, None]
    _, w = ss.istft(n * hp, SR, nperseg=512, noverlap=384); w = w[:len(a)]; w = np.pad(w, (0, len(a) - len(w))); return a * (1 - k) + w * k * rms(a) / max(rms(w), 1e-6)
def band(a, lo=None, hi=None, n=2):
    if lo: a = ss.sosfilt(ss.butter(n, lo, 'high', fs=SR, output='sos'), a)
    if hi: a = ss.sosfilt(ss.butter(n, hi, 'low', fs=SR, output='sos'), a)
    return a
def wobble(a, depth, rate): t = np.arange(len(a)); w = band(rng.standard_normal(len(a)), None, rate, 1); w /= np.abs(w).max() + 1e-9; return np.interp(t + w * depth * SR, t, a)
def throat(a):       # what is left of a voice once something else is using it
    t = np.arange(len(a)) / SR; fry = 0.55 + 0.45 * np.sign(np.sin(2 * np.pi * np.cumsum(27 + 9 * np.interp(t, np.linspace(0, t[-1], 12), rng.random(12))) / SR)); fry = band(fry, None, 220, 1)
    a = wobble(breath(a, 0.42) * fry, 0.004, 3); a = np.tanh(a / rms(a) * 0.9) * 0.2; return band(a, 90, 3600)
def radio(a): a = band(a, 380, 3000, 4); a = np.tanh(a / rms(a) * 1.5) * 0.12; n = band(rng.standard_normal(len(a) + SR // 2), 700, 3400) * 0.008; n *= 1 + 5 * (rng.random(len(n)) > 0.9996); a = np.pad(a, (SR // 5, len(n) - len(a) - SR // 5)); return a + n
ECHO = [(0.11, 0.4), (0.23, 0.26), (0.41, 0.16), (0.62, 0.09)]
def far(a):
    a = band(a, 260, 2100); o = np.pad(a, (0, SR)); 
    for d, g in ECHO: k = int(d * SR); o[k:k + len(a)] += a * g
    return o
def level(a, want): a = a * want / rms(a); p = np.abs(a).max(); return np.where(np.abs(a) > 0.7, np.sign(a) * (0.7 + 0.27 * np.tanh((np.abs(a) - 0.7) / 0.27)), a) if p > 0.7 else a

# ---- what is written, as it is said ------------------------------------------------------
NAMES = { 'Inês': 'ɪnˈɛʃ', 'Beatriz': 'bˌiːətɹˈiːʃ', 'Bia': 'bˈiːə', 'Porto': 'pˈɔːtuː', 'São': 'sˈWn', 'João': 'ʒuːˈWn', 'Bento': 'bˈɛntuː', 'Falcão': 'falkˈWn', 'Amélia': 'əmˈɛliə', 'Moura': 'mˈɔːɹə', 'Flores': 'flˈɔːɹɛʃ',
  'Bolhão': 'buːljˈWn', 'Gaia': 'ɡˈIə', 'Sé': 'sˈɛ', 'Clérigos': 'klˈɛɹɪɡuːʃ', 'Rui': 'ɹˈuːi', 'Zé': 'zˈɛ', 'Corvos': 'kˈɔːvuːʃ', 'Corvo': 'kˈɔːvuː', 'Largo': 'lˈɑːɡuː', 'Amparo': 'ampˈɑːɹuː', 'Rua': 'ɹˈuːə', 'Calçada': 'kalsˈɑːdə', 'Vandoma': 'vandˈQmə',
  'Mouzinho': 'muːzˈiːnjuː', 'Rocha': 'ɹˈɒʃə', 'Tó': 'tˈɔː', 'Céu': 'sˈɛuː', 'Amarante': 'amɐɹˈantə', 'Barbosa': 'bɑːbˈɔːzə', 'Douro': 'dˈQɹuː', 'Dona': 'dˈɒnə', 'Ribeira': 'ɹɪbˈAɹə', 'eco': 'ˈɛkuː', 'ecos': 'ˈɛkuːʃ', 'errante': 'ɛɹˈantə', 'errantes': 'ɛɹˈantəʃ', 'Mariana': 'mˌaɹiˈɑːnə', 'Aliados': 'aljˈɑːduːʃ', 'Avenida': 'avənˈiːdə',
  'Shh': 'ʃʃʃʃ', 'fiado': 'fiˈɑːduː', 'Manel': 'manˈɛl', 'Ana': 'ˈɑːnə', 'Joana': 'ʒuːˈɑːnə', 'Nuno': 'nˈuːnuː', 'nuno': 'nˈuːnuː', 'Seeds': 'sˈiːdz' }
def words(t, lang):
    t = re.sub(r'\([^)]*\)', ' ', t); t = re.sub(r'[«»“”"]', '', t); t = re.sub(r'\s*[—–]\s*', ', ', t)
    t = re.sub(r'\b[A-ZÁÀÂÃÉÊÍÓÔÕÚÇ]{2,}\b', lambda m: m[0].lower() if len(m[0]) > 3 or m[0] in ('WHO', 'IS', 'ARE', 'YOU', 'THE', 'NOT', 'QUEM', 'ESTÁ', 'NÃO', 'VEM', 'LÁ', 'GO', 'SO', 'AO', 'DO', 'O', 'DE', 'TO', 'NO', 'ME') else m[0], t)
    t = re.sub(r'^[\s.,…]+', '', t); t = re.sub(r'\.\.\.|…', '. ' if lang == 'en' else ', ', t)
    if lang == 'en': t = re.sub(r'\bDr\.', 'Doctor', t)
    if lang == 'pt': t = re.sub(r'\bDra\.', 'Doutora', t); t = re.sub(r'\bDr\.', 'Doutor', t); t = re.sub(r'\bD\. ', 'Dona ', t)
    t = re.sub(r'\s+([,.!?])', r'\1', t); t = re.sub(r',\s*,', ',', t); t = re.sub(r'([,.!?]),', r'\1', t); t = re.sub(r'\s+', ' ', t).strip(' ,'); t = t[:1].upper() + t[1:]
    return t if re.search(r'[.!?]$', t) else t + '.'
split = lambda t: [s.strip() for s in re.findall(r'[^.!?]+[.!?]+', t) if re.search(r'\w', s)] or [t]

# ---- the two mouths -----------------------------------------------------------------------
import torch; torch.set_num_threads(4)
if not hasattr(torch.jit, 'script'): torch.jit.script = lambda f=None, *a, **k: f      # newer torch has dropped it, and a library still asks
def pack(spec):   # "bf_emma:0.6 tuga:0.4"
    out = 0
    for part in spec.split(): n, _, w = part.partition(':'); out = out + float(w or 1) * torch.load(f'{WORK}/m_tuga/tuga_voicepack.pt' if n == 'tuga' else f'{WORK}/m_kokoro/voices/{n}.pt', map_location='cpu', weights_only=True)
    return out
if LANG == 'en':
    from kokoro import KModel, KPipeline
    km = KModel(repo_id='hexgrad/Kokoro-82M', config=f'{WORK}/m_kokoro/config.json', model=f'{WORK}/m_kokoro/kokoro-v1_0.pth').eval(); pipes = {}
    def mouth(t, p, speed, accent):
        q = pipes.get(accent) or pipes.setdefault(accent, KPipeline(lang_code=accent, model=km, repo_id='hexgrad/Kokoro-82M'))
        t = re.sub(r"[\wÀ-ÿ]+", lambda m: f'[{m[0]}](/{NAMES[m[0]]}/)' if m[0] in NAMES else m[0], t); return np.concatenate([r.audio.numpy() for r in q(t, voice=p, speed=speed) if r.audio is not None] or [np.zeros(2400)])
elif LANG == 'pt':
    from tts_eu_pt import TTS; tts = TTS(device='cpu', model_path=f'{WORK}/m_tuga/tuga_kokoro.pth', voicepack_path=f'{WORK}/m_tuga/tuga_voicepack.pt')
    def mouth(t, p, speed, accent): tts.pack = p; return tts.say(t, speed=speed)

norm = lambda s: re.sub(r'[^a-z0-9 ]', ' ', unicodedata.normalize('NFD', s.lower()).encode('ascii', 'ignore').decode()).split()
def misheard(a, b):
    a, b = ''.join(norm(a)), ''.join(norm(b)); d = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        p, d[0] = d[0], i
        for j, y in enumerate(b, 1): p, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, p + (x != y))
    return d[-1] / max(1, len(a))

def speak(line, c, slow=1.0):
    r = 2 ** (c.get('pitch', 0) / 12); st = line['style']; p = pack(c['voice']); speed = c.get('speed', 1) * slow; gap = c.get('gap', 0.26); shout = st in ('alert', 'fight', 'hurt', 'down', 'found') or bool(re.search(r'\b[A-ZÁÉÊÃ]{4,}\b', line['text']))
    if shout: r *= 1.09; speed *= 1.06; gap *= 0.5
    parts = [];
    for s in split(words(line['text'], LANG)): a = trim(mouth(s, p, speed / r, c.get('accent', 'b'))); parts += [stretch(a, r) if abs(r - 1) > 0.004 else a, np.zeros(int(gap * SR))]
    return np.concatenate(parts[:-1]), shout
def dress(a, line, c, shout):
    st = line['style']; hush = bool(re.search(r'\((whisper|sussurro)', line['text'])) or st == 'idle'
    if c.get('breath'): a = breath(a, c['breath'])
    if '(whisper' in line['text'] or '(sussurro' in line['text']: a = breath(a, 0.72)
    if shout: a = band(a, 180); a = np.tanh(a / rms(a) * 0.75)
    if st == 'errante': a = throat(a)
    a = band(a, 70); fx = c.get('fx')
    if fx == 'radio': a = radio(a)
    if fx == 'far': a = far(a)
    return level(a, 0.05 if '(whisper' in line['text'] or '(sussurro' in line['text'] else c.get('level', 0.15 if shout else 0.075 if hush else 0.095))

if LANG in ('en', 'pt'):
    from faster_whisper import WhisperModel; ears = WhisperModel('small', device='cpu', compute_type='int8', cpu_threads=4)
    def hear(a): s, _ = ears.transcribe(ss.resample_poly(a, 2, 3).astype(np.float32), language=LANG, beam_size=2, condition_on_previous_text=False); return ' '.join(x.text.strip() for x in s)
    lines = [l for l in json.load(open(f'{WORK}/lines.json')) if l['lang'] == LANG and (not only or only in l['cast'])]; book = f'{WORK}/made_{LANG}.json'; made = json.load(open(book)) if os.path.exists(book) else {}
    for i, l in enumerate(lines):
        c = { **CAST['default'], **CAST[LANG].get(l['cast'], CAST['any'].get(l['cast'], {})) }; key = hashlib.sha1(json.dumps([l, c], sort_keys=True).encode()).hexdigest()[:12]; f = f"{OUT}/{l['id']}.mp3"
        if made.get(l['id'], {}).get('key') == key and os.path.exists(f): continue
        best = None; say = words(l['text'], LANG)
        for slow in (1.0, 0.92, 0.84):
            a, shout = speak(l, c, slow); got = hear(a); e = misheard(say, got)
            if best is None or e < best[0] - 0.02: best = (e, a, shout, got, slow)
            if e < 0.16 or l['style'] == 'errante': break
        a = dress(best[1], l, c, best[2]); sf.write(f, a.astype(np.float32), SR, format='MP3', subtype='MPEG_LAYER_III', compression_level=0.62)
        made[l['id']] = { 'key': key, 'who': l['cast'], 'ms': int(len(a) / SR * 1000), 'err': round(best[0], 2), 'slow': best[4], 'say': say, 'heard': best[3], 'rms': round(rms(a), 3), 'peak': round(float(np.abs(a).max()), 2) }
        if i % 20 == 0: json.dump(made, open(book, 'w'), ensure_ascii=False); print(LANG, i, '/', len(lines), flush=True)
    json.dump(made, open(book, 'w'), ensure_ascii=False, indent=0); mine = [made[l['id']] for l in lines]
    print(LANG, len(mine), 'lines', round(sum(m['ms'] for m in mine) / 60000, 1), 'min; misheard on average', round(float(np.mean([m['err'] for m in mine])), 3)); [print(f"{m['err']:.2f} {m['who'][:12]:12s} | {m['say'][:90]} | {m['heard'][:90]}") for m in sorted(mine, key=lambda m: -m['err'])[:24]]
else:   # the list the game reads: which lines can be heard, and for how long; anything else is thrown out
    want = { l['id'] for l in json.load(open(f'{WORK}/lines.json')) }; made = {}
    for l in ('en', 'pt'): made.update(json.load(open(f'{WORK}/made_{l}.json')))
    have = { i: made[i]['ms'] for i in sorted(want) if i in made and os.path.exists(f'{OUT}/{i}.mp3') }; json.dump(have, open(f'{OUT}/list.json', 'w'), separators=(',', ':'))
    for f in glob.glob(f'{OUT}/*.mp3'):
        if os.path.basename(f)[:-4] not in have: os.remove(f)
    print(len(have), 'of', len(want), 'lines;', round(sum(os.path.getsize(f) for f in glob.glob(f'{OUT}/*.mp3')) / 1e6, 1), 'MB')
