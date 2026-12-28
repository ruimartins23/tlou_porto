// CINZA — what a place does to a sound. Each kind of room is a burst of noise dying away
// at its own pace, duller the longer it lasts, with the first few returns where the walls
// would put them.
const ROOMS = {
  //         seconds, wet, how dull it gets, first returns [s, level]…
  quay:    [1.3, 0.13, 0.98, [[0.09, 0.3], [0.31, 0.22], [0.47, 0.12]]],      // the far bank answers late
  street:  [0.95, 0.20, 0.965, [[0.013, 0.5], [0.021, 0.42], [0.034, 0.34], [0.055, 0.2]]],   // four storeys either side
  square:  [1.6, 0.15, 0.98, [[0.06, 0.34], [0.11, 0.26], [0.19, 0.15]]],
  room:    [0.42, 0.20, 0.97, [[0.005, 0.5], [0.009, 0.4], [0.014, 0.35]]],
  hall:    [3.3, 0.30, 0.968, [[0.028, 0.4], [0.047, 0.32], [0.083, 0.24]]],   // tile, glass and nobody
  market:  [1.9, 0.22, 0.98, [[0.03, 0.4], [0.052, 0.3]]],
  vault:   [2.7, 0.33, 0.992, [[0.011, 0.5], [0.024, 0.45], [0.041, 0.36], [0.066, 0.26]]],
  deck:    [0.7, 0.07, 0.97, [[0.004, 0.35], [0.24, 0.12]]],
};
const PLACE = { ribeira: 'quay', city: 'street', se: 'square', station: 'hall', market: 'market', bridge: 'deck', caves: 'vault' };

export class Echo {
  constructor(ctx, input, output) { this.ctx = ctx; this.input = input; this.output = output; this.tails = new Map(); this.made = new Map(); this.on = null; }
  impulse([seconds, , dull, early]) {
    const sr = this.ctx.sampleRate, n = Math.floor(seconds * sr), buf = this.ctx.createBuffer(2, n, sr), k = -6.9 / n;
    for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); let y = 0, a = 0.85; const step = Math.pow(1 - dull, 1 / n); let open = 1; for (let i = 0; i < n; i++) { open *= step; a = 0.06 + 0.8 * open; y += (Math.random() * 2 - 1 - y) * a; d[i] = y * Math.exp(k * i) * Math.min(1, i / (sr * 0.012)) * 0.6; } for (const [t, g] of early) { const i = Math.floor((t + (c ? 0.0017 : 0) + t * 0.04 * c) * sr); if (i < n) d[i] += g * (c && t > 0.02 ? 0.8 : 1); } }
    return buf;
  }
  // How each dies away is worked out behind the title. What puts it on a sound takes ten megabytes for every second it
  // lasts and a few thousandths of a second to make, so there is one for where you are, and in a doorway two.
  prepare() { for (const k of Object.keys(ROOMS)) this.tail(k); }
  tail(k) { let b = this.tails.get(k); if (!b) this.tails.set(k, b = this.impulse(ROOMS[k])); return b; }
  room(k) { let r = this.made.get(k); if (!r) { r = { conv: this.ctx.createConvolver(), g: this.ctx.createGain(), wet: ROOMS[k][1] }; r.conv.buffer = this.tail(k); r.g.gain.value = 0; r.conv.connect(r.g).connect(this.output); this.made.set(k, r); } return r; }
  set(zone, outdoors = 1) {
    const k = outdoors < 0.35 && (zone === 'ribeira' || zone === 'city' || zone === 'se') ? 'room' : PLACE[zone] || 'street'; if (k === this.on) return; const t = this.ctx.currentTime, left = this.on, old = left && this.made.get(left); this.on = k;
    if (old) { old.g.gain.cancelScheduledValues(t); old.g.gain.setTargetAtTime(0, t, 0.35); clearTimeout(old.off); old.off = setTimeout(() => { if (this.on === left) return; try { this.input.disconnect(old.conv); } catch { /* let go already */ } old.conv.disconnect(); old.g.disconnect(); this.made.delete(left); }, 2600); }
    const r = this.room(k); clearTimeout(r.off); this.input.connect(r.conv); r.g.gain.cancelScheduledValues(t); r.g.gain.setTargetAtTime(r.wet, t, 0.3);
  }
}
