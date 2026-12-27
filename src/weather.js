// CINZA — the weather. The evening starts gold, clouds over the
// avenue, breaks when the bells do, is a storm by the bridge, and eases on the hill. It is not only a picture: rain drowns
// footsteps and shortens sight, and thunder will cover a gunshot for those who wait for it.
import { rain, overcast, sunlight } from './engine/materials.js';
import { Rain } from './engine/rain.js';
import { wind, FROM_SEA } from './engine/wind.js';

//                 cloud  rain
const BY_STAGE = { 5: [0.24, 0], 6: [0.5, 0], 7: [0.74, 0.08], 8: [0.92, 0.55], 9: [1, 1], 10: [0.62, 0.12], 11: [0.4, 0], 12: [0.34, 0] };
const CLEAR = [0, 0];
const SUN = 6.2;

export class Weather {
  constructor(scene, engine, world, audio) {
    this.engine = engine; this.world = world; this.audio = audio;
    this.rain = new Rain(scene, engine);
    engine.rain = this.rain;
    this.goal = CLEAR; this.cloud = 0; this.fall = 0;
    this.toStrike = 14; this.strikeT = 9; this.power = 0; this.claps = []; this.rollT = 0;
    this.wind = wind; this.lull = 0; this.outdoors = 1; this.calm = false;          // calm: reduced motion, no hard flashes
    this.struck = 0;
  }

  setStage(n, snap = false) {
    this.goal = BY_STAGE[n] || CLEAR;
    if (!snap) return;
    [this.cloud, this.fall] = this.goal;
    this.toStrike = 14; this.strikeT = 9; this.rollT = 0; this.claps.length = 0;
  }

  // how much of a sound the player makes is left by the time an enemy could hear it
  get hush() {
    const wet = 1 - 0.38 * this.fall * this.outdoors;
    return this.rollT > 0 ? wet * (this.outdoors > 0.4 ? 0.3 : 0.6) : wet;
  }
  get murk() { return 1 - 0.24 * this.fall; }       // how far anyone can see

  strike(near = Math.random()) {
    this.power = 0.45 + near * 0.55; this.strikeT = 0; this.struck++;
    this.toStrike = 12 + Math.random() * 14;
    this.claps.push({ t: 0.5 + (1 - near) * 2.2, near });
  }

  // An evening breeze that rises with the cloud and blows hard in the rain, and never quite
  // steadily: it drops for a few seconds and comes back.
  blow(dt) {
    this.lull += dt; const t = this.lull, ebb = 0.8 + 0.2 * Math.sin(t * 0.19) * Math.sin(t * 0.071 + 1);
    const force = (0.34 + 0.28 * this.cloud + 0.6 * this.fall) * ebb;
    wind.blow(dt, this.calm ? force * 0.3 : force); this.audio.setWind(force); const d = this.rain.fall, k = 1.1 + 1.9 * force; d.x = FROM_SEA.x * k; d.z = FROM_SEA.y * k;
  }

  update(dt, eye, outdoors) {
    this.outdoors = wind.open = outdoors;
    const ease = (v, g, s) => v + Math.sign(g - v) * Math.min(Math.abs(g - v), dt / s);
    this.cloud = ease(this.cloud, this.goal[0], 26);
    this.fall = ease(this.fall, this.cloud > 0.3 || this.goal[1] < this.fall ? this.goal[1] : this.fall, 24);

    if (this.fall > 0.6 && (this.toStrike -= dt) <= 0) this.strike();
    this.strikeT += dt; this.rollT = Math.max(0, this.rollT - dt);
    for (let i = this.claps.length - 1; i >= 0; i--) {
      const c = this.claps[i];
      if ((c.t -= dt) > 0) continue;
      this.claps.splice(i, 1); this.rollT = 2.4 + c.near;
      this.audio.thunder(c.near, outdoors); this.onThunder?.(c.near);
    }
    // two beats of light, never more: quick to come, slower to go
    const s = this.strikeT, beat = (t0, k) => (s < t0 ? 0 : Math.exp(-(s - t0) * k));
    const flash = this.calm ? 0.22 * beat(0, 2.2) : Math.max(beat(0, 11), 0.75 * beat(0.42, 5.5));

    const u = this.engine.u;
    u.storm.value = this.cloud; u.flash.value = flash * this.power * Math.min(1, this.cloud * 1.4);
    const clear = 1 - this.cloud;
    u.beams.value = clear * clear;
    this.world.sun.intensity = this.world.bounce.intensity = SUN * (0.03 + 0.97 * clear * clear);
    rain.value = this.fall; overcast.value = this.cloud; { const s = this.world.sun; sunlight.light.value.set(s.color.r, s.color.g, s.color.b).multiplyScalar(s.intensity); }
    this.audio.setRain(this.fall, outdoors);
    this.world.hush = this.hush; this.world.murk = this.murk;
    this.rain.update(dt, eye, (x, z, y) => this.world.groundAt(x, z, y), (x, z) => this.world.land.tallAt(x, z));
  }
}
