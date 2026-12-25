// CINZA — weapon system: melee plank, revolver, sawn-off shotgun.
// Owns view-models, firing, hitscan, recoil, reload, ammo.
import * as THREE from 'three';
import { SHOT } from './engine/physics.js';
import { plank, revolver, shotgun } from './arms.js';

// A shot has to be able to land at contact range. The old 0.4m floor plus a near-root
// sphere test meant point-blank shots passed straight through.
const MIN_HIT = 0.04;

function muzzleFlashTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,250,220,1)');
  g.addColorStop(0.3, 'rgba(255,200,90,0.85)');
  g.addColorStop(0.7, 'rgba(255,120,40,0.3)');
  g.addColorStop(1, 'rgba(255,90,30,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  // star spikes
  ctx.strokeStyle = 'rgba(255,240,180,0.9)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(32, 32);
    ctx.lineTo(32 + Math.cos(a) * 30, 32 + Math.sin(a) * 30);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const WEAPONS = {
  plank:    { name: 'Plank',        kind: 'melee',   dmg: 48, range: 2.5, cooldown: 0.5, noise: 4 },
  revolver: { name: 'Revolver',     kind: 'gun',     dmg: 62, range: 90, cooldown: 0.5, noise: 34, pellets: 1, spread: 0.006, mag: 6, kick: 0.055 },
  shotgun:  { name: 'Sawn-off',     kind: 'gun',     dmg: 26, range: 34, cooldown: 0.9, noise: 44, pellets: 8, spread: 0.09, mag: 2, kick: 0.14 },
};

// ---------------------------------------------------------------- where a bullet lands
// Bodies lean, limp, duck and lurch, so a shot is tested against the skeleton as it stands
// this instant and not against a post where the body ought to be. Bones as capsules:
// [from, to, radius, part], with a little more than flesh allowed, because a mouse is not a hand.
const BONES = [
  ['neck', 'head', 0.09, 'body'], ['hips', 'neck', 0.215, 'body'],
  ['arm.L', 'fore.L', 0.085, 'arm'], ['fore.L', 'hand.L', 0.075, 'arm'], ['arm.R', 'fore.R', 0.085, 'arm'], ['fore.R', 'hand.R', 0.075, 'arm'],
  ['thigh.L', 'shin.L', 0.115, 'leg'], ['shin.L', 'foot.L', 0.09, 'leg'], ['thigh.R', 'shin.R', 0.115, 'leg'], ['shin.R', 'foot.R', 0.09, 'leg'],
];
const SKULL = 0.155;
// a head is worth the risk; a leg will not kill, but it will stop them where they are
const PARTS = { head: { dmg: 2.7, stun: 1.2 }, body: { dmg: 1, stun: 0.5 }, arm: { dmg: 0.6, stun: 0.45 }, leg: { dmg: 0.7, stun: 1.0 } };
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _u = new THREE.Vector3(), _w = new THREE.Vector3();

// how far along the ray it meets the capsule a-b, or Infinity. A muzzle already inside
// the body counts as touching it: something on top of you must not be safe there.
function capsule(o, d, a, b, r) {
  _u.subVectors(b, a); _w.subVectors(o, a);
  const uu = _u.dot(_u), ud = _u.dot(d), uw = _u.dot(_w), dw = d.dot(_w), den = uu - ud * ud;
  let s = den > 1e-6 ? (uw - ud * dw) / den : 0;
  s = Math.max(0, Math.min(1, s));
  const t = Math.max(0, s * ud - dw);
  s = uu > 1e-6 ? Math.max(0, Math.min(1, (uw + t * ud) / uu)) : 0;
  const x = _w.x + d.x * t - _u.x * s, y = _w.y + d.y * t - _u.y * s, z = _w.z + d.z * t - _u.z * s, off = x * x + y * y + z * z;
  return off > r * r ? Infinity : Math.max(MIN_HIT, t - Math.sqrt(r * r - off));
}

function strike(e, o, d, reach) {
  const p = e.group.position, B = e.figure.bones;
  // nowhere near: most of them, most of the time
  _w.set(p.x - o.x, p.y + 0.95 - o.y, p.z - o.z); const along = _w.dot(d);
  if (along < -1.4 || along - 1.4 > reach || _w.lengthSq() - along * along > 1.96) return null;
  e.group.updateMatrixWorld(true);
  const at = (n, v) => v.setFromMatrixPosition(B[n].matrixWorld);
  let t = Infinity, part = null;
  at('neck', _a); at('head', _b); const up = _b.clone().sub(_a).normalize(), skull = _b.clone().addScaledVector(up, 0.055), crown = _b.clone().addScaledVector(up, 0.12), h = capsule(o, d, skull, crown, SKULL);
  for (const [from, to, r, name] of BONES) { const k = capsule(o, d, at(from, _a), at(to, _b), r); if (k < t) { t = k; part = name; } }
  // the skull wins over the neck and collar it overlaps
  if (h < Infinity && h < t + 0.12) { t = Math.min(h, t); part = 'head'; }
  return t < reach ? { t, part } : null;
}

const REACH = new THREE.Vector3(), WAY = new THREE.Vector3();
// The swing, as moments: when, then how far from rest the fist is and how far it has turned.
const BLOW = [[0, 0, 0, 0, 0, 0, 0], [0.13, 0.05, 0.12, 0.05, 0.42, -0.38, -0.30], [0.34, -0.25, -0.03, -0.17, -0.72, 0.72, 0.42], [0.52, -0.33, -0.10, -0.12, -0.95, 0.98, 0.62], [1, 0, 0, 0, 0, 0, 0]], POSE = [0, 0, 0, 0, 0, 0];
function SWING(t) {
  let i = 0; while (i < BLOW.length - 2 && t > BLOW[i + 1][0]) i++; const a = BLOW[i], b = BLOW[i + 1]; let k = (t - a[0]) / (b[0] - a[0]);
  k = i === 0 ? k * (2 - k) : i === 1 ? k * k * (1.6 - 0.6 * k) : i === 2 ? k * (2 - k) : k * k * (3 - 2 * k); for (let n = 0; n < 6; n++) POSE[n] = a[n + 1] + (b[n + 1] - a[n + 1]) * k; return POSE;
}

export class WeaponSystem {
  constructor(camera, world, audio, player) {
    this.camera = camera;
    this.world = world;
    this.audio = audio;
    this.player = player;
    this.scene = world.scene;

    this.owned = { plank: false, revolver: false, shotgun: false };
    this.ammoInMag = { revolver: 0, shotgun: 0 };
    this.ammoReserve = { revolver: 0, shotgun: 0 };
    this.active = null;      // key of active weapon
    this.cooldown = 0;
    this.swingT = 1;         // melee anim
    this.recoilT = 0;        // gun anim 0..1 decaying
    this.reloadT = 0;
    this.reloadTarget = 0;
    this.bobT = 0;

    this.flashTex = muzzleFlashTexture();

    // view-models
    this.models = {
      plank: plank(),
      revolver: revolver(),
      shotgun: shotgun(),
    };
    for (const k in this.models) {
      this.models[k].visible = false;
      this.models[k].traverse((o) => {
        if (o.isLight) o.layers.enable(1); else o.layers.set(1);
      });
      camera.add(this.models[k]);
    }

    // muzzle flash sprite + light (shared)
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.flashTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0,
    }));
    this.flash.scale.set(0.5, 0.5, 1);
    this.flash.visible = false;
    this.flash.layers.set(1);   // drawn with the weapon, over the world
    camera.add(this.flash);


    this.aiming = false;      // aim-down-sights

    // callbacks set by main
    this.enemies = [];
    this.onNoise = null;      // (worldPos, radius) => void
    this.onHudChange = null;  // () => void
    this.onHit = null;        // (headshot, killed) => void
  }

  give(key, reserveAmmo = 0) {
    this.owned[key] = true;
    const w = WEAPONS[key];
    if (w.kind === 'gun') {
      this.ammoReserve[key] += reserveAmmo;
      // top off the magazine from reserve
      const need = w.mag - this.ammoInMag[key];
      const take = Math.min(need, this.ammoReserve[key]);
      this.ammoInMag[key] += take;
      this.ammoReserve[key] -= take;
    }
    if (!this.active) this.switchTo(key);
    else if (w.kind === 'gun') this.switchTo(key); // auto-equip a newly found gun
    this.onHudChange?.();
  }

  addAmmo(key, rounds) {
    if (!this.owned[key]) return;
    this.ammoReserve[key] += rounds;
    this.onHudChange?.();
  }

  switchTo(key) {
    if (!this.owned[key] || this.active === key) return;
    if (this.reloadT > 0) return;
    this.active = key; this.blow = null;
    for (const k in this.models) this.models[k].visible = (k === key);
    const rest = this.models[key].userData.rest;
    this.models[key].position.copy(rest.pos);
    this.models[key].rotation.copy(rest.rot);
    this.cooldown = Math.max(this.cooldown, 0.28);
    this.equipT = 0;          // play the raise-from-hip animation
    this.audio?.play('weaponSwitch');
    this.onHudChange?.();
  }

  cycle(dir) {
    const order = ['plank', 'revolver', 'shotgun'].filter((k) => this.owned[k]);
    if (order.length < 2) return;
    let i = order.indexOf(this.active);
    i = (i + dir + order.length) % order.length;
    this.switchTo(order[i]);
  }

  get activeWeapon() { return this.active ? WEAPONS[this.active] : null; }

  ammoLabel() {
    const w = this.activeWeapon;
    if (!w) return '';
    if (w.kind === 'melee') return '—';
    return `${this.ammoInMag[this.active]} / ${this.ammoReserve[this.active]}`;
  }

  canReload() {
    const w = this.activeWeapon;
    if (!w || w.kind !== 'gun') return false;
    return this.ammoInMag[this.active] < w.mag && this.ammoReserve[this.active] > 0 && this.reloadT <= 0;
  }

  reload() {
    if (!this.canReload()) return false;
    this.reloadTarget = this.active === 'shotgun' ? 1.1 : 1.5;
    this.reloadT = this.reloadTarget;
    this.audio?.play('reloadStart');
    return true;
  }

  finishReload() {
    const w = this.activeWeapon;
    const need = w.mag - this.ammoInMag[this.active];
    const take = Math.min(need, this.ammoReserve[this.active]);
    this.ammoInMag[this.active] += take;
    this.ammoReserve[this.active] -= take;
    this.audio?.play('reloadDone');
    this.onHudChange?.();
  }

  // main fire — routed from mouse click
  fire() {
    if (!this.active || this.cooldown > 0 || this.reloadT > 0) return false;
    const w = this.activeWeapon;
    if (w.kind === 'melee') return this.melee(w);
    return this.shoot(w);
  }

  melee(w) {
    this.cooldown = w.cooldown;
    this.swingT = 0; this.blow = w;
    this.audio?.play('swing');
    // melee is quiet — only a soft noise
    if (this.onNoise) this.onNoise(this.player.position.clone(), w.noise);
    return true;
  }

  // The plank arrives a tenth of a second after the arm sets off, and everything about the
  // blow — the sound, the blood, the jolt — belongs to that moment and not to the click.
  land(w) {
    const fwd = this.forwardVec();
    let hit = false, killed = false;
    for (const e of this.enemies) {
      if (!e.active || e.dead) continue;
      const to = e.group.position.clone(); to.y += 1.1; to.sub(this.player.position);
      const d = to.length();
      if (d < w.range + 0.2) {                 // they had a tenth of a second to step back in
        const flat = new THREE.Vector3(to.x, 0, to.z).normalize();
        // generous arc so hits land where they look like they should
        if (to.normalize().dot(fwd) > 0.3 || d < 1.2) {
          const k = e.takeHit(w.dmg, flat, { stun: 0.42, melee: true });
          const impact = e.group.position.clone(); impact.y += 1.05;
          this.spawnImpact(impact, true, null, e.type);   // spores off the infected, blood off a Corvo
          hit = true; killed = killed || k;
        }
      }
    }
    if (hit) {
      this.onHit?.(false, killed);               // crosshair hitmarker
      this.player.shake(killed ? 0.17 : 0.1);    // felt impact
      this.swingHold = 0.05;                      // hit-stick: plank "connects" and holds a beat
    }
    return hit;
  }

  // using it, or about to: not the moment to let it hang
  get busy() { return this.aiming || this.reloadT > 0 || this.cooldown > 0 || (this.restT ?? 9) < 2.5; }

  // any live enemy inside the plank's reach & arc right now? (drives the crosshair cue)
  meleeReady() {
    const w = this.activeWeapon;
    if (!w || w.kind !== 'melee') return false;
    const fwd = this.forwardVec();
    for (const e of this.enemies) {
      if (!e.active || e.dead) continue;
      const to = e.group.position.clone(); to.y += 1.1; to.sub(this.player.position);
      const d = to.length();
      if (d < w.range && (to.normalize().dot(fwd) > 0.28 || d < 1.2)) return true;
    }
    return false;
  }

  shoot(w) {
    if (this.ammoInMag[this.active] <= 0) {
      this.audio?.play('dryFire');
      this.cooldown = 0.25;
      // auto-reload if we have reserve
      if (this.ammoReserve[this.active] > 0) this.reload();
      return false;
    }
    this.ammoInMag[this.active]--;
    this.cooldown = w.cooldown;
    this.recoilT = 1;
    this.audio?.play(this.active === 'shotgun' ? 'shotgunFire' : 'revolverFire');

    // Aim is sampled BEFORE recoil — the shot goes where you were pointing, not where the
    // gun kicked to. (Kicking first made every bullet land high by the full kick angle.)
    const origin = this.camera.position.clone();
    const baseFwd = this.forwardVec();

    // recoil kick to aim (applies to the *next* shot)
    this.player.pitch = Math.min(1.45, this.player.pitch + w.kick);
    this.player.yaw += (Math.random() - 0.5) * w.kick * 0.5;

    // muzzle flash
    this.showFlash(w);

    // hitscan pellets — aiming down sights tightens the spread sharply
    const spread = w.spread * (this.aiming ? 0.28 : 1);
    for (let p = 0; p < w.pellets; p++) {
      const dir = baseFwd.clone();
      dir.x += (Math.random() - 0.5) * spread * 2;
      dir.y += (Math.random() - 0.5) * spread * 2;
      dir.z += (Math.random() - 0.5) * spread * 2;
      dir.normalize();
      this.castPellet(origin, dir, w);
    }

    // gunshots are LOUD — every infected in earshot converges
    if (this.onNoise) this.onNoise(this.player.position.clone(), w.noise);
    this.onHudChange?.();

    if (this.ammoInMag[this.active] <= 0 && this.ammoReserve[this.active] > 0) {
      // leave empty; player reloads with R (or auto next shot)
    }
    return true;
  }

  castPellet(origin, dir, w) {
    // the world first: whatever stops a bullet, the ground included
    const wall = this.world.physics.raycast(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, w.range, SHOT);
    const wallDist = wall ? wall.t : w.range;

    // then whoever is in the way first, and where on them
    let best = null, bestT = wallDist, part = null;
    for (const e of this.enemies) {
      if (!e.active || e.dead) continue;
      const h = strike(e, origin, dir, bestT);
      if (h) { best = e; bestT = h.t; part = h.part; }
    }
    if (best) {
      const P = PARTS[part], dmg = w.dmg * P.dmg * (this.active === 'shotgun' ? (1 - Math.min(1, bestT / w.range) * 0.5) : 1);
      best.takeHit(dmg, dir.clone().setY(0).normalize(), { stun: P.stun });
      this.spawnImpact(origin.clone().addScaledVector(dir, bestT), true, dir.clone().negate(), best.type);
      this.onHit?.(part === 'head', best.dead);
    } else if (wall) {
      this.spawnImpact(new THREE.Vector3(wall.x, wall.y, wall.z), false, new THREE.Vector3(wall.nx, wall.ny, wall.nz));
    }
  }

  // Impacts go through the world's pooled particle system. This used to allocate a
  // Sprite and a material per hit and start its own requestAnimationFrame loop, so the
  // puffs kept animating through hitstop and through the pause screen.
  spawnImpact(pos, flesh, normal, type = null) {
    const n = normal ? new THREE.Vector3(normal.x, normal.y, normal.z).normalize() : null;
    if (flesh) {
      // the infected are a fungus wearing a person: they release spores, not blood
      this.world.burst(type === 'corvo' ? 'blood' : 'spore', pos, n, 1);
    } else {
      this.world.burst('dust', pos, n, 1);
      this.world.burst('spark', pos, n, 0.6);
    }
  }

  showFlash(w) {
    const muzzle = this.models[this.active].userData.muzzle || new THREE.Vector3(0, 0, -0.35);
    const held = this.models[this.active];
    held.updateMatrix();
    this.flash.position.copy(muzzle).applyMatrix4(held.matrix);          // on the muzzle, wherever the gun is pointing
    // at 0.35m from the eye a 0.5m sprite filled the frame; the world flash light carries
    // the punch, the sprite only needs to sit on the muzzle
    this.flash.scale.setScalar(this.active === 'shotgun' ? 0.11 : 0.075);
    this.flash.material.opacity = 1;
    this.flash.material.rotation = Math.random() * Math.PI;
    this.flash.visible = true;
    this.flash.getWorldPosition(this._flashWorld || (this._flashWorld = new THREE.Vector3()));
    // 26 here, a third of a metre from the eye, whited out the whole frame for four
    // frames on every shot; the flash should light the wall beside you, not blind you
    this.world.flashAt(this._flashWorld, this.active === 'shotgun' ? 13 : 8);
    this.flashDecay = 1;
  }

  forwardVec() {
    return new THREE.Vector3(
      -Math.sin(this.player.yaw) * Math.cos(this.player.pitch),
      Math.sin(this.player.pitch),
      -Math.cos(this.player.yaw) * Math.cos(this.player.pitch)
    ).normalize();
  }

  // The fist goes round with the plank; the elbow stays by her side, a little drawn along.
  reach(model) {
    const a = model.userData.arm; if (!a) return; const { pos, rot } = model.userData.rest;
    a.home ||= a.way.clone().multiplyScalar(0.34).add(a.h.group.position).applyEuler(rot).add(pos);
    const fist = REACH.copy(a.h.group.position).applyEuler(model.rotation).add(model.position), way = WAY.copy(a.home).sub(fist).applyQuaternion(model.quaternion.clone().invert()).normalize();
    a.bent = true; a.h.elbow(way.x, way.y, way.z);
  }

  update(dt, moving, running) {
    this.cooldown = Math.max(0, this.cooldown - dt); this.restT = this.cooldown > 0 || this.aiming ? 0 : (this.restT ?? 9) + dt;
    if (this.swingHold > 0) this.swingHold -= dt;              // hit-stick: hold the plank on contact
    else { const was = this.swingT; this.swingT = Math.min(1, was + dt * 3.4); if (this.blow && was < 0.3 && this.swingT >= 0.3) { const w = this.blow; this.blow = null; this.land(w); } }
    this.recoilT = Math.max(0, this.recoilT - dt * 6);
    this.equipT = Math.min(1, (this.equipT ?? 1) + dt * 3.6);  // draw/raise animation

    // reload timing
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) this.finishReload();
    }

    // muzzle flash decay
    if (this.flashDecay > 0) {
      this.flashDecay -= dt * 12;
      this.flash.material.opacity = Math.max(0, this.flashDecay);
      if (this.flashDecay <= 0) this.flash.visible = false;
    }

    if (!this.active) return;
    const model = this.models[this.active];
    const rest = model.userData.rest;
    const w = this.activeWeapon;

    // view bob
    if (moving) this.bobT += dt * (running ? 11 : 8);
    const bobY = moving ? Math.sin(this.bobT) * 0.006 : 0;
    const bobX = moving ? Math.cos(this.bobT * 0.5) * 0.004 : 0;

    if (w.kind === 'melee') {
      const s = this.swingT;
      if (s < 1 || this.swingHold > 0) {
        // up and back, across and down to the left, and home again
        const at = SWING(Math.min(1, s)); model.position.set(rest.pos.x + at[0], rest.pos.y + at[1], rest.pos.z + at[2]); model.rotation.set(rest.rot.x + at[3], rest.rot.y + at[4], rest.rot.z + at[5]);
        this.reach(model);
      } else {
        if (model.userData.arm?.bent) { const a = model.userData.arm; a.bent = false; a.h.elbow(a.way.x, a.way.y, a.way.z); }
        model.position.set(rest.pos.x + bobX, rest.pos.y + bobY, rest.pos.z);
        model.rotation.copy(rest.rot);
      }
    } else {
      // ADS blend — ease the gun toward a centered, sighted pose
      this.aimBlend = (this.aimBlend ?? 0) + ((this.aiming && this.reloadT <= 0 ? 1 : 0) - (this.aimBlend ?? 0)) * Math.min(1, dt * 12);
      const ab = this.aimBlend;
      // gun recoil: kick back + up, then settle (reduced while aiming)
      const r = this.recoilT * this.recoilT;
      let ry = rest.rot.x + r * 0.35;
      let pz = rest.pos.z + r * 0.09;
      let py = rest.pos.y + r * 0.02;
      // reload dip
      if (this.reloadT > 0) {
        const phase = 1 - this.reloadT / this.reloadTarget;
        const dip = Math.sin(phase * Math.PI);
        py -= dip * 0.14;
        ry += dip * 0.5;
      }
      // sighted pose: bring to centreline, pull in close, kill the bob
      const { x: aimX, y: aimY, z: aimZ } = model.userData.aim;
      const bob = 1 - ab;
      model.position.set(
        THREE.MathUtils.lerp(rest.pos.x + bobX * bob, aimX, ab),
        THREE.MathUtils.lerp(py + bobY * bob, aimY + r * 0.012, ab),
        THREE.MathUtils.lerp(pz, aimZ + r * 0.05, ab)
      );
      model.rotation.set(THREE.MathUtils.lerp(ry, r * 0.16, ab), THREE.MathUtils.lerp(rest.rot.y, 0, ab), rest.rot.z * (1 - ab));
    }

    // equip raise: the weapon swings up from the hip when first drawn
    if (this.equipT < 1) {
      const e = 1 - this.equipT;
      const ease = e * e;
      model.position.y -= ease * 0.42;
      model.position.z += ease * 0.13;
      model.rotation.x += ease * 1.0;
    }
    // nobody holds a plank in a dying man's face: it comes down while people are talking
    this.down = (this.down ?? 0) + ((this.atEase ? 1 : 0) - (this.down ?? 0)) * Math.min(1, dt * (this.atEase ? 4 : 8));
    if (this.down > 0.002) { const k = this.down * this.down * (3 - 2 * this.down); model.position.y -= k * 0.7; model.position.z += k * 0.13; model.rotation.x += k * 0.8; }
  }
}
