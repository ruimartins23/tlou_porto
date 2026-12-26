// CINZA — everybody's voice. The lines are spoken ahead of time by tools/voices and kept one
// to a file, named after the words in them: a line that has been rewritten since is simply
// not found, and is read in silence. This fetches them, plays them where they come from,
// and says how open the mouth should be.
import { CORVO, ERRANTE, HER, HITS, THROATS, VOICES, voiceId } from './barks.js';
import { Lang, tr } from './lang.js';

const BASE = `${import.meta.env?.BASE_URL ?? '/'}voice/`, KEEP = 170;
const KEPT = (id) => id.startsWith('throat/') || id.startsWith('hit/');      // always at hand
const plain = (w) => (typeof w === 'string' ? w : w.en);

export class Voices {
  constructor(audio) { this.audio = audio; this.list = null; this.kept = new Map(); this.live = new Set(); this.turn = 0; this.now = null; this.level = 0; this.quiet = 0; this.hush = 0; this.last = {}; this.caption = null;
    // Neither of these has to wait for a click, and the click is usually on Begin, with the first line right behind it.
    this.reader = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 24000);     // they were recorded at this rate; keep them at it
    this.ready = fetch(`${BASE}list.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({})).then((l) => (this.list = l)); }

  async init() {
    const ctx = this.audio.ctx; this.mouth = ctx.createAnalyser(); this.mouth.fftSize = 512; this.wave = new Float32Array(512); this.mouth.connect(this.audio.speech);
    await this.ready;
    for (const [k, n] of Object.entries(HITS)) for (let i = 0; i < n; i++) await this.load(`hit/${k}${i}`);
    for (const [k, n] of Object.entries(THROATS)) for (let i = 0; i < n; i++) await this.load(`throat/${k}${i}`);
    await this.learn();
  }
  // what may be shouted at any moment has to be in memory before it is needed
  async learn() { const l = Lang.cur; for (const pool of Object.values(HER)) for (const t of pool) await this.load(voiceId(l, 'Beatriz', t[l])); for (let v = 0; v < VOICES.corvo; v++) for (const pool of Object.values(CORVO)) for (const t of pool) { if (Lang.cur !== l) return this.learn(); await this.load(voiceId(l, `corvo${v}`, t[l])); } }

  has(id) { return KEPT(id) || !!this.list?.[id]; }
  load(id) {
    if (!this.has(id)) return Promise.resolve(null); let k = this.kept.get(id); if (k) { this.kept.delete(id); this.kept.set(id, k); return k.wait; }
    k = { buffer: null }; k.wait = fetch(`${BASE}${id}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))).then((b) => this.reader.decodeAudioData(b)).then((b) => (k.buffer = b)).catch(() => null); this.kept.set(id, k);
    if (this.kept.size > KEEP) for (const [old] of this.kept) { if (this.kept.size <= KEEP) break; if (!KEPT(old)) this.kept.delete(old); } return k.wait;
  }

  // ---- a line of dialogue, and the ones after it fetched while it is being said
  say(line, next = []) {
    this.stop(); const who = plain(line.speaker), text = tr(line.text), id = voiceId(Lang.cur, who, text); if (!this.audio.ctx) return false;
    if (this.list && !/\p{L}/u.test(text)) { this.now = { who, id, from: 0, src: null, over: true }; this.quiet = -1.3; return true; }     // somebody saying nothing takes a moment too
    if (this.list && !this.has(id)) return false; const turn = this.turn, n = this.now = { who, id, from: 0, src: null };
    this.ready.then(() => this.load(id)).then((b) => {
      if (turn !== this.turn) return; if (b && !this.held) this.speak(b, 0); else if (b) n.buffer = b;                    // paused meanwhile: it starts when the game does
      else { n.over = true; this.quiet = -1.5 - text.length / 15; }                                                         // lost on the way: leave time to read it
    }); this.ready.then(() => { for (const q of next) this.load(voiceId(Lang.cur, plain(q.speaker), tr(q.text))); }); return true;
  }
  speak(buffer, from) {
    const ctx = this.audio.ctx, n = this.now, src = ctx.createBufferSource(), turn = this.turn; src.buffer = buffer; src.connect(this.mouth); src.start(0, from); n.src = src; n.buffer = buffer; n.at = ctx.currentTime - from; this.heard = turn;
    src.onended = () => { if (turn === this.turn && !this.held) { n.src = null; n.over = true; } };
  }
  stop() { this.turn++; const s = this.now?.src; this.now = null; this.quiet = 0; if (s) { s.onended = null; try { s.stop(); } catch { /* had not begun */ } } }
  // the pause menu: hold the breath, and go on from the same word
  hold(on) {
    if (on === !!this.held) return; this.held = on; const n = this.now; if (!n?.buffer || n.over) return;
    if (on) { n.from = Math.max(0, this.audio.ctx.currentTime - n.at - 0.15); try { n.src?.stop(); } catch { /* over already */ } n.src = null; } else this.speak(n.buffer, Math.min(n.from, n.buffer.duration - 0.02));
  }

  // ---- anybody else, from wherever they are standing
  from(id, pos, { gain = 1, reach = 46, rate = 1, who = null } = {}) {
    const b = this.kept.get(id)?.buffer, L = this.audio.listener; if (!b || !L || !this.audio.ctx) return null; const d = L.position.distanceTo(pos); if (d > reach) return null; const ctx = this.audio.ctx, v = { pos, reach, gain, who, until: performance.now() + (b.duration / rate) * 1000 + 1500, src: ctx.createBufferSource(), pan: ctx.createStereoPanner(), low: ctx.createBiquadFilter(), g: ctx.createGain() };
    v.src.buffer = b; v.src.playbackRate.value = rate; v.low.type = 'lowpass'; v.g.gain.value = 0; v.src.connect(v.low).connect(v.pan).connect(v.g).connect(this.audio.sfx); this.place(v, true); v.src.onended = () => { this.live.delete(v); v.g.disconnect(); }; this.live.add(v); v.src.start(); return v;
  }
  place(v, now) {
    const L = this.audio.listener, e = L.matrixWorld.elements, dx = v.pos.x - L.position.x, dy = v.pos.y + 1.5 - L.position.y, dz = v.pos.z - L.position.z, d = Math.hypot(dx, dy, dz) || 0.01, t = this.audio.ctx.currentTime;
    const g = v.gain * Math.pow(Math.max(0, 1 - d / v.reach), 1.7), p = Math.max(-1, Math.min(1, (dx * e[0] + dy * e[1] + dz * e[2]) / d)) * Math.min(1, d / 1.5) * 0.85, f = 14000 / (1 + d * 0.11);
    if (now) { v.g.gain.value = v.g0 = g; v.pan.pan.value = v.p0 = p; v.low.frequency.value = f; }
    else if (Math.abs(g - v.g0) > 0.004 || Math.abs(p - v.p0) > 0.01) { v.g0 = g; v.p0 = p; v.g.gain.setTargetAtTime(g, t, 0.05); v.pan.pan.setTargetAtTime(p, t, 0.05); v.low.frequency.setTargetAtTime(f, t, 0.05); }
  }
  pick(key, n) { let i = Math.floor(Math.random() * n); if (n > 1 && i === this.last[key]) i = (i + 1) % n; this.last[key] = i; return i; }
  throat(kind, pos, gain = 0.6) { return !!this.from(`throat/${kind}${this.pick(kind, THROATS[kind])}`, pos, { gain, rate: 0.88 + Math.random() * 0.2 }); }

  // something hard meets somebody; no two the same twice running
  blow(kind, pos, gain = 1) { return !!this.from(`hit/${kind}${this.pick(kind, HITS[kind])}`, pos, { gain, rate: 0.94 + Math.random() * 0.12 }); }

  // An enemy opens its mouth. Two at a time at most, and nobody talks over themselves.
  bark(e, kind, { gain = 1, chance = 1 } = {}) {
    const ctx = this.audio.ctx; if (!ctx || !this.list || this.now && !this.now.over) return false; const t = ctx.currentTime, corvo = e.type === 'corvo', urgent = kind === 'alert' || kind === 'hurt' || kind === 'down' || kind === 'found';
    if (Math.random() > chance || (e.saidT || 0) > t || this.talkers() > (urgent ? 1 : 0) || !urgent && t < this.hush) return false;
    const v = (e.voice ??= Math.floor(Math.abs(e.home.x * 7.3 + e.home.z * 3.1)) % VOICES[corvo ? 'corvo' : 'errante']), pool = corvo ? CORVO[kind] : ERRANTE, line = pool[this.pick(corvo ? kind : 'errante', pool.length)], who = (corvo ? 'corvo' : 'errante') + v;
    const id = voiceId(corvo ? Lang.cur : 'pt', who, corvo ? tr(line) : line.pt), reach = corvo ? (kind === 'idle' ? 34 : 60) : 17; if (!this.kept.get(id)?.buffer) { this.load(id); return false; }
    const said = this.from(id, e.group.position, { gain, reach, who }); if (!said) return false; const long = this.kept.get(id).buffer.duration; e.saidT = t + long + (urgent ? 1.5 : 4); this.hush = t + long + (corvo ? 2.5 : 1.2);
    if (e.group.position.distanceTo(this.audio.listener.position) < reach * 0.62) this.caption?.(corvo ? 'Corvo' : null, line, long * 1000 + 700); e.said = said; return true;
  }
  // A conversation begins: whoever was shouting trails off within a quarter of a second.
  shush() { if (!this.audio.ctx) return; for (const v of this.live) if (v.who) { v.gain = 0; try { v.src.stop(this.audio.ctx.currentTime + 0.25); } catch { /* over already */ } } }
  talkers() { let n = 0; for (const v of this.live) if (v.who) n++; return n; }
  // Beatriz, at your elbow, when it is not a conversation.
  her(kind, pos) {
    const ctx = this.audio.ctx; if (!ctx || !this.list || this.now && !this.now.over) return false; const t = ctx.currentTime, urgent = kind === 'behind'; if (!urgent && t < this.hush || this.herT > t) return false; const pool = HER[kind], line = pool[this.pick(`her${kind}`, pool.length)], id = voiceId(Lang.cur, 'Beatriz', tr(line));
    const said = this.from(id, pos, { gain: 1.5, reach: 40, who: 'Beatriz' }); if (!said) return false; const long = this.kept.get(id).buffer.duration; this.herT = t + long + (urgent ? 5 : 9); this.hush = t + long + 2; this.caption?.('Beatriz', line, long * 1000 + 900); this.herSaid = said; return true;
  }

  tick(dt) {
    if (!this.audio.ctx || !this.mouth) return; const n = this.now; this.quiet = n?.over ? this.quiet + dt : 0; let a = 0;
    if (n?.src) { this.mouth.getFloatTimeDomainData(this.wave); for (const x of this.wave) a += x * x; a = Math.min(1, Math.sqrt(a / 512) * 7); } this.level += (a - this.level) * Math.min(1, dt * (a > this.level ? 26 : 14)); if (this.level < 0.004) this.level = 0;
    // A voice is over when its time is up, whatever the sound card says: one that stalls (headphones pulled out,
    // a page nobody has clicked on yet) never reports the end, and every voice since would be moved about for ever.
    const real = performance.now(), running = this.audio.ctx.state === 'running'; for (const v of this.live) if (real > v.until) { this.live.delete(v); v.src.onended = null; try { v.src.stop(); } catch { /* over already */ } v.g.disconnect(); } else if (v.pos && running) this.place(v, false);
  }
}
