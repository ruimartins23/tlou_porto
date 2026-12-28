// CINZA — everything with weight to it: guns, hands on guns, feet, falls, and what breaks.
// They are recordings (tools/sounds.py cuts them), several of each, never the same one twice
// running. Each is played from where it happens: it takes time to arrive, the far ones have
// lost their edge, and a wall in between takes the rest.
const BASE = `${import.meta.env?.BASE_URL ?? '/'}sound/`;

// what the game asks for: which recording, how loud beside you, how far it is half as loud,
// where it is gone, and how much no two are alike
const B = (kind, gain, half = 4, reach = 45, vary = 0.05, rate = 1) => ({ kind, gain, half, reach, vary, rate });
const BOOK = {
  revolverFire: [B('revolver', 1.0, 22, 320, 0.03)], shotgunFire: [B('shotgun', 1.12, 26, 360, 0.03)], corvoShot: [B('pistol', 0.95, 20, 320, 0.04)],
  dryFire: [B('dry', 0.5)], weaponSwitch: [B('cloth', 0.55, 3, 20, 0.08, 1.1)], sheathe: [B('strap', 0.36, 4, 40, 0.06, 0.88)], unsheathe: [B('strap', 0.62)], raise: [B('cloth', 0.5, 3, 20)], reloadDone: [B('close', 0.62)], shotgunShut: [B('shut', 0.7)],
  open: [B('open', 0.5)], eject: [B('eject', 0.42)], round: [B('round', 0.55)], break: [B('break', 0.55)], shell: [B('shell', 0.55)],
  swing: [B('swing', 0.62, 5, 26, 0.09)], throw: [B('toss', 0.75)], land: [B('land', 0.62, 5, 30)], vault: [B('climb', 0.75, 4, 24)], bodyFall: [B('fall', 0.72, 6, 48, 0.07)],
  brickLand: [B('brick', 0.72, 7, 70, 0.08)], brickHit: [B('fall', 0.5, 6, 50, 0.08, 1.25), B('brick', 0.32, 6, 50, 0.08)], bottleBreak: [B('glass', 0.7, 8, 80)],
  molotov: [B('glass', 0.72, 8, 90), B('blaze', 0.75, 9, 90)], takedown: [B('cloth', 0.8, 3, 14), B('fall', 0.22, 3, 14, 0.05, 1.3)],
  chip: [B('chip', 0.62, 7, 70, 0.12)], clang: [B('clang', 0.6, 9, 90, 0.12)], splinter: [B('splinter', 0.6, 7, 60, 0.1)],
  gullCall: [B('gull', 0.5, 18, 170, 0.08)], crowCall: [B('crow', 0.42, 18, 170, 0.07)], gullUp: [B('gull', 0.42, 12, 90, 0.08, 1.05)], crowUp: [B('crow', 0.45, 12, 90, 0.07)], wings: [B('wings', 0.85, 8, 70, 0.07)],
  canTap: [B('clang', 0.34, 4, 46, 0.16, 2.1)], bottleTap: [B('chip', 0.42, 4, 40, 0.12, 1.7)], ballTap: [B('fall', 0.34, 4, 34, 0.1, 1.8)],
  plankWall: [B('splinter', 0.62, 5, 40, 0.1, 0.8), B('chip', 0.25, 5, 40, 0.1)],
};
// things done with the hands take a moment: [seconds in, recording]
const HANDS = {
  pickup: [[0, B('cloth', 0.5, 3, 14, 0.1)], [0.09, B('strap', 0.34, 3, 14, 0.08, 1.2)]],
  bandage: [[0, B('strap', 0.4)], [0.16, B('cloth', 0.85, 4, 45, 0.12, 0.85)], [0.44, B('cloth', 0.8, 4, 45, 0.12, 1.1)], [0.7, B('cloth', 0.75, 4, 45, 0.12, 0.95)], [0.95, B('strap', 0.45, 4, 45, 0.05, 1.15)]],
  craft: [[0, B('strap', 0.5)], [0.14, B('cloth', 0.7, 4, 45, 0.1, 0.9)], [0.34, B('chip', 0.26, 4, 45, 0.1, 1.3)], [0.5, B('cloth', 0.6, 4, 45, 0.1, 1.15)], [0.68, B('close', 0.34, 4, 45, 0.05, 0.85)]],
  gateSlam: [[0, B('clang', 1.0, 16, 140, 0.04, 0.55)], [0.02, B('fall', 0.8, 14, 120, 0.04, 0.7)], [0.19, B('clang', 0.42, 12, 110, 0.05, 0.72)]],
};
const GAIT = { step: 0.30, stepRun: 0.62, stepCrouch: 0.085 };
const UNDER = ['stone', 'stone', 'stone', 'earth', 'earth', 'puddle'];      // as the map numbers its ground

export class Sounds {
  constructor(audio) {
    this.audio = audio; this.kept = new Map(); this.last = {}; this.count = null; this.blocked = null; this.land = null; this.played = {};
    this.reader = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(2, 1, 44100);
    this.ready = fetch(`${BASE}list.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((l) => (this.count = l));
  }
  async init() {
    const list = await this.ready; if (!list) return; const all = Object.entries(list).flatMap(([k, n]) => Array.from({ length: n }, (_, i) => k + i));
    await Promise.all(Array.from({ length: 6 }, async () => { while (all.length) { const id = all.shift(); await fetch(`${BASE}${id}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))).then((b) => this.reader.decodeAudioData(b)).then((b) => this.kept.set(id, b)).catch(() => null); } }));
  }
  pick(kind) { const n = this.count?.[kind] || 0; let i = Math.floor(Math.random() * n); if (n > 1 && i === this.last[kind]) i = (i + 1 + Math.floor(Math.random() * (n - 1))) % n; this.last[kind] = i; return this.kept.get(kind + i); }

  // one recording, from one place; `late` seconds from now
  put(b, pos, late = 0, loud = 1) {
    const A = this.audio, ctx = A.ctx, buffer = this.pick(b.kind); if (!buffer) return false;
    let g = b.gain * loud * (0.92 + Math.random() * 0.16), pan = 0, edge = 18000;
    if (pos && A.listener) {
      const L = A.listener, e = L.matrixWorld.elements, x = pos.x - L.position.x, y = (pos.y ?? 0) - L.position.y, z = pos.z - L.position.z, d = Math.hypot(x, y, z) || 0.01; if (d > b.reach) return true;
      g *= (1 / (1 + (d / b.half) ** 1.35)) * Math.min(1, (b.reach - d) / (b.reach * 0.3)); pan = Math.max(-1, Math.min(1, (x * e[0] + y * e[1] + z * e[2]) / d)) * Math.min(1, d / 2.5) * 0.8;
      edge = 18000 / (1 + d * 0.045); if (d > 3 && this.blocked?.(pos)) { edge = Math.min(edge, 1500); g *= 0.62; } late += d / 343;
    }
    if (g < 0.002) return true;
    const t = ctx.currentTime + late, src = ctx.createBufferSource(), vol = ctx.createGain(); src.buffer = buffer; src.playbackRate.value = b.rate * (1 + (Math.random() * 2 - 1) * b.vary); vol.gain.value = g; let out = src;
    if (edge < 16000) { const low = ctx.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = edge; out = out.connect(low); }
    if (pan) { const p = ctx.createStereoPanner(); p.pan.value = pan; out = out.connect(p); }
    out.connect(vol).connect(A.sfx); src.onended = () => vol.disconnect(); src.start(t); return true;
  }

  // true if there was a recording for it; otherwise the old way of making it will have to do
  play(name, pos, how) {
    if (!this.audio.ctx || !this.kept.size) return false; this.played[name] = (this.played[name] || 0) + 1;
    if (name in GAIT) return this.step(name, pos, how);
    if (name === 'stepBoot') { this.put(B(this.floor(pos), 0.5, 5, 34, 0.06, 0.9), pos); return true; }
    if (name === 'stepInfected') { this.put(B('drag', 0.42, 4, 26, 0.12), pos); this.put(B(this.floor(pos), 0.2, 4, 22, 0.1, 0.8), pos, 0.03); return true; }
    if (name === 'reloadStart') return this.reload(how || {});
    if (HANDS[name]) { for (const [t, b] of HANDS[name]) this.put(b, pos, t, how?.loud ?? 1); return true; }
    const L = BOOK[name]; if (!L) return false; for (const b of L) this.put(b, pos, 0, how?.loud ?? 1);
    if (name === 'revolverFire' || name === 'shotgunFire') { this.audio.deaf = name === 'shotgunFire' ? 1 : 0.7; if (!pos) this.put(B('cloth', 0.25), null, 0.05); }
    return true;
  }

  // what is under somebody's feet
  floor(pos) {
    const A = this.audio, L = this.land; if (!pos || !L) return 'stone'; if (A.zone === 'bridge' && pos.y - L.at(pos.x, pos.z) > 2) return 'iron';
    if (pos.y - L.at(pos.x, pos.z) > 0.4) return A.zone === 'station' || A.zone === 'caves' ? 'floor' : 'stone'; if (this.inside?.(pos)) return 'floor'; return UNDER[L.kindAt(pos.x, pos.z)] || 'stone';
  }
  step(name, pos, how) {
    const at = how?.at || pos || this.audio.listener?.position || null, on = this.floor(at), g = GAIT[name] * (how?.loud ?? 1); this.put(B(on, g, 4, 30, 0.07, name === 'stepRun' ? 0.97 : 1), pos);
    if (name !== 'stepCrouch' && Math.random() < 0.6) this.put(B('cloth', g * 0.34, 3, 12, 0.12, 1.15), pos, 0.04);
    if (this.wet > 0.35 && on !== 'floor' && at && !this.inside?.(at)) this.put(B('puddle', g * 0.5 * this.wet, 4, 24, 0.14, 1.1), pos, 0.012); return true;
  }

  // thumb the cylinder open, shake the empties out, feed it, and the last sound is the snap
  reload({ gun = 'revolver', n = 6, dur = 1.5 } = {}) {
    const put = (k, t) => { for (const b of BOOK[k]) this.put(b, null, t); };
    if (gun === 'shotgun') { put('break', dur * 0.10); put('eject', dur * 0.24); for (let i = 0; i < Math.min(2, n); i++) put('shell', dur * (0.40 + i * 0.25)); }
    else { put('open', dur * 0.08); put('eject', dur * 0.22); const m = Math.min(6, n), gap = Math.min(0.15, (dur * 0.52) / m); for (let i = 0; i < m; i++) put('round', dur * 0.40 + i * gap); }
    return true;
  }
}
