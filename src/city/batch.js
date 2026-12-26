// CINZA — the whole city as a handful of draws. Every square of streets is a range of one big
// index buffer; before each pass the ranges that camera cannot see are left off the list, and
// a material with nothing on its list is not drawn at all.
import * as THREE from 'three';
import { IndirectStorageBufferAttribute } from 'three/webgpu';

const _m = new THREE.Matrix4(), _f = new THREE.Frustum(), _b = new THREE.Box3(), _c = new THREE.Vector3();
const KNOWN = new Set();
export const rehearsal = { on: false };          // behind the loading curtain everything is drawn once, seen or not

// Work out what this camera sees, for every batch at once, at the start of a pass. Those that
// show nothing are hidden while the scene is walked, and `after` puts them back.
export function look(camera) {
  _f.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
  const out = [];
  for (const m of KNOWN) if (m.visible && m.layers.test(camera.layers) && !m.userData.look(camera)) { m.visible = false; out.push(m); }
  return out;
}
export const after = (hidden) => { for (const m of hidden) m.visible = true; };

// `set` is { cells: [{ box, spans: [{ box, at, t?, off? }] }] }, `at` where its draw is written down.
export function wire(mesh, set) {
  const g = mesh.geometry, lists = new WeakMap(); KNOWN.add(mesh);
  mesh.frustumCulled = false; mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = false;
  mesh.raycast = () => {};          // the whole city is one of these: whoever wants to know what is in the way asks the physics
  mesh.userData.look = (camera) => {
    let out = lists.get(camera), n = 0; if (!out) lists.set(camera, out = []);
    for (const c of set.cells) if (_f.intersectsBox(c.box)) for (const s of c.spans) if (!s.off && !s.t?.hidden && (c.spans.length === 1 || _f.intersectsBox(s.box))) out[n++] = s.at;
    if (!n && rehearsal.on) out[n++] = set.cells[0]?.spans[0].at ?? 0;
    out.length = n; return n > 0;
  };
  // passes are drawn inside one another, so each camera keeps its own list
  mesh.onBeforeRender = (r, s, camera) => { g.indirectOffset = lists.get(camera) || []; };
  return mesh;
}
export const unwire = (mesh) => KNOWN.delete(mesh);

const everywhere = (g) => { g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); g.boundingBox = new THREE.Box3(new THREE.Vector3(-1e5, -1e5, -1e5), new THREE.Vector3(1e5, 1e5, 1e5)); return g; };
export const shell = (attributes, index, args, material) => {
  const g = everywhere(new THREE.BufferGeometry()); for (const [k, a] of Object.entries(attributes)) if (a) g.setAttribute(k, a);
  g.setIndex(index); g.setIndirect(args, []); return new THREE.Mesh(g, material);
};

export class Batch {
  constructor() { this.at = new THREE.Vector3(1e9, 0, 0); this.eye = new THREE.Vector3(1e9, 0, 0); this.sets = []; }

  // items: { t, box, i } where i already points into the shared vertices
  mesh(attributes, items, material) {
    let n = 0; for (const it of items) n += it.i.length;
    const index = new Uint32Array(n); let o = 0;
    const parts = items.map((it) => { index.set(it.i, o); o += it.i.length; return { t: it.t, box: it.box, from: o - it.i.length, count: it.i.length }; });
    return this.ranges(attributes, new THREE.BufferAttribute(index, 1), parts, material, 0);
  }

  // items: { t, box, from, count, far } — stretches of an index buffer that others may share.
  // `far` is how many metres off a thing is still worth drawing. They are put into cells of
  // `size` metres, so that most of a city can be passed over a street at a time.
  ranges(attributes, index, items, material, size = 48) {
    const args = new Uint32Array(items.length * 5), cells = new Map();
    items.forEach((it, k) => {
      args[k * 5] = it.count; args[k * 5 + 1] = 1; args[k * 5 + 2] = it.from; it.box.getCenter(_c);
      const id = size ? `${Math.floor(_c.x / size)}|${Math.floor(_c.z / size)}` : k; let c = cells.get(id); if (!c) cells.set(id, c = { box: new THREE.Box3(), spans: [] });
      c.box.union(it.box); c.spans.push({ t: it.t, box: it.box, at: k * 20, far: it.far, c: it.far ? it.box.getCenter(new THREE.Vector3()) : null, off: false });
    });
    const set = { cells: [...cells.values()] }; set.fades = set.cells.flatMap((c) => c.spans.filter((s) => s.far)); this.sets.push(set);
    return wire(shell(attributes, index, new IndirectStorageBufferAttribute(args, 5), material), set);
  }

  sort(p) {
    // small things stop being drawn once they are too far off to make out
    if (this.eye.distanceToSquared(p) > 4) { this.eye.copy(p); for (const s of this.sets) for (const f of s.fades) f.off = f.c.distanceTo(p) > (f.off ? f.far - 3 : f.far); }
    // nearest first, so what is in front hides what is behind before it costs anything
    if (this.at.distanceToSquared(p) < 400) return; this.at.copy(p);
    for (const { cells } of this.sets) { for (const c of cells) c.d = c.box.distanceToPoint(p); cells.sort((a, b) => a.d - b.d); }
  }

  static box(p, from = 0, to = p.length) { _b.makeEmpty(); let x1 = 1e9, y1 = 1e9, z1 = 1e9, x2 = -1e9, y2 = -1e9, z2 = -1e9; for (let i = from; i < to; i += 3) { const x = p[i], y = p[i + 1], z = p[i + 2]; if (x < x1) x1 = x; if (x > x2) x2 = x; if (y < y1) y1 = y; if (y > y2) y2 = y; if (z < z1) z1 = z; if (z > z2) z2 = z; } return new THREE.Box3(new THREE.Vector3(x1, y1, z1), new THREE.Vector3(x2, y2, z2)); }
}
