// CINZA — the whole city as a handful of draws. Every square of streets is a range of one big
// index buffer; before each pass the ranges that camera cannot see are left off the list.
import * as THREE from 'three';
import { IndirectStorageBufferAttribute } from 'three/webgpu';

const _m = new THREE.Matrix4(), _f = new THREE.Frustum(), _b = new THREE.Box3();

export class Batch {
  constructor() { this.order = []; this.at = new THREE.Vector3(1e9, 0, 0); this.spans = []; }

  // items: { t, box, i } where i already points into the shared vertices
  mesh(attributes, items, material) {
    let n = 0; for (const it of items) n += it.i.length;
    const index = new Uint32Array(n), args = new Uint32Array(items.length * 5); let o = 0;
    items.forEach((it, k) => { index.set(it.i, o); args[k * 5] = it.i.length; args[k * 5 + 1] = 1; args[k * 5 + 2] = o; o += it.i.length; });
    const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(attributes)) if (a) g.setAttribute(k, a);
    g.setIndex(new THREE.BufferAttribute(index, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); g.boundingBox = new THREE.Box3(new THREE.Vector3(-1e5, -1e5, -1e5), new THREE.Vector3(1e5, 1e5, 1e5));
    const spans = items.map((it, k) => ({ t: it.t, box: it.box, at: k * 20 })); g.setIndirect(new IndirectStorageBufferAttribute(args, 5), spans.map((s) => s.at));
    this.spans.push(spans);
    const mesh = new THREE.Mesh(g, material); mesh.frustumCulled = false; mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = false;
    mesh.onBeforeRender = (r, s, camera) => {
      _f.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
      const out = g.indirectOffset; out.length = 0;
      for (const sp of spans) if (!sp.t.hidden && _f.intersectsBox(sp.box)) out.push(sp.at);
    };
    return mesh;
  }

  // nearest first, so what is in front hides what is behind before it costs anything
  sort(p) {
    if (this.at.distanceToSquared(p) < 400) return; this.at.copy(p);
    for (const l of this.spans) { for (const s of l) s.d = s.box.distanceToPoint(p); l.sort((a, b) => a.d - b.d); }
  }

  static box(p, from = 0, to = p.length) { _b.makeEmpty(); let x1 = 1e9, y1 = 1e9, z1 = 1e9, x2 = -1e9, y2 = -1e9, z2 = -1e9; for (let i = from; i < to; i += 3) { const x = p[i], y = p[i + 1], z = p[i + 2]; if (x < x1) x1 = x; if (x > x2) x2 = x; if (y < y1) y1 = y; if (y > y2) y2 = y; if (z < z1) z1 = z; if (z > z2) z2 = z; } return new THREE.Box3(new THREE.Vector3(x1, y1, z1), new THREE.Vector3(x2, y2, z2)); }
}
