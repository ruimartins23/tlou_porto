// CINZA engine — what is left lying in the street: cans, bottles, now and then a football. A foot
// sends them off, they bounce, ring, turn across the way they roll and go down the hill until
// something stops them. It is heard: by whoever is listening for you, and by you, when it was not
// your foot. Somebody creeping only nudges them.
import * as THREE from 'three';
import { attribute, float, mix, mx_noise_float, positionGeometry, positionWorld, normalize, normalWorldGeometry, smoothstep, abs, step } from 'three/tsl';
import { LAYER } from './shadows.js';
import { SHOT } from './physics.js';
import { skySeen } from './materials.js';

// r radius, l length, n how many can be out at once, share of the places, e how much of a fall it gives back, drag on its roll
const KIND = {
  can:    { r: 0.033, l: 0.118, n: 28, share: 0.15, e: 0.36, drag: 0.55, go: 0.60, metal: 0.75, rough: 0.42 },
  bottle: { r: 0.037, l: 0.265, n: 22, share: 0.13, e: 0.22, drag: 0.75, go: 0.42, metal: 0.0, rough: 0.16 },
  ball:   { r: 0.110, l: 0.0,   n: 4,  share: 0.012, e: 0.58, drag: 0.42, go: 1.05, metal: 0.0, rough: 0.8 },
};
const DYE = { can: [[0.24, 0.022, 0.022], [0.04, 0.09, 0.21], [0.34, 0.34, 0.33], [0.06, 0.20, 0.09], [0.45, 0.33, 0.06]], bottle: [[0.018, 0.06, 0.022], [0.075, 0.035, 0.012], [0.16, 0.20, 0.19]], ball: [[0.42, 0.40, 0.35]] };
const CELL = 7, REACH = 34, G = 9.8;

function shape(kind) {
  const k = KIND[kind]; if (kind === 'ball') return new THREE.IcosahedronGeometry(k.r, 3);
  const h = k.l / 2, r = k.r, P = kind === 'can' ? [[0, -h + 0.006], [r * 0.74, -h + 0.005], [r * 0.8, -h], [r, -h + 0.011], [r, h - 0.014], [r * 0.82, h], [r * 0.76, h - 0.004], [0, h - 0.005]] : [[0, -h + 0.012], [r * 0.8, -h], [r, -h + 0.008], [r, h * 0.28], [r * 0.86, h * 0.44], [r * 0.42, h * 0.62], [r * 0.38, h * 0.92], [r * 0.48, h * 0.93], [r * 0.46, h], [r * 0.3, h], [0, h * 0.7]];
  const g = new THREE.LatheGeometry(P.map(([x, y]) => new THREE.Vector2(Math.max(x, 1e-4), y)), kind === 'can' ? 14 : 12); g.rotateZ(Math.PI / 2);
  if (kind === 'can') { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const d = Math.exp(-(((p.getX(i) - 0.012) / 0.022) ** 2)) * Math.max(0, p.getY(i) / r) * 0.011; p.setY(i, p.getY(i) - d); } }       // trodden on once
  g.computeVertexNormals(); return g;
}
function skin(kind) {
  const k = KIND[kind], m = new THREE.MeshStandardNodeMaterial(), P = positionGeometry, dye = attribute('dye', 'vec4'), dirt = smoothstep(-0.15, 0.45, mx_noise_float(P.mul(kind === 'ball' ? 14 : 34).add(dye.w.mul(40)))); m.name = `litter ${kind}`; let c = dye.xyz;
  if (kind === 'can') c = mix(attribute('dye', 'vec4').xyz.mul(0).add(0.33), c, step(abs(P.x), k.l / 2 - 0.013)).mul(mix(float(1), float(1.5), step(abs(P.x.add(0.012)), 0.009)));
  if (kind === 'ball') { const seam = abs(mx_noise_float(P.mul(17))); c = c.mul(mix(float(0.3), float(1), smoothstep(0.02, 0.09, seam))); }
  m.colorNode = mix(c, c.mul(0).add(0.055), dirt.mul(0.62)); m.roughnessNode = mix(float(k.rough), float(0.92), dirt.mul(0.8)); m.metalnessNode = float(k.metal).mul(float(1).sub(dirt.mul(0.8)));
  m.aoNode = skySeen(positionWorld, normalize(normalWorldGeometry)); m.userData.painted = true; return m;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YZX'), _p = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1), turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const NOWHERE = new THREE.Matrix4().makeScale(0, 0, 0);
const chance = (x, z, n) => { const v = Math.sin(x * 127.1 + z * 311.7 + n * 74.7) * 43758.5453; return v - Math.floor(v); };

export class Litter {
  constructor(scene, land, physics) {
    this.land = land; this.physics = physics; this.items = new Map(); this.sets = {}; this.dry = -1e9; this.cx = this.cz = NaN; this.onTap = null; this.onKick = null; this.last = new WeakMap(); this.still = false;
    for (const kind of Object.keys(KIND)) {
      const k = KIND[kind], g = shape(kind), dye = new THREE.InstancedBufferAttribute(new Float32Array(k.n * 4), 4); g.setAttribute('dye', dye);
      const o = new THREE.InstancedMesh(g, skin(kind), k.n); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let j = 0; j < k.n; j++) o.setMatrixAt(j, NOWHERE); o.frustumCulled = false; o.castShadow = true; o.receiveShadow = true; o.userData.dynamic = true; o.layers.enable(LAYER.MOVING); o.name = `litter ${kind}`; scene.add(o); this.sets[kind] = { k, o, dye, own: new Array(k.n).fill(null), keep: new Array(k.n).fill(false) };
    }
  }
  hide(on = true) { this.still = on; for (const { o } of Object.values(this.sets)) o.visible = !on; }
  floor(x, z, y) { return this.physics.floorAt(x, z, y); }

  // What lies in a square of the city is always the same, until somebody moves it.
  lay(i, j) {
    const roll = chance(i, j, 1); let kind = null, sum = 0; for (const n of Object.keys(KIND)) if (!kind && roll < (sum += KIND[n].share)) kind = n; if (!kind) return null;
    const k = KIND[kind], x = (i + 0.1 + chance(i, j, 2) * 0.8) * CELL, z = (j + 0.1 + chance(i, j, 3) * 0.8) * CELL, y = this.floor(x, z, this.land.at(x, z) + 0.6); if (y === null || y < this.dry) return null;
    for (const [a, b] of [[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]]) { const h = this.floor(x + a, z + b, y + 0.4); if (h === null || Math.abs(h - y) > 0.028) return null; }       // on a slope it would have gone long ago
    if (this.physics.blocked(x, z, y, 0.16, 0.6, 0.06)) return null;
    const D = DYE[kind]; return { kind, k, x, y: y + k.r, z, vx: 0, vy: 0, vz: 0, yaw: chance(i, j, 4) * 6.283, roll: chance(i, j, 5) * 6.283, tilt: 0, spin: 0, dye: [...D[Math.floor(chance(i, j, 6) * D.length)], chance(i, j, 7)], on: false, t: 0, rest: 0, moved: false, slot: -1 };
  }
  around(x, z) {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL); if (cx === this.cx && cz === this.cz) return; this.cx = cx; this.cz = cz; const R = Math.ceil(REACH / CELL);
    for (const [key, it] of this.items) if (!it || !it.moved) { const [i, j] = key.split(',').map(Number); if (Math.abs(i - cx) > R + 1 || Math.abs(j - cz) > R + 1) this.items.delete(key); }
    for (let i = cx - R; i <= cx + R; i++) for (let j = cz - R; j <= cz + R; j++) { const key = `${i},${j}`; if (!this.items.has(key)) this.items.set(key, this.lay(i, j)); }
    this.dirty = true;
  }

  // A foot has met it. v: how fast; low: somebody creeping
  kick(it, dx, dz, v, low, who) {
    const k = it.k, s = low ? Math.min(v, 1.4) * 0.3 : Math.min(v, 7) * k.go * (0.85 + Math.random() * 0.3), side = (Math.random() - 0.5) * (low ? 0.2 : 0.8), l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    it.vx = (dx - dz * side) * s; it.vz = (dz + dx * side) * s; it.vy = low ? 0 : 0.35 + s * (it.kind === 'ball' ? 0.34 : 0.24) * (0.5 + Math.random()); it.spin = low ? 0 : (Math.random() - 0.5) * 26; it.on = it.moved = true; it.t = 0; it.rest = low ? 0.15 : 0.4;
    this.onKick?.(_p.set(it.x, it.y, it.z), it.kind, low ? 0 : s, who);
  }

  // who: [group, creeping, name]
  update(dt, eye, who) {
    if (!(dt > 0) || this.still) return; this.around(eye.x, eye.z); let any = this.dirty; this.dirty = false;
    const W = this.walkers ||= []; W.length = 0; for (const [g, low, name] of who) { const p = g.position, l = this.last.get(g); if (l) { const vx = (p.x - l.x) / dt, vz = (p.z - l.z) / dt, v = Math.hypot(vx, vz); if (v > 0.35 && v < 12) W.push([p.x, p.y, p.z, vx / v, vz / v, v, low, name]); l.copy(p); } else this.last.set(g, p.clone()); }
    for (const it of this.items.values()) {
      if (!it) continue; it.rest = Math.max(0, it.rest - dt);
      if (!it.rest) for (const [x, y, z, ux, uz, v, low, name] of W) { const dx = it.x - x, dz = it.z - z, d = dx * dx + dz * dz, near = 0.2 + it.k.r + it.k.l * 0.3; if (d > near * near || Math.abs(it.y - y) > 0.45 || dx * ux + dz * uz < -0.05) continue; this.kick(it, ux * 0.8 + dx, uz * 0.8 + dz, v, low, name); break; }
      if (it.on) { any = true; for (let n = Math.min(5, Math.ceil(dt / 0.011)), i = 0; i < n && it.on; i++) this.move(it, Math.min(dt, 0.06) / n); }
    }
    if (any) this.write(eye);
  }

  move(it, h) {
    const k = it.k, X = this.physics; it.t += h; it.vy -= G * h; let v = Math.hypot(it.vx, it.vz); const under = this.floor(it.x, it.z, it.y + 0.12);
    if (v > 0.05) {
      const px = it.x, pz = it.z, ux = it.vx / v, uz = it.vz / v, far = v * h, hit = X.raycast(it.x, it.y, it.z, ux, 0, uz, far + k.r, SHOT); let nx = 0, nz = 0;
      if (hit) { nx = hit.nx; nz = hit.nz; } else { const up = this.floor(it.x + ux * (far + k.r), it.z + uz * (far + k.r), it.y + 0.35); if (up !== null && under !== null && up > it.y - k.r * 0.2 && up - under > 0.045) { nx = -ux; nz = -uz; } }      // a wall, or the edge of a step
      if (nx || nz) { const into = it.vx * nx + it.vz * nz; if (into < 0) { if (into < -0.5) this.onTap?.(_p.set(it.x, it.y, it.z), it.kind, Math.min(1, -into / 4)); it.vx -= (1 + k.e) * into * nx; it.vz -= (1 + k.e) * into * nz; it.vx *= 0.8; it.vz *= 0.8; } }
      else { it.x += it.vx * h; it.z += it.vz * h; }
      for (const s of [-1, 1]) { const w = X.raycast(it.x, it.y, it.z, -uz * s, 0, ux * s, k.r * 1.6, SHOT); if (!w) continue; const off = Math.abs(-uz * s * w.nx + ux * s * w.nz) * w.t, in_ = k.r - off; if (in_ > 0) { it.x += w.nx * in_; it.z += w.nz * in_; const into = it.vx * w.nx + it.vz * w.nz; if (into < 0) { it.vx -= into * w.nx; it.vz -= into * w.nz; } } }      // and along the foot of one
      if (X.blocked(it.x, it.z, it.y - k.r, 0.012, 0.12, 0.05)) { it.x = px; it.z = pz; it.vx *= -0.3; it.vz *= -0.3; }
    }
    it.y += it.vy * h; const g = this.floor(it.x, it.z, it.y + 0.2), lift = Math.abs(Math.sin(it.tilt)) * k.l * 0.5 + Math.abs(Math.cos(it.tilt)) * k.r; if (g === null || it.y < this.dry - 2) { if (it.y < this.dry - 2 || it.t > 6) { it.on = false; it.y = -1e4; } return; }
    if (it.y > g + lift + 0.004) { it.tilt += it.spin * h; it.roll += it.spin * 0.7 * h; return; }
    it.y = g + lift;
    if (it.vy < -0.75) { this.onTap?.(_p.set(it.x, it.y, it.z), it.kind, Math.min(1, -it.vy / 4.5)); it.vy *= -k.e; it.vx *= 0.82; it.vz *= 0.82; it.spin *= -0.45; return; }
    it.vy = 0; it.spin = 0; const flat = Math.round(it.tilt / Math.PI) * Math.PI; it.tilt += (flat - it.tilt) * Math.min(1, h * 15);
    // down the hill, and across its own length: that is the way it rolls
    const at = (x, z) => this.floor(x, z, it.y + 0.15) ?? g, sx = (at(it.x + 0.12, it.z) - at(it.x - 0.12, it.z)) / 0.24, sz = (at(it.x, it.z + 0.12) - at(it.x, it.z - 0.12)) / 0.24, steep = Math.hypot(sx, sz), pull = steep > 0.5 ? 0 : 0.62 * G; it.vx -= sx * pull * h; it.vz -= sz * pull * h; v = Math.hypot(it.vx, it.vz);
    if (v > 1e-4) {
      const heading = Math.atan2(it.vx, it.vz), off = turn(heading - it.yaw), way = Math.abs(off) > Math.PI / 2 ? turn(off + Math.PI) : off; it.yaw += way * Math.min(1, h * (k.l ? 5 : 30) * Math.min(1, v));
      const px = Math.sin(it.yaw), pz = Math.cos(it.yaw); let vr = it.vx * px + it.vz * pz, va = it.vx * pz - it.vz * px; const less = (a, by) => Math.sign(a) * Math.max(0, Math.abs(a) - by * h);
      vr = less(vr, k.drag + 0.22 * Math.abs(vr)); va = less(va, k.l ? 4.5 : k.drag); it.vx = px * vr + pz * va; it.vz = pz * vr - px * va; it.roll += (vr / k.r) * h; const most = 5.5 / Math.max(5.5, Math.hypot(it.vx, it.vz)); it.vx *= most; it.vz *= most;
    }
    if (Math.hypot(it.vx, it.vz) < 0.05 && steep * pull < k.drag * 1.15 && Math.abs(it.tilt - flat) < 0.02 || it.t > 22) { it.on = false; it.vx = it.vz = 0; it.tilt = flat; }
  }

  // Each has a place of its own in its set for as long as it is about, or it would smear when another left.
  write(eye) {
    for (const s of Object.values(this.sets)) s.keep.fill(false);
    for (const it of this.items.values()) {
      if (!it) continue; const s = this.sets[it.kind]; if (Math.hypot(it.x - eye.x, it.z - eye.z) > REACH + 12) { it.slot = -1; continue; }
      if (it.slot >= 0 && s.own[it.slot] === it) s.keep[it.slot] = true; else it.slot = -1;
    }
    for (const it of this.items.values()) {
      if (!it) continue; const s = this.sets[it.kind]; if (it.slot < 0 && Math.hypot(it.x - eye.x, it.z - eye.z) <= REACH + 12) { it.slot = s.keep.indexOf(false); if (it.slot < 0) continue; s.keep[it.slot] = true; s.own[it.slot] = it; s.dye.setXYZW(it.slot, ...it.dye); s.dye.needsUpdate = true; }
      if (it.slot >= 0) s.o.setMatrixAt(it.slot, _m.compose(_p.set(it.x, it.y, it.z), _q.setFromEuler(_e.set(it.roll, it.yaw, it.tilt)), _one));
    }
    for (const s of Object.values(this.sets)) { for (let i = 0; i < s.k.n; i++) if (!s.keep[i]) { s.own[i] = null; s.o.setMatrixAt(i, NOWHERE); } s.o.instanceMatrix.needsUpdate = true; }
  }
}
