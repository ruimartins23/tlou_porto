// CINZA engine — leaves let go by the trees near you. A gust shakes them loose, carries them
// down the street tumbling, and they skid a little along the ground before they lie still.
import * as THREE from 'three';
import { attribute, vec3, positionWorld } from 'three/tsl';
import { LAYER } from './shadows.js';
import { skySeen } from './materials.js';
import { wind, gustAt, FROM_SEA } from './wind.js';

const MANY = 280, NEAR = 34, CELL = 32;
const TONES = [[0.30, 0.30, 0.09], [0.44, 0.33, 0.10], [0.46, 0.22, 0.07], [0.30, 0.14, 0.07], [0.22, 0.26, 0.09]];

// a plane leaf, five points, folded a little along the middle
function shape() {
  const R = [[0, 1], [0.24, 0.52], [0.72, 0.62], [0.52, 0.18], [0.78, -0.18], [0.26, -0.28], [0.05, -0.62]], P = [], I = [], half = (s) => { const o = P.length / 3; P.push(0, 0, 0); for (const [x, y] of R) P.push(x * s, Math.abs(x) * 0.28, y); for (let k = 1; k < R.length; k++) s > 0 ? I.push(o, o + k, o + k + 1) : I.push(o, o + k + 1, o + k); };
  half(1); half(-1); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}

export class Strays {
  constructor(scene, land, physics) {
    this.land = land; this.physics = physics; this.seed = 7; this.due = 0; this.next = 0; this.cells = new Map(); this.near = []; this.age = 9;
    const { trees, wild } = land.map, put = (x, z, k) => { const c = `${Math.floor(x / CELL)}|${Math.floor(z / CELL)}`; (this.cells.get(c) || this.cells.set(c, []).get(c)).push([x, z, k]); };
    for (let i = 0; i < trees.length; i += 2) put(trees[i] / 20, trees[i + 1] / 20, 1);
    if (wild) for (let i = 0; i < wild.trees.length; i += 3) put(wild.trees[i], wild.trees[i + 1], wild.trees[i + 2]);
    const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.85 }); m.name = 'stray leaves'; m.colorNode = attribute('tone', 'vec3'); m.aoNode = skySeen(positionWorld, vec3(0, 1, 0)); m.userData.painted = true;
    const g = shape(), tone = new Float32Array(MANY * 3); for (let i = 0; i < MANY; i++) { const t = TONES[Math.floor(this.rnd() * TONES.length)], k = 0.7 + this.rnd() * 0.6; tone.set(t.map((v) => v * k), i * 3); }
    g.setAttribute('tone', new THREE.InstancedBufferAttribute(tone, 3));
    const o = this.mesh = new THREE.InstancedMesh(g, m, MANY); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.frustumCulled = false; o.userData.dynamic = true; o.receiveShadow = true; o.layers.enable(LAYER.MOVING); o.name = 'stray leaves'; scene.add(o);
    this.list = Array.from({ length: MANY }, () => ({ on: 0, p: new THREE.Vector3(), e: new THREE.Euler(), s: 0, spin: 0, ph: 0, down: 0 })); this.hide();
  }

  rnd() { this.seed = (this.seed * 48271) % 2147483647; return this.seed / 2147483647; }      // its own dice

  hide() { _m.makeScale(0, 0, 0); for (let i = 0; i < MANY; i++) { this.list[i].on = 0; this.mesh.setMatrixAt(i, _m); } this.mesh.instanceMatrix.needsUpdate = true; }

  around(eye) {
    const out = this.near; out.length = 0; const a = Math.floor(eye.x / CELL), b = Math.floor(eye.z / CELL);
    for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) for (const t of this.cells.get(`${i}|${j}`) || []) if (Math.hypot(t[0] - eye.x, t[1] - eye.z) < NEAR) out.push(t);
  }

  update(dt, eye) {
    if (!(dt > 0)) return; if ((this.age += dt) > 0.7) { this.age = 0; this.around(eye); }
    const F = wind.force, L = this.land;
    if (this.near.length) for (this.due += dt * Math.min(16, 2.2 * this.near.length) * (0.12 + F); this.due >= 1; this.due--) {
      const t = this.near[Math.floor(this.rnd() * this.near.length)]; if (this.rnd() > 0.2 + gustAt(t[0], t[1])) continue;      // they go when the gust is in the tree
      const l = this.list[this.next = (this.next + 1) % MANY], a = this.rnd() * 6.283, d = Math.sqrt(this.rnd()) * 2.6 * t[2]; l.p.set(t[0] + Math.cos(a) * d, L.at(t[0], t[1]) + (3 + this.rnd() * 3.4) * t[2], t[1] + Math.sin(a) * d);
      l.e.set(this.rnd() * 6.283, a, 0); if (this.physics.inside(l.p.x, l.p.y, l.p.z)) continue; l.on = 1; l.s = 0.05 + this.rnd() * 0.04; l.spin = 2 + this.rnd() * 4; l.ph = this.rnd() * 6.283; l.down = 0; l.age = 0;
    }
    for (let i = 0; i < MANY; i++) {
      const l = this.list[i]; if (!l.on) continue; const g = gustAt(l.p.x, l.p.z), floor = L.at(l.p.x, l.p.z) + 0.025; l.age += dt; let pace, dx = 0, dz = 0;
      if (l.p.y > floor + 0.01 && !l.down) {
        pace = F * (0.7 + 3.4 * g); const w = Math.sin(l.age * 2.6 + l.ph); l.p.y = Math.max(floor, l.p.y - dt * (0.85 + 0.35 * w - 0.5 * g * F)); l.e.x += dt * l.spin * (0.5 + g); l.e.z = w * 0.9; l.e.y += dt * (0.8 + g * 2); dx = Math.cos(l.ph + l.age * 1.7) * 0.35 * dt; dz = Math.sin(l.ph + l.age * 1.7) * 0.35 * dt;
      } else { l.down += dt; const push = Math.max(0, F * g - 0.42); pace = push * 3.2; l.e.x += (Math.round(l.e.x / Math.PI) * Math.PI - l.e.x) * Math.min(1, dt * 7); l.e.z *= 1 - Math.min(1, dt * 7); l.e.y += push * dt * 5; l.p.y = floor; if (push) l.p.y += Math.abs(Math.sin(l.age * 9 + l.ph)) * 0.05 * Math.min(1, push * 2); }
      const x = l.p.x + FROM_SEA.x * pace * dt + dx, z = l.p.z + FROM_SEA.y * pace * dt + dz, m = l.s; if ((pace || dx) && !this.physics.inside(x + FROM_SEA.x * m, l.p.y + 0.15, z + FROM_SEA.y * m)) { l.p.x = x; l.p.z = z; }      // a wall stops it, and it slides down
      const gone = l.down > 26 || l.age > 60, k = l.s * Math.min(1, l.age * 4) * (l.down > 25 ? Math.max(0, 26 - l.down) : 1); if (gone) l.on = 0;
      _q.setFromEuler(l.e); _m.compose(l.p, _q, _s.setScalar(gone ? 0 : k)); this.mesh.setMatrixAt(i, _m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
