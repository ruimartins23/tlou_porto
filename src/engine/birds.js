// CINZA engine — birds. Gulls that go round over the river and the roofs, and flocks that come down
// on open ground to pick it over: pigeons in the squares, gulls on the quays, crows up by the Sé.
// They go up all together when somebody comes too close, and it need not be you: birds going up at
// the end of a street mean that something is walking there.
import * as THREE from 'three';
import { attribute, vec3, float, mix, sin, cos, sign, max, normalize, positionGeometry, positionLocal, normalLocal, positionWorld } from 'three/tsl';
import { LAYER } from './shadows.js';
import { skySeen } from './materials.js';
import { wind, FROM_SEA } from './wind.js';

const KIND = {
  pigeon: { long: 0.33, n: 12, beat: 7.5, body: [0.17, 0.18, 0.21], neck: [0.055, 0.10, 0.095], wing: [0.24, 0.25, 0.29], tip: [0.06, 0.06, 0.075], leg: [0.33, 0.12, 0.09], beak: [0.10, 0.10, 0.10], span: 1.0 },
  gull: { long: 0.56, n: 22, beat: 3.1, body: [0.62, 0.62, 0.60], neck: [0.64, 0.64, 0.62], wing: [0.30, 0.32, 0.35], tip: [0.025, 0.025, 0.03], leg: [0.50, 0.30, 0.16], beak: [0.62, 0.42, 0.05], span: 1.28 },
  crow: { long: 0.47, n: 10, beat: 4.0, body: [0.007, 0.007, 0.009], neck: [0.006, 0.006, 0.009], wing: [0.008, 0.008, 0.012], tip: [0.005, 0.005, 0.007], leg: [0.02, 0.02, 0.02], beak: [0.022, 0.022, 0.022], span: 1.05 },
};

// One bird, a metre long, looking along +z with its wings out. part: x how far out along the wing,
// y how much of neck and head, z 1 for the legs and -1 for the wings.
function shape(k) {
  const P = [], N = [], C = [], B = [], I = [], add = (p, n, c, b) => { P.push(...p); N.push(...n); C.push(...c); B.push(...b); return P.length / 3 - 1; };
  const rings = [[-0.46, 0.035, 0.02, 0.05], [-0.28, 0.095, 0.075, 0.02], [-0.05, 0.145, 0.135, -0.01], [0.16, 0.13, 0.13, 0], [0.29, 0.08, 0.085, 0.03], [0.37, 0.074, 0.078, 0.05], [0.44, 0.058, 0.06, 0.05], [0.475, 0.026, 0.026, 0.042], [0.56, 0.004, 0.006, 0.03]], M = 8;
  rings.forEach(([z, w, h, y], i) => { const head = Math.max(0, Math.min(1, (z - 0.16) / 0.17)), c = i >= 7 ? k.beak : z > 0.2 ? k.neck : k.body; for (let j = 0; j < M; j++) { const a = (j / M) * 6.2832, belly = Math.sin(a) < -0.3 ? 1.15 : 1; add([Math.cos(a) * w, y + Math.sin(a) * h, z], [Math.cos(a), Math.sin(a), i < 2 ? -0.3 : i > 5 ? 0.4 : 0], c.map((v) => v * belly), [0, head, 0]); } });
  for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < M; j++) { const a = i * M + j, b = i * M + (j + 1) % M; I.push(a, a + M, b, b, a + M, b + M); }
  const fan = [[-0.05, -0.4], [0.05, -0.4], [0.13, -0.8], [0.045, -0.85], [-0.045, -0.85], [-0.13, -0.8]].map(([x, z]) => add([x, 0.045, z], [0, 1, 0], z < -0.7 ? k.tip : k.wing, [0, 0, 0])); I.push(fan[0], fan[1], fan[2], fan[0], fan[2], fan[3], fan[0], fan[3], fan[4], fan[0], fan[4], fan[5]);
  // wing: leading and trailing edge at so many places out from the shoulder
  for (const s of [-1, 1]) { const E = [[0, 0.19, -0.2], [0.22, 0.23, -0.2], [0.46, 0.25, -0.17], [0.72, 0.15, -0.17], [0.95, 0.0, -0.17], [1.1, -0.16, -0.2]].map(([d, f, r]) => [d * k.span, f, r]).map(([d, f, r], i) => [f, (f + r) / 2, r].map((z, j) => add([s * (0.09 + d), 0.06 + (j === 1 ? 0.018 : 0), z], [0, 1, 0], i > 3 ? k.tip : j === 2 && i > 0 ? k.wing.map((v) => v * 0.62) : k.wing, [d, 0, -1])));
    for (let i = 0; i + 1 < E.length; i++) for (let j = 0; j < 2; j++) { const [a, b, c, d] = [E[i][j], E[i + 1][j], E[i][j + 1], E[i + 1][j + 1]]; I.push(a, b, c, c, b, d); } }
  for (const s of [-1, 1]) { const x = s * 0.05, q = [[x - 0.012, -0.1, 0], [x + 0.012, -0.1, 0], [x + 0.012, -0.31, 0.01], [x - 0.012, -0.31, 0.01], [x - 0.035, -0.31, 0.09], [x + 0.035, -0.31, 0.09]].map((p) => add(p, [0, 0, 1], k.leg, [0, 0, 1])); I.push(q[0], q[1], q[2], q[0], q[2], q[3], q[3], q[2], q[5], q[3], q[5], q[4]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(B, 3)); g.setIndex(I); return g;
}

// pose: x inner half of the wing up, y outer half, z folded, w head down to the ground
function feathers(name) {
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.72 }), place = m.setupPosition; m.name = `birds ${name}`; m.colorNode = attribute('color', 'vec3'); m.aoNode = skySeen(positionWorld, vec3(0, 1, 0)); m.userData.painted = true; m.customProgramCacheKey = () => 'birds';
  m.setupPosition = function (builder) {
    const part = attribute('part', 'vec3'), pose = attribute('pose', 'vec4'), P = positionGeometry, d = part.x.toVar(), s = sign(P.x), half = 0.46, a = max(d.sub(half), 0).toVar(), b = d.sub(a).toVar();
    const out = vec3(s.mul(cos(pose.x).mul(b).add(cos(pose.y).mul(a)).add(0.09)), P.y.add(sin(pose.x).mul(b)).add(sin(pose.y).mul(a)), P.z.sub(a.mul(0.12))).toVar();
    // folded, a wing lies back along the side
    const shut = vec3(s.mul(float(0.135).sub(d.mul(0.075))), float(0.085).sub(P.z.mul(-0.12)).sub(d.mul(0.03)), P.z.mul(0.42).add(0.1).sub(d.mul(0.62))), wing = mix(out, shut, pose.z).toVar();
    const up = pose.z.mul(part.y).toVar(), down = pose.w.mul(part.y).toVar(), body = vec3(P.x, P.y.add(up.mul(0.15)).sub(down.mul(0.42)).sub(part.z.mul(pose.z.sub(1)).mul(0.17)), P.z.sub(up.mul(0.10)).add(down.mul(0.10)).sub(part.z.mul(float(1).sub(pose.z)).mul(0.26)));
    const w = part.z.lessThan(-0.5).select(1, 0).toVar();
    positionLocal.assign(mix(body, wing, w)); const lean = mix(pose.x, pose.y, a.greaterThan(0).select(1, 0)); normalLocal.assign(normalize(mix(normalLocal.toVar(), vec3(s.mul(sin(lean)).negate(), cos(lean), 0), w)));
    return place.call(this, builder);
  };
  return m;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _s = new THREE.Vector3(), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const HIGH = 9;      // so many gulls in the air at any time

export class Birds {
  constructor(scene, land, physics, ground) {
    this.ground = ground; this.land = land; this.physics = physics; this.seed = 11; this.sets = {}; this.flock = null; this.wait = 14; this.onRise = null; this.loud = 0;
    for (const [name, k] of Object.entries(KIND)) {
      const g = shape(k), pose = new THREE.InstancedBufferAttribute(new Float32Array(k.n * 4), 4); pose.setUsage(THREE.DynamicDrawUsage); g.setAttribute('pose', pose);
      const o = new THREE.InstancedMesh(g, feathers(name), k.n); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.frustumCulled = false; o.userData.dynamic = true; o.receiveShadow = true; o.layers.enable(LAYER.MOVING); o.name = `birds ${name}`; scene.add(o); this.sets[name] = { k, o, pose };
    }
    this.gulls = Array.from({ length: HIGH }, (_, i) => ({ a: this.rnd() * 6.283, r: 16 + this.rnd() * 30, h: 10 + this.rnd() * 20, v: 6.5 + this.rnd() * 3, w: this.rnd() < 0.5 ? 1 : -1, cx: (this.rnd() - 0.5) * 60, cz: (this.rnd() - 0.5) * 60, ph: this.rnd() * 6.283, on: i }));
    this.at = new THREE.Vector3(); this.hide();
  }

  rnd() { this.seed = (this.seed * 48271) % 2147483647; return this.seed / 2147483647; }
  hide() { _m.makeScale(0, 0, 0); for (const { o, k } of Object.values(this.sets)) { for (let i = 0; i < k.n; i++) o.setMatrixAt(i, _m); o.instanceMatrix.needsUpdate = true; o.visible = false; } this.flock = null; this.wait = 14; this.settled = false; }

  put(set, i, x, y, z, yaw, pitch, roll, size, a, b, fold, peck) { _m.compose(_s.set(x, y, z), _q.setFromEuler(_e.set(pitch, yaw, roll)), _v.setScalar(size)); set.o.setMatrixAt(i, _m); set.pose.setXYZW(i, a, b, fold, peck); }

  // Somewhere open, level and dry, with a way out over the roofs.
  spot(eye, ahead) {
    const L = this.land, X = this.physics; for (let k = 0; k < 5; k++) {
      const a = ahead + (this.rnd() - 0.5) * 3.2, d = 17 + this.rnd() * 26, x = eye.x + Math.sin(a) * d, z = eye.z + Math.cos(a) * d, y = this.ground(x, z, L.at(x, z) + 0.6); if (!(y > this.dry) || Math.abs(y - eye.y + 1.7) > 7) continue;
      if ([[2.4, 0], [-2.4, 0], [0, 2.4], [0, -2.4]].some(([i, j]) => Math.abs(L.at(x + i, z + j) - y) > 0.42) || X.blocked(x, z, y, 2.7, 2, 0.5) || !X.clear(x, y + 1.2, z, x, y + 26, z)) continue;
      const from = this.rnd() * 6.283; for (let j = 0; j < 8; j++) { const w = from + j * 0.785; if (X.clear(x, y + 1, z, x + Math.sin(w) * 26, y + 17, z + Math.cos(w) * 26)) return { x, y, z, way: w }; }
    }
    return null;
  }

  gather(eye, ahead, name) {
    const s = this.spot(eye, ahead); if (!s) { this.wait = 1.5; return; }
    const set = this.sets[name], n = Math.min(set.k.n - (name === 'gull' ? HIGH : 0), 5 + Math.floor(this.rnd() * 7)), list = []; for (let i = 0; i < n; i++) {
      let x = s.x, z = s.z, ok = false; for (let t = 0; t < 8 && !ok; t++) { const a = this.rnd() * 6.283, r = 0.5 + Math.sqrt(this.rnd()) * 2.9; x = s.x + Math.sin(a) * r; z = s.z + Math.cos(a) * r; const y = this.ground(x, z, s.y + 0.6); ok = Math.abs(y - s.y) < 0.35 && Math.abs(this.ground(x + 0.25, z, y + 0.4) - y) < 0.2 && Math.abs(this.ground(x, z + 0.25, y + 0.4) - y) < 0.2 && !list.some((o) => Math.hypot(o.tx - x, o.tz - z) < 0.5) && !this.physics.blocked(x, z, y, 0.2, 1, 0.3); } if (!ok) continue;
      const back = 24 + i * 1.5 + this.rnd() * 5; list.push({ tx: x, tz: z, gy: this.ground(x, z, s.y + 0.6), x: s.x + Math.sin(s.way) * back + (this.rnd() - 0.5) * 6, y: s.y + 0.64 * back + (this.rnd() - 0.5) * 3, z: s.z + Math.cos(s.way) * back + (this.rnd() - 0.5) * 6, vx: -Math.sin(s.way) * 7, vy: -3, vz: -Math.cos(s.way) * 7, yaw: s.way + Math.PI, roll: 0, ph: this.rnd() * 6.283, fold: 0, peck: 0, t: this.rnd() * 2, how: 'in', size: set.k.long * (0.92 + this.rnd() * 0.16), beat: set.k.beat * (0.9 + this.rnd() * 0.2) }); }
    if (list.length < 3) { this.wait = 1.5; return; }
    this.flock = { ...s, name, list, up: false, age: 0 };
  }

  // Everybody up, the nearest first.
  scare(x, z) { const f = this.flock; if (!f || f.up) return; f.up = true; f.age = 0; let w = f.way, best = -2; for (let j = 0; j < 8; j++) { const a = f.way + j * 0.785, away = Math.sin(a) * (f.x - x) + Math.cos(a) * (f.z - z); if (away / (Math.hypot(f.x - x, f.z - z) || 1) > best && this.physics.clear(f.x, f.y + 1, f.z, f.x + Math.sin(a) * 26, f.y + 17, f.z + Math.cos(a) * 26)) { best = away / (Math.hypot(f.x - x, f.z - z) || 1); w = a; } }
    f.way = w; for (const b of f.list) { b.wait = Math.max(0, Math.hypot(b.x - x, b.z - z) - 3) * 0.045 + this.rnd() * 0.16; } this.onRise?.(this.at.set(f.x, f.y + 0.6, f.z), f.name); }

  // eye: the lens; ahead: the way it looks, as an angle from +z; who: [x, z, how near is too near]; name: what lives here, or null under a roof
  update(dt, eye, ahead, who, name, fall = 0) {
    if (!(dt > 0)) return; const T = wind.at; for (const s of Object.values(this.sets)) s.o.visible = !!name;
    if (!name) { this.flock = null; this.wait = Math.max(this.wait, 4); return; }
    this.air(dt, eye, fall); const f = this.flock;
    if (!f) { if ((this.wait -= dt) < 0) this.gather(eye, ahead, name); this.flush(); return; }
    f.age += dt; const set = this.sets[f.name], base = f.name === 'gull' ? HIGH : 0, far = Math.hypot(f.x - eye.x, f.z - eye.z);
    if (!f.up) for (const [x, z, r] of who) if (Math.hypot(x - f.x, z - f.z) < r + 1.6) { this.scare(x, z); break; }
    let left = 0; for (let i = 0; i < f.list.length; i++) {
      const b = f.list[i]; let pitch = 0, a1 = 0, a2 = 0; b.ph += dt;
      if (b.how === 'down') {
        if (f.up && (b.wait -= dt) < 0) { b.how = 'out'; b.vy = 2.6 + this.rnd(); b.vx = Math.sin(f.way) * 1.5; b.vz = Math.cos(f.way) * 1.5; b.out = f.way + (this.rnd() - 0.5) * 0.7; b.t = 0; b.climb = 0.8 + this.rnd() * 0.35; }
        else {      // pecks, walks a few steps, looks about
          b.t -= dt; if (b.t < 0) { const q = this.rnd(); b.act = q < 0.55 ? 'peck' : q < 0.85 ? 'walk' : 'look'; b.t = b.act === 'peck' ? 0.5 + this.rnd() * 1.6 : b.act === 'walk' ? 0.4 + this.rnd() * 1.1 : 0.4 + this.rnd() * 1.6; if (b.act !== 'peck') b.head = b.yaw + (this.rnd() - 0.5) * (Math.hypot(b.x - f.x, b.z - f.z) > 3.4 ? 0 : 2.6); if (Math.hypot(b.x - f.x, b.z - f.z) > 3.4) b.head = Math.atan2(f.x - b.x, f.z - b.z); }
          const want = b.act === 'peck' ? Math.max(0, Math.sin(b.ph * 9)) ** 0.6 : 0; b.peck += (want - b.peck) * Math.min(1, dt * 16); if (b.head !== undefined) b.yaw += clamp(turn(b.head - b.yaw), -1, 1) * Math.min(1, dt * 7);
          if (b.act === 'walk') { const v = 0.34 * dt, x = b.x + Math.sin(b.yaw) * v, z = b.z + Math.cos(b.yaw) * v; if (Math.abs(this.ground(x + Math.sin(b.yaw) * 0.2, z + Math.cos(b.yaw) * 0.2, b.y + 0.3) - b.y + 0.3 * b.size) > 0.16) { b.head = b.yaw + 2.4; b.act = 'look'; } else if (!f.list.some((o) => o !== b && Math.hypot(o.x - x, o.z - z) < 0.26)) { b.x = x; b.z = z; } b.peck = Math.max(b.peck, 0.12 * (0.5 + 0.5 * Math.sin(b.ph * 15))); }
          b.y += (this.ground(b.x, b.z, b.y) + 0.3 * b.size - b.y) * Math.min(1, dt * 14); b.fold = Math.min(1, b.fold + dt * 5); b.roll = 0; }
      }
      if (b.how !== 'down') {
        let wx, wy, wz, k; if (b.how === 'in') {
          const gy = b.gy + 0.3 * b.size, dx = b.tx - b.x, dy = gy - b.y, dz = b.tz - b.z, D = Math.hypot(dx, dy, dz), v = clamp(D * 1.35, 0.9, 9); wx = dx / D * v; wy = dy / D * v; wz = dz / D * v; k = 2.4 + 6 * (1 - Math.min(1, D / 6)); if (f.up) { b.how = 'out'; b.out = f.way + (this.rnd() - 0.5) * 0.7; b.climb = 0.9; b.t = 0; }
          if (D < 0.16) { b.how = 'down'; b.t = 0.3 + this.rnd(); b.act = 'look'; b.wait = b.wait ?? 0; } b.near = 1 - Math.min(1, D / 5);
        } else { b.t += dt; const v = Math.min(10.5, 3 + b.t * 5.5); wx = Math.sin(b.out) * v + FROM_SEA.x * wind.force; wz = Math.cos(b.out) * v + FROM_SEA.y * wind.force; wy = b.climb * Math.min(6.4, 3 + b.t * 3) * (b.t > 5 ? 0.35 : 1); k = 3.2; b.near = Math.max(0, 1 - b.t * 1.5); b.peck = 0; }
        const g = Math.min(1, dt * k); b.vx += (wx - b.vx) * g; b.vy += (wy - b.vy) * g; b.vz += (wz - b.vz) * g; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.y = Math.max(b.y, (b.how === 'in' ? b.gy : this.land.at(b.x, b.z)) + 0.29 * b.size);
        const flat = Math.hypot(b.vx, b.vz), to = flat > 0.4 ? Math.atan2(b.vx, b.vz) : b.yaw, d = turn(to - b.yaw); b.yaw += d * Math.min(1, dt * 7); b.roll += (clamp(-d * 1.6, -0.8, 0.8) - b.roll) * Math.min(1, dt * 6); pitch = -Math.atan2(b.vy, flat + 1.2) * 0.7 - b.near * 0.55; b.fold = b.how === 'down' ? b.fold : Math.max(0, b.fold - dt * 9);
        // hard beats going up or coming down, and a glide now and then between
        const effort = clamp(0.45 + b.vy * 0.14 + b.near * 0.7, 0.22, 1), rest = effort < 0.55 && Math.sin(b.ph * 1.9 + i) > 0.35 ? 0.12 : 1; b.w = (b.w ?? b.ph) + dt * b.beat * 6.283 * (0.7 + effort * 0.45); a1 = Math.sin(b.w) * 0.95 * effort * rest + 0.16; a2 = Math.sin(b.w - 0.85) * 1.15 * effort * rest + 0.05;
      }
      const seen = b.how !== 'out' || (b.t < 14 && Math.hypot(b.x - eye.x, b.z - eye.z) < 150); if (seen) left++; this.put(set, base + i, b.x, b.y, b.z, b.yaw, pitch, b.roll, seen ? b.size : 0, a1, a2, b.fold, b.peck);
    }
    if (!left || (!f.up && far > 75) || (f.up && f.age > 16)) { _m.makeScale(0, 0, 0); for (let i = 0; i < f.list.length; i++) set.o.setMatrixAt(base + i, _m); this.flock = null; this.wait = 9 + this.rnd() * 22; }
    this.flush();
  }

  // the ones that stay up, going round on the wind that comes up the valley
  air(dt, eye, fall) {
    const set = this.sets.gull; if (!this.settled) { this.settled = true; this.home = { x: eye.x, z: eye.z }; } const H = this.home, k = 1 - Math.exp(-dt * 0.12); if (Math.hypot(eye.x - H.x, eye.z - H.z) > 220) { H.x = eye.x; H.z = eye.z; } H.x += (eye.x - H.x) * k; H.z += (eye.z - H.z) * k;
    for (let i = 0; i < HIGH; i++) {
      const g = this.gulls[i], T = wind.at, r = g.r * (1 + 0.25 * Math.sin(T * 0.07 + g.ph)); g.a += (g.v / r) * g.w * dt; g.ph += dt; const x = H.x + g.cx + Math.sin(g.a) * r + 12 * Math.sin(T * 0.03 + i), z = H.z + g.cz + Math.cos(g.a) * r + 12 * Math.cos(T * 0.025 + i * 2), y = Math.max(this.land.at(x, z), eye.y - 12) + g.h + 3 * Math.sin(g.ph * 0.31), yaw = g.a + (g.w * Math.PI) / 2;
      const work = Math.max(0, Math.sin(g.ph * 0.43 + i * 1.7) - 0.45) * 1.6, w = g.ph * 3.0 * 6.283, a = 0.13 + Math.sin(w) * 0.55 * work, b = -0.06 + Math.sin(w - 0.9) * 0.75 * work;
      this.put(set, i, x, y, z, yaw, -0.03, -g.w * clamp(g.v * g.v / (r * 9.8), 0.1, 0.6), fall > 0.5 ? 0 : set.k.long * 1.25, a, b, 0, 0);
    }
  }
  flush() { for (const { o, pose } of Object.values(this.sets)) { o.instanceMatrix.needsUpdate = true; pose.needsUpdate = true; } }
}
const _v = new THREE.Vector3();
