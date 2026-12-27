// CINZA — the sound of the place: worked out as it is needed with WebAudio, except for the
// voices (voice.js), which were recorded. Four channels meet in the master: the world, which
// gets the echo of wherever you are standing; speech; music; and the menus, which are dry.
import { Echo } from './echo.js';
import { Music } from './music.js';
import { Voices } from './voice.js';
import { Sounds } from './sounds.js';

const MENU = new Set(['pickup', 'objective', 'dialogue', 'click', 'craft', 'success', 'focusIn', 'paper']);
// what the infected used to be made of, and the recordings that have taken over from it
const BLOWS = { meleeHit: ['plank', 1], hitFlesh: ['shot', 0.75], hurt: ['hurt', 0.95] };
const THROAT = { errante: ['moan', 0.85], chaseRoar: ['roar', 1.15], attackSnarl: ['snarl', 0.95], infectedDown: ['die', 0.9] };

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.droneNodes = null;
    this.heartbeatOn = false;
    this.heartT = 0;
    this.crowT = 8;
    this.listener = null;     // camera, set by main — for positional audio
    this.maxAudible = 60;
    this._dest = null;        // temp routing target for the current play() call
    this.levels = { voice: 1, music: 0.7 }; this.deaf = 0; this.voices = new Voices(this); this.sounds = new Sounds(this); this.music = new Music(this);
  }

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;                     // no sound here: everything else still works
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.68;
    const lid = this.ctx.createDynamicsCompressor(); lid.threshold.value = -5; lid.knee.value = 5; lid.ratio.value = 14; lid.attack.value = 0.002; lid.release.value = 0.16;
    this.master.connect(lid).connect(this.ctx.destination);        // a shotgun in a vault must not clip
    const bus = (g = 1) => { const b = this.ctx.createGain(); b.gain.value = g; b.connect(this.master); return b; };
    this.air = bus(); this.sfx = bus(); this.menu = bus(); this.speech = bus(); this.tune = bus(0);
    this.send = this.ctx.createGain(); this.sfx.connect(this.send); const near = this.ctx.createGain(); near.gain.value = 0.3; this.speech.connect(near).connect(this.send);
    this.echo = new Echo(this.ctx, this.send, this.master); this.echo.prepare();
    this.startAmbience(); this.voices.init(); this.sounds.init(); this.music.init(); this.mix();
  }

  mix() { if (!this.ctx) return; const t = this.ctx.currentTime; this.speech.gain.setTargetAtTime(this.levels.voice, t, 0.03); this.tune.gain.setTargetAtTime(this.levels.music, t, 0.05); }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  whiteBuffer(seconds = 3) {
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * seconds), this.ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  // brown noise is worth keeping: working it out afresh for every footstep cost a millisecond
  noiseBuffer(seconds = 2) {
    const key = Math.ceil(seconds * 2) / 2; this._noise ||= new Map(); if (this._noise.has(key)) return this._noise.get(key); const b = this._brown(key); this._noise.set(key, b); return b;
  }
  _brown(seconds) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.96 + white * 0.04;
      data[i] = last * 6;
    }
    return buf;
  }

  // ---- ambience beds -------------------------------------------------------------
  // One bed for the whole city made every district sound identical. Each zone now mixes
  // its own set of loops, crossfaded over a couple of seconds as you move between them.
  makeBed({ filter = 'lowpass', freq = 360, q = 0.7, gain = 0, lfoRate = 0.09, lfoDepth = 80, white = false }) {
    const src = this.ctx.createBufferSource();
    src.buffer = white ? this.whiteBuffer(4) : this.noiseBuffer(4);
    src.loop = true;
    const filt = this.ctx.createBiquadFilter();
    filt.type = filter;
    filt.frequency.value = freq;
    filt.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    if (lfoDepth > 0) {
      const lfo = this.ctx.createOscillator();
      lfo.frequency.value = lfoRate;
      const lg = this.ctx.createGain();
      lg.gain.value = lfoDepth;
      lfo.connect(lg).connect(filt.frequency);
      lfo.start();
    }
    src.connect(filt).connect(g).connect(this.air);
    src.start();
    return { gain: g, target: gain };
  }

  startAmbience() {
    this.beds = {
      // water moving past stone — the Douro, heard from the quays and the bridge
      river: this.makeBed({ filter: 'lowpass', freq: 360, gain: 0, lfoRate: 0.09, lfoDepth: 80 }),
      // open wind over rooftops and terraces
      wind:  this.makeBed({ filter: 'bandpass', freq: 700, q: 0.5, gain: 0, lfoRate: 0.06, lfoDepth: 300 }),
      // enclosed room tone: the station hall, the market, the cellars
      room:  this.makeBed({ filter: 'lowpass', freq: 190, gain: 0, lfoRate: 0.04, lfoDepth: 40 }),
      // the herd: hundreds of feet dragging, felt more than heard
      herd:  this.makeBed({ filter: 'bandpass', freq: 240, q: 0.9, gain: 0, lfoRate: 0.5, lfoDepth: 120 }),
      // rain on stone and water, and the same rain heard from under a roof
      rainOut: this.makeBed({ filter: 'bandpass', freq: 3400, q: 0.35, gain: 0, lfoRate: 0.11, lfoDepth: 700, white: true }),
      rainIn: this.makeBed({ filter: 'lowpass', freq: 520, gain: 0, lfoRate: 0.07, lfoDepth: 90, white: true }),
    };
    this.zone = null;
    this.spotT = 4;
    this.setZone('ribeira');
  }

  // mix per zone — [river, wind, room, herd]
  setZone(zone, outdoors = 1) {
    if (this.echo) this.echo.set(zone, outdoors);
    if (!this.ctx || !this.beds || this.zone === zone) return;
    this.zone = zone;
    const MIX = {
      ribeira: [0.30, 0.07, 0.00, 0.00],
      city:    [0.07, 0.13, 0.02, 0.00],
      station: [0.00, 0.03, 0.15, 0.00],
      market:  [0.00, 0.05, 0.11, 0.00],
      se:      [0.05, 0.16, 0.00, 0.00],
      bridge:  [0.26, 0.19, 0.00, 0.10],
      caves:   [0.02, 0.02, 0.17, 0.00],
    };
    const m = MIX[zone] || MIX.city;
    const keys = ['river', 'wind', 'room', 'herd'];
    keys.forEach((k, i) => { if (this.beds[k]) this.beds[k].target = m[i]; }); this.open = m[1]; this.setWind(this.gale ?? 0.34);
  }

  // The same wind that moves the leaves: about what each place always had on a still evening, twice that in the storm.
  setWind(force) { this.gale = force; if (this.beds && this.open !== undefined) this.beds.wind.target = this.open * (0.62 + 1.1 * force); }

  setRain(level, outdoors) {
    if (!this.beds) return;
    this.beds.rainOut.target = level * (0.012 + 0.075 * outdoors);
    this.beds.rainIn.target = level * 0.085 * (1 - outdoors * 0.55);
  }

  // One bell, struck: the partials of a real one, none of them quite in tune with the rest.
  bell(f, when, gain, dest, long = 1) {
    const t = this.ctx.currentTime + when; for (const [r, g, d] of [[0.5, 0.55, 5.2], [1, 0.8, 3.6], [1.19, 0.5, 2.6], [1.5, 0.32, 2.0], [2.0, 0.62, 2.4], [2.52, 0.2, 1.1], [3.01, 0.16, 0.9], [4.17, 0.1, 0.5]]) {
      const o = this.ctx.createOscillator(), a = this.ctx.createGain(); o.frequency.value = f * r * (1 + (Math.random() - 0.5) * 0.0016); a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(gain * g, t + 0.006); a.gain.exponentialRampToValueAtTime(0.0001, t + d * long); o.connect(a).connect(dest); o.start(t); o.stop(t + d * long + 0.05); } }
  // The carillon of the Clérigos, going on by itself: heard from everywhere, softer and
  // duller the further away you are.
  bells(on) {
    this.bellsOn = on; if (!this.ctx) return; if (!this.bellBus) { this.bellBus = this.ctx.createGain(); this.bellLow = this.ctx.createBiquadFilter(); this.bellLow.type = 'lowpass'; this.bellBus.connect(this.bellLow).connect(this.master); const d = this.ctx.createDelay(1.2), fb = this.ctx.createGain(); d.delayTime.value = 0.43; fb.gain.value = 0.32; this.bellLow.connect(d); d.connect(fb).connect(d); fb.connect(this.master); this.bellBus.gain.value = 0; }
    this.bellT = Math.min(this.bellT ?? 0, 0.3);
  }
  tickBells(dt) {
    if (!this.bellsOn || !this.ctx) return; if (!this.bellBus) this.bells(true); const L = this.listener?.position, d = L ? Math.hypot(L.x + 138.6, L.z + 549) : 200, k = 1 / (1 + d / 190); this.bellBus.gain.value += (0.5 * k - this.bellBus.gain.value) * Math.min(1, dt * 2); this.bellLow.frequency.value = 900 + 5200 * k * k;
    if ((this.bellT -= dt) > 0) return; const TUNE = [[523, 0], [494, 0.62], [440, 1.24], [392, 1.86], [330, 2.7], [392, 3.32], [440, 3.94], [262, 4.9], [523, 6.4], [440, 7.02], [494, 7.64], [392, 8.26], [330, 9.1], [294, 9.72], [262, 10.6]]; for (const [f, t] of TUNE) this.bell(f, t, 0.085, this.bellBus, f < 300 ? 1.4 : 1); this.bellT = 13.4;
  }
  // A clap close by cracks first; all of them roll away over the river.
  thunder(near = 0.5, outdoors = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, dur = 4.5 + near * 1.5, loud = (0.30 + near * 0.42) * (0.55 + 0.45 * outdoors);
    const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuffer(dur);
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(outdoors > 0.4 ? 420 + near * 900 : 260, t); f.frequency.exponentialRampToValueAtTime(75, t + dur * 0.8);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
    let at = t + 0.05; g.gain.linearRampToValueAtTime(loud, at);
    for (const k of [0.35, 0.8, 0.4, 0.55, 0.22]) { at += 0.28 + Math.random() * 0.4; g.gain.linearRampToValueAtTime(loud * k, at); }
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.air); src.start(t); src.stop(t + dur);
    if (near > 0.45 && outdoors > 0.4) { this.noiseBurst(0.09, 0.30 * near, 2600, 0, 'highpass'); this.noiseBurst(0.4, 0.26 * near, 1300, 0.03); }
  }

  // a zone-flavoured one-shot: gulls on the water, crows in the streets, drips indoors,
  // iron complaining on the bridge, masonry letting go somewhere out of sight
  // somewhere up over the roofs, in no particular direction
  afar() { const p = this.listener?.position; if (!p) return null; const a = Math.random() * 6.283, d = 14 + Math.random() * 45; return { x: p.x + Math.cos(a) * d, y: p.y + 8 + Math.random() * 14, z: p.z + Math.sin(a) * d }; }

  ambientSpot() {
    const z = this.zone;
    const r = Math.random();
    if (z === 'ribeira') {
      if (r < 0.7) this.play('gullCall', this.afar());
      else this.noiseBurst(1.4, 0.03, 420, 0, 'lowpass');
    } else if (z === 'station' || z === 'caves' || z === 'market') {
      if (r < 0.55) { this.blip(2100, 0.05, 0.05, 'sine', 0, 700); }        // a drip
      else if (r < 0.8) this.noiseBurst(0.9, 0.025, 220, 0, 'lowpass');      // settling dust
      else this.blip(120, 0.7, 0.035, 'triangle', 0, 80);                    // something shifting
    } else if (z === 'bridge') {
      if (r < 0.35) { this.blip(180, 1.6, 0.05, 'sawtooth', 0, 120); }        // iron groan
      else if (r < 0.7) this.play('gullCall', this.afar());
      else this.noiseBurst(1.8, 0.03, 300, 0, 'lowpass');
    } else {
      if (r < 0.3) this.play('crowCall', this.afar());
      else if (r < 0.6) this.noiseBurst(1.6, 0.028, 500, 0, 'lowpass');      // distant collapse
      else this.blip(90, 1.1, 0.03, 'triangle', 0, 60);                      // a timber giving
    }
  }

  blip(freq, dur, gainV, type = 'sine', when = 0, freqEnd = null) {
    const t = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (freqEnd) osc.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gainV, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this._dest || this.sfx);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  noiseBurst(dur, gainV, filterFreq, when = 0, type = 'lowpass') {
    const t = this.ctx.currentTime + when;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer(dur + 0.1);
    const filt = this.ctx.createBiquadFilter();
    filt.type = type;
    filt.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainV, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filt).connect(g).connect(this._dest || this.sfx);
    src.start(t);
    src.stop(t + dur + 0.1);
  }

  // build a stereo-panned, distance-attenuated routing node for a world position
  spatialDest(pos) {
    if (!pos || !this.listener || !this.ctx.createStereoPanner) return null;
    const cp = this.listener.position;
    const dx = pos.x - cp.x, dy = pos.y - cp.y, dz = pos.z - cp.z;
    const dist = Math.hypot(dx, dy, dz) || 0.001;
    if (dist > this.maxAudible) return 'silent';
    const gn = this.ctx.createGain();
    gn.gain.value = Math.pow(1 - dist / this.maxAudible, 1.5);
    const e = this.listener.matrixWorld.elements; // camera right vector = column 0
    const pan = Math.max(-1, Math.min(1, (dx * e[0] + dy * e[1] + dz * e[2]) / dist));
    const sp = this.ctx.createStereoPanner();
    sp.pan.value = pan;
    sp.connect(gn).connect(this.sfx);
    return sp;
  }

  crowCry() {
    const n = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const start = i * (0.3 + Math.random() * 0.15);
      this.blip(420 + Math.random() * 80, 0.16, 0.022, 'sawtooth', start, 300);
    }
  }

  tick(dt) {
    if (!this.ctx) return;
    this.tickBells(dt); this.voices.tick(dt); this.music.tick(dt);
    // everything else makes room for somebody talking
    this.deaf = Math.max(0, this.deaf - dt * 0.9); const hush = Math.min(this.voices.now?.src ? 0.5 : 1, 1 - this.deaf * 0.75);      // and for a moment after a gun goes off there is nothing else
    this._hush = (this._hush ?? 1) + (hush - (this._hush ?? 1)) * Math.min(1, dt * (hush < (this._hush ?? 1) && this.deaf ? 30 : 4)); if (Math.abs(this._hush - this.air.gain.value) > 0.002) this.air.gain.value = this._hush;
    // ease each bed toward its zone target
    if (this.beds) {
      for (const k in this.beds) {
        const b = this.beds[k];
        const v = b.gain.gain.value;
        if (Math.abs(v - b.target) > 0.0005) b.gain.gain.value = v + (b.target - v) * Math.min(1, dt * 0.7);
      }
    }
    this.spotT -= dt;
    if (this.spotT <= 0) {
      this.spotT = 7 + Math.random() * 13;
      this.ambientSpot();
    }
    if (this.heartbeatOn) {
      this.heartT -= dt;
      if (this.heartT <= 0) {
        this.heartT = 0.85;
        this.blip(58, 0.14, 0.16, 'sine');
        this.blip(52, 0.12, 0.12, 'sine', 0.18);
      }
    }
  }

  setHeartbeat(on) { this.heartbeatOn = on; }

  play(name, pos = null, how = null) {
    if (!this.ctx) return;
    if (this.sounds.play(name, pos, how)) return;
    const T = THROAT[name]; if (T && pos && this.voices.throat(T[0], pos, T[1])) return;
    const B = BLOWS[name]; if (B && this.voices.blow(B[0], pos || this.listener?.position, B[1])) return;
    if (MENU.has(name)) this._dest = this.menu;
    if (pos) {
      const dest = this.spatialDest(pos);
      if (dest === 'silent') return;   // too far to hear
      this._dest = dest;
    }
    try {
      this._playInner(name);
    } finally {
      this._dest = null;
    }
  }

  _playInner(name) {
    switch (name) {
      case 'step':
        this.noiseBurst(0.09, 0.05 + Math.random() * 0.03, 280 + Math.random() * 140);
        this.blip(70 + Math.random() * 20, 0.05, 0.02, 'sine');
        break;
      case 'stepRun':
        // heavier, louder — a real footfall you (and the infected) can hear
        this.noiseBurst(0.12, 0.11 + Math.random() * 0.04, 340 + Math.random() * 160);
        this.blip(58 + Math.random() * 22, 0.09, 0.06, 'sine', 0, 42);
        break;
      case 'land':
        this.noiseBurst(0.16, 0.16, 240);
        this.blip(52, 0.12, 0.1, 'sine', 0, 34);
        break;
      case 'vault':
        // palms on stone, cloth dragging over it
        this.noiseBurst(0.08, 0.1, 700, 0, 'bandpass');
        this.noiseBurst(0.22, 0.06, 420, 0.07);
        this.blip(64, 0.1, 0.05, 'sine', 0.02, 44);
        break;
      case 'stepInfected':
        // wet, dragging shuffle
        this.noiseBurst(0.14, 0.05, 500, 0, 'bandpass');
        this.blip(60, 0.08, 0.03, 'sawtooth', 0, 40);
        break;
      case 'stepBoot':
        // scavenger's hard boot on stone
        this.noiseBurst(0.07, 0.06, 900, 0, 'bandpass');
        this.blip(90, 0.05, 0.035, 'square', 0, 60);
        break;
      case 'paper':
        // a stiff sheet shaken out of its folds
        for (let i = 0; i < 5; i++) this.noiseBurst(0.05 + Math.random() * 0.05, 0.05 + Math.random() * 0.04, 2600 + Math.random() * 2600, i * 0.055 + Math.random() * 0.03, 'bandpass');
        this.noiseBurst(0.2, 0.035, 900, 0.2);
        break;
      case 'plop':
        // something small and wooden, let down gently into a river
        this.noiseBurst(0.09, 0.05, 1500, 0, 'bandpass');
        this.blip(260, 0.12, 0.06, 'sine', 0.01, 620);
        this.blip(330, 0.09, 0.03, 'sine', 0.16, 700);
        this.noiseBurst(0.5, 0.018, 700, 0.1);
        break;
      case 'pickup':
        this.blip(620, 0.16, 0.05);
        this.blip(930, 0.2, 0.04, 'sine', 0.08);
        break;
      case 'objective':
        this.blip(392, 0.3, 0.045);
        this.blip(494, 0.34, 0.045, 'sine', 0.14);
        this.blip(587, 0.5, 0.045, 'sine', 0.28);
        break;
      case 'dialogue':
        this.blip(420, 0.07, 0.028, 'triangle');
        break;
      case 'click':
        this.blip(1400, 0.03, 0.04, 'square');
        break;
      case 'throw':
        this.noiseBurst(0.15, 0.05, 1900);
        break;
      case 'brickLand':
        this.noiseBurst(0.12, 0.14, 800);
        this.blip(140, 0.09, 0.07, 'triangle', 0.01);
        break;
      case 'brickHit':
        this.noiseBurst(0.1, 0.12, 600);
        this.blip(90, 0.12, 0.09, 'triangle');
        break;
      case 'wings': {      // a flock going up: a clatter that comes apart into single beats
        for (let i = 0, at = 0; i < 26; i++) { const k = 1 - i / 26; this.noiseBurst(0.035 + Math.random() * 0.03, 0.17 * k * (0.5 + Math.random() * 0.5), 900 + Math.random() * 1500, at, 'bandpass'); at += 0.022 + Math.random() * (0.03 + 0.06 * (1 - k)); }
        break; }
      case 'crowUp': case 'crowCall': this.crowCry(); break;
      case 'gullUp': case 'gullCall': for (const [f, at] of [[1500, 0.1], [1380, 0.42], [1290, 0.7]]) this.blip(f + Math.random() * 120, 0.26, 0.06, 'sawtooth', at, f * 0.62); break;
      case 'swing':
        // a real whoosh — air moving past the plank
        this.noiseBurst(0.16, 0.14, 1700, 0, 'bandpass');
        this.blip(320, 0.12, 0.05, 'sine', 0, 120);
        break;
      case 'revolverFire':
        // sharp crack + low thump + tail
        this.noiseBurst(0.04, 0.5, 5000, 0, 'highpass');
        this.noiseBurst(0.12, 0.4, 1200);
        this.blip(90, 0.14, 0.28, 'sawtooth', 0, 45);
        this.noiseBurst(0.55, 0.06, 600, 0.05); // reverb tail off the buildings
        break;
      case 'shotgunFire':
        this.noiseBurst(0.06, 0.6, 3500);
        this.noiseBurst(0.2, 0.5, 700);
        this.blip(70, 0.2, 0.32, 'sawtooth', 0, 38);
        this.noiseBurst(0.8, 0.08, 500, 0.06);
        break;
      case 'dryFire':
        this.blip(1800, 0.02, 0.06, 'square');
        this.noiseBurst(0.03, 0.05, 3000, 0.01, 'highpass');
        break;
      case 'reloadStart':
        this.blip(900, 0.03, 0.05, 'square');
        this.noiseBurst(0.05, 0.06, 1500, 0.1, 'bandpass');
        break;
      case 'reloadDone':
        this.noiseBurst(0.05, 0.08, 1200, 0, 'bandpass');
        this.blip(1200, 0.04, 0.07, 'square', 0.05); // cylinder snap / breech close
        break;
      case 'weaponSwitch':
        this.noiseBurst(0.04, 0.04, 2000, 0, 'bandpass');
        break;
      case 'hitFlesh':
        this.noiseBurst(0.1, 0.22, 520);
        this.blip(120, 0.12, 0.12, 'triangle', 0.01, 70);
        break;
      case 'meleeHit':
        // plank meeting body: a heavy wet thwack with a woody crack on top
        this.noiseBurst(0.12, 0.34, 430);
        this.blip(95, 0.16, 0.2, 'triangle', 0, 55);
        this.noiseBurst(0.05, 0.22, 2600, 0, 'bandpass'); // the wood
        break;
      case 'stepCrouch':
        this.noiseBurst(0.07, 0.02, 220);
        break;
      case 'focusIn':
        // a held breath — the world narrowing to a heartbeat
        this.blip(140, 0.6, 0.06, 'sine', 0, 70);
        this.noiseBurst(0.5, 0.035, 260, 0, 'lowpass');
        break;
      case 'molotov':
        // glass shatter → whoosh of ignition → a crackling tail
        this.noiseBurst(0.06, 0.34, 4200, 0, 'highpass');
        this.blip(2400, 0.04, 0.09, 'square', 0, 800);
        this.noiseBurst(0.55, 0.3, 850, 0.03);
        this.noiseBurst(1.3, 0.12, 1500, 0.12, 'bandpass');
        break;
      case 'craft':
        // parts coming together — a scrape of cloth/metal, then a soft settling click
        this.noiseBurst(0.16, 0.05, 1300, 0, 'bandpass');
        this.blip(520, 0.07, 0.05, 'triangle', 0.07, 360);
        break;
      case 'takedown':
        // muffled struggle + wet crunch, quiet so it stays stealthy
        this.noiseBurst(0.18, 0.09, 380);
        this.blip(85, 0.14, 0.06, 'triangle', 0.04);
        this.noiseBurst(0.1, 0.06, 900, 0.1, 'bandpass');
        break;
      case 'hurt':
        this.blip(92, 0.16, 0.22, 'sine', 0, 48);
        this.noiseBurst(0.1, 0.16, 420);
        break;
      case 'bandage':
        this.noiseBurst(0.35, 0.05, 1400, 0, 'bandpass');
        this.blip(520, 0.25, 0.04, 'sine', 0.3);
        break;
      case 'splash':
        this.noiseBurst(0.5, 0.2, 700);
        break;
      case 'errante': {
        // wet, guttural groan — layered, rasping, much more present
        const f = 82 + Math.random() * 44;
        this.blip(f, 0.85, 0.16, 'sawtooth', 0, f * 0.55);
        this.blip(f * 1.5, 0.6, 0.07, 'sawtooth', 0.05, f * 0.9);
        this.noiseBurst(0.7, 0.11, 520, 0.02);       // breath rasp
        this.noiseBurst(0.25, 0.06, 1600, 0.4, 'bandpass'); // wet gurgle tail
        break;
      }
      case 'eco': {
        // signature echolocation clicks — sharp, loud, unmistakable
        const k = 5 + Math.floor(Math.random() * 4);
        for (let i = 0; i < k; i++) {
          this.noiseBurst(0.025, 0.2, 3000 + Math.random() * 900, i * (0.06 + Math.random() * 0.03), 'bandpass');
        }
        this.blip(150, 0.5, 0.08, 'sawtooth', k * 0.07, 78); // rattling exhale
        this.noiseBurst(0.4, 0.05, 700, k * 0.07);
        break;
      }
      case 'corvo': {
        // scavengers muttering / calling to each other
        const words = 2 + Math.floor(Math.random() * 2);
        for (let i = 0; i < words; i++) {
          const base = 130 + Math.random() * 70;
          this.blip(base, 0.14, 0.09, 'sawtooth', i * 0.22, base * 1.3);
          this.blip(base * 2.2, 0.1, 0.03, 'square', i * 0.22 + 0.02);
        }
        break;
      }
      case 'chaseRoar': {
        // infected has locked on — a rising shriek, loud and awful
        this.blip(120, 0.6, 0.22, 'sawtooth', 0, 620);
        this.blip(200, 0.55, 0.14, 'sawtooth', 0.03, 900);
        this.noiseBurst(0.5, 0.16, 1800, 0.05);
        this.noiseBurst(0.35, 0.1, 3200, 0.1, 'highpass');
        break;
      }
      case 'corvoAlert': {
        // human shout — "ALI! APANHA-A!"
        this.blip(180, 0.22, 0.16, 'sawtooth', 0, 260);
        this.blip(150, 0.26, 0.14, 'sawtooth', 0.26, 210);
        this.blip(240, 0.2, 0.1, 'square', 0.5, 300);
        break;
      }
      case 'corvoShot': {
        // a Corvo's old rifle — flatter, drier crack than yours, with a slap-back
        this.noiseBurst(0.035, 0.4, 4200, 0, 'highpass');
        this.noiseBurst(0.1, 0.32, 1000);
        this.blip(100, 0.1, 0.2, 'sawtooth', 0, 52);
        this.noiseBurst(0.4, 0.05, 550, 0.06);
        break;
      }
      case 'attackSnarl':
        this.blip(140, 0.3, 0.09, 'sawtooth', 0, 70);
        this.noiseBurst(0.25, 0.09, 1100, 0.02);
        break;
      case 'infectedDown':
        this.blip(120, 0.5, 0.07, 'sawtooth', 0, 45);
        this.noiseBurst(0.3, 0.1, 500, 0.15);
        break;
      case 'manDown':
        this.blip(200, 0.25, 0.06, 'sawtooth', 0, 90);
        this.noiseBurst(0.3, 0.1, 450, 0.1);
        break;
      case 'death':
        this.blip(160, 1.6, 0.1, 'sawtooth', 0, 40);
        this.noiseBurst(1.2, 0.1, 300, 0.2);
        break;
      case 'winch':
        // dry iron, six years without oil
        for (let i = 0; i < 9; i++) { this.blip(880 + Math.random() * 420, 0.17, 0.05, 'sawtooth', i * 0.28, 1500 + Math.random() * 500); this.noiseBurst(0.06, 0.13, 2400, i * 0.28 + 0.12, 'bandpass'); this.blip(130, 0.07, 0.09, 'square', i * 0.28 + 0.13, 70); }
        break;
      case 'gateSlam':
        this.noiseBurst(0.5, 0.2, 900, 0, 'bandpass'); this.blip(90, 0.5, 0.2, 'sawtooth', 0.42, 38); this.noiseBurst(0.35, 0.3, 700, 0.42); for (let i = 0; i < 5; i++) { this.blip(74 + Math.random() * 20, 0.16, 0.12, 'sine', 0.95 + i * 0.27 + Math.random() * 0.1, 40); this.noiseBurst(0.12, 0.1, 500, 0.95 + i * 0.27); }
        break;
      case 'radio':
        for (let i = 0; i < 6; i++) this.noiseBurst(0.22 + Math.random() * 0.3, 0.035, 1500 + Math.random() * 1500, i * 0.24, 'bandpass'); this.blip(1240, 0.5, 0.012, 'sine', 0.3, 620); this.blip(660, 0.2, 0.02, 'sine', 1.4);
        break;
      case 'success':
        this.blip(392, 0.35, 0.05);
        this.blip(494, 0.35, 0.05, 'sine', 0.2);
        this.blip(587, 0.4, 0.05, 'sine', 0.4);
        this.blip(784, 0.9, 0.05, 'sine', 0.6);
        break;
    }
  }

  setDrone(on) {
    if (!this.ctx) return;
    if (on && !this.droneNodes) {
      const o1 = this.ctx.createOscillator();
      o1.type = 'sawtooth';
      o1.frequency.value = 48;
      const o2 = this.ctx.createOscillator();
      o2.type = 'sawtooth';
      o2.frequency.value = 48.6;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 160;
      const g = this.ctx.createGain();
      g.gain.value = 0;
      g.gain.linearRampToValueAtTime(0.05, this.ctx.currentTime + 2.5);
      o1.connect(filt);
      o2.connect(filt);
      filt.connect(g).connect(this.air);
      o1.start();
      o2.start();
      this.droneNodes = { o1, o2, g };
    } else if (!on && this.droneNodes) {
      const { o1, o2, g } = this.droneNodes;
      g.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 1.5);
      setTimeout(() => { try { o1.stop(); o2.stop(); } catch (e) { /* stopped */ } }, 1800);
      this.droneNodes = null;
    }
  }
}
