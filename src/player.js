// CINZA — the survivor you steer: movement, health, bricks, bottles, flashlight. What she looks
// like doing it is ines.js; where you see it from is engine/follow.js.
import { RIVER } from './city/land.js';
import * as THREE from 'three';
import { BODY, SHOT } from './engine/physics.js';
import { rules } from './settings.js';

// crafting recipes — components are scavenged; two of them (alcohol, rag) are shared
// across recipes, so every craft is a real choice (TLOU resource tension).
export const COMPONENTS = ['rag', 'alcohol', 'blade', 'scrap'];
export const RECIPES = [
  { id: 'bandage', out: 'bandages', need: { rag: 1, alcohol: 1 } },
  { id: 'molotov', out: 'molotovs', need: { alcohol: 1, scrap: 1 } },
  { id: 'shiv',    out: 'shivs',    need: { blade: 1, rag: 1 } },
];

const EYE_HEIGHT = 1.68;
const RADIUS = 0.36;
const STAND_H = 1.78;
const CROUCH_H = 1.18;
const STEP = 0.42;      // the highest thing you walk up without thinking about it
const WALK = 3.9;
const RUN = 7.0;
const CROUCH = 2.5;
const AIMED = 2.4;
const GRAVITY = 22;
const HOP = 4.7;        // a hop clears half a metre: enough for a kerb, not for a parapet
const DEADLY = 3.4;     // a drop nobody steps off without meaning to
const VAULT_MAX = 1.42; // chest height — what an adult can get a knee onto
// sprint stamina — generous enough for traversal bursts, but a marathon flee runs you dry
const STAM_DRAIN = 15;   // per second while sprinting
const STAM_REGEN = 20;   // per second while recovering
const STAM_RECOVER = 55; // bottom out and you must genuinely catch your breath, not stutter-sprint

export class Player {
  constructor(camera, world, audio) {
    this.camera = camera;
    this.world = world;
    this.audio = audio;

    this.position = new THREE.Vector3(-52, EYE_HEIGHT, 10);
    this.velY = 0;
    this.vel = { x: 0, z: 0 };       // horizontal, metres per second
    // the shape of you, as the collision world sees it (y is the feet)
    this.body = { x: 0, y: 0, z: 0, r: RADIUS, h: STAND_H, step: STEP, nx: 0, nz: 0 };
    this.stepOff = 0;                // how far the view still has to catch up with a step
    this.landDip = 0;
    this.vault = null;
    this.nav = null;                 // set by main: where it is legal to land
    this.yaw = 2.6;
    this.pitch = 0;
    this.grounded = true;
    this.enabled = false;
    this.frozen = false; this.regard = null; this.turnYaw = this.turnPitch = 0;
    this.uiBlocked = null;
    this.lastSafe = this.position.clone();
    this.keys = {};

    // survival state
    this.health = 100;
    this.maxHealth = 100;
    this.bandages = 1;
    this.bricks = 0;
    this.shivs = 0;
    this.components = { rag: 0, alcohol: 0, blade: 0, scrap: 0 };
    this.hurtT = 0;
    this.graceT = 0;          // untouchable for a moment after a blow

    this.thrownBricks = [];
    this.molotovs = 0;
    this.thrownMolotovs = [];
    this.fires = [];           // active fire pools
    this.onBrickLand = null;
    this.onMolotovLand = null;
    this.onSplash = null;
    this.stepAccum = 0;
    this.running = false;
    this.crouching = false;
    this.crouchToggle = false;
    this.crouchBlend = 0;
    // sprint stamina
    this.stamina = 100;
    this.maxStamina = 100;
    this.staminaLock = false;   // true once drained — forces a rest before you can sprint again
    this.staminaRest = 0;       // short delay before regen kicks in
    // camera shake (impacts, damage, nearby gunfire)
    this.shakeMag = 0;
    this._shakeOsc = 0;

    // flashlight
    this.torchOn = false;
    this.torch = new THREE.SpotLight(0xfff2d8, 0, 34, 0.46, 0.45, 1.4);
    this.torchTarget = new THREE.Object3D();
    camera.parent === null && (camera.matrixAutoUpdate = true);
    this.torch.castShadow = false;
    world.scene.add(this.torch, this.torchTarget);
    this.torch.target = this.torchTarget;

    document.addEventListener('mousemove', (e) => {
      if (!this.canControl) return;
      const sens = 0.0023 * (this.sensitivity ? this.sensitivity() : 1);
      if (Math.abs(e.movementX) + Math.abs(e.movementY) > 3) this.handsOn = true;     // looking for herself: nobody turns her head for her
      this.yaw -= e.movementX * sens;
      this.pitch -= e.movementY * sens;
      this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch));
    });
    document.addEventListener('keydown', (e) => {
      // Crouch toggles: press to go down, press again to stand. Holding a key down for
      // the length of a district is not a thing to ask of anyone's hand. The guard on
      // the previous key state is what stops auto-repeat flickering it every frame.
      if (e.code === 'KeyC' && !this.keys.KeyC && this.canControl) this.crouchToggle = !this.crouchToggle;
      if (e.code === 'Space' && !this.keys.Space && this.canControl) { this.jumpWanted = 0.14; e.preventDefault(); }
      this.keys[e.code] = true;
    });
    document.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    window.addEventListener('blur', () => { this.keys = {}; });
  }

  get canControl() {
    return this.enabled && !this.frozen && !this.seat && !(this.uiBlocked && this.uiBlocked());
  }

  get moving() {
    return this.canControl &&
      (!!this.stick && Math.hypot(this.stick.x, this.stick.y) > 0.02 || this.keys['KeyW'] || this.keys['KeyA'] || this.keys['KeyS'] || this.keys['KeyD']);
  }

  setTorch(on) {
    this.torchOn = on;
    this.audio?.play('click');
  }

  heal() {
    if (this.bandages <= 0 || this.health >= this.maxHealth || !this.canControl) return false;
    this.bandages--;
    this.health = Math.min(this.maxHealth, this.health + 45);
    this.audio?.play('bandage'); this.show?.tend('bind');
    return true;
  }

  // ---- crafting ----
  canCraft(id) {
    const r = RECIPES.find((x) => x.id === id);
    return !!r && Object.entries(r.need).every(([k, v]) => (this.components[k] || 0) >= v);
  }

  craft(id) {
    if (!this.canCraft(id)) return false;
    const r = RECIPES.find((x) => x.id === id);
    for (const [k, v] of Object.entries(r.need)) this.components[k] -= v;
    this[r.out]++;                 // bandages / molotovs / shivs
    this.audio?.play('craft'); this.show?.tend('make');
    return true;
  }

  addComponent(kind, n = 1) { this.components[kind] = (this.components[kind] || 0) + n; }

  // a jolt to the camera — call on impacts, damage, nearby blasts
  // Trauma, not amplitude. Shake is trauma squared, so small events barely register
  // while heavy ones snap — and the cap means three hits at once cannot fling the view.
  shake(mag) { this.trauma = Math.min(1, (this.trauma || 0) + mag * 3.1); }

  // Damage owns the death signal. It used to be the caller's job, so the only path that
  // could actually kill you was an enemy's melee callback — any other source (fire, a
  // fall, bleed-out) would have left you alive on zero health.
  takeDamage(dmg) {
    // after a blow there is a moment to do something about it: a crowd lands its hits one
    // at a time, not all in the same frame
    if (this.health <= 0 || this.graceT > 0) return false;
    const R = rules(); this.graceT = R.grace; this.health -= dmg * R.hurt * (this.mercy ?? 1);
    this.hurtT = 0.5;
    this.shake(0.14);
    this.audio?.play('hurt'); this.show?.hurt();
    if (this.health <= 0) this.onDeath?.();
    return true;
  }

  // Into her free hand and wound up: it goes when the arm is at its fastest, at what the middle of
  // the picture is on by then.
  hurl(list, mesh, scene, speed, lift, spin) {
    const b = { mesh, vel: new THREE.Vector3(), alive: true, spin, speed, lift, held: this.show ? this.show.throwing(mesh) : 0 };
    if (!this.show) { mesh.position.copy(this.position); scene.add(mesh); this.loose(b, scene); } list.push(b);
  }
  loose(b, scene) {
    b.held = 0; this.show?.hands.loose(b.mesh, scene); const f = this.forward(), p = b.mesh.position, side = (p.x - this.position.x) * -f.z + (p.z - this.position.z) * f.x, off = Math.atan2(Math.max(-0.6, Math.min(0.6, this.view?.r ?? 0)) - side, 11), yaw = this.yaw - off;
    b.vel.set(-Math.sin(yaw) * Math.cos(this.pitch), Math.sin(this.pitch) + b.lift, -Math.cos(yaw) * Math.cos(this.pitch)).normalize().multiplyScalar(b.speed); this.audio?.play('throw');
  }

  throwBrick(scene) {
    if (this.bricks <= 0 || !this.canControl) return false;
    this.bricks--;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.1, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x7a4a38, roughness: 1 })
    );
    mesh.castShadow = true; this.hurl(this.thrownBricks, mesh, scene, 13.5, 0.22, Math.random() * 4);
    return true;
  }

  throwMolotov(scene) {
    if (this.molotovs <= 0 || !this.canControl) return false;
    this.molotovs--;
    const grp = new THREE.Group();
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.22, 8),
      new THREE.MeshStandardMaterial({ color: 0x2f5238, roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.8 }));
    const rag = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffb050 }));
    rag.position.y = 0.15;
    grp.add(bottle, rag);
    const flame = new THREE.PointLight(0xff7a20, 5, 6, 2);
    flame.position.y = 0.18;
    grp.add(flame);
    this.world.addCullableLight(flame, 2);
    this.hurl(this.thrownMolotovs, grp, scene, 12.5, 0.26, Math.random() * 6);
    return true;
  }

  // shatter → a pool of fire that burns anything standing in it
  igniteFire(scene, pos) {
    this.audio?.play('molotov', pos.clone());
    const grp = new THREE.Group();
    grp.position.copy(pos);
    const sprites = [];
    for (let i = 0; i < 12; i++) {
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.world.glowTex, color: i % 2 ? 0xff5a12 : 0xffc248,
        blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.9,
      }));
      const a = Math.random() * Math.PI * 2, r = Math.random() * 1.7;
      spr.position.set(Math.cos(a) * r, 0.2, Math.sin(a) * r);
      spr.scale.setScalar(0.9 + Math.random() * 1.0);
      spr.userData = { ph: Math.random() * 6, r, spd: 0.5 + Math.random() * 0.7 };
      grp.add(spr); sprites.push(spr);
    }
    const light = new THREE.PointLight(0xff6820, 30, 15, 2);
    light.position.y = 1.1;
    grp.add(light);
    scene.add(grp);
    this.world.addCullableLight(light, 3);   // your own fire always wins a light slot
    this.fires.push({ grp, sprites, light, pos: pos.clone(), t: 0, life: 5.0, radius: 3.3, dmgT: 0 });
    if (this.onMolotovLand) this.onMolotovLand(pos.clone());   // loud — wakes/draws the block
  }

  groundHeightAt(x, z, fromY) {
    return this.world.physics.support(x, z, fromY, 0.1, 0.05);
  }

  get feet() { return this.position.y - EYE_HEIGHT; }

  // Move the body and slide it along whatever it meets. Speed into a wall is lost, speed
  // along it is kept, so brushing a corner does not stop you dead.
  slide(dx, dz) {
    const b = this.body;
    b.x = this.position.x; b.z = this.position.z; b.y = this.feet;
    const hit = this.world.physics.move(b, dx, dz);
    this.position.x = b.x; this.position.z = b.z;
    if (hit) {
      const into = this.vel.x * b.nx + this.vel.z * b.nz;
      if (into < 0) { this.vel.x -= b.nx * into; this.vel.z -= b.nz * into; }
    }
    return hit;
  }

  // Nobody walks off a quay wall by accident. A drop you could not climb back from stops
  // you at its lip, and lets you go along it; jumping is another matter.
  mindTheEdge(px, pz) {
    const P = this.world.physics, feet = this.feet;
    const holds = (x, z) => { const g = P.support(x, z, feet, STEP, 0.2); return g !== null && feet - g <= DEADLY; };
    const x = this.position.x, z = this.position.z;
    if (holds(x, z) || !holds(px, pz)) return;
    if (holds(x, pz)) { this.position.z = pz; this.vel.z = 0; }
    else if (holds(px, z)) { this.position.x = px; this.vel.x = 0; }
    else { this.position.x = px; this.position.z = pz; this.vel.x = this.vel.z = 0; }
  }

  // Is this a place to be put back on: firm, and a good step from any drop?
  firm() {
    const P = this.world.physics, feet = this.feet;
    for (let k = 0; k < 8; k++) { const a = k * 0.785, g = P.floorAt(this.position.x + Math.cos(a) * 1.3, this.position.z + Math.sin(a) * 1.3, feet + 0.8); if (g === null || feet - g > 1.6) return false; }
    return true;
  }

  roomToStand() {
    return !this.world.physics.blocked(this.position.x, this.position.z, this.feet, RADIUS * 0.9, STAND_H, STEP);
  }

  // Space, read by what is in front of you: over it, up onto it, or just a hop.
  // A vault only ever lands somewhere the map says you could have walked to, so it
  // shortens a route and never leaves the city.
  tryVault(dirX, dirZ) {
    const P = this.world.physics, x = this.position.x, z = this.position.z, feet = this.feet;
    let near = null, top = 0;
    for (const h of [0.5, 0.85, 1.2]) {
      const hit = P.raycast(x, feet + h, z, dirX, 0, dirZ, 1.25, BODY);
      if (hit && hit.collider && (near === null || hit.t < near - 0.02)) { near = hit.t; top = hit.collider.y2 - feet; }
    }
    if (near === null || top <= STEP * 0.8 || top > VAULT_MAX) return false;
    const r = RADIUS * 0.86;
    // the first clear landing past it
    for (let d = near + 0.5; d < near + 2.9; d += 0.2) {
      const lx = x + dirX * d, lz = z + dirZ * d;
      const y = P.support(lx, lz, feet, 0.5, 0.15);
      if (y === null || feet - y > 1.6) continue;
      if (P.blocked(lx, lz, y, r, CROUCH_H, STEP)) continue;
      if (this.nav && !this.nav.reachable(lx, y, lz)) continue;
      return this.startVault(lx, y, lz, feet + top + 0.12, d);
    }
    // nothing on the far side: get up on top, if there is room to stand there
    for (let d = near + 0.45; d < near + 1.1; d += 0.2) {
      const lx = x + dirX * d, lz = z + dirZ * d;
      const y = P.support(lx, lz, feet, top + 0.1, 0.2);
      if (y === null || y - feet < STEP * 0.8 || P.blocked(lx, lz, y, r, STAND_H, 0.2)) continue;
      return this.startVault(lx, y, lz, y + 0.1, d);
    }
    return false;
  }

  // Somebody is on her: Space is a quick step aside, the way she is already going, or straight
  // back when she is standing. Never into them: that way she goes past, on the open side.
  trySlip(dx, dz, moving) {
    const E = this.foe; if (!E || E.dead || this.slipRest > 0 || this.stamina < 6) return false;
    const q = E.group.position, ax = this.position.x - q.x, az = this.position.z - q.z, d = Math.hypot(ax, az) || 1; if (d > 3.6 || Math.abs(q.y - this.feet) > 1.6) return false;
    const x = ax / d, z = az / d; if (!moving) { dx = x; dz = z; }
    if (dx * x + dz * z < -0.35) { const s = Math.sign(dx * -z + dz * x) || (Math.random() < 0.5 ? 1 : -1), open = (k) => this.world.physics.clear(this.position.x, this.feet + 0.9, this.position.z, this.position.x - z * k * 1.6, this.feet + 0.9, this.position.z + x * k * 1.6, BODY, 0.2), k = open(s) ? s : -s; dx = -z * k * 0.94 - x * 0.34; dz = x * k * 0.94 - z * 0.34; }
    const l = Math.hypot(dx, dz) || 1; this.slip = { t: 0, dur: 0.34, x: dx / l, z: dz / l }; this.slipT = 0.42; this.slipRest = 0.62; this.stamina = Math.max(0, this.stamina - 11); this.staminaRest = 0.5;
    this.audio?.play('takedown'); this.audio?.play('stepRun'); this.show?.slip(this.slip); this.onSlip?.(); return true;
  }

  startVault(x, y, z, peak, dist) {
    this.vault = {
      t: 0, dur: 0.34 + dist * 0.09,
      x0: this.position.x, y0: this.feet, z0: this.position.z, x1: x, y1: y, z1: z, peak,
    };
    this.stamina = Math.max(0, this.stamina - 8);
    this.audio?.play('vault'); this.show?.climb(this.vault.dur);
    this.onVault?.();
    return true;
  }

  // Advance something thrown by one frame, stopping it just short of what it meets.
  sweep(p, vel, dt) {
    const d = Math.hypot(vel.x, vel.y, vel.z) * dt;
    if (d < 1e-6) return null;
    const k = dt / d;
    const hit = this.world.physics.raycast(p.x, p.y, p.z, vel.x * k, vel.y * k, vel.z * k, d + 0.08, SHOT);
    if (!hit) { p.addScaledVector(vel, dt); return null; }
    p.set(hit.x + hit.nx * 0.08, hit.y + hit.ny * 0.08, hit.z + hit.nz * 0.08);
    return hit;
  }

  updateBricks(dt, scene, enemies) {
    for (const b of this.thrownBricks) {
      if (!b.alive) continue; if (b.held > 0) { b.held -= dt; if (b.held <= 0) this.loose(b, scene); continue; }
      const p = b.mesh.position, v = b.vel; v.y -= GRAVITY * 0.85 * dt; b.life = (b.life || 0) + dt;
      // what it meets sends it back, with less each time; the first knock is the one that carries
      const knock = (nx, ny, nz, give, drag) => {
        const into = v.x * nx + v.y * ny + v.z * nz; if (into >= 0) return 0; const tx = v.x - into * nx, ty = v.y - into * ny, tz = v.z - into * nz;
        v.set(tx * drag - into * give * nx, ty * drag - into * give * ny, tz * drag - into * give * nz); b.spin *= 0.55; b.turn = (b.turn || 0) + (Math.random() - 0.5) * 5; return -into;
      };
      const clack = (hard) => { if (hard > 1.1) this.audio?.play('brickLand', p, { loud: Math.min(1, hard / 9) }); if (!b.struck || (b.struck === 1 && !b.landed)) { b.struck = (b.struck || 0) + 1; this.onBrickLand?.(p.clone()); } };
      const wall = this.sweep(p, v, dt); if (wall && wall.ny < 0.5) clack(knock(wall.nx, wall.ny, wall.nz, 0.34, 0.72));
      b.mesh.rotation.x += b.spin * dt; b.mesh.rotation.z += b.spin * 0.7 * dt; b.mesh.rotation.y += (b.turn || 0) * dt;
      // a direct hit: it drops at their feet
      if (!b.spent) for (const e of enemies) {
        if (!e.active || e.dead) continue; const ep = e.group.position;
        if (Math.hypot(p.x - ep.x, p.z - ep.z) < 0.55 && p.y > ep.y && p.y < ep.y + 1.9) {
          const way = v.clone().setY(0).normalize(); b.spent = true; b.struck = 2;
          e.takeHit(15, way, { stun: 2.4, part: p.y - ep.y > 1.4 ? 'head' : 'body', force: 2.4 }); this.audio?.play('brickHit', p);
          knock(-way.x, 0, -way.z, 0.16, 0.3); v.y = Math.max(v.y, 0.6); break;
        }
      }
      const ground = this.groundHeightAt(p.x, p.z, p.y) ?? -2, on = (wall && wall.ny >= 0.5) || p.y <= ground + 0.06;
      if (on) {
        p.y = Math.max(p.y, ground + 0.06); const e = 0.2, gx = (this.groundHeightAt(p.x + e, p.z, p.y + 0.3) ?? ground) - (this.groundHeightAt(p.x - e, p.z, p.y + 0.3) ?? ground), gz = (this.groundHeightAt(p.x, p.z + e, p.y + 0.3) ?? ground) - (this.groundHeightAt(p.x, p.z - e, p.y + 0.3) ?? ground), steep = Math.hypot(gx, gz) < 0.5, l = steep ? Math.hypot(gx, 2 * e, gz) : 1;
        const nx = steep ? -gx / l : 0, ny = steep ? (2 * e) / l : 1, nz = steep ? -gz / l : 0, hard = knock(nx, ny, nz, 0.3, 0.62); clack(hard); b.landed = true;
        if (hard < 0.9 && v.length() < 0.9) {                             // lying flat on whichever face it came down on
          b.alive = false; b.mesh.rotation.x = Math.round(b.mesh.rotation.x / Math.PI) * Math.PI + Math.atan2(gz, 2 * e) * (steep ? 1 : 0); b.mesh.rotation.z = Math.round(b.mesh.rotation.z / Math.PI) * Math.PI - Math.atan2(gx, 2 * e) * (steep ? 1 : 0); p.y = (wall && wall.ny >= 0.5 ? p.y - 0.08 : ground) + 0.035;
        }
      }
      if (p.y < -1.8 || b.life > 9) { b.alive = false; p.y = Math.max(p.y, -1.9); }
      if (!b.alive) setTimeout(() => scene.remove(b.mesh), 12000);
    }
    this.thrownBricks = this.thrownBricks.filter((b) => b.alive || b.mesh.parent);

    // molotovs in flight — shatter into fire on any enemy or the ground
    for (const m of this.thrownMolotovs) {
      if (!m.alive) continue; if (m.held > 0) { m.held -= dt; if (m.held <= 0) this.loose(m, scene); continue; }
      m.vel.y -= GRAVITY * 0.85 * dt;
      const wall = this.sweep(m.mesh.position, m.vel, dt);
      m.mesh.rotation.x += m.spin * dt;
      const p = m.mesh.position;
      let hitEnemy = false;
      for (const e of enemies) {
        if (!e.active || e.dead) continue;
        const ep = e.group.position;
        if (Math.hypot(p.x - ep.x, p.z - ep.z) < 0.7 && p.y > ep.y && p.y < ep.y + 2) { hitEnemy = true; break; }
      }
      const gy = this.groundHeightAt(p.x, p.z, p.y) ?? -2;
      if (hitEnemy || wall || p.y <= gy + 0.1 || p.y < -1.8) {
        m.alive = false;
        m.mesh.traverse((o) => { if (o.isLight) this.world.removeCullableLight(o); });
        scene.remove(m.mesh);
        this.igniteFire(scene, new THREE.Vector3(p.x, Math.max(gy, -1.9), p.z));
      }
    }
    this.thrownMolotovs = this.thrownMolotovs.filter((m) => m.alive);

    // burning fire pools — animate flames + deal damage over time to anything inside
    for (const f of this.fires) {
      f.t += dt;
      const fade = Math.min(1, f.t / 0.3) * Math.min(1, Math.max(0, f.life - f.t) / 0.8);
      f.light.intensity = (24 + Math.sin(f.t * 34) * 8) * fade;
      for (const spr of f.sprites) {
        const u = spr.userData;
        spr.position.y = 0.2 + Math.abs(Math.sin(f.t * 6 * u.spd + u.ph)) * 0.9;
        spr.material.opacity = 0.85 * fade;
        spr.material.rotation += dt * 2.5;
      }
      f.dmgT += dt;
      if (f.dmgT >= 0.4) {
        f.dmgT = 0;
        for (const e of enemies) {
          if (!e.active || e.dead) continue;
          const ep = e.group.position;
          if (Math.hypot(ep.x - f.pos.x, ep.z - f.pos.z) < f.radius && Math.abs(ep.y - f.pos.y) < 2.5) {
            const away = new THREE.Vector3(ep.x - f.pos.x, 0, ep.z - f.pos.z).normalize();
            e.takeHit(20, away, { stun: 0.15, silent: true });
          }
        }
      }
      if (f.t >= f.life) { scene.remove(f.grp); this.world.removeCullableLight(f.light); f.done = true; }
    }
    this.fires = this.fires.filter((f) => !f.done);
  }

  // Turning to somebody the way a person does: off the mark gently, never fast, and settling.
  attend(at, dt) {
    if (this.moving) this.handsOn = true;
    if (!at || (this.canControl && this.handsOn) || this.reducedMotion) { this.turnYaw = this.turnPitch = 0; return; }
    const c = this.camera.position, dx = at.x - c.x, dz = at.z - c.z, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), k = Math.min(1, dt * 5), go = (e, v) => Math.max(-v, Math.min(v, e * 2.6));
    this.turnYaw += (go(wrap(Math.atan2(-dx, -dz) - this.yaw), 1.9) - this.turnYaw) * k; this.turnPitch += (go(Math.atan2(at.y - c.y, Math.hypot(dx, dz)) - this.pitch, 0.9) - this.turnPitch) * k;
    this.yaw += this.turnYaw * dt; this.pitch = Math.max(-1.1, Math.min(0.9, this.pitch + this.turnPitch * dt));
  }

  update(dt, scene, enemies = []) {
    this.attend(this.regard, dt);

    this.hurtT = Math.max(0, this.hurtT - dt);
    this.graceT = Math.max(0, this.graceT - dt);
    this.running = false;
    // Hold the crouch pose through anything that takes the controls away — a takedown
    // freezes you for a third of a second, and popping upright and dropping back down
    // in the middle of a stealth kill read as a glitch. Recomputed below when you have
    // control again.
    this.crouching = this.crouchToggle && this.grounded && !this.canControl;
    let wx = 0, wz = 0;

    if (this.canControl) {
      // crouch is bound to C, not Ctrl — Ctrl+W would close the browser tab
      // asking to run stands you up, rather than Shift silently doing nothing
      if (this.crouchToggle && (this.keys['ShiftLeft'] || this.keys['ShiftRight']) && this.roomToStand()) this.crouchToggle = false;
      // and you cannot stand up inside a table
      if (!this.crouchToggle && this.crouchBlend > 0.5 && !this.roomToStand()) this.crouchToggle = true;
      const crouchKey = this.crouchToggle;
      const wantRun = (this.keys['ShiftLeft'] || this.keys['ShiftRight']) && !crouchKey && !this.focusing;
      const run = wantRun && !this.staminaLock && this.stamina > 0;   // no sprint on an empty tank
      this.crouching = !!crouchKey && this.grounded && !run;
      // focusing (listen mode) slows you to a careful creep
      let speed = run ? RUN : this.crouching ? CROUCH : WALK;
      if (this.focusing) speed = Math.min(speed, CROUCH);
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
      const T = this.stick, ahead = (this.keys['KeyW'] ? 1 : 0) - (this.keys['KeyS'] ? 1 : 0) + (T ? T.y : 0);
      const side = (this.keys['KeyD'] ? 1 : 0) - (this.keys['KeyA'] ? 1 : 0) + (T ? T.x : 0);
      wx = fx * ahead - fz * side; wz = fz * ahead + fx * side;
      const l = Math.hypot(wx, wz);
      if (l > 0) {
        this.running = run && !this.vault;
        if (!this.running) speed *= Math.min(1, l);      // a stick pushed halfway is a slow walk
        if (this.weapons?.aiming) speed = Math.min(speed, AIMED);       // nobody keeps a gun on somebody at a jog
        if (ahead < 0 && this.weapons?.aiming) speed *= 0.82;
        wx = (wx / l) * speed; wz = (wz / l) * speed;
      }
      if (this.jumpWanted > 0 && this.grounded && !this.vault) {
        this.jumpWanted = 0;
        const dx = l > 0 ? wx / speed : fx, dz = l > 0 ? wz / speed : fz;
        if (this.crouchToggle && this.roomToStand()) this.crouchToggle = false;
        if (!this.tryVault(dx, dz) && !this.trySlip(dx, dz, l > 0) && !this.crouchToggle) {
          this.velY = HOP; this.grounded = false; this.stamina = Math.max(0, this.stamina - 4);
        }
      }
    }
    this.jumpWanted = Math.max(0, (this.jumpWanted || 0) - dt);
    this.slipT = Math.max(0, (this.slipT || 0) - dt); this.slipRest = Math.max(0, (this.slipRest || 0) - dt);
    // her eyes stay on it: the view turns by as much as the step takes it round
    if (this.slipT > 0 && this.foe) { const q = this.foe.group.position, b = Math.atan2(this.position.x - q.x, this.position.z - q.z), w = (a) => Math.atan2(Math.sin(a), Math.cos(a)); if (this.slipAt !== undefined && Math.abs(w(this.yaw - b)) < 1.7) this.yaw += w(b - this.slipAt); this.slipAt = b; } else this.slipAt = undefined;
    if (this.slip) { const s = this.slip, v = 7.6 * (1 - 0.6 * (s.t / s.dur)); s.t += dt; if (s.t >= s.dur || this.vault || !this.grounded) this.slip = null; else { wx = this.vel.x = s.x * v; wz = this.vel.z = s.z * v; } }
    // Weight. Speed used to be on or off; now a body takes a step or so to get going and
    // to stop, quicker on the ground than off it.
    {
      // Along the way she is going a body gathers speed slowly and loses it faster; across it,
      // it can only be pushed so hard, so a sprint goes round a corner and does not turn on it.
      const v = Math.hypot(this.vel.x, this.vel.z), ux = v > 0.4 ? this.vel.x / v : 0, uz = v > 0.4 ? this.vel.z / v : 0, dx = wx - this.vel.x, dz = wz - this.vel.z;
      if (!this.grounded) { const k = 1 - Math.exp(-dt * 2.4); this.vel.x += dx * k; this.vel.z += dz * k; }
      else if (v <= 0.4) { const d = Math.hypot(dx, dz) || 1, k = Math.min(1, (17 * dt) / d); this.vel.x += dx * k; this.vel.z += dz * k; }
      else {
        const on = dx * ux + dz * uz, ax = dx - ux * on, az = dz - uz * on, side = Math.hypot(ax, az) || 1, most = (on > 0 ? 13 - 5.5 * Math.max(0, Math.min(1, (v - 3.6) / 2.6)) : wx || wz ? 24 : 19) * dt, turn = Math.min(1, ((v > 4.5 ? 24 : 30) * dt) / side), p = Math.max(-most, Math.min(most, on));
        this.vel.x += ux * p + ax * turn; this.vel.z += uz * p + az * turn;
      }
      if (!wx && !wz && Math.hypot(this.vel.x, this.vel.z) < 0.05) this.vel.x = this.vel.z = 0;
    }
    this.crouchBlend += ((this.crouching ? 1 : 0) - this.crouchBlend) * Math.min(1, dt * 11);

    // stamina: sprinting burns it, everything else recovers it (after a beat)
    if (this.running) {
      this.stamina = Math.max(0, this.stamina - STAM_DRAIN * dt);
      this.staminaRest = 0.5;
      if (this.stamina <= 0) this.staminaLock = true;
    } else {
      this.staminaRest = Math.max(0, this.staminaRest - dt);
      if (this.staminaRest <= 0) this.stamina = Math.min(this.maxStamina, this.stamina + STAM_REGEN * dt);
      if (this.staminaLock && this.stamina >= STAM_RECOVER) this.staminaLock = false;
    }

    const body = this.body;
    body.h = this.crouchBlend > 0.5 ? CROUCH_H : STAND_H;
    if (this.vault) {
      const v = this.vault;
      v.t = Math.min(1, v.t + dt / v.dur);
      const e = v.t * v.t * (3 - 2 * v.t);
      this.position.x = v.x0 + (v.x1 - v.x0) * e;
      this.position.z = v.z0 + (v.z1 - v.z0) * e;
      // hands on it, over the top, down the other side
      const up = v.peak - v.y0, down = v.peak - v.y1;
      const y = v.t < 0.5
        ? v.y0 + up * Math.sin((v.t / 0.5) * Math.PI / 2)
        : v.peak - down * (1 - Math.cos(((v.t - 0.5) / 0.5) * Math.PI / 2));
      this.position.y = y + EYE_HEIGHT;
      this.velY = 0;
      this.grounded = true;
      if (v.t >= 1) {
        this.vault = null;
        this.landDip = Math.max(this.landDip, 0.09);
        this.audio?.play('step');
      }
    } else {
      const px = this.position.x, pz = this.position.z;
      this.slide(this.vel.x * dt, this.vel.z * dt);
      this.pushThrough(enemies, dt);
      if (this.grounded) this.mindTheEdge(px, pz);
      const moved = Math.hypot(this.position.x - px, this.position.z - pz);
      if (this.grounded && moved > 0) {
        this.stepAccum += moved;
        // crouch = long, near-silent stride; run = short, loud
        const stride = this.running ? 2.6 : this.crouching ? 2.4 : 1.9;
        if (this.stepAccum > stride) {
          this.stepAccum = 0;
          if (!this.show) this.audio?.play(this.running ? 'stepRun' : this.crouching ? 'stepCrouch' : 'step');
        }
      }

      // What is under you is asked from where you were, before gravity moves you, so no
      // fall is ever fast enough to pass through a floor between two frames.
      const feet = this.feet;
      const g = this.world.physics.support(this.position.x, this.position.z, feet, this.grounded ? STEP : 0.12, 0.2);
      if (this.velY <= 0 && g !== null && feet - g < (this.grounded ? 0.5 : 0.001)) {
        // Walking: stay stuck to the ground, up steps and down slopes. The feet go there
        // at once; only the view takes a moment, which is what makes stairs feel like
        // stairs instead of like a lift.
        const dy = g - feet;
        if (Math.abs(dy) > Math.max(0.09, moved * 1.1)) this.stepOff -= dy;
        this.position.y = g + EYE_HEIGHT;
        this.land();
      } else {
        this.grounded = false;
        this.velY = Math.max(-40, this.velY - GRAVITY * dt);
        const ny = feet + this.velY * dt;
        if (g !== null && this.velY <= 0 && ny <= g) {
          this.position.y = g + EYE_HEIGHT;
          this.land();
        } else {
          this.position.y = ny + EYE_HEIGHT;
        }
      }
    }
    this.stepOff *= Math.exp(-dt * 13);
    this.landDip *= Math.exp(-dt * 9);

    // Out of the world: falling with nothing at all beneath you. Checking absolute y
    // meant a step into a seam at the station (y=22) fell 23m before anything caught it,
    // which is what "falling forever" was. A legitimate drop always has ground below it,
    // so this cannot fire on one.
    if (!this.grounded && this.velY < -7 && this.position.y < this.lastSafe.y - 3 &&
        this.world.physics.support(this.position.x, this.position.z, this.feet, 0.1) === null) {
      this.position.copy(this.lastSafe);
      this.velY = 0; this.vel.x = this.vel.z = 0;
      this.grounded = true;
    }

    // the Douro is not survivable at night, but we fish you out
    if (this.feet < RIVER - 1.1) {
      this.audio?.play('splash');
      if (this.onSplash) this.onSplash();
      this.position.copy(this.lastSafe);
      this.velY = 0; this.vel.x = this.vel.z = 0; this.grounded = true;
    }

    this.updateBricks(dt, scene, enemies);

    // what a blow or a blast does to the picture: the camera reads this
    this._shakeOsc += dt * 46;
    this.trauma = Math.max(0, (this.trauma || 0) - dt * 1.7);
    this.shakeMag = this.trauma * this.trauma * 0.2 + (this.hurtT > 0 ? 0.012 * this.hurtT : 0);
    if (this.reducedMotion) this.shakeMag = 0;

    // the torch is clipped to her strap, and points where you look
    this.torch.intensity = this.torchOn ? 200 : 0;
    const c = Math.cos(this.pitch), fx = -Math.sin(this.yaw) * c, fy = Math.sin(this.pitch), fz = -Math.cos(this.yaw) * c, y = this.position.y - 0.34 - this.crouchBlend * 0.42 + this.stepOff;
    this.torch.position.set(this.position.x + fx * 0.42, y + fy * 0.3, this.position.z + fz * 0.42);
    this.torchTarget.position.set(this.position.x + fx * 10, y + fy * 10, this.position.z + fz * 10);
  }

  land() {
    if (!this.grounded && this.velY < -3) {
      // a thud and a give at the knees, scaled to the fall
      if (this.velY < -3) this.audio?.play('land', null, { loud: Math.min(1.3, -this.velY / 8) });
      this.landDip = Math.min(0.34, -this.velY * 0.026);
      if (this.velY < -11) this.shake(0.12);
    }
    this.velY = 0;
    this.grounded = true;
    if ((this.safeT = (this.safeT || 0) + 1) % 12 === 0 && this.position.distanceToSquared(this.lastSafe) > 0.25 && this.firm()) this.lastSafe.copy(this.position);
  }

  // The infected are bodies, not pictures of bodies: you shoulder past them, they give
  // way a little, and a crowd slows you down.
  pushThrough(enemies, dt) {
    const P = this.world.physics;
    for (const e of enemies) {
      if (!e.active || e.dead) continue;
      const q = e.group.position;
      if (Math.abs(q.y - this.feet) > 1.4) continue;
      const dx = this.position.x - q.x, dz = this.position.z - q.z;
      const d = Math.hypot(dx, dz), need = RADIUS + 0.32;
      if (d >= need || d < 1e-4) continue;
      const push = Math.min(need - d, dt * 5), nx = dx / d, nz = dz / d;
      this.slide(nx * push * 0.55, nz * push * 0.55);
      const b = e.body;
      if (b) {
        b.x = q.x; b.y = q.y; b.z = q.z;
        P.move(b, -nx * push * 0.45, -nz * push * 0.45);
        q.x = b.x; q.z = b.z;
      }
    }
  }

  teleport(x, y, z, yaw = null) {
    this.crouchToggle = false;      // never respawn crouched
    this.position.set(x, y + EYE_HEIGHT, z);
    this.velY = 0;
    this.vel.x = this.vel.z = 0;
    this.vault = null;
    this.stepOff = this.landDip = 0;
    if (yaw !== null) this.yaw = yaw;
    if (this.view) this.view.fresh = true;
    if (this.show) { this.show.fresh = true; this.show.face = this.yaw + Math.PI; }
    this.lastSafe.copy(this.position);
  }

  // put the middle of the picture on a point
  aimAt(x, y, z) { this.view.face(this, x, y, z); }

  forward() {
    return new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }
}
