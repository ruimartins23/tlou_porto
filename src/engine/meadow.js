// CINZA engine — grass. Eight winters of Atlantic rain and nobody to mow: it stands on every lawn and bank, comes up
// between the setts and along the kerbs, leans in the wind and lies down where somebody walks.
//
// The ground round the camera is laid out in squares of four metres. Each holds up to five hundred tufts, dealt out so
// that any first part of the list is already spread evenly: further off, fewer of each are drawn, and wider. One list a
// frame says which handfuls are in view, and the card draws them all in one go.
import * as THREE from 'three';
import { Fn, vec2, vec3, vec4, float, attribute, instanceIndex, storage, uniformArray, varying, mix, smoothstep, clamp, sin, cos, fract, max, min, dot, pow, normalize, length, sqrt, positionWorld, positionPrevious, cameraPosition, cameraViewMatrix } from 'three/tsl';
import { LAYER } from './shadows.js';
import { skySeen, sunAt, overcast, rain, dull } from './materials.js';
import { bent, now, was } from './wind.js';

const CH = 4, MANY = 512, LOT = 32, LOTS = MANY / LOT, BLADES = 6, FEET = 6;
const dot2 = (i, j) => { let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const noise = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (dot2(i, j) * (1 - a) + dot2(i + 1, j) * a) * (1 - b) + (dot2(i, j + 1) * (1 - a) + dot2(i + 1, j + 1) * a) * b; };
const ease = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// what grows at a point: [how tall in metres, how dry 0..1], or nothing
export function sward(land, x, z, luck) {
  const k = land.kindAt(x, z); if (k > 4 || !land.within(x, z)) return null;
  const wide = noise(x / 19 + 40, z / 19), mid = noise(x / 5.3, z / 5.3 + 17), fine = noise(x / 1.35 + 9, z / 1.35);
  if (k < 3) {      // between the stones: here and there, more of it at the foot of a wall or a kerb
    const crack = wide * 0.45 + mid * 0.35 + fine * 0.2, edge = Math.abs((land.sideAt?.(x, z) ?? 9)) < 0.35 ? 0.16 : 0; if (luck > ease(0.60, 0.86, crack + edge) * (k === 2 ? 0.05 : 0.12)) return null;
    return [0.035 + fine * 0.075, 0.25 + mid * 0.4];
  }
  const lush = k === 4 ? 1 : ease(0.30, 0.62, wide * 0.42 + mid * 0.34 + fine * 0.24) * 0.85; if (luck > lush * (0.55 + ease(0.16, 0.42, fine) * 0.45)) return null;
  const tall = ease(0.52, 0.78, wide * 0.5 + mid * 0.5), dry = Math.min(1, Math.max(0, (k === 3 ? 0.42 : 0.16) + (mid - 0.5) * 0.7 + (wide - 0.5) * 0.4));
  return [(k === 4 ? 0.07 : 0.055) + fine * 0.06 + tall * 0.17 * (0.6 + fine * 0.6), dry];
}

export class Meadow {
  constructor(scene, land, { reach = 44 } = {}) {
    this.land = land; this.reach = reach; this.slots = Math.ceil((Math.PI * (reach + CH * 1.6) ** 2) / (CH * CH)) + 16;
    this.data = new Float32Array(this.slots * MANY * 8); this.lots = new Uint32Array(this.slots * LOTS); this.first = new Float32Array(this.slots * LOTS); this.many = new Uint16Array(this.slots); this.low = new Float32Array(this.slots); this.high = new Float32Array(this.slots);
    this.at = new Map(); this.free = Array.from({ length: this.slots }, (_, i) => this.slots - 1 - i); this.feet = Array.from({ length: FEET }, () => new THREE.Vector4(0, -1e4, 0, 0.55)); this.near = { x: 1e9, z: 1e9 }; this.shown = 0;
    this.ring = []; const n = Math.ceil(reach / CH) + 1; for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const d = Math.hypot(i, j) * CH; if (d < reach + CH) this.ring.push([i, j, d]); } this.ring.sort((a, b) => a[2] - b[2]);
    this.dataAt = new THREE.StorageBufferAttribute(this.data, 4); this.lotsAt = new THREE.StorageBufferAttribute(this.lots, 1);
    // a blade is five points: two at the foot, two half way, one at the tip
    const p = [], ix = []; for (let b = 0; b < BLADES; b++) { const o = p.length / 3; p.push(-1, 0, b, 1, 0, b, -0.78, 0.52, b, 0.78, 0.52, b, 0, 1, b); ix.push(o, o + 1, o + 2, o + 2, o + 1, o + 3, o + 2, o + 3, o + 4); }
    const g = this.geometry = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    const mesh = this.mesh = new THREE.Mesh(g, this._material()); mesh.name = 'grass'; mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = false; mesh.layers.enable(LAYER.FLAT); mesh.matrixAutoUpdate = false; mesh.userData.dynamic = mesh.userData.baked = true; mesh.visible = false; scene.add(mesh);
    this.frustum = new THREE.Frustum(); this.view = new THREE.Matrix4(); this.ball = new THREE.Sphere();
  }

  _material() {
    const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide }), data = storage(this.dataAt, 'vec4', this.slots * MANY * 2).toReadOnly(), lots = storage(this.lotsAt, 'uint', this.slots * LOTS).toReadOnly(), feet = this.feetAt = uniformArray(this.feet, 'vec4'), R = this.reach; m.name = 'sward';
    const p = attribute('position', 'vec3'), t = p.y, tone = varying(vec4(0), 'vSward'), face = varying(vec3(0, 1, 0), 'vBlade'), up = varying(float(0), 'vUp');
    m.positionNode = Fn((builder) => {
      const id = lots.element(instanceIndex.div(LOT)).mul(LOT).add(instanceIndex.mod(LOT)).mul(2).toVar(), A = data.element(id).toVar(), B = data.element(id.add(1)).toVar();
      const G = vec3(B.x, sqrt(max(float(1).sub(B.x.mul(B.x)).sub(B.y.mul(B.y)), 0.05)), B.y).toVar(), far = length(A.xyz.sub(cameraPosition)).toVar(), rank = fract(B.w).toVar(), look = B.w.floor().div(255).toVar();
      // as many as can be told apart at this distance, each as wide as what is left out
      const share = clamp(pow(float(11).div(max(far, 0.1)), 1.35), 0.085, 1).toVar(), stay = smoothstep(share.add(0.01), share.mul(0.86), rank).mul(smoothstep(R, R * 0.82, far)).toVar();
      const h1 = (n) => fract(sin(A.w.mul(91.7).add(p.z.mul(12.99)).add(n)).mul(43758.5453)), a = h1(1.7).mul(6.283).toVar(), spread = h1(5.1).toVar(), turn = p.z.mul(1.047).add(A.w.mul(6.283)).toVar(), h = B.z.mul(h1(8.3).mul(0.75).add(0.5)).mul(stay).toVar();
      const off = vec2(cos(turn), sin(turn)).mul(spread.mul(0.10).add(0.015)).toVar(), S = vec2(cos(a), sin(a)).toVar(), L = vec2(S.y.negate(), S.x), lean = h1(3.3).mul(0.85).add(0.12).toVar();
      const wide = far.mul(0.00042).add(0.0024).add(h.mul(0.007)).div(sqrt(share)).mul(smoothstep(0, 0.02, h)).mul(float(1).sub(t.mul(t).mul(0.25)));
      const P = vec3(A.x.add(off.x), A.y.sub(G.x.mul(off.x).add(G.z.mul(off.y)).div(G.y)).sub(0.012), A.z.add(off.y)).toVar();
      P.x.addAssign(S.x.mul(p.x).mul(wide).add(L.x.mul(lean).mul(h).mul(t).mul(t))); P.z.addAssign(S.y.mul(p.x).mul(wide).add(L.y.mul(lean).mul(h).mul(t).mul(t)));
      // under a foot it lies down, and leans away from the leg
      const flat = float(0).toVar(), push = vec2(0).toVar(); for (let k = 0; k < FEET; k++) { const f = feet.element(k), d = A.xz.sub(f.xz), l = length(d), near = smoothstep(f.w, f.w.mul(0.3), l).mul(smoothstep(0.7, 0.2, A.y.sub(f.y).abs())); flat.assign(max(flat, near)); push.addAssign(d.div(max(l, 0.05)).mul(near)); }
      P.y.addAssign(h.mul(t).mul(float(1).sub(lean.mul(t).mul(0.35))).mul(float(1).sub(flat.mul(0.72)))); P.x.addAssign(push.x.mul(h).mul(t).mul(0.8)); P.z.addAssign(push.y.mul(h).mul(t).mul(0.8));
      tone.assign(vec4(look, h1(2.9), h1(6.1), far)); up.assign(t); face.assign(normalize(G.add(vec3(L.x, 0, L.y).mul(t.mul(0.45).sub(0.1))).add(vec3(S.x, 0, S.y).mul(p.x.mul(0.35)))));
      const give = h.mul(t).mul(t).mul(0.95).mul(float(1).sub(flat)), shake = h.mul(t).mul(0.045), drop = h.mul(t).mul(0.22); if (builder.needsPreviousData()) positionPrevious.assign(bent(P, was, give, shake, drop));
      return bent(P, now, give, shake, drop);
    })();
    // green in the wet months, straw where it stood too long; pale and thin at the tip, dark where it goes into the ground
    const dry = smoothstep(0.42, 0.86, tone.x.add(tone.y.sub(0.5).mul(0.55))), green = mix(vec3(0.060, 0.094, 0.022), vec3(0.112, 0.146, 0.040), tone.z), straw = mix(vec3(0.255, 0.200, 0.098), vec3(0.160, 0.116, 0.058), tone.z), deep = mix(up, float(0.62), smoothstep(14, 36, tone.w));
    const c = mix(green, straw, dry).mul(mix(vec3(0.40, 0.40, 0.36), vec3(1.24, 1.20, 1.02), smoothstep(0, 0.9, deep))).toVar();
    m.colorNode = c.mul(mix(float(1), float(0.72), rain)); m.roughnessNode = mix(mix(float(0.62), float(0.84), dry), float(0.42), rain.mul(0.8)); m.metalnessNode = float(0);
    const N = normalize(face); m.normalNode = normalize(cameraViewMatrix.mul(vec4(N, 0)).xyz); m.aoNode = skySeen(positionWorld, vec3(0, 1, 0)).mul(mix(float(0.42), float(1), smoothstep(0, 0.75, deep)));
    // the sun comes through a blade held up against it
    const L = normalize(vec3(-160, 76, 95)), V = normalize(positionWorld.sub(cameraPosition));
    m.emissiveNode = c.mul(vec3(1.25, 1.3, 0.55)).mul(pow(max(dot(V, L), 0), 4).mul(1.15).add(0.05)).mul(smoothstep(0.1, 0.9, up)).mul(sunAt(positionWorld, vec3(0, 1, 0))).mul(float(1).sub(overcast));
    return dull(m, mix(float(0.22), float(0.7), rain));
  }

  _grow(i, j, slot) {
    const { land, data } = this, x0 = i * CH, z0 = j * CH, o = slot * MANY * 8, ox = dot2(i, j), oz = dot2(j + 71, i - 13); let n = 0, lo = 1e9, hi = -1e9;
    for (let k = 0; k < MANY; k++) {
      const x = x0 + ((ox + k * 0.7548776662466927) % 1) * CH, z = z0 + ((oz + k * 0.5698402909980532) % 1) * CH, luck = dot2(i * 31 + k, j * 17 - k * 3), s = sward(land, x, z, luck); if (!s) continue;
      const y = land.at(x, z), gx = (land.at(x + 0.4, z) - land.at(x - 0.4, z)) / 0.8, gz = (land.at(x, z + 0.4) - land.at(x, z - 0.4)) / 0.8, g = Math.hypot(gx, gz); if (g > 1.15 || (g > 0.8 && (land.relief?.weight(x, z) ?? 0) > 0.3)) continue;
      if (land.tallAt(x, z) - y > 2.4 || land.flight(x, z, 1e4) !== null || land.shore(x, z) < 0.6) continue;
      if (n % LOT === 0) this.first[slot * LOTS + n / LOT] = k / MANY; const l = 1 / Math.hypot(1, gx, gz), q = o + n * 8; data[q] = x; data[q + 1] = y; data[q + 2] = z; data[q + 3] = dot2(k * 7 + i, j * 5 + 3); data[q + 4] = -gx * l; data[q + 5] = -gz * l; data[q + 6] = s[0]; data[q + 7] = Math.floor(s[1] * 254) + Math.min(0.998, k / MANY); lo = Math.min(lo, y); hi = Math.max(hi, y); n++;
    }
    for (let k = n; k % LOT; k++) data.fill(0, o + k * 8, o + k * 8 + 8); this.many[slot] = Math.ceil(n / LOT); this.low[slot] = lo; this.high[slot] = hi;
    if (n) { this.dataAt.addUpdateRange(o, Math.ceil(n / LOT) * LOT * 8); this.dataAt.needsUpdate = true; }
  }

  // Which squares there should be; the nearest first, a few at a time unless there is nothing yet.
  _keep(x, z, all) {
    const ci = Math.floor(x / CH), cj = Math.floor(z / CH); if (Math.abs(x - this.near.x) > 1 || Math.abs(z - this.near.z) > 1) { this.near = { x, z }; const far = (this.reach + CH * 1.5) ** 2; for (const [key, e] of this.at) if ((e.x - x) ** 2 + (e.z - z) ** 2 > far) { this.at.delete(key); this.free.push(e.slot); } this.want = true; }
    if (!this.want && !all) return; let left = all ? 1e9 : 3, seen = 0; for (const [i, j] of this.ring) { const I = ci + i, J = cj + j, key = I * 65536 + J; if (this.at.has(key)) continue; seen++; const slot = this.free.pop(); if (slot === undefined) break; this._grow(I, J, slot); this.at.set(key, { slot, x: (I + 0.5) * CH, z: (J + 0.5) * CH }); if (--left <= 0) return; }
    this.want = false;
  }

  // bodies: [{ x, y, z }], the feet of whoever is about
  update(camera, bodies = []) {
    const c = camera.position, first = this.at.size < 40; this.dataAt.clearUpdateRanges?.(); this._keep(c.x, c.z, first || Math.hypot(c.x - (this.last?.x ?? 1e9), c.z - (this.last?.z ?? 1e9)) > 12); this.last = { x: c.x, z: c.z };
    for (let k = 0; k < FEET; k++) { const b = bodies[k]; if (b) this.feet[k].set(b.x, b.y, b.z, b.r ?? 0.55); else this.feet[k].set(0, -1e4, 0, 0.5); }
    this.frustum.setFromProjectionMatrix(this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth); let n = 0;
    for (const e of this.at.values()) {
      const m = this.many[e.slot]; if (!m) continue; const lo = this.low[e.slot], hi = this.high[e.slot], dx = Math.max(0, Math.abs(e.x - c.x) - CH / 2), dz = Math.max(0, Math.abs(e.z - c.z) - CH / 2), dy = Math.max(0, c.y - hi, lo - c.y), d = Math.hypot(dx, dy, dz); if (d > this.reach) continue;
      this.ball.center.set(e.x, (lo + hi) / 2, e.z); this.ball.radius = 3.3 + (hi - lo) / 2; if (!this.frustum.intersectsSphere(this.ball)) continue;
      const share = Math.max(0.085, Math.min(1, (11 / Math.max(0.1, d)) ** 1.35)) + 0.012; for (let b = 0; b < m && this.first[e.slot * LOTS + b] <= share; b++) this.lots[n++] = e.slot * LOTS + b;
    }
    this.shown = n; this.geometry.instanceCount = n * LOT; this.mesh.visible = n > 0; if (n) { this.lotsAt.clearUpdateRanges(); this.lotsAt.addUpdateRange(0, n); this.lotsAt.needsUpdate = true; }
  }
}
