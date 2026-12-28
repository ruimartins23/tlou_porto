// CINZA — the granite Porto stands on, where it comes out of its hillsides. Six pieces of rock,
// scanned (tools/crags.mjs), set into the banks wherever they are too steep for soil to lie, and
// what has broken off them lying below. A scan is only the face of a rock and its rim is ragged:
// each is turned to look the way its slope does and let in until the whole rim is underground.
//
// How they are drawn: herd.js.
import * as THREE from 'three';
import { track, BASE } from '../engine/assets.js';
import { granite } from '../engine/materials.js';
import { LAYER } from '../engine/shadows.js';
import { Herd } from './herd.js';
import { nearRoute } from './dress.js';
import { Relief } from './relief.js';
import { cover } from './creep.js';

const ROCK = {};
export async function loadCrags() {
  const list = await track(fetch(`${BASE}crags/crags.json`).then((r) => r.json()));
  await Promise.all(Object.entries(list).map(async ([id, m]) => {
    const b = await track(fetch(`${BASE}crags/${id}.bin`).then((r) => r.arrayBuffer()));
    const lods = m.lods.map((l) => ({ pos: new Float32Array(b, l.from, l.verts * 3), nor: new Float32Array(b, l.from + l.verts * 12, l.verts * 3), uv: new Float32Array(b, l.from + l.verts * 24, l.verts * 2), ind: new Uint32Array(b, l.from + l.verts * 32, l.indices), rim: l.rim || [], face: l.face }));
    ROCK[id] = { ...m, lods };
  }));
}

const SKIRT = { crag: 1.6, scarp: 2.2, heap: 0.5 };
// Up to how many metres each level is drawn, for a rock as it was scanned: half the size, half as far.
const REACH = { crag: [20, 52, 420], scarp: [34, 90, 900], heap: [9, 26, 150], block: [9, 26, 70, 230], boulder: [9, 26, 70, 230], slab: [7, 20, 50, 160] };
const rng = (s) => { s = (Math.abs(Math.floor(s)) % 2147483646) + 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
const UP = new THREE.Vector3(0, 1, 0), _v = new THREE.Vector3(), _a = new THREE.Vector3(), _q = new THREE.Quaternion(), _r = new THREE.Quaternion();

// the outline of a handful of points, x and z, inside on the left
function outline(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (l) => { const o = []; for (const q of l) { while (o.length > 1 && (o.at(-1)[0] - o.at(-2)[0]) * (q[1] - o.at(-2)[1]) - (o.at(-1)[1] - o.at(-2)[1]) * (q[0] - o.at(-2)[0]) <= 0) o.pop(); o.push(q); } o.pop(); return o; };
  return p.length < 3 ? [] : [...half(p), ...half(p.reverse())];
}

export class Crags {
  constructor(world, land) {
    this.world = world; this.land = land; this.rocks = []; this.hash = new Map(); this.herd = null;
    // a handful of corners stands for the whole of a rock while a place is being looked for
    this.probe = {}; for (const [id, R] of Object.entries(ROCK)) { const L = R.lods.at(-1), n = L.face, step = Math.max(1, Math.floor(n / 70)), pick = (l, k) => { const o = new Float32Array(l.length * 3); l.forEach((i, j) => { for (let c = 0; c < 3; c++) o[j * 3 + c] = L.pos[i * 3 + c]; }); return o; }, mid = new THREE.Vector3(); for (let i = 0; i < n; i++) mid.add(_v.fromArray(L.pos, i * 3)); mid.divideScalar(n); let far = 0; for (let i = 0; i < n; i++) far = Math.max(far, _v.fromArray(L.pos, i * 3).distanceTo(mid)); this.probe[id] = { rim: pick(L.rim), some: pick(Array.from({ length: Math.ceil(n / step) }, (_, i) => i * step)), all: L.pos.subarray(0, n * 3), mid, far, face: new THREE.Vector3(...R.face) }; }
  }

  soft(x, z) { const k = this.land.kindAt(x, z); return k === 3 || k === 4; }
  // nothing laid or built within reach
  open(x, z, r) { if (!this.soft(x, z)) return false; for (let k = 0; k < 8; k++) if (!this.soft(x + Math.cos(k * 0.785) * r, z + Math.sin(k * 0.785) * r)) return false; return true; }
  slope(x, z, d) { const L = this.land; return [(L.at(x + d, z) - L.at(x - d, z)) / (2 * d), (L.at(x, z + d) - L.at(x, z - d)) / (2 * d)]; }
  crowded(x, z, r, k) { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of this.hash.get(`${Math.floor(x / 16) + i}|${Math.floor(z / 16) + j}`) || []) if (Math.hypot(o.p.x - x, o.p.z - z) < (o.r + r) * (r < 2 && o.r > 3 ? 0.72 : k)) return true; return false; }

  // Set one down at x, z. Nothing if it does not fit there.
  put(id, x, z, s, { roll = 0, yaw = 0, sunk = 0.4, room = 1 } = {}) {
    const L = this.land, B = this.probe[id], shell = B.rim.length > 0 && id !== 'heap', r = B.far * s; if (this.crowded(x, z, r, room) || !this.open(x, z, Math.max(0.95, r * 0.34)) || this.world.physics.inside(x, L.at(x, z) + 0.5, z)) return null;
    const [gx, gz] = this.slope(x, z, Math.max(1, r * 0.45)), g = Math.hypot(gx, gz), dx = g > 1e-3 ? -gx / g : Math.sin(yaw), dz = g > 1e-3 ? -gz / g : Math.cos(yaw), lean = Math.atan(g), n = _a.set(dx * Math.sin(lean), Math.cos(lean), dz * Math.sin(lean)).clone(), q = new THREE.Quaternion();
    if (shell) {
      const f = B.face; q.setFromAxisAngle(UP, Math.atan2(dx, dz) - Math.atan2(f.x, f.z));
      const up = Math.asin(f.y), want = Math.PI / 2 - lean, tip = Math.max(-0.42, Math.min(0.42, want - up)); q.premultiply(_q.setFromAxisAngle(_v.set(-dz, 0, dx), tip)); q.premultiply(_r.setFromAxisAngle(n, roll));
    } else { q.setFromAxisAngle(UP, yaw); q.premultiply(_q.setFromUnitVectors(UP, _v.set(dx * Math.sin(lean * 0.75), Math.cos(lean * 0.75), dz * Math.sin(lean * 0.75)))); }
    const p = new THREE.Vector3(x, L.skin(x, z), z).sub(_v.copy(B.mid).multiplyScalar(s).applyQuaternion(q)), turned = (a) => { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i += 3) _v.fromArray(a, i).multiplyScalar(s).applyQuaternion(q).toArray(o, i); return o; }, over = (o, i) => o[i + 1] + p.y - L.skin(o[i] + p.x, o[i + 2] + p.z);
    const rim = turned(B.rim), some = turned(B.some);
    if (rim.length) {
      // most of the rim has to be under ground, and no part of it higher than its skirt is long
      const hs = new Float32Array(rim.length / 3), read = () => { for (let i = 0; i < hs.length; i++) hs[i] = over(rim, i * 3); return hs.sort(); };
      for (let k = 0; k < 3; k++) { const h = read()[Math.floor(hs.length * 0.76)]; if (Math.abs(h + 0.06) < 0.04) break; p.addScaledVector(n, -(h + 0.06) * Math.cos(lean)); }
      if (read()[hs.length - 1] > SKIRT[id] * s * 0.55) return null;
    } else { const h = []; for (let i = 0; i < some.length; i += 3) h.push(over(some, i)); h.sort((a, b) => a - b); p.y -= h[Math.floor(h.length * sunk)]; }
    // is enough of it out, and is all that is out where it may be?
    let out = 0, high = 0; for (let i = 0; i < some.length; i += 3) { const h = over(some, i); if (h < 0.06) continue; out++; high = Math.max(high, h); }
    if (out < some.length / 3 * (rim.length ? 0.26 : 0.35) || high > 3.4 * Math.max(0.6, s)) return null;
    const P = this.world.physics; for (let i = 0; i < some.length; i += 3) { const h = over(some, i); if (h < 0.02) continue; const X = some[i] + p.x, Z = some[i + 2] + p.z; if (!L.within(X, Z) || L.shore(X, Z) < 0.8 || !this.open(X, Z, 0.95) || L.flight(X, Z, 1e4) !== null || P.inside(X, some[i + 1] + p.y - 0.05, Z) || P.inside(X, L.at(X, Z) + 0.5, Z)) return null; }
    const o = { id, p, q, s, r, x, z, mid: new THREE.Vector3(x, p.y + _v.copy(B.mid).multiplyScalar(s).applyQuaternion(q).y, z), high }; this.rocks.push(o); const k = `${Math.floor(p.x / 16)}|${Math.floor(p.z / 16)}`; o.p = p; (this.hash.get(k) || this.hash.set(k, []).get(k)).push({ p: { x, z }, r }); return o;
  }

  // Everywhere it is steep, the great faces first and what fits between them after.
  settle() {
    const L = this.land, { x1, x2, z1, z2 } = L.box, r = rng(1147), steep = (x, z, d) => { const g = this.slope(x, z, d); return Math.hypot(g[0], g[1]); }, count = {};
    const over = (step, fn) => { for (let z = z1 + 4; z < z2 - 4; z += step) for (let x = x1 + 4; x < x2 - 4; x += step) { const X = x + r() * step, Z = z + r() * step; if (this.soft(X, Z)) fn(X, Z); } }, tally = (o) => { if (o) count[o.id] = (count[o.id] || 0) + 1; return o; };
    over(8, (x, z) => { const g = steep(x, z, 4); if (g < 0.82 || r() > 0.8) return; const half = r() < 0.5 ? Math.PI : 0; for (const s of [1.05, 0.8, 0.6, 0.45]) if (tally(this.put('scarp', x, z, s * (0.92 + r() * 0.16), { roll: half + (r() - 0.5) * 0.3, room: 0.62 }))) break; });
    over(4, (x, z) => { const g = steep(x, z, 2.2); if (g < 0.72 || r() > 0.75) return; const half = r() < 0.5 ? Math.PI : 0; for (const s of [1.05, 0.75, 0.52, 0.36]) if (tally(this.put('crag', x, z, s * (0.9 + r() * 0.2), { roll: half + (r() - 0.5) * 0.5, room: 0.66 }))) break; });
    // what has come down lies at the foot of the bank, and here and there on it
    over(2.4, (x, z) => {
      const [gx, gz] = this.slope(x, z, 1.2), g = Math.hypot(gx, gz), u = g > 0.02 ? [gx / g, gz / g] : [0, 0], above = g > 0.02 ? steep(x + u[0] * 3, z + u[1] * 3, 1.5) : 0, foot = g < 0.7 && above > 0.8, odd = r(); if (!(foot ? odd < 0.42 : g > 0.45 ? odd < 0.16 : odd < 0.004)) return;
      if (nearRoute(x, z) < 2.4) return; const k = r(), id = k < 0.3 ? 'block' : k < 0.56 ? 'boulder' : k < 0.8 ? 'slab' : 'heap', s = (id === 'heap' ? 0.7 + r() * 0.5 : id === 'slab' ? 0.7 + r() * 1.1 : 0.2 + r() * r() * 0.62); tally(this.put(id, x, z, s, { yaw: r() * 6.28, sunk: 0.3 + r() * 0.25, room: 0.85 }));
    });
    return this.count = count;
  }

  // What climbs over them: where each mat of leaves lies, and which way the stone faces there.
  grown() {
    const out = [], n = new THREE.Vector3(), L = this.land; this.rocks.forEach((o, k) => {
      if (o.r < 0.7) return; const all = this.probe[o.id].all, nor = ROCK[o.id].lods.at(-1).nor, r = rng(k * 31 + 5), many = Math.round(o.r * o.r * 2.6);
      for (let t = 0; t < many; t++) { const i = Math.floor(r() * (all.length / 3)) * 3; _v.fromArray(all, i).multiplyScalar(o.s).applyQuaternion(o.q).add(o.p); if (_v.y < L.skin(_v.x, _v.z) - 0.02) continue; const [c] = cover(_v.x, _v.y, _v.z); if (r() > c * 1.05 - 0.05) continue; n.fromArray(nor, i).normalize().applyQuaternion(o.q); if (n.y < -0.25) continue; out.push([_v.x, _v.y, _v.z, n.x, n.y, n.z, Math.min(0.85, 0.3 + o.r * 0.16) * (0.75 + r() * 0.5), k * 97 + t]); }
    });
    return out;
  }

  // What stands out of the ground stops people, bullets and the camera: upright slices of its outline.
  solids(physics) {
    const L = this.land; let n = 0;
    for (const o of this.rocks) {
      const a = this.probe[o.id].all, ax = _v.set(1, 0, 0).applyQuaternion(o.q), l = Math.hypot(ax.x, ax.z) || 1, ux = ax.x / l, uz = ax.z / l, pts = []; let lo = 1e9, hi = -1e9; const w = o.r > 2 ? 1.5 : 99;
      for (let i = 0; i < a.length; i += 3) { _v.fromArray(a, i).multiplyScalar(o.s).applyQuaternion(o.q).add(o.p); const g = L.at(_v.x, _v.z), h = _v.y - g; if (h < 0.22) continue; const t = _v.x * ux + _v.z * uz; lo = Math.min(lo, t); hi = Math.max(hi, t); pts.push([_v.x, _v.z, _v.y, g, t]); }
      if (pts.length < 3) continue; const k = Math.max(1, Math.round((hi - lo) / w)), step = (hi - lo) / k;
      for (let i = 0; i < k; i++) { const S = pts.filter((p) => p[4] >= lo + step * i - 0.25 && p[4] <= lo + step * (i + 1) + 0.25), ring = outline(S); if (ring.length < 3) continue; physics.made('stone', () => physics.addPrism(ring.flatMap((p) => [p[0], p[1]]), Math.min(...S.map((p) => p[3])) - 1, Math.max(...S.map((p) => p[2])))).crag = true; n++; }
    }
    return n;
  }

  build(scene, batched, stack) {
    this.mats = {}; this.herd = new Herd(); const by = {}; for (const o of this.rocks) (by[o.id] ||= []).push(o);
    for (const [id, list] of Object.entries(by)) {
      const { lods } = ROCK[id], m = this.herd.mesh(lods, { position: ['pos', 3], normal: ['nor', 3], uv: ['uv', 2] }, list, {}, REACH[id], this.mats[id] = granite(id, stack), batched, Math.min(lods.length - 1, 2));
      m.name = 'crag'; m.userData.own = m.userData.city = m.userData.baked = true; m.castShadow = m.receiveShadow = true; m.layers.enable(LAYER.CITY); m.renderOrder = 3; scene.add(m);
    }
  }

  sort(p) { this.herd?.sort(p); }
}

export function crags(world, land) { const t = performance.now(); land.relief = Relief.over(land, world.physics); const C = new Crags(world, land); C.settle(); C.solids(world.physics); C.ms = Math.round(performance.now() - t); return world.crags = C; }
