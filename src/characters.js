// CINZA — people, infected, and companion AI.
import { Ragdoll } from './engine/ragdoll.js';
import { UPPER, wayRound } from './engine/motion.js';
import * as THREE from 'three';
import { person, infected, corvo } from './bodies.js';
import { SIGHT, SHOT } from './engine/physics.js';

const EYE = 1.68;   // the player's eye offset, for feet-to-feet comparisons

// How anyone who is not the player gets around. Straight at the target while the map says
// a body can walk that line; otherwise down the shared field if the target is the player,
// or along a path of their own.
class Walker {
  constructor(world, position, r) {
    this.world = world;
    this.p = position;
    this.body = { x: 0, y: 0, z: 0, r, h: 1.6, step: 0.45, nx: 0, nz: 0 };
    this.vx = 0; this.vz = 0; this.fall = 0;
    this.checkT = 0; this.direct = true;
    this.path = null; this.pathTo = { x: 0, y: 0, z: 0 }; this.pathT = 0;
    this.aim = { x: 0, y: 0, z: 0 };
    this.stillT = 0;
  }

  reset() { this.vx = this.vz = this.fall = this.checkT = this.stillT = 0; this.path = null; this.direct = true; }

  // Where to put the next step on the way to `to`.
  steer(to, dt) {
    const nav = this.world.nav, p = this.p;
    if (!nav) return to;
    this.checkT -= dt;
    if (this.checkT <= 0) {
      this.checkT = 0.16;
      this.direct = nav.walkable(p.x, p.y, p.z, to.x, to.y, to.z);
    }
    if (this.direct && this.stillT < 0.6) { this.path = null; return to; }
    if (nav.goal >= 0 && Math.hypot(nav.cx(nav.goal) - to.x, nav.cz(nav.goal) - to.z) < 3) {
      const f = nav.flow(p.x, p.y, p.z, this.aim);
      if (f) return f;
    }
    this.pathT -= dt;
    const moved = Math.hypot(this.pathTo.x - to.x, this.pathTo.z - to.z);
    if ((!this.path && this.pathT <= 0) || moved > 2 || (this.stillT > 1 && this.pathT < 2)) {
      if (this.world.navBudget > 0) {        // a couple of searches a frame, at most
        this.world.navBudget--;
        this.path = nav.path(p.x, p.y, p.z, to.x, to.y, to.z);
        this.pathTo.x = to.x; this.pathTo.y = to.y; this.pathTo.z = to.z;
        this.pathT = 3;
        this.stillT = 0;
      }
    }
    while (this.path && this.path.length > 1 && Math.hypot(this.path[0].x - p.x, this.path[0].z - p.z) < 0.7) this.path.shift();
    return this.path && this.path.length ? this.path[0] : to;
  }

  // One frame of walking. Returns the direction actually taken.
  walk(to, speed, dt, crowd = null, self = null) {
    const p = this.p, P = this.world.physics;
    const aim = this.steer(to, dt);
    let dx = aim.x - p.x, dz = aim.z - p.z;
    const l = Math.hypot(dx, dz) || 1;
    dx /= l; dz /= l;
    // room for each other: a pack closes round you instead of standing in one spot
    if (crowd) {
      for (const o of crowd) {
        if (o === self || !o.active || o.dead) continue;
        const q = o.group.position, ox = p.x - q.x, oz = p.z - q.z;
        const d2 = ox * ox + oz * oz;
        if (d2 > 1.3 || d2 < 1e-6 || Math.abs(q.y - p.y) > 1.5) continue;
        const d = Math.sqrt(d2), w = (1.14 - d) * 1.5;
        dx += (ox / d) * w; dz += (oz / d) * w;
      }
      const m = Math.hypot(dx, dz);
      if (m > 1) { dx /= m; dz /= m; }
    }
    const k = 1 - Math.exp(-dt * 8);
    this.vx += (dx * speed - this.vx) * k;
    this.vz += (dz * speed - this.vz) * k;
    const b = this.body, x0 = p.x, z0 = p.z;
    b.x = p.x; b.y = p.y; b.z = p.z;
    P.move(b, this.vx * dt, this.vz * dt);
    p.x = b.x; p.z = b.z;
    const got = Math.hypot(p.x - x0, p.z - z0);
    this.stillT = got < speed * dt * 0.2 ? this.stillT + dt : Math.max(0, this.stillT - dt * 2);
    this.settle(dt);
    return Math.atan2(this.vx, this.vz);
  }

  // Shoved by something: slides along walls like any other movement.
  shove(dx, dz) {
    const p = this.p, b = this.body;
    b.x = p.x; b.y = p.y; b.z = p.z;
    this.world.physics.move(b, dx, dz);
    p.x = b.x; p.z = b.z;
  }

  // Feet on the ground. A step is eased, a drop is a fall.
  settle(dt) {
    const p = this.p;
    let g = this.world.physics.support(p.x, p.z, p.y, 0.55, 0.15);
    if (g === null) {
      g = this.world.groundNear(p.x, p.z, p.y);
      if (g === null) return;
      if (g > p.y) { p.y = g; this.fall = 0; return; }   // under a floor: back on top of it
    }
    const d = g - p.y;
    if (d > -0.55) { p.y += d * Math.min(1, dt * 15); this.fall = 0; } else {
      this.fall += 20 * dt;
      p.y = Math.max(g, p.y - this.fall * dt);
    }
  }
}

function turnTo(group, yaw, rate) {
  let d = yaw - group.rotation.y;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  group.rotation.y += d * Math.min(1, rate);
}

// Static NPC that faces the player when close.
export class NPC {
  constructor(scene, cast, look, x, y, z, faceYaw = 0) {
    this.figure = person(cast, look);
    this.group = this.figure.group;
    this.group.position.set(x, y, z);
    this.group.rotation.y = faceYaw;
    this.baseYaw = faceYaw;
    this.baseY = y;
    scene.add(this.group);
  }
  update(t, playerPos) {
    const dt = Math.min(0.1, Math.max(0, t - (this.last ?? t))); this.last = t;
    const dx = playerPos.x - this.group.position.x;
    const dz = playerPos.z - this.group.position.z;
    if (Math.hypot(dx, dz) < 7) {
      const targetYaw = Math.atan2(dx, dz);
      let dy = targetYaw - this.group.rotation.y;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      // the head turns first, the feet follow
      this.figure.s.look += (THREE.MathUtils.clamp(dy, -0.9, 0.9) - this.figure.s.look) * Math.min(1, dt * 5);
      this.group.rotation.y += dy * Math.min(1, dt * 2.4);
    }
    const far = Math.hypot(dx, dz); this.figure.detail(far);
    if (far < 40) this.figure.pose(dt);
  }
}

// Player runs at 7.0. Chasers are just under that — you *can* escape a clean sprint,
// but sprinting is loud and wakes everything, so fleeing rarely ends well (TLOU balance).
const CONFIG = {
  errante: {   // runner: fast, sees you, swarms
    speed: 1.0, chaseSpeed: 6.2, hp: 90, damage: 21, attackRange: 1.6, attackCooldown: 1.25,
    sightRange: 21, fovCos: Math.cos(THREE.MathUtils.degToRad(62)), hearRun: 17, hearWalk: 3.3, hearCrouch: 1.2,
    growl: 'errante',
  },
  eco: {       // clicker: blind but lethal — two hits and you're gone; sound is everything
    speed: 0.8, chaseSpeed: 6.6, hp: 160, damage: 72, attackRange: 1.6, attackCooldown: 1.3,
    sightRange: 0, fovCos: 2, hearRun: 26, hearWalk: 7, hearCrouch: 2.6,
    growl: 'eco',
  },
  corvo: {     // scavenger: coordinated, hits hard, flanks
    speed: 1.7, chaseSpeed: 5.9, hp: 70, damage: 20, attackRange: 1.7, attackCooldown: 1.15,
    sightRange: 27, fovCos: Math.cos(THREE.MathUtils.degToRad(56)), hearRun: 15, hearWalk: 3.3, hearCrouch: 1.2,
    growl: 'corvo',
  },
};

export class Enemy {
  constructor(scene, world, type, waypoints, audio, overrides = null) {
    this.world = world;
    this.audio = audio;
    this.type = type;
    this.cfg = overrides ? { ...CONFIG[type], ...overrides } : CONFIG[type];
    // keyed to the first waypoint, so a given body always looks the same
    const wp0 = waypoints[0] || [0, 0, 0];
    const bodySeed = Math.abs(Math.round(wp0[0] * 73 + wp0[2] * 149 + wp0[1] * 17)) + 11;
    this.figure = type === 'corvo' ? corvo(bodySeed) : infected(type, bodySeed);
    this.group = this.figure.group;
    // waypoints are hand-placed; nudge any that ended up inside a wall so nobody spawns
    // sealed in masonry (they would clip out on their first step anyway, visibly)
    this.waypoints = waypoints.map((w) => {
      const v = new THREE.Vector3(w[0], w[1], w[2]);
      if (world.insideSolid(v.x, v.y + 0.9, v.z)) {
        const o = world.pushOutOfSolids(v.x, v.y + 0.9, v.z, 0.6);
        v.x = o.x; v.z = o.z;
      }
      return v;
    });
    this.home = this.waypoints[0].clone();
    this.group.position.copy(this.home);
    scene.add(this.group);

    this.hp = this.cfg.hp;
    this.state = 'patrol';   // patrol | wait | investigate | chase | dead
    this.wpIndex = this.waypoints.length > 1 ? 1 : 0;
    this.waitT = 0;
    this.suspicion = 0;
    this.noiseTarget = null;
    this.lastSeenT = -99;
    this.attackT = 0;
    this.stunT = 0;
    this.investigateT = 0;
    this.growlT = 2 + Math.random() * 6;
    this.active = true;
    this.dead = false;
    this.deathT = 0;
    // Wind-up state must start as real numbers. Left undefined, updateWindup's
    // `windT <= 0` guard did not catch it (undefined <= 0 is false), so the first frame
    // computed undefined - dt = NaN and every enemy carried a NaN rotation for the rest
    // of the run — a NaN world matrix rasterises as stray poles and flickering shards.
    this.windT = 0;
    this.windMax = this.cfg.windup ?? 0.36;
    this.looted = false;   // bodies can be searched once
    this.walker = new Walker(world, this.group.position, 0.32);
    this.body = this.walker.body;
    this.away = 99; this.claw = null; this.feel = (x, z) => world.physics.support(x, z, this.group.position.y, 0.5, 0.04);
    this.figure.onStep = () => { if (!this.dead && this.away < 32) this.audio?.play(this.type === 'corvo' ? 'stepBoot' : 'stepInfected', this.group.position); };
    this.preyLow = false;   // set by main: the player is crouched

    // cover-combat state (Corvos)
    this.myCover = null;
    this.coverT = 0;
    this.coverHold = 3 + Math.random() * 3;
    this.shootT = 1 + Math.random();
    this.crouch = 0;        // 0 stand .. 1 crouched
    this.peekT = 0;
    this.onGunNoise = null; // set by main — a Corvo shot wakes the infected too
    if (type === 'corvo') {
      this.cfg = { ...this.cfg, shootRange: 32, shootDamage: 11, shootCooldown: 1.7 };
      // muzzle flash for this Corvo's gun
      this.muzzle = new THREE.Sprite(new THREE.SpriteMaterial({
        map: world.emberTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0,
      }));
      this.muzzle.scale.set(0.5, 0.5, 1);
      this.muzzle.position.set(-0.1, 1.43, 0.82);
      this.group.add(this.muzzle);
    }
  }

  // Out of play is out of the scene altogether: a body two kilometres of story away has no
  // business having its matrices worked out sixty times a second.
  setActive(on) {
    this.active = on;
    this.group.visible = on;
    if (on && !this.group.parent) this.world.scene.add(this.group); else if (!on && this.group.parent) this.group.removeFromParent();
    if (!on && this.ghost) this.ghost.visible = false;
  }

  // ---- listen mode: a through-wall silhouette that reads the enemy's alert state ----
  buildGhost() {
    if (this.ghost) return;
    this.ghostMat = new THREE.MeshBasicMaterial({
      color: 0xdfe8ff, transparent: true, opacity: 0.4,
      depthTest: false, depthWrite: false, fog: false,
    });
    this.figure.detail(100);
    this.ghost = this.figure.shade(this.ghostMat);
    this.ghost.renderOrder = 998;
    this.ghost.visible = false;
    this.world.scene.add(this.ghost);
  }

  setGhost(on, color = 0xdfe8ff, pulse = 1) {
    if (!on || this.dead) { if (this.ghost) this.ghost.visible = false; return; }
    this.buildGhost();
    this.ghost.visible = true;
    this.ghost.position.copy(this.group.position);
    this.ghost.rotation.copy(this.group.rotation);
    this.ghost.scale.copy(this.group.scale);
    this.ghostMat.color.setHex(color);
    this.ghostMat.opacity = 0.28 + 0.18 * pulse;
  }

  markLooted() {
    this.looted = true;
    if (this.lootGlow) this.lootGlow.visible = false;
  }

  // killed in an earlier sitting: not here any more
  gone() { this.dead = this.looted = true; this.state = 'dead'; this.deathT = 99; this.figure.s.fall = 1; this.setActive(false); }

  reset() {
    if (this.dead) return; // the dead stay dead across checkpoints
    this.releaseCover();
    this.group.position.copy(this.home);
    this.group.rotation.set(0, 0, 0);
    Object.assign(this.figure.s, { amp: 0, run: 0, lunge: 0, reach: 0, crouch: 0, flinch: 0, fall: 0, look: 0, aim: 0 }); this.figure.doll = this.figure.jolt = null; this.figure.over.length = 0; this.claw = null;
    this.crouch = 0;
    this.crouchWanted = false;
    this.hunting = 0;
    this.state = 'patrol';
    this.wpIndex = this.waypoints.length > 1 ? 1 : 0;
    this.suspicion = 0;
    this.noiseTarget = null;
    this.hp = this.cfg.hp;
    this.stunT = 0;
    // a swing wound up at the moment you died must not land on the respawn
    this.cancelAttack();
    this.attackT = 0;
    this.walker.reset();
  }

  // begin (or refresh) a search of a spot — walk there, then sweep a couple of nearby points
  // Corvos talk. Until their voices have arrived, they make the noise they used to.
  call(kind, old, how) { const V = this.audio?.voices; if (!V?.list) { if (old) this.audio?.play(old, this.group.position); return false; } return V.bark(this, kind, how); }

  // One of their own lying in plain view. Whoever sees it first says so, and from then on
  // nobody in earshot walks a beat: they come and look, and they look for a good while.
  // Where you leave a body matters.
  noticeFallen(dt) {
    if ((this.glanceT = (this.glanceT ?? Math.random() * 0.4) - dt) > 0) return;
    this.glanceT = 0.4;
    const p = this.group.position, range = 17 * (this.world.murk ?? 1);
    for (const o of this.world.bodies || []) {
      if (!o.dead || !o.active || o.found || o.type !== 'corvo' || o.deathT < 1.2) continue;
      const q = o.group.position, dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
      if (d > range || Math.abs(q.y - p.y) > 4) continue;
      if (d > 2.2 && (dx * Math.sin(this.group.rotation.y) + dz * Math.cos(this.group.rotation.y)) / d < this.cfg.fovCos) continue;
      if (!this.world.physics.clear(p.x, p.y + 1.6, p.z, q.x, q.y + 0.45, q.z, SIGHT, 0.3)) continue;
      o.found = true;
      this.searchFor(q, 0);
      this.call('found', 'corvo');
      this.onFound?.(q, this);
      return;
    }
  }

  // Look for whoever did it, starting `spread` metres either side of a spot.
  searchFor(pos, spread) {
    if (this.dead || this.state === 'chase') return;
    const a = Math.random() * Math.PI * 2;
    this.hunting = 30;
    this.suspicion = Math.max(this.suspicion, 0.5);
    this.state = 'investigate';
    this.noiseTarget = new THREE.Vector3(pos.x + Math.cos(a) * spread, pos.y, pos.z + Math.sin(a) * spread);
    this.investigateT = this.searchHops = this.searchLookT = this.hopT = 0;
  }

  startInvestigate(pos) {
    if (this.type === 'corvo' && !(this.hunting > 0) && (this.state === 'patrol' || this.state === 'wait')) this.call('wary', 'corvo');
    this.noiseTarget = pos ? pos.clone() : this.group.position.clone();
    if (this.state !== 'chase') {
      this.state = 'investigate';
      this.investigateT = 0;
      this.searchHops = 0;
      this.searchLookT = 0;
    }
  }

  // point noise burst (brick impact, loud events)
  // `sharp` sounds (glass, stone on stone) carry through rain; the rest is dulled by it
  hearNoise(pos, radius = 18, sharp = false) {
    if (!this.active || this.dead || this.stunT > 0) return;
    if (this.cfg.march) radius = Math.min(radius * 0.25, 9);      // nothing but the bell gets through to them
    if (!sharp) radius *= this.world.hush ?? 1;
    if (this.group.position.distanceTo(pos) < radius) {
      if (this.state !== 'chase') {
        this.suspicion = Math.max(this.suspicion, 0.6);
        this.startInvestigate(pos);
      } else {
        this.noiseTarget = pos.clone();
      }
    }
  }

  // continuous player noise (footsteps) — called every frame from main
  perceiveSteps(playerPos, running, moving, crouching, dt) {
    if (!this.active || this.dead || this.stunT > 0 || !moving) return;
    let d = this.group.position.distanceTo(playerPos);
    // a storey of granite between you muffles a footstep
    if (Math.abs((playerPos.y - EYE) - this.group.position.y) > 2.6) d *= 1.9;
    const range = (running ? this.cfg.hearRun
      : crouching ? (this.cfg.hearCrouch ?? 1.2)
      : this.cfg.hearWalk) * (this.world.hush ?? 1);
    if (d < range) {
      const closeness = 1 - d / range;
      this.suspicion = Math.min(1, this.suspicion + (0.5 + closeness * 1.6) * dt);
      if (this.suspicion > 0.55) {
        if (this.suspicion >= 1) {
          this.noiseTarget = playerPos.clone();
          this.state = 'chase';
          this.lastSeenT = 0;
        } else if (this.state === 'patrol' || this.state === 'wait') {
          this.startInvestigate(playerPos);
        }
      }
    }
  }

  // How well the player can be seen from here, 0..1. Sight runs to the part of them that
  // shows: the chest standing, well under a counter's height crouched, so low cover is
  // cover and a wall between you is a wall.
  canSee(playerPos) {
    if (this.cfg.sightRange <= 0) return 0;
    const p = this.group.position;
    const range = this.cfg.sightRange * (this.preyLow ? 0.78 : 1) * (this.world.murk ?? 1);
    const dx = playerPos.x - p.x, dz = playerPos.z - p.z;
    const ty = playerPos.y - EYE + (this.preyLow ? 0.85 : 1.45);
    const dist = Math.hypot(dx, ty - p.y - 1.6, dz);
    if (dist > range) return 0;
    const flat = Math.hypot(dx, dz) || 1;
    const facing = (dx * Math.sin(this.group.rotation.y) + dz * Math.cos(this.group.rotation.y)) / flat;
    if (facing < this.cfg.fovCos) return 0;
    if (!this.world.physics.clear(p.x, p.y + 1.6, p.z, playerPos.x, ty, playerPos.z, SIGHT, 0.3)) return 0;
    return 1 - dist / range;
  }

  moveToward(target, speed, dt) {
    const p = this.group.position;
    if (Math.hypot(target.x - p.x, target.z - p.z) < 0.4) return true;
    const yaw = this.walker.walk(target, speed, dt, this.world.bodies, this);
    turnTo(this.group, yaw, dt * 7);
    return false;
  }

  // what is left when the life goes out of it falls where the blow sends it
  drop(dir, force, part = 'body', side = 1) {
    const F = this.figure, S = F.s; S.reach = S.lunge = S.aim = 0; F.over.length = 0; this.claw = null; if (this.away > 45 || !this.group.visible || !this.group.parent) return;
    const h = part === 'leg' ? -0.2 : 0.12, at = { head: 'head', arm: side > 0 ? 'arm.L' : 'arm.R', leg: side > 0 ? 'shin.L' : 'shin.R' }[part] || 'chest';
    F.doll = new Ragdoll(F, this.world.physics, { x: this.goX || 0, z: this.goZ || 0 }, { x: dir.x * force, y: force * h, z: dir.z * force, at }); F.doll.thud = (k) => this.audio?.play('bodyFall', this.group.position, { loud: k });
  }

  takeHit(dmg, fromDir, { stun = 0.4, melee = false, silent = false, part = 'body', force = 2.2, side = Math.random() < 0.5 ? 1 : -1 } = {}) {
    if (this.dead) return false;
    if (this.idle) return false;
    this.hp -= dmg;
    this.stunT = Math.max(this.stunT, stun);
    const back = melee ? 0.32 : (silent ? 0.12 : 0.45);
    this.walker.shove(fromDir.x * back, fromDir.z * back);
    this.flinchT = 0.18;          // visible recoil (read in update)
    this.hitPunch = 1;            // squash on contact — impact you can see, not just hear
    { const r = this.group.rotation.y, c = Math.cos(r), n = Math.sin(r); this.figure.jolt = { part, side, k: silent ? 0.35 : Math.min(1.25, 0.55 + force * 0.12), x: fromDir.x * c - fromDir.z * n + (melee ? side * 0.7 : 0), z: fromDir.x * n + fromDir.z * c }; }
    this.releaseCover?.();
    if (!silent) this.audio?.play(melee ? 'meleeHit' : 'hitFlesh', this.group.position);
    if (this.hp <= 0 && this.cfg.boss) { this.hp = 1; this.downed = this.idle = true; this.cancelAttack(); return false; }
    if (this.hp <= 0) {
      this.dead = true;
      this.state = 'dead';
      this.deathT = 0;
      // a body going down releases what was living in it
      const at = this.group.position.clone(); at.y += 1.0;
      this.world.burst?.(this.type === 'corvo' ? 'blood' : 'spore', at, null, 2.4);
      this.audio?.play(this.type === 'corvo' ? 'manDown' : 'infectedDown', this.group.position);
      this.drop(fromDir, silent ? 0.4 : force, part, side);
      return true;
    } else {
      if (this.type === 'corvo') this.call('hurt', null, { chance: 0.7 });
      // getting hit reveals the player
      this.state = 'chase';
      this.suspicion = 1;
      this.lastSeenT = 0;
      this.noiseTarget = this.group.position.clone().addScaledVector(fromDir, -2);
    }
    return false;
  }

  // silent stealth takedown — no death shout, no noise
  silentKill() {
    if (this.dead) return;
    if (this.cfg.boss) { this.takeHit(120, { x: 0, z: 0 }, { melee: true }); return; }
    this.dead = true;
    this.state = 'dead';
    this.deathT = 0;
    this.hp = 0;
    this.audio?.play('takedown'); { const r = this.group.rotation.y; this.drop({ x: -Math.sin(r), z: -Math.cos(r) }, 0.9); }     // let down backwards, onto whoever has hold of it
  }

  // is the player positioned for a stealth takedown? (behind/beside an unaware enemy)
  takedownReady(playerPos) {
    if (!this.active || this.dead || this.idle || this.cfg.boss || this.stunT > 0) return false;
    if (this.state === 'chase' || this.suspicion > 0.85) return false; // forgiving: even a half-alert enemy can be taken
    const p = this.group.position;
    const dx = playerPos.x - p.x, dz = playerPos.z - p.z;
    // playerPos is the eye, p is the enemy's feet, so the same floor already reads as a
    // 1.68m difference — nearly the whole old budget of 2. Compare feet to feet, so a
    // kerb or a step no longer silently withdraws the takedown prompt.
    if (Math.hypot(dx, dz) > 2.9 || Math.abs((playerPos.y - EYE) - p.y) > 1.4) return false;
    const fwd = new THREE.Vector3(Math.sin(this.group.rotation.y), 0, Math.cos(this.group.rotation.y));
    const toPlayer = new THREE.Vector3(dx, 0, dz).normalize();
    return fwd.dot(toPlayer) < 0.55; // player is behind/beside (not squarely in front)
  }

  update(dt, t, playerPos, playerMoving, playerRunning, onAttack) {
    if (!this.active) return;
    const p = this.group.position;
    const sx = p.x, sz = p.z; // frame start — for footstep cadence
    if (this.openT > 0) this.openT -= dt;

    // A hit reads on the frame it lands: the body folds round it, ahead of the stun below.
    const F = this.figure, S = F.s;
    this.hitPunch = Math.max(0, (this.hitPunch || 0) - dt * 4.5);
    S.flinch = this.hitPunch * this.hitPunch;

    if (this.dead) {
      if (this.windT > 0) this.cancelAttack();
      // A body you have not searched yet carries the same faint glow every other
      // pickup in the city does. Without it there is no way to tell, at a glance,
      // which of the dead still has something in their pockets.
      if (!this.lootGlow && this.world.glowTex) {
        this.lootGlow = new THREE.Sprite(new THREE.SpriteMaterial({
          map: this.world.glowTex, color: 0xc8b06a, transparent: true,
          blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.34,
        }));
        this.lootGlow.scale.set(1.5, 1.5, 1);
        this.lootGlow.userData.dynamic = true;
        this.world.scene.add(this.lootGlow);
      }
      if (this.lootGlow) {
        this.lootGlow.visible = !this.looted;
        this.lootGlow.position.set(p.x, p.y + 0.55, p.z);
        this.lootGlow.material.opacity = 0.22 + Math.sin(t * 2.4) * 0.12;
      }
      this.deathT += dt;
      // the knees go, then the rest; once it is lying still there is nothing left to work out
      if (F.doll) { if (!F.doll.asleep) F.pose(dt); S.fall = 1; } else if (S.fall < 1) { S.fall = Math.min(1, this.deathT / 0.95); S.reach = S.lunge = S.aim = 0; F.pose(dt); }
      return;
    }
    if (this.idle) {              // somebody who is only standing there, watching you
      this.faceToward(playerPos, dt, 3); F.walk(0, dt); S.look += (0 - S.look) * Math.min(1, dt * 4); F.detail(p.distanceTo(playerPos)); F.pose(dt); return;
    }
    if (this.stunT > 0) {
      this.cancelAttack(); this.slack(dt);          // a hit interrupts the swing
      this.stunT -= dt;
      if (this.flinchT > 0) this.flinchT -= dt;
      F.walk(0, dt); S.lunge = 0; F.pose(dt);
      return;
    }
    this.attackT -= dt;
    this.updateWindup(dt, playerPos);
    this.lastSeenT += dt;
    const uneasy = this.hunting > 0;            // they have found one of their dead
    if (uneasy) this.hunting -= dt;
    if (this.type === 'corvo' && this.state !== 'chase' && !this.cfg.boss) this.noticeFallen(dt);

    // perception: sight
    const seen = this.canSee(playerPos);
    if (this.cfg.relentless) { this.lastSeenT = 0; this.suspicion = 1; this.state = 'chase'; (this.noiseTarget ||= new THREE.Vector3()).copy(playerPos).y -= EYE; }
    if (seen > 0) {
      this.suspicion = Math.min(1, this.suspicion + (1.0 + seen * 2.4) * dt * (playerMoving ? 1.4 : 0.9) * (uneasy ? 1.35 : 1));
      if (this.suspicion >= 1) {
        if (this.state !== 'chase') {  // just locked on — roar/shout and rally the others
          if (this.type === 'corvo') this.call('alert', 'corvoAlert'); else this.audio?.play('chaseRoar', p);
          this.onSpotted?.(playerPos.clone(), this.type);
        }
        this.state = 'chase';
        this.lastSeenT = 0;
        this.noiseTarget = playerPos.clone();
      } else if (this.suspicion > 0.45 && (this.state === 'patrol' || this.state === 'wait')) {
        this.startInvestigate(playerPos);
      }
    } else if (this.state !== 'chase') {
      this.suspicion = Math.max(0, this.suspicion - dt * 0.3);
    }

    // vocalizations — positional, frequent when close, relentless while chasing
    this.growlT -= dt;
    if (this.growlT <= 0) {
      const d = p.distanceTo(playerPos);
      const chasing = this.state === 'chase';
      this.growlT = chasing ? (0.9 + Math.random() * 1.3) : (2.5 + Math.random() * 5);
      if (this.type === 'corvo') { if (d < 44 && this.call(chasing ? 'fight' : this.state === 'investigate' ? (uneasy ? 'search' : 'wary') : 'idle', 'corvo', { chance: chasing ? 0.5 : 0.6 }) && !chasing) this.growlT = 9 + Math.random() * 11; }
      else if (d < 44) {
        if (this.type === 'errante' && !chasing && d < 16 && this.audio?.voices?.bark(this, 'lost', { chance: 0.4 })) this.growlT += 5;
        else { this.audio?.play(chasing && this.type === 'errante' && Math.random() < 0.6 ? 'attackSnarl' : this.cfg.growl, p); if (this.type === 'eco' && Math.random() < 0.3) this.audio?.play('errante', p); }
      }
    }

    // state machine
    if (this.state === 'patrol') {
      if (this.waypoints.length > 1) {
        if (this.moveToward(this.waypoints[this.wpIndex], this.cfg.speed, dt)) {
          this.state = 'wait';
          this.waitT = 2 + Math.random() * 3;
          if (this.cfg.march) { if (this.wpIndex < this.waypoints.length - 1) { this.wpIndex++; this.state = 'patrol'; } else this.waitT = 1e9; }
        }
      } else {
        this.group.rotation.y += Math.sin(t * 0.4 + this.home.x) * 0.003;
      }
    } else if (this.state === 'wait') {
      this.waitT -= dt;
      this.group.rotation.y += Math.sin(t * 0.6) * 0.005;
      if (this.waitT <= 0) {
        this.wpIndex = (this.wpIndex + 1) % this.waypoints.length;
        this.state = 'patrol';
      }
    } else if (this.state === 'investigate') {
      // walk to the last-known spot, then sweep a couple of nearby points before giving up
      this.investigateT += dt;
      const target = this.noiseTarget || p;
      this.hopT = (this.hopT || 0) + dt;
      // a spot picked at random can be the wrong side of a wall: look from here, then go on
      const arrived = this.moveToward(target, this.cfg.speed * 2.0, dt) || (uneasy && this.searchHops > 0 && this.hopT > 5);
      if (arrived) {
        this.searchLookT = (this.searchLookT || 0) + dt;
        this.group.rotation.y += dt * 1.5;   // scan the area
        if (this.searchLookT > 1.5) {
          this.searchLookT = 0;
          this.searchHops = (this.searchHops || 0) + 1;
          this.hopT = 0;
          if (this.searchHops <= 2 || uneasy) {
            // step to a fresh nearby point — the search widens
            const a = Math.random() * Math.PI * 2, r = uneasy ? 4 + Math.random() * 6 : 3 + Math.random() * 3;
            this.noiseTarget = new THREE.Vector3(target.x + Math.cos(a) * r, target.y, target.z + Math.sin(a) * r);
          } else {
            this.suspicion = 0; this.state = 'patrol'; this.searchHops = 0;   // lost the trail
            if (this.type === 'corvo') this.call('lost');
          }
        }
      }
      if (this.investigateT > 15 && !uneasy) { this.suspicion = 0; this.state = 'patrol'; this.searchHops = 0; if (this.type === 'corvo') this.call('lost'); }
    } else if (this.state === 'chase') {
      // horizontal distance — the player's eye height must not inflate melee range
      const d = Math.hypot(p.x - playerPos.x, p.z - playerPos.z);
      if (this.type === 'corvo') {
        this.corvoCombat(dt, t, playerPos, seen, onAttack, d);
      } else {
        // infected: relentless pursuit of the last-known position
        const canTrack = this.cfg.sightRange > 0 ? (seen > 0 || this.lastSeenT < 4) : false;
        if (canTrack || d < 2.6) this.noiseTarget = playerPos.clone();
        // at arm's length it has arrived: any nearer and it would be standing inside her
        const arrived = d < ARM && this.inReach(playerPos) ? (this.faceToward(playerPos, dt, 9), true) : this.moveToward(this.noiseTarget || playerPos, this.cfg.chaseSpeed, dt);
        if (this.inReach(playerPos)) this.beginAttack(d, onAttack);
        if (arrived && d > 3.5 && this.lastSeenT > 4) {
          this.suspicion = 0.4;
          this.state = 'investigate';
          this.investigateT = 0;
        }
      }
      if (this.lastSeenT > 11 && d > 14) {
        this.releaseCover();
        this.suspicion = 0;
        this.state = 'patrol';
        this.crouchWanted = false;
      }
    }

    // crouch pose (Corvos in cover) — compress the body toward the ground
    if (this.type === 'corvo') {
      const target = (this.state === 'chase' && this.crouchWanted && this.peekT <= 0) ? 1 : 0;
      this.crouch += (target - this.crouch) * Math.min(1, dt * 8);
      if (this.peekT > 0) this.peekT -= dt;
      // muzzle flash decay
      if (this.muzzle && this.muzzle.material.opacity > 0) {
        this.muzzle.material.opacity = Math.max(0, this.muzzle.material.opacity - dt * 10);
      }
    }

    // the body, from what it is doing: ground covered, what it wants, what it is afraid of
    const walking = this.state === 'patrol' || this.state === 'investigate' || this.state === 'chase';
    const went = Math.hypot(p.x - sx, p.z - sz), away = Math.hypot(p.x - playerPos.x, p.z - playerPos.z);
    const soft = Math.min(1, dt * 7), hunting = this.state === 'chase'; this.away = away; this.goX = (p.x - sx) / Math.max(dt, 1e-3); this.goZ = (p.z - sz) / Math.max(dt, 1e-3);
    F.terrain = away < 18 ? this.feel : null; this.follow(dt); F.walk(went, dt);
    if (this.type === 'corvo') {
      S.crouch = this.crouch;
      S.aim += ((hunting && (this.peekT > 0 || away < this.cfg.shootRange * 0.6 && !this.crouchWanted) && this.windT <= 0 ? 1 : 0) - S.aim) * soft;
    } else S.reach += ((hunting && away < 7 ? 1 : this.type === 'eco' ? 0.42 : 0) - S.reach) * Math.min(1, dt * 4);
    let turn = 0;
    if (this.suspicion > 0.2 || hunting) {
      turn = Math.atan2(playerPos.x - p.x, playerPos.z - p.z) - this.group.rotation.y;
      turn = THREE.MathUtils.clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -0.8, 0.8);
    }
    S.look += (turn - S.look) * soft;
    // far off, a body is a few pixels tall: every third frame is plenty
    this.poseT = (this.poseT || 0) + dt; this.poseN = (this.poseN || 0) + 1;
    F.detail(away);
    if (this.group.visible && (away < 26 || this.poseN % 3 === 0)) { F.pose(this.poseT); this.poseT = 0; }
  }

  // The blow itself, from drawing back to following through. It outlives the moment it lands.
  follow(dt) {
    const c = this.claw, O = this.figure.over; if (c?.left !== undefined) return this.slack(dt); O.length = 0; if (!c) return; c.t += dt; const [a, hit, end] = c.beat, on = c.t < c.wind ? c.t / c.wind : 1 + (c.t - c.wind) / 0.46;
    if (on >= 2) { this.claw = null; return; } O.push({ name: c.name, u: on < 1 ? a + (hit - a) * on ** 1.5 : hit + (end - hit) * (on - 1), k: Math.min(1, c.t / 0.09, (2 - on) / 0.45), only: UPPER, way: c.way });
  }
  // Struck half way, the arm does not finish it: it comes down, and takes a moment to.
  slack(dt) {
    const c = this.claw, o = this.figure.over[0]; if (!c || !o) { this.claw = null; this.figure.over.length = 0; return; } if (c.left === undefined) { c.left = 0.18; c.k = o.k; }
    c.left -= dt; if (c.left > 0) o.k = c.k * (c.left / 0.18); else { this.claw = null; this.figure.over.length = 0; }
  }

  // how much of its height is showing, for anything aimed at it
  get tall() { return 1 - this.crouch * 0.32; }

  // Attacks used to land on the same frame the range check passed: the snarl and the
  // damage arrived together, so there was nothing to react to, and two attackers could
  // take half your health in one frame with no warning. Now a strike telegraphs — the
  // snarl fires at the start of a wind-up, the body coils, and the damage lands at the
  // end and only if you are still there.
  // A strike needs the body on the player's level, not on a gallery over their head. It
  // does reach up a little: getting on top of a car is a head start, not a safe room.
  inReach(playerPos) {
    const up = (playerPos.y - EYE) - this.group.position.y;
    return up > -1.6 && up < 2.1;
  }

  beginAttack(d, onAttack) {
    if (this.windT > 0 || this.attackT > 0 || d >= this.cfg.attackRange) return;
    // two at a time: a third has to wait for an opening, so being surrounded is something
    // you can still fight your way out of
    // and they take turns: two blows landing together leave nothing to react to
    if (this.world.windups >= 2 || (this.world.nextBlow ?? 0) > 0) return;
    this.world.nextBlow = 0.6;
    this.world.windups++;
    this.attackT = this.cfg.attackCooldown;
    this.windMax = this.windT = this.cfg.windup ?? 0.36;
    this._pendingAttack = onAttack; this.claw = { t: 0, way: wayRound(), wind: this.windMax, ...(this.type === 'corvo' ? { name: 'hook', beat: [0, 0.58, 1] } : { name: 'zclaw', beat: [0, 0.36, 0.95] }) };
    this.audio?.play('attackSnarl', this.group.position);
  }

  // Everything it had went into that, and there was nobody there: it goes past, and for a moment
  // it is wide open.
  overreach() {
    if (this.dead || this.cfg.boss) return; const r = this.group.rotation.y; this.stunT = Math.max(this.stunT, 0.62); this.openT = 1.15; this.attackT = Math.max(this.attackT, 0.9);
    this.walker.shove(Math.sin(r) * 0.5, Math.cos(r) * 0.5); this.figure.jolt = { part: 'body', side: Math.random() < 0.5 ? 1 : -1, k: 0.7, x: 0, z: 1 }; this.flinchT = 0.18;
  }

  cancelAttack() {
    this.windT = 0;
    this._pendingAttack = null;
    this.figure.s.lunge = 0;
  }

  updateWindup(dt, playerPos) {
    if (!(this.windT > 0)) return false;   // also rejects undefined and NaN
    this.windT -= dt;
    const k = 1 - Math.max(0, this.windT) / (this.windMax || 0.36);   // 0 -> 1 across the wind-up
    // drawn back and held, then everything thrown forward in the last quarter
    this.figure.s.lunge = k < 0.7 ? -0.35 * (k / 0.7) : -0.35 + 1.35 * ((k - 0.7) / 0.3);
    if (this.windT <= 0) {
      const d = Math.hypot(this.group.position.x - playerPos.x, this.group.position.z - playerPos.z);
      // step out of reach during the wind-up, or put something solid in the way, and it misses
      const p = this.group.position;
      if (d < this.cfg.attackRange + 0.45 && this.inReach(playerPos) &&
          this.world.physics.clear(p.x, p.y + 1.5, p.z, playerPos.x, playerPos.y - 0.2, playerPos.z, SHOT, 0.2)) {
        if (this.world.slip > 0) this.overreach(); else this._pendingAttack?.(this.cfg.damage, this);
      } else if (this.world.slip > 0 && d < this.cfg.attackRange + 2.4) this.overreach();
      this.cancelAttack();
    }
    return true;
  }

  // ---- Corvo cover tactics: hold cover, peek to shoot, flank closer ----------
  corvoCombat(dt, t, playerPos, seen, onAttack, d) {
    const p = this.group.position;
    const los = this.hasLineTo(playerPos);
    if (seen > 0 || los) { this.noiseTarget = playerPos.clone(); this.lastSeenT = 0; }

    // player point-blank: abandon cover and swing
    if (d < 4.2) {
      this.releaseCover();
      this.crouchWanted = false;
      if (d > ARM) this.moveToward(playerPos, this.cfg.chaseSpeed, dt);
      this.faceToward(playerPos, dt, 8);
      this.beginAttack(d, onAttack);
      return;
    }

    // acquire / rotate cover
    this.coverT += dt;
    if (!this.myCover || this.coverT > this.coverHold) this.pickCover(playerPos);

    if (this.myCover) {
      const cp = this.myCover.pos;
      const distToCover = Math.hypot(p.x - cp.x, p.z - cp.z);
      if (distToCover > 1.1) {
        // advancing to cover — moving target, harder to hit, doesn't shoot
        this.crouchWanted = false;
        this.moveToward(cp, this.cfg.chaseSpeed, dt);
      } else {
        // holding cover: crouch, face the player, peek out to fire
        this.crouchWanted = true;
        this.faceToward(playerPos, dt, 5);
        this.shootT -= dt;
        if (los && this.shootT <= 0 && d < this.cfg.shootRange) {
          this.shootT = this.cfg.shootCooldown + Math.random() * 1.0;
          this.peekT = 0.55;  // pop up briefly
          this.corvoShoot(playerPos, d, onAttack);
        }
      }
    } else {
      // no cover free — advance in the open, fire on the move occasionally
      this.crouchWanted = false;
      this.moveToward(playerPos, this.cfg.speed * 1.4, dt);
      this.shootT -= dt;
      if (los && this.shootT <= 0 && d < this.cfg.shootRange) {
        this.shootT = this.cfg.shootCooldown + 0.6 + Math.random();
        this.corvoShoot(playerPos, d, onAttack);
      }
    }
  }

  corvoShoot(playerPos, d, onAttack) {
    this.audio?.play('corvoShot', this.group.position);
    if (this.muzzle) {
      this.muzzle.material.opacity = 1;
      this.muzzle.getWorldPosition(this._flashPos || (this._flashPos = new THREE.Vector3()));
      this.world.flashAt(this._flashPos, 24);
    }
    if (this.onGunNoise) this.onGunNoise(this.group.position.clone(), 30); // wakes infected
    // accuracy falls with range and if the player is moving; cover shots are aimed
    const hitChance = Math.max(0.12, 0.82 - d / this.cfg.shootRange * 0.6);
    if (Math.random() < hitChance) onAttack(this.cfg.shootDamage, this, true);
  }

  pickCover(playerPos) {
    const pts = this.world.coverPoints;
    if (!pts || !pts.length) { this.myCover = null; return; }
    const p = this.group.position;
    let best = null, bestScore = Infinity;
    for (const c of pts) {
      if (c.taken && c.taken !== this) continue;
      const dc = Math.hypot(p.x - c.pos.x, p.z - c.pos.z);
      const dp = Math.hypot(playerPos.x - c.pos.x, playerPos.z - c.pos.z);
      if (dp < 5 || dp > this.cfg.shootRange) continue;      // usable firing distance
      // prefer near cover that is also a bit closer to the player than we are now
      const score = dc + Math.max(0, dp - 16) * 0.5;
      if (score < bestScore) { bestScore = score; best = c; }
    }
    this.releaseCover();
    if (best) { best.taken = this; this.myCover = best; this.coverT = 0; this.coverHold = 3 + Math.random() * 3.5; }
  }

  releaseCover() {
    if (this.myCover && this.myCover.taken === this) this.myCover.taken = false;
    this.myCover = null;
  }

  faceToward(target, dt, rate = 6) {
    turnTo(this.group, Math.atan2(target.x - this.group.position.x, target.z - this.group.position.z), dt * rate);
  }

  // line of sight ignoring FoV (for shooting from cover)
  hasLineTo(playerPos) {
    const p = this.group.position;
    const ty = playerPos.y - EYE + (this.preyLow ? 0.85 : 1.4);
    const dist = Math.hypot(playerPos.x - p.x, ty - p.y - 1.4, playerPos.z - p.z);
    if (dist > this.cfg.shootRange + 4) return false;
    return this.world.physics.clear(p.x, p.y + 1.4, p.z, playerPos.x, ty, playerPos.z, SHOT, 0.4);
  }
}

// Nobody stands inside anybody. The player is never moved by this, only whoever is too near: the infected keep
// off her and off the pack on her back, off each other, and off Beatriz, and Beatriz off all of them.
const ARM = 1.02, _pk = new THREE.Vector3();
export function keepApart(dt, player, pack, enemies, friend) {
  const k = Math.min(1, dt * 11), P = player.position, feet = P.y - EYE, near = keepApart.near ||= []; near.length = 0; if (pack) pack.getWorldPosition(_pk); else _pk.copy(P);
  const off = (w, x, z, r, share = 1) => { const p = w.p, dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz); if (d >= r) return; const m = (r - d) * k * share, l = d > 0.02 ? d : 1; w.shove((d > 0.02 ? dx / l : 1) * m, (dz / l) * m); };
  for (const e of enemies) if (e.active && !e.dead && !e.idle && Math.hypot(e.group.position.x - P.x, e.group.position.z - P.z) < 5 && Math.abs(e.group.position.y - feet) < 1.4) near.push(e);
  for (let i = 0; i < near.length; i++) { const w = near[i].walker; off(w, P.x, P.z, 0.86); off(w, _pk.x, _pk.z, 0.8); for (let j = i + 1; j < near.length; j++) { const o = near[j].walker, a = w.p, b = o.p, bx = b.x, bz = b.z; off(o, a.x, a.z, 0.84, 0.5); off(w, bx, bz, 0.84, 0.5); } }
  if (friend?.active && !friend.seat && Math.abs(friend.group.position.y - feet) < 1.4) { const w = friend.walker; off(w, P.x, P.z, 0.66); off(w, _pk.x, _pk.z, 0.62); for (const e of near) off(w, e.group.position.x, e.group.position.z, 0.7); }
}


// Beatriz — the companion. Follows, never triggers enemies, never blocks.
export class Follower {
  constructor(scene, world) {
    this.world = world;
    this.figure = person('beatriz', { dirt: 0.3 }); this.figure.terrain = (x, z) => world.physics.support(x, z, this.group.position.y, 0.5, 0.04);
    this.figure.onStep = () => { if (this.figure.v > 0.5) this.audio?.play(this.figure.v > 4 ? 'stepRun' : 'step', this.group.position, { loud: 0.45 }); };
    this.group = this.figure.group;
    this.group.visible = false;
    scene.add(this.group);
    this.active = false;
    this.walker = new Walker(world, this.group.position, 0.28);
    this.lostT = 0;
  }

  setActive(on, pos = null) {
    this.active = on;
    this.group.visible = on;
    if (on && pos) this.teleportTo(pos);
  }

  teleportTo(pos) {
    this.group.position.copy(pos);
    this.walker.reset();
    this.lostT = 0;
  }

  // Somewhere behind the player that she could have been standing all along.
  catchUp(playerPos, playerYaw) {
    const nav = this.world.nav, feet = playerPos.y - EYE;
    // (behind the lens, that is, which hangs a good two metres back, and on its far side)
    for (const [back, side] of [[3.3, -0.9], [3.3, 0.5], [2.4, -1.4], [1.2, -1.4], [2.2, -0.8], [1.6, 0], [1, 0]]) {
      const x = playerPos.x + Math.sin(playerYaw) * back + Math.cos(playerYaw) * side;
      const z = playerPos.z + Math.cos(playerYaw) * back - Math.sin(playerYaw) * side;
      const n = nav ? nav.near(x, feet, z, 1, 2) : -1;    // a flight of stairs drops a metre in two
      if (n < 0) continue;
      this.teleportTo(new THREE.Vector3(nav.cx(n), nav.y[n], nav.cz(n)));
      return;
    }
    // the walking map is still being drawn here: wait for it, and only then make do with
    // any clear ground within reach. Never the spot you are standing on.
    if (this.lostT < 4) return;
    const P = this.world.physics;
    for (let k = 0; k < 12; k++) {
      const a = playerYaw + (k % 2 ? 1 : -1) * k * 0.26, x = playerPos.x + Math.sin(a) * 1.4, z = playerPos.z + Math.cos(a) * 1.4, y = this.world.groundNear(x, z, feet, 0.7, 1.5);
      if (y === null || P.inside(x, y + 0.9, z)) continue;
      this.teleportTo(new THREE.Vector3(x, y, z)); return;
    }
  }

  // Her place is at your left hand: the lens hangs over the right shoulder.
  // The other side will do, or in front, if a wall is there. It does not swing round with every
  // glance, only when you move off or when she would be standing in the picture.
  place(playerPos, yaw, feet, moving, inWay) {
    const s = this.slot ||= { x: 0, z: 0, yaw: 99, ok: false, t: 0 }; let turn = yaw - s.yaw; turn = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
    if (s.ok && !(moving && turn > 0.35) && !inWay && Math.hypot(playerPos.x - s.px, playerPos.z - s.pz) < 0.5 && s.t++ < 20) return s;
    if (!moving && !inWay && s.ok) yaw = s.yaw; const c = Math.cos(yaw), n = Math.sin(yaw), P = this.world.physics; s.ok = false; s.t = 0; s.yaw = yaw; s.px = playerPos.x; s.pz = playerPos.z;
    for (const [back, side] of [[-0.1, -1.35], [0.5, -1.3], [-0.7, -1.25], [-1.3, -0.9], [-0.9, 1.35], [-1.7, 0.7]]) {
      const x = playerPos.x + n * back + c * side, z = playerPos.z + c * back - n * side, y = this.world.groundNear(x, z, feet, 0.6, 0.9); if (y === null || P.blocked(x, z, y, 0.26, 1.4, 0.35) || !P.clear(playerPos.x, playerPos.y - 0.6, playerPos.z, x, y + 1.05, z, 1, 0.1)) continue;
      s.x = x; s.z = z; s.y = y; s.ok = true; break;
    } return s;
  }

  update(dt, t, playerPos, playerYaw, playerMoving) {
    if (!this.active) return;
    if (this.seat) { this.resting = true; this.group.visible = true; this.figure.sat(this.seat, dt, 0.34 + 0.2 * Math.sin(t * 0.31)); return; } if (this.resting) { this.resting = false; this.figure.getUp(); }
    const p = this.group.position, x0 = p.x, z0 = p.z;
    const feet = playerPos.y - EYE;
    const dx = playerPos.x - p.x, dz = playerPos.z - p.z;
    const d = Math.hypot(dx, dz);
    // She walks the city on the same map as everyone else, so she keeps up through doors
    // and round corners. If something still separates you, she turns up behind you, where
    // you were not looking.
    const nav = this.world.nav;
    const far = d > 14 || Math.abs(feet - p.y) > 9 || (nav && d > 6 && nav.walkTo(p.x, p.y, p.z) === Infinity);
    this.lostT = far || this.walker.stillT > 1.6 ? this.lostT + dt : 0;
    if (this.lostT > (d > 26 ? 0 : 0.8)) { this.catchUp(playerPos, playerYaw); return; }

    const L = this.lens, near = L ? Math.hypot(L.x - p.x, L.z - p.z) : 9, inWay = near < 1.15 && Math.abs(L.y - p.y - 1.2) < 1.3; this.group.visible = !(near < 0.42 && L.y - p.y < 1.75);
    const s = d < 6 ? this.place(playerPos, playerYaw, feet, playerMoving, inWay) : null, e = s?.ok ? Math.hypot(s.x - p.x, s.z - p.z) : Infinity;
    this.walking = s?.ok ? (this.walking ? e > 0.35 : e > (inWay ? 0.4 : 1.1)) : (this.walking ? d > 1.9 : d > 2.6);      // no dithering on the threshold
    if (this.walking) {
      const speed = d > 8 ? 7.4 : s?.ok ? Math.min(7.3, 1.6 + e * 1.9) : d > 4.5 ? 5.8 : 3.8;
      const to = this._to || (this._to = { x: 0, y: 0, z: 0 });
      if (s?.ok) { to.x = s.x; to.y = s.y; to.z = s.z; } else { to.x = playerPos.x; to.y = feet; to.z = playerPos.z; }
      // round you, not through you: aim off to whichever side is shorter
      if (s?.ok && d < 1.5) { const ux = to.x - p.x, uz = to.z - p.z, l = Math.hypot(ux, uz) || 1, along = (dx * ux + dz * uz) / l, off = (dx * uz - dz * ux) / l; if (along > 0 && along < l && Math.abs(off) < 0.75) { const k = this.round ||= off > 0 ? -1 : 1, m = 1.0 - Math.abs(off) * 0.5; to.x = playerPos.x + (uz / l) * k * m; to.z = playerPos.z - (ux / l) * k * m; } else this.round = 0; } else this.round = 0;      // one side or the other, and stay with it
      turnTo(this.group, this.walker.walk(to, speed, dt), dt * 8);
      if (d < 0.7) this.walker.shove(((-dx / (d || 1)) || 0.7) * dt * 2.4, ((-dz / (d || 1)) || 0.7) * dt * 2.4);
    } else {
      this.walker.vx = this.walker.vz = 0;
      if (d > 0.8) turnTo(this.group, Math.atan2(dx, dz), dt * 3);
      // walked into: step out of the way
      if (d < 0.8) { const back = d > 1e-3 ? [-dx / d, -dz / d] : [Math.sin(playerYaw), Math.cos(playerYaw)]; this.walker.shove(back[0] * dt * 3, back[1] * dt * 3); }
      else this.walker.shove(0, 0);        // and never come to rest inside anything
      this.walker.settle(dt);
    }
    const S = this.figure.s;
    let look = Math.atan2(dx, dz) - this.group.rotation.y; look = Math.atan2(Math.sin(look), Math.cos(look));
    S.look += (THREE.MathUtils.clamp(look, -0.8, 0.8) * (this.walking ? 0.3 : 1) - S.look) * Math.min(1, dt * 4);
    S.crouch += ((this.low ? 1 : 0) - S.crouch) * Math.min(1, dt * 6);        // she ducks when you duck
    this.figure.walk(Math.hypot(p.x - x0, p.z - z0), dt);
    this.figure.pose(dt);
  }
}
