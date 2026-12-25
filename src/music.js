// CINZA — when there is music, and which. Played ahead of time by tools/music; this only
// decides. Mostly there is none: a guitar somewhere for half a minute, and then the river.
const BASE = `${import.meta.env?.BASE_URL ?? '/'}music/`;
const LOUD = { title: 0.62, walk1: 0.5, walk2: 0.5, walk3: 0.5, walk4: 0.5, hill: 0.72, river: 0.72, ending: 0.75, hunted: 0.5, wary: 0.42 };
const LOOP = new Set(['title', 'hunted', 'wary']);

export class Music {
  constructor(audio) { this.audio = audio; this.kept = new Map(); this.layers = new Map(); this.wait = 40; this.n = 0; this.danger = 0; this.cue = null; this.calm = 0; }
  init() { for (const n of ['wary', 'hunted']) this.load(n); }
  load(n) { let k = this.kept.get(n); if (!k) { k = { buffer: null }; k.wait = fetch(`${BASE}${n}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))).then((b) => this.audio.ctx.decodeAudioData(b)).then((b) => (k.buffer = b)).catch(() => null); this.kept.set(n, k); } return k.wait; }
  // bring a piece in over `rise` seconds; the same piece asked for twice is one piece
  start(n, rise = 1.5) {
    const L = this.layers.get(n); if (L) { L.want = LOUD[n]; L.rise = rise; return; } const l = { want: LOUD[n], rise, g: null, src: null }; this.layers.set(n, l);
    this.load(n).then((b) => { if (!b || this.layers.get(n) !== l) { if (this.layers.get(n) === l) this.layers.delete(n); return; } const ctx = this.audio.ctx; l.g = ctx.createGain(); l.g.gain.value = rise ? 0 : l.want; l.src = ctx.createBufferSource(); l.src.buffer = b; l.src.loop = LOOP.has(n); l.src.connect(l.g).connect(this.audio.tune); l.src.start(); l.src.onended = () => { l.g.disconnect(); if (this.layers.get(n) === l) this.layers.delete(n); if (!LOOP.has(n) && !/^walk|^title/.test(n)) this.kept.delete(n); }; });
  }
  stop(n, fall = 2) { const l = this.layers.get(n); if (l) { l.want = 0; l.rise = fall; } }
  // a moment with its own piece: everything else gets out of the way for it
  moment(n, rise = 1.2) { if (!this.audio.ctx) return; for (const k of this.layers.keys()) if (k !== n) this.stop(k, 1.8); this.cue = n; this.start(n, rise); this.wait = 90; }
  get playing() { return [...this.layers].filter(([, l]) => l.want > 0).map(([n]) => n); }

  // danger: 0 nobody knows, about a half somebody wonders, 1 they are coming
  tick(dt) {
    if (!this.audio.ctx) return; const talk = !!this.audio.voices?.now?.src;
    for (const [n, l] of this.layers) { if (!l.g) continue; const to = l.want * (talk && n !== 'hunted' ? 0.55 : 1), v = l.g.gain.value, k = dt / Math.max(0.05, l.rise) * LOUD[n]; l.g.gain.value = Math.abs(to - v) <= k ? to : v + Math.sign(to - v) * k; if (l.want === 0 && l.g.gain.value <= 0.0005) { try { l.src.stop(); } catch { /* gone */ } this.layers.delete(n); } }
    if (this.cue && !this.layers.has(this.cue)) this.cue = null;
    if (this.cue && this.danger < 0.9) return;
    if (this.danger >= 0.9) { this.calm = 0; if (this.cue) { this.stop(this.cue, 1); this.cue = null; } this.start('hunted', 0.5); this.stop('wary', 1.2); }
    else { this.calm += dt; if (this.calm > 3.5) this.stop('hunted', 5); if (this.danger > 0.3) this.start('wary', 2.5); else if (this.calm > 2) this.stop('wary', 5); }
    if (this.danger > 0.15) { for (const n of this.layers.keys()) if (n.startsWith('walk')) this.stop(n, 1.5); this.wait = Math.max(this.wait, 28); return; }
    if ((this.wait -= dt) < 0 && !talk) { this.wait = 85 + Math.random() * 75; this.start(`walk${1 + this.n++ % 4}`, 0.4); }
  }
}
