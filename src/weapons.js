// CINZA — weapon system: melee plank, revolver, sawn-off shotgun.
// Owns the models, firing, hitscan, recoil, reload, ammo. How they are held is ines.js.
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
const DIR = new THREE.Vector3(), FROM = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _u = new THREE.Vector3(), _w = new THREE.Vector3();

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

const RING = { metal: 'clang', wood: 'splinter' };      // what a bullet says about what it met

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

    this.flashTex = muzzleFlashTexture();

    this.models = { plank: plank(), revolver: revolver(), shotgun: shotgun() };
    for (const k in this.models) this.models[k].visible = false;

    // muzzle flash: a sprite out in the world, where the barrel ends
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.flashTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    this.flash.visible = false; this.flash.userData.dynamic = true; this.scene.add(this.flash);
    this.ines = null; this.view = null;                  // the body that holds them, and the camera behind it (set by main)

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
    this.active = key; this.eager = null; this.ines?.change(key);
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

  // still on its way from where she carries it to where it is used
  get drawing() { return (this.ines?.draw.left() ?? 0) > 0; }

  canReload() {
    const w = this.activeWeapon;
    if (!w || w.kind !== 'gun') return false;
    return this.ammoInMag[this.active] < w.mag && this.ammoReserve[this.active] > 0 && this.reloadT <= 0;
  }

  reload() {
    if (!this.canReload()) return false; if (this.drawing) { this.eager = 'reload'; return false; }
    this.reloadTarget = this.active === 'shotgun' ? 1.1 : 1.5;
    this.reloadT = this.reloadTarget; this.ines?.reload(this.reloadTarget);
    this.audio?.play('reloadStart', null, { gun: this.active, n: Math.min(this.activeWeapon.mag - this.ammoInMag[this.active], this.ammoReserve[this.active]), dur: this.reloadTarget });
    return true;
  }

  finishReload() {
    const w = this.activeWeapon;
    const need = w.mag - this.ammoInMag[this.active];
    const take = Math.min(need, this.ammoReserve[this.active]);
    this.ammoInMag[this.active] += take;
    this.ammoReserve[this.active] -= take;
    this.audio?.play(this.active === 'shotgun' ? 'shotgunShut' : 'reloadDone');
    this.onHudChange?.();
  }

  // main fire — routed from mouse click
  fire() {
    if (this.active && this.drawing) { this.eager = 'fire'; return false; }        // kept until her hand is ready for it
    if (!this.active || this.cooldown > 0 || this.reloadT > 0) return false;
    const w = this.activeWeapon;
    if (w.kind === 'melee') return this.melee(w);
    return this.shoot(w);
  }

  melee(w) {
    this.cooldown = w.cooldown;
    this.swingT = 0; this.blow = w; this.mark = this.nearest(w.range + 0.9); this.ines?.swing(this.mark);
    if (this.mark) { const q = this.mark.group.position, p = this.player, d = Math.hypot(q.x - p.position.x, q.z - p.position.z); if (d > 1.2 && p.grounded) { p.vel.x += ((q.x - p.position.x) / d) * 2.6; p.vel.z += ((q.z - p.position.z) / d) * 2.6; } }      // a step into it
    this.audio?.play('swing');
    // melee is quiet — only a soft noise
    if (this.onNoise) this.onNoise(this.player.position.clone(), w.noise);
    return true;
  }

  // Who the blow is meant for: whoever is nearest to where you are looking, or walking.
  nearest(reach) {
    const p = this.player, f = this.flat(); let best = null, least = Infinity;
    for (const e of this.enemies) {
      if (!e.active || e.dead) continue; const q = e.group.position, x = q.x - p.position.x, z = q.z - p.position.z, d = Math.hypot(x, z); if (d > reach || Math.abs(q.y + 1.68 - p.position.y) > 1.5) continue;
      const turn = d < 0.4 ? 1 : (x * f.x + z * f.z) / d; if (turn < 0.25 && d > 1.1) continue; const cost = d + (1 - turn) * 1.6; if (cost < least) { least = cost; best = e; }
    }
    return best;
  }
  flat() { const p = this.player; return { x: -Math.sin(p.yaw), z: -Math.cos(p.yaw) }; }

  // The plank arrives a tenth of a second after the arm sets off, and everything about the
  // blow — the sound, the blood, the jolt — belongs to that moment and not to the click.
  land(w) {
    const q = this.mark && !this.mark.dead ? this.mark.group.position : null, f = this.flat(), fwd = q ? new THREE.Vector3(q.x - this.player.position.x, 0, q.z - this.player.position.z).normalize() : new THREE.Vector3(f.x, 0, f.z);
    let hit = false, killed = false;
    for (const e of this.enemies) {
      if (!e.active || e.dead) continue;
      const to = e.group.position.clone(); to.y += 1.1; to.sub(this.player.position);
      const d = to.length();
      if (d < w.range + 0.2) {                 // they had a tenth of a second to step back in
        const flat = new THREE.Vector3(to.x, 0, to.z).normalize();
        // generous arc so hits land where they look like they should
        if (flat.dot(fwd) > 0.3 || d < 1.0) {
          const open = e.openT > 0; e.openT = 0; const k = e.takeHit(w.dmg * (open ? 1.6 : 1), flat, { stun: open ? 0.8 : 0.42, melee: true, force: open ? 6 : 4.2, side: this.ines?.side ? 1 : -1 });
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
    else {                                        // nobody there, but the wall was
      const o = this.shoulder(new THREE.Vector3()), at = this.world.physics.raycast(o.x, o.y, o.z, fwd.x, -0.1, fwd.z, w.range * 0.72, SHOT);
      if (at) { const p = new THREE.Vector3(at.x, at.y, at.z); this.audio?.play(at.collider?.of === 'metal' ? 'clang' : 'plankWall', p); this.world.burst('dust', p, new THREE.Vector3(at.nx, at.ny, at.nz), 0.5); this.player.shake(0.06); this.swingHold = 0.06; }
    }
    return hit;
  }

  // using it, or about to: not the moment to let it hang
  get busy() { return this.aiming || this.drawing || this.reloadT > 0 || this.cooldown > 0 || (this.restT ?? 9) < 2.5; }

  // any live enemy inside the plank's reach & arc right now? (drives the crosshair cue)
  meleeReady() {
    const w = this.activeWeapon;
    if (!w || w.kind !== 'melee') return false;
    return !!this.nearest(w.range);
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
    // It leaves from her, not from the lens: past her shoulder, at whatever the middle of the
    // picture is on. So a corner that hides you from them also stops your bullets.
    const target = this.aimPoint(true).clone(), origin = this.shoulder(new THREE.Vector3());
    const baseFwd = target.sub(origin).normalize();

    // recoil kick to aim (applies to the *next* shot)
    this.player.pitch = Math.min(1.45, this.player.pitch + w.kick);
    this.player.yaw += (Math.random() - 0.5) * w.kick * 0.5;

    this.ines?.shot(); this.showFlash(w);

    // hitscan pellets — aiming down sights tightens the spread sharply
    const spread = w.spread * (this.aiming ? 0.28 : 1);
    this.rang = false; for (let p = 0; p < w.pellets; p++) {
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
      best.takeHit(dmg, dir.clone().setY(0).normalize(), { stun: P.stun, part, force: this.active === 'shotgun' ? 7.5 - Math.min(5, bestT * 0.35) : 3.0 });
      this.spawnImpact(origin.clone().addScaledVector(dir, bestT), true, dir.clone().negate(), best.type);
      this.onHit?.(part === 'head', best.dead);
    } else if (wall) {
      const at = new THREE.Vector3(wall.x, wall.y, wall.z); this.spawnImpact(at, false, new THREE.Vector3(wall.nx, wall.ny, wall.nz)); if (!this.rang) { this.rang = true; this.audio?.play(RING[wall.collider?.of] || 'chip', at); }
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

  shoulder(out) {
    const p = this.player, f = this.flat(); return out.set(p.position.x - f.z * 0.2 + f.x * 0.1, p.position.y - 0.24 - p.crouchBlend * 0.42, p.position.z + f.x * 0.2 + f.z * 0.1);
  }

  // What the middle of the picture is on, from her shoulder outwards. Somebody close enough to
  // touch counts even when the line passes beside them: the lens looks past her, she does not.
  aimPoint(firing = false) {
    const c = this.camera, p = this.player, d = DIR.set(0, 0, -1).applyQuaternion(c.quaternion), out = this.sight ||= new THREE.Vector3(), skip = Math.max(0, (p.position.x - c.position.x) * d.x + (p.position.y - 0.2 - c.position.y) * d.y + (p.position.z - c.position.z) * d.z), from = FROM.copy(c.position).addScaledVector(d, skip);
    const w = this.activeWeapon, far = w?.kind === 'gun' ? w.range : 40, wall = this.world.physics.raycast(from.x, from.y, from.z, d.x, d.y, d.z, far, SHOT); let t = wall ? wall.t : far, who = null;
    for (const e of this.enemies) { if (!e.active || e.dead) continue; const h = strike(e, from, d, t); if (h) { t = h.t; who = e; } }
    out.copy(from).addScaledVector(d, t); this.onTarget = who;
    if (!who && firing) { const e = this.nearest(1.9); if (e) out.set(e.group.position.x, e.group.position.y + 1.2 * (e.tall ?? 1), e.group.position.z); }
    return out;
  }

  showFlash() {
    const big = this.active === 'shotgun', at = this._flashWorld ||= new THREE.Vector3();
    if (this.ines) this.ines.muzzle(at); else this.shoulder(at);
    this.flash.position.copy(at).addScaledVector(DIR.set(0, 0, -1).applyQuaternion(this.camera.quaternion), big ? 0.12 : 0.08);
    this.flash.scale.setScalar(big ? 0.62 : 0.40); this.flash.material.opacity = 1; this.flash.material.rotation = Math.random() * Math.PI; this.flash.visible = true;
    this.world.flashAt(at, big ? 20 : 12); this.flashDecay = 1;
  }

  update(dt, moving, running) {
    this.cooldown = Math.max(0, this.cooldown - dt); this.restT = this.cooldown > 0 || this.aiming ? 0 : (this.restT ?? 9) + dt;
    if (this.swingHold > 0) this.swingHold -= dt;              // hit-stick: hold the plank on contact
    else { const was = this.swingT; this.swingT = Math.min(1, was + dt * 2.6); if (this.blow && was < 0.4 && this.swingT >= 0.4) { const w = this.blow; this.blow = null; this.land(w); } }
    this.recoilT = Math.max(0, this.recoilT - dt * 6);

    // reload timing
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) this.finishReload();
    }

    // asked for while her hand was busy
    if (this.eager && !this.drawing && this.cooldown <= 0) { const what = this.eager; this.eager = null; this[what](); }

    // muzzle flash decay
    if (this.flashDecay > 0) {
      this.flashDecay -= dt * 12;
      this.flash.material.opacity = Math.max(0, this.flashDecay);
      if (this.flashDecay <= 0) this.flash.visible = false;
    }

    if (this.activeWeapon?.kind === 'gun') this.aimPoint();
  }
}
