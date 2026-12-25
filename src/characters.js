// CINZA — people, infected, and companion AI.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SIGHT, SHOT } from './engine/physics.js';

// Per-body variation has to be reproducible or every page load renders a different
// roster, which makes visual baselines meaningless. Each figure draws from its own
// small generator keyed to where it stands, not from Math.random.
const EYE = 1.68;   // the player's eye offset, for feet-to-feet comparisons

function bodyRng(seed) {
  let a = (seed | 0) || 1;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// One material for every body in the game. Colour lives in the vertices, so a whole
// figure is a single draw call and Three.js uploads the light array once for all of
// them instead of once per body colour.
const BODY_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
const FUNGAL_MAT = new THREE.MeshStandardMaterial({
  vertexColors: true, roughness: 0.6, emissive: 0x241c0a, emissiveIntensity: 0.55,
});

const GEO = {};
const geo = (key, make) => (GEO[key] || (GEO[key] = make()));
const CYL = (rt, rb, h, seg = 8) => geo(`c${rt}_${rb}_${h}_${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg));
const BOX = (w, h, d) => geo(`b${w}_${h}_${d}`, () => new THREE.BoxGeometry(w, h, d));
const SPH = (r, w = 10, h = 8) => geo(`s${r}_${w}_${h}`, () => new THREE.SphereGeometry(r, w, h));

// Accumulates transformed, vertex-coloured pieces and welds them into one geometry.
function limb() {
  const parts = [];
  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  const _p = new THREE.Vector3();
  const _s = new THREE.Vector3();
  const add = (g, color, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1 } = {}) => {
    const c = g.clone();
    _e.set(rx, ry, rz);
    c.applyMatrix4(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e), _s.set(sx, sy, sz)));
    const n = c.attributes.position.count;
    const col = new Float32Array(n * 3);
    const k = new THREE.Color(color);   // Color() converts sRGB -> the linear working space
    for (let i = 0; i < n; i++) { col[i * 3] = k.r; col[i * 3 + 1] = k.g; col[i * 3 + 2] = k.b; }
    c.setAttribute('color', new THREE.BufferAttribute(col, 3));
    for (const name of Object.keys(c.attributes)) {
      if (!['position', 'normal', 'uv', 'color'].includes(name)) c.deleteAttribute(name);
    }
    parts.push(c);
  };
  const build = (mat = BODY_MAT) => {
    const merged = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    const m = new THREE.Mesh(merged, mat);
    m.castShadow = true;
    return m;
  };
  return { add, build };
}

// A figure: one welded body plus four limbs that actually swing. Limb geometry hangs
// below its own origin so the mesh transform is the shoulder/hip joint.
export function makePerson({
  shirt = 0x5a6a8a, pants = 0x3a3a40, skin = 0xc9a184, hat = null, scale = 1,
  role = 'person', coat = null, pack = true,
} = {}) {
  const g = new THREE.Group();
  const coatCol = coat === null ? shirt : coat;
  const boot = 0x24211d;

  // ---- body ---------------------------------------------------------------
  const b = limb();
  b.add(CYL(0.19, 0.21, 0.14), pants, { y: 0.99 });                      // hips
  b.add(CYL(0.235, 0.205, 0.46, 10), shirt, { y: 1.28 });                // chest, tapering up
  if (role !== 'eco') {
    b.add(CYL(0.235, 0.30, 0.42, 10), coatCol, { y: 1.02 });             // coat skirt over the hips
    b.add(BOX(0.44, 0.1, 0.25), coatCol, { y: 1.48 });                   // shoulder yoke
  } else {
    b.add(BOX(0.40, 0.1, 0.23), shirt, { y: 1.46 });
  }
  b.add(CYL(0.055, 0.06, 0.1, 6), skin, { y: 1.56 });                    // neck
  if (role !== 'eco') {
    b.add(SPH(0.115, 12, 10), skin, { y: 1.66, sy: 1.16, sz: 0.96 });    // head
    b.add(BOX(0.13, 0.06, 0.1), skin, { y: 1.60, z: 0.06 });             // jaw
    b.add(SPH(0.122, 12, 8), hat === null ? 0x2a2620 : hat,              // hair, or the hat's crown
      { y: 1.71, sy: 0.72, sz: 1.0 });
  }
  if (hat !== null && role !== 'eco') {
    b.add(CYL(0.2, 0.2, 0.028, 12), hat, { y: 1.70 });                   // brim
  }
  if (role === 'corvo') {
    b.add(CYL(0.16, 0.24, 0.30, 8), 0x1b1a18, { y: 1.60, rx: 0.1 });     // hood thrown back
    b.add(BOX(0.09, 0.05, 0.02), 0x7a2420, { x: 0.24, y: 1.36, z: 0.10 }); // gang armband
    b.add(BOX(0.07, 0.34, 0.03), 0x3a2b1e, { y: 1.28, z: 0.20, rz: 0.42 }); // bandolier
  }
  if (pack && role === 'person') {
    b.add(BOX(0.22, 0.26, 0.12), 0x4a4034, { y: 1.22, z: -0.20 });       // satchel
    b.add(BOX(0.06, 0.30, 0.03), 0x39312a, { y: 1.30, z: 0.19, rz: -0.35 }); // strap
  }
  b.add(BOX(0.42, 0.05, 0.24), 0x2c2822, { y: 1.03 });                   // belt
  const body = b.build();
  body.receiveShadow = true;
  g.add(body);

  // ---- limbs --------------------------------------------------------------
  const makeArm = (side) => {
    const a = limb();
    a.add(CYL(0.062, 0.055, 0.30, 6), shirt, { y: -0.15 });
    a.add(CYL(0.052, 0.046, 0.30, 6), role === 'infected' || role === 'eco' ? skin : shirt, { y: -0.45 });
    a.add(SPH(0.052, 8, 6), skin, { y: -0.62 });
    const m = a.build();
    m.position.set(side * 0.245, 1.44, 0);
    m.rotation.z = side * 0.06;
    return m;
  };
  const makeLeg = (side) => {
    const l = limb();
    l.add(CYL(0.098, 0.085, 0.44, 6), pants, { y: -0.22 });
    l.add(CYL(0.078, 0.068, 0.40, 6), pants, { y: -0.63 });
    l.add(BOX(0.125, 0.1, 0.25), boot, { y: -0.87, z: 0.03 });
    const m = l.build();
    m.position.set(side * 0.115, 0.96, 0);
    return m;
  };
  const armL = makeArm(-1), armR = makeArm(1);
  const legL = makeLeg(-1), legR = makeLeg(1);
  g.add(armL, armR, legL, legR);

  // A stride the animation code can drive; without it figures slide on their feet.
  g.userData.limbs = { armL, armR, legL, legR };
  g.userData.armRest = 0;
  g.userData.gait = (phase, amp) => {
    const s = Math.sin(phase) * amp;
    legL.rotation.x = s; legR.rotation.x = -s;
    const rest = g.userData.armRest;
    armL.rotation.x = rest - s * 0.62;
    armR.rotation.x = rest + s * 0.62;
  };
  g.scale.setScalar(scale);
  return g;
}

// Eight years of the same clothes in the same weather. They were people with different
// coats before they were this, and the fungus has had longer in some of them than others
// — so no two are the same height, colour or stage of decay.
const INFECTED_SHIRTS = [0x54584e, 0x4c4a44, 0x5c5348, 0x474b46, 0x584f46, 0x4a5152];
const INFECTED_PANTS = [0x3a3832, 0x342f2b, 0x40392f, 0x2f3330];
const INFECTED_SKIN = [0x8a8d84, 0x93958a, 0x81867e, 0x8d8b7c];

function makeInfected(type, seed = 1) {
  const rnd = bodyRng(seed * 2654435761);
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const advanced = rnd();                         // how far the fungus has got
  const g = makePerson({
    shirt: type === 'eco' ? 0x4a4640 : pick(INFECTED_SHIRTS),
    pants: pick(INFECTED_PANTS),
    coat: type === 'eco' ? 0x413d38 : pick(INFECTED_SHIRTS),
    skin: pick(INFECTED_SKIN),
    role: type === 'eco' ? 'eco' : 'infected',
    pack: false,
    scale: 0.93 + rnd() * 0.13,
  });
  // late-stage errantes have lost an arm to the growth
  if (type !== 'eco' && advanced > 0.82) {
    const L = g.userData.limbs;
    const gone = rnd() < 0.5 ? L.armL : L.armR;
    gone.visible = false;
    g.userData.stump = gone;
  }
  const f = limb();
  if (type === 'eco') {
    // head consumed by plated growth — blind, and the plates are the silhouette
    for (let i = 0; i < 7; i++) {
      const ps = 0.11 + rnd() * 0.09;
      f.add(SPH(1, 7, 5), 0xd6c79a, {
        x: (rnd() - 0.5) * 0.24, y: 1.58 + rnd() * 0.24, z: (rnd() - 0.5) * 0.24,
        sx: ps, sy: ps * (0.7 + rnd() * 0.5), sz: ps * 0.8,
      });
    }
    // arms locked forward, feeling for sound
    g.userData.armRest = -1.15;
    g.userData.limbs.armL.rotation.x = -1.15;
    g.userData.limbs.armR.rotation.x = -1.15;
  } else {
    for (let i = 0; i < 2 + Math.round(advanced * 4); i++) {
      const s = (0.06 + rnd() * 0.06) * (0.8 + advanced * 0.7);
      f.add(SPH(1, 7, 5), 0xd0c090, {
        x: 0.1 + rnd() * 0.1, y: 1.6 + rnd() * 0.14, z: (rnd() - 0.5) * 0.12,
        sx: s, sy: s, sz: s,
      });
    }
    f.add(SPH(1, 7, 5), 0xc8b884, { x: -0.27, y: 1.42, z: 0.05, sx: 0.14, sy: 0.1, sz: 0.14 });
    g.userData.armRest = -0.18;   // shoulders dropped, arms hanging heavy
  }
  const growth = f.build(FUNGAL_MAT);
  g.add(growth);
  return g;
}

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
  constructor(scene, opts, x, y, z, faceYaw = 0) {
    this.group = makePerson(opts);
    this.group.position.set(x, y, z);
    this.group.rotation.y = faceYaw;
    this.baseYaw = faceYaw;
    this.baseY = y;
    this.phase = Math.random() * Math.PI * 2;
    scene.add(this.group);
  }
  update(t, playerPos) {
    this.group.position.y = this.baseY + Math.sin(t * 1.1 + this.phase) * 0.015;
    const dx = playerPos.x - this.group.position.x;
    const dz = playerPos.z - this.group.position.z;
    if (Math.hypot(dx, dz) < 7) {
      const targetYaw = Math.atan2(dx, dz);
      let dy = targetYaw - this.group.rotation.y;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      this.group.rotation.y += dy * 0.06;
    }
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
    const crnd = bodyRng(bodySeed * 2246822519);
    this.group = type === 'corvo'
      ? makePerson({
        shirt: [0x33302c, 0x2c3138, 0x39322a, 0x2e2e2e][Math.floor(crnd() * 4)],
        pants: 0x26241f,
        skin: [0xb08a6a, 0x9a7454, 0xc09878, 0x8a6a4e][Math.floor(crnd() * 4)],
        coat: [0x272420, 0x22262b, 0x2b2621][Math.floor(crnd() * 3)],
        role: 'corvo',
        scale: 0.96 + crnd() * 0.1,
      })
      : makeInfected(type, bodySeed);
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
      this.muzzle.position.set(0.28, 1.15, 0.35);
      this.group.add(this.muzzle);
    }
  }

  setActive(on) {
    this.active = on;
    this.group.visible = on;
    if (!on && this.ghost) this.ghost.visible = false;
  }

  // ---- listen mode: a through-wall silhouette that reads the enemy's alert state ----
  buildGhost() {
    if (this.ghost) return;
    this.ghostMat = new THREE.MeshBasicMaterial({
      color: 0xdfe8ff, transparent: true, opacity: 0.4,
      depthTest: false, depthWrite: false, fog: false,
    });
    this.ghost = this.group.clone(true);
    const junk = [];
    this.ghost.traverse((o) => {
      if (o.isMesh) { o.material = this.ghostMat; o.renderOrder = 998; o.castShadow = o.receiveShadow = false; }
      else if (o.isLight || o.isSprite) junk.push(o);
    });
    junk.forEach((o) => o.parent && o.parent.remove(o));  // no cloned lights/flashes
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

  reset() {
    if (this.dead) return; // the dead stay dead across checkpoints
    this.releaseCover();
    this.group.position.copy(this.home);
    this.group.rotation.set(0, 0, 0);
    this.group.scale.y = 1;
    this.crouch = 0;
    this.crouchWanted = false;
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
  startInvestigate(pos) {
    this.noiseTarget = pos ? pos.clone() : this.group.position.clone();
    if (this.state !== 'chase') {
      this.state = 'investigate';
      this.investigateT = 0;
      this.searchHops = 0;
      this.searchLookT = 0;
    }
  }

  // point noise burst (brick impact, loud events)
  hearNoise(pos, radius = 18) {
    if (!this.active || this.dead || this.stunT > 0) return;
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
    const range = running ? this.cfg.hearRun
      : crouching ? (this.cfg.hearCrouch ?? 1.2)
      : this.cfg.hearWalk;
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
    const range = this.cfg.sightRange * (this.preyLow ? 0.78 : 1);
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

  takeHit(dmg, fromDir, { stun = 0.4, melee = false, silent = false } = {}) {
    if (this.dead) return false;
    this.hp -= dmg;
    this.stunT = Math.max(this.stunT, stun);
    const back = melee ? 0.32 : (silent ? 0.12 : 0.45);
    this.walker.shove(fromDir.x * back, fromDir.z * back);
    this.flinchT = 0.18;          // visible recoil (read in update)
    this.hitPunch = 1;            // squash on contact — impact you can see, not just hear
    this.releaseCover?.();
    if (!silent) this.audio?.play(melee ? 'meleeHit' : 'hitFlesh', this.group.position);
    if (this.hp <= 0) {
      this.dead = true;
      this.state = 'dead';
      this.deathT = 0;
      // a body going down releases what was living in it
      const at = this.group.position.clone(); at.y += 1.0;
      this.world.burst?.(this.type === 'corvo' ? 'blood' : 'spore', at, null, 2.4);
      this.audio?.play(this.type === 'corvo' ? 'manDown' : 'infectedDown', this.group.position);
      return true;
    } else {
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
    this.dead = true;
    this.state = 'dead';
    this.deathT = 0;
    this.hp = 0;
    this.audio?.play('takedown');
  }

  // is the player positioned for a stealth takedown? (behind/beside an unaware enemy)
  takedownReady(playerPos) {
    if (!this.active || this.dead || this.stunT > 0) return false;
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

    // Contact punch: a quick squash and recover on the frame a hit lands. It runs ahead
    // of the dead/stun returns on purpose — a hit staggers an enemy, and if the feedback
    // waited for that stagger to finish the impact would land a third of a second late.
    if (this.hitPunch > 0) {
      this.hitPunch = Math.max(0, this.hitPunch - dt * 7);
      const k = this.hitPunch * this.hitPunch;
      this.group.scale.x = 1 + k * 0.17;
      this.group.scale.z = 1 + k * 0.17;
      this.group.scale.y = (1 - this.crouch * 0.32) * (1 - k * 0.14);
    } else if (this.group.scale.x !== 1) {
      this.group.scale.x = 1;
      this.group.scale.z = 1;
      this.group.scale.y = 1 - this.crouch * 0.32;
    }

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
      const k = Math.min(1, this.deathT / 0.6);
      this.group.rotation.x = -k * Math.PI / 2 * 0.94;
      // Lying flat, the body hangs about 0.15m below the group origin at its feet. The
      // fall used to push it a further 0.42m DOWN, so a corpse settled underneath the
      // cobbles: you could stand on a kill and never see the body to search it. Lift it
      // by what the rotation costs instead, so it comes to rest on the ground.
      if (this.deathT < 0.7) p.y += dt * 0.55;   // measured: lifts the body clear of the floor
      return;
    }
    if (this.stunT > 0) {
      this.cancelAttack();          // a hit interrupts the swing
      this.stunT -= dt;
      this.group.rotation.z = Math.sin(t * 34) * 0.07 * Math.min(1, this.stunT);
      if (this.flinchT > 0) { this.flinchT -= dt; this.group.rotation.x = -this.flinchT * 2.2; }
      else this.group.rotation.x = 0;
      return;
    }
    this.group.rotation.z = 0;
    this.group.rotation.x = 0;
    this.attackT -= dt;
    this.updateWindup(dt, playerPos);
    this.lastSeenT += dt;

    // perception: sight
    const seen = this.canSee(playerPos);
    if (seen > 0) {
      this.suspicion = Math.min(1, this.suspicion + (1.0 + seen * 2.4) * dt * (playerMoving ? 1.4 : 0.9));
      if (this.suspicion >= 1) {
        if (this.state !== 'chase') {  // just locked on — roar/shout and rally the others
          this.audio?.play(this.type === 'corvo' ? 'corvoAlert' : 'chaseRoar', p);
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
      if (d < 44) this.audio?.play(this.cfg.growl, p);
    }

    // state machine
    if (this.state === 'patrol') {
      if (this.waypoints.length > 1) {
        if (this.moveToward(this.waypoints[this.wpIndex], this.cfg.speed, dt)) {
          this.state = 'wait';
          this.waitT = 2 + Math.random() * 3;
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
      const arrived = this.moveToward(target, this.cfg.speed * 2.0, dt);
      if (arrived) {
        this.searchLookT = (this.searchLookT || 0) + dt;
        this.group.rotation.y += dt * 1.5;   // scan the area
        if (this.searchLookT > 1.5) {
          this.searchLookT = 0;
          this.searchHops = (this.searchHops || 0) + 1;
          if (this.searchHops <= 2) {
            // step to a fresh nearby point — the search widens
            const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 3;
            this.noiseTarget = new THREE.Vector3(target.x + Math.cos(a) * r, target.y, target.z + Math.sin(a) * r);
          } else {
            this.suspicion = 0; this.state = 'patrol'; this.searchHops = 0;   // lost the trail
          }
        }
      }
      if (this.investigateT > 15) { this.suspicion = 0; this.state = 'patrol'; this.searchHops = 0; }
    } else if (this.state === 'chase') {
      // horizontal distance — the player's eye height must not inflate melee range
      const d = Math.hypot(p.x - playerPos.x, p.z - playerPos.z);
      if (this.type === 'corvo') {
        this.corvoCombat(dt, t, playerPos, seen, onAttack, d);
      } else {
        // infected: relentless pursuit of the last-known position
        const canTrack = this.cfg.sightRange > 0 ? (seen > 0 || this.lastSeenT < 4) : false;
        if (canTrack || d < 2.6) this.noiseTarget = playerPos.clone();
        const arrived = this.moveToward(this.noiseTarget || playerPos, this.cfg.chaseSpeed, dt);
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
      this.group.scale.y = 1 - this.crouch * 0.32;
      if (this.peekT > 0) this.peekT -= dt;
      // muzzle flash decay
      if (this.muzzle && this.muzzle.material.opacity > 0) {
        this.muzzle.material.opacity = Math.max(0, this.muzzle.material.opacity - dt * 10);
      }
    }

    // gait + positional footsteps (you hear them shuffle/march before you see them)
    const walking = this.state === 'patrol' || this.state === 'investigate' || this.state === 'chase';
    if (walking) {
      const rate = this.state === 'chase' ? 9 : 3.4;
      this.group.rotation.z = Math.sin(t * rate) * (this.type === 'corvo' ? 0.02 : 0.07);
      // legs and arms actually swing, so the figure walks instead of sliding
      this.gaitPhase = (this.gaitPhase || 0) + dt * rate;
      this.group.userData.gait?.(this.gaitPhase,
        this.state === 'chase' ? 0.85 : (this.type === 'corvo' ? 0.42 : 0.3));
      this.stepD = (this.stepD || 0) + Math.hypot(p.x - sx, p.z - sz);
      const stride = this.state === 'chase' ? 1.5 : 2.1;
      if (this.stepD > stride) {
        this.stepD = 0;
        if (Math.hypot(p.x - playerPos.x, p.z - playerPos.z) < 42) {
          this.audio?.play(this.type === 'corvo' ? 'stepBoot' : 'stepInfected', p);
        }
      }
    } else if (this.group.userData.gait) {
      // ease the stride out rather than snapping the legs straight
      this.gaitAmp = Math.max(0, (this.gaitAmp ?? 0.3) - dt * 1.6);
      this.gaitPhase = (this.gaitPhase || 0) + dt * 2;
      this.group.userData.gait(this.gaitPhase, this.gaitAmp);
    }
    if (walking) this.gaitAmp = this.state === 'chase' ? 0.85 : 0.34;
  }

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
    this._pendingAttack = onAttack;
    this.audio?.play('attackSnarl', this.group.position);
  }

  cancelAttack() {
    this.windT = 0;
    this._pendingAttack = null;
    const L = this.group.userData.limbs;
    if (L) {
      const rest = this.group.userData.armRest || 0;
      L.armL.rotation.x = rest; L.armR.rotation.x = rest;
    }
  }

  updateWindup(dt, playerPos) {
    if (!(this.windT > 0)) return false;   // also rejects undefined and NaN
    this.windT -= dt;
    const k = 1 - Math.max(0, this.windT) / (this.windMax || 0.36);   // 0 -> 1 across the wind-up
    const L = this.group.userData.limbs;
    if (L) {
      // arms rise and hold, then snap through on the last quarter
      const raise = k < 0.72 ? (k / 0.72) : (1 - (k - 0.72) / 0.28) * 0.4;
      const rest = this.group.userData.armRest || 0;
      L.armL.rotation.x = rest - raise * 2.1;
      L.armR.rotation.x = rest - raise * 2.1;
    }
    this.group.rotation.x = -0.16 * Math.sin(k * Math.PI);   // coil and release
    if (this.windT <= 0) {
      const d = Math.hypot(this.group.position.x - playerPos.x, this.group.position.z - playerPos.z);
      // step out of reach during the wind-up, or put something solid in the way, and it misses
      const p = this.group.position;
      if (d < this.cfg.attackRange + 0.45 && this.inReach(playerPos) &&
          this.world.physics.clear(p.x, p.y + 1.5, p.z, playerPos.x, playerPos.y - 0.2, playerPos.z, SHOT, 0.2)) {
        this._pendingAttack?.(this.cfg.damage, this);
      }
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
      this.moveToward(playerPos, this.cfg.chaseSpeed, dt);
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

// Beatriz — the companion. Follows, never triggers enemies, never blocks.
export class Follower {
  constructor(scene, world) {
    this.world = world;
    this.group = makePerson({ shirt: 0x6d4a58, pants: 0x33302e, skin: 0xd4b090, scale: 0.82 });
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
    for (const [back, side] of [[2.2, 0.8], [2.2, -0.8], [1.6, 0], [1, 0]]) {
      const x = playerPos.x + Math.sin(playerYaw) * back + Math.cos(playerYaw) * side;
      const z = playerPos.z + Math.cos(playerYaw) * back - Math.sin(playerYaw) * side;
      const n = nav ? nav.near(x, feet, z, 1, 2) : -1;    // a flight of stairs drops a metre in two
      if (n < 0) continue;
      this.teleportTo(new THREE.Vector3(nav.cx(n), nav.y[n], nav.cz(n)));
      return;
    }
    this.teleportTo(new THREE.Vector3(playerPos.x, feet, playerPos.z));
  }

  update(dt, t, playerPos, playerYaw, playerMoving) {
    if (!this.active) return;
    const p = this.group.position;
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

    this.walking = this.walking ? d > 1.9 : d > 2.6;      // no dithering on the threshold
    if (this.walking) {
      const speed = d > 8 ? 7.4 : d > 4.5 ? 5.8 : 3.6;
      const to = this._to || (this._to = { x: 0, y: 0, z: 0 });
      to.x = playerPos.x; to.y = feet; to.z = playerPos.z;
      turnTo(this.group, this.walker.walk(to, speed, dt), dt * 8);
      this.group.rotation.z = Math.sin(t * 7.5) * 0.03;
      this.gaitPhase = (this.gaitPhase || 0) + dt * (speed > 5 ? 9 : 5.2);
      this.gaitAmp = Math.min(speed > 5 ? 0.8 : 0.46, (this.gaitAmp ?? 0) + dt * 3);
      this.group.userData.gait?.(this.gaitPhase, this.gaitAmp);
    } else {
      this.group.rotation.z = 0;
      this.walker.vx = this.walker.vz = 0;
      this.gaitAmp = Math.max(0, (this.gaitAmp ?? 0) - dt * 2.4);
      this.gaitPhase = (this.gaitPhase || 0) + dt * 2;
      this.group.userData.gait?.(this.gaitPhase, this.gaitAmp);
      if (d > 0.8) turnTo(this.group, Math.atan2(dx, dz), dt * 3);
      // walked into: step out of the way
      if (d < 0.7 && d > 1e-3) this.walker.shove(-(dx / d) * dt * 3, -(dz / d) * dt * 3);
      else this.walker.shove(0, 0);        // and never come to rest inside anything
      this.walker.settle(dt);
    }
  }
}
