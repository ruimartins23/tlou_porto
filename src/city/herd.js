// CINZA — many of a few things. Each stands where it stands and is drawn as fine as it has to be from here: for every kind
// of thing one buffer holds it at each level of detail, and each one of them is a stretch of that buffer on one list.
// Before every pass whatever that camera cannot see is left off.
import * as THREE from 'three';
import { IndirectStorageBufferAttribute } from 'three/webgpu';
import { shell, wire } from './batch.js';

const _v = new THREE.Vector3(), SQUARE = 48;
export class Herd {
  constructor() { this.sets = []; this.at = new THREE.Vector3(1e9, 0, 0); }

  // lods: the thing itself, finest first. shape: { attribute: [its name there, how many numbers] }. list: [{ p, q, s, r, mid }],
  // where each stands, how it is turned, how big, how far it reaches and round what point. own: what else each has of its own.
  // reach: up to how many metres each level is drawn. Without lists of draws all of them are drawn at once, at level `plain`.
  mesh(lods, shape, list, own, reach, material, batched, plain = lods.length - 1) {
    const N = lods.length, at = new Float32Array(list.length * 4), turn = new Float32Array(list.length * 4), each = {}; list.forEach((o, i) => { at.set([o.p.x, o.p.y, o.p.z, o.s], i * 4); turn.set([o.q.x, o.q.y, o.q.z, o.q.w], i * 4); });
    for (const [k, a, n] of [['at', at, 4], ['turn', turn, 4], ...Object.entries(own).map(([k, [a, n]]) => [k, a, n])]) each[k] = new THREE.InstancedBufferAttribute(a, n);
    if (!batched) { const l = lods[plain], g = new THREE.BufferGeometry(); for (const [k, [from, n]] of Object.entries(shape)) g.setAttribute(k, new THREE.BufferAttribute(l[from], n)); for (const [k, a] of Object.entries(each)) g.setAttribute(k, a); g.setIndex(new THREE.BufferAttribute(l.ind, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); const m = new THREE.Mesh(g, material); m.count = list.length; m.frustumCulled = false; m.matrixAutoUpdate = false; m.raycast = () => {}; return m; }
    const join = (k, C) => { const o = new C(lods.reduce((s, l) => s + l[k].length, 0)); let n = 0; for (const l of lods) { o.set(l[k], n); n += l[k].length; } return o; }, attrs = { ...each }; for (const [k, [from, n]] of Object.entries(shape)) attrs[k] = new THREE.BufferAttribute(join(from, Float32Array), n);
    const args = new Uint32Array(list.length * N * 5), cells = new Map(); let from = 0, base = 0; const cut = lods.map((l) => { const c = [l.ind.length, from, base]; from += l.ind.length; base += l.pos.length / 3; return c; });
    list.forEach((o, i) => { cut.forEach(([n, f, b], k) => args.set([n, 1, f, b, i], (i * N + k) * 5)); const key = `${Math.floor(o.mid.x / SQUARE)}|${Math.floor(o.mid.z / SQUARE)}`; let c = cells.get(key); if (!c) cells.set(key, c = { box: new THREE.Box3(), spans: [] }); const b = new THREE.Box3().setFromCenterAndSize(o.mid, _v.setScalar(o.r * 2)); c.box.union(b); c.spans.push({ box: b, n: cut[N - 1][0], at: (i * N + N - 1) * 20, off: false, o, i }); });
    const set = { cells: [...cells.values()], args }; this.sets.push({ set, N, cut, reach }); return wire(shell(attrs, new THREE.BufferAttribute(join('ind', Uint32Array), 1), new IndirectStorageBufferAttribute(args, 5), material), set);
  }

  // each as fine as it needs to be from here, the nearest first
  sort(p) {
    if (this.at.distanceToSquared(p) < 4) return; this.at.copy(p);
    for (const { set, N, cut, reach } of this.sets) { for (const c of set.cells) { c.d = c.box.distanceToPoint(p); for (const s of c.spans) { const d = Math.max(0, s.o.mid.distanceTo(p) - s.o.r * 0.6) / Math.min(1.2, s.o.s); let k = 0; while (k < N && d > reach[k]) k++; s.off = k === N; if (!s.off) { s.at = (s.i * N + k) * 20; s.n = cut[k][0]; } } } set.cells.sort((a, b) => a.d - b.d); }
  }
}
