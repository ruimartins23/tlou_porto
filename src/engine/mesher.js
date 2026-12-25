// CINZA engine — geometry straight into merged buffers. One bucket per material per piece
// of the map, so a street of houses is a handful of draw calls however much is on it.
import * as THREE from 'three';

export class Mesher {
  constructor(cell = 72) { this.cell = cell; this.buckets = new Map(); }

  _bucket(mat, x, z, cast) {
    const key = `${mat.uuid}|${Math.floor(x / this.cell)}|${Math.floor(z / this.cell)}|${cast ? 1 : 0}`;
    let b = this.buckets.get(key);
    if (!b) this.buckets.set(key, b = { mat, cast, p: [], n: [], uv: [], c: [], i: [] });
    return b;
  }

  // four corners, counter-clockwise seen from the front. uv runs 0..us, 0..vs along a->b, a->d
  quad(mat, a, b, c, d, { color = null, us = 1, vs = 1, cast = true } = {}) {
    const k = this._bucket(mat, a[0], a[2], cast), base = k.p.length / 3;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (const v of [a, b, c, d]) { k.p.push(v[0], v[1], v[2]); k.n.push(nx, ny, nz); }
    k.uv.push(0, 0, us, 0, us, vs, 0, vs);
    if (mat.userData.painted) { const q = color || [1, 1, 1]; for (let i = 0; i < 4; i++) k.c.push(q[0], q[1], q[2]); }
    k.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  build(scene) {
    const out = [];
    for (const k of this.buckets.values()) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(k.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(k.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(k.uv, 2));
      if (k.c.length) g.setAttribute('color', new THREE.Float32BufferAttribute(k.c, 3));
      g.setIndex(k.i);
      const m = new THREE.Mesh(g, k.mat);
      m.castShadow = k.cast; m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      m.userData.dynamic = true;               // already merged: nothing for the bake to do
      m.userData.baked = true;
      scene.add(m); out.push(m);
    }
    this.buckets.clear();
    return out;
  }
}

// A drawing plane on a wall: u to the right, v up, w out towards the street.
export class Face {
  constructor(mesher, o, u, n) { this.m = mesher; this.o = o; this.u = u; this.n = n; }
  at(u, v, w = 0) {
    const { o, u: U, n: N } = this;
    return [o[0] + U[0] * u + N[0] * w, o[1] + v, o[2] + U[2] * u + N[2] * w];
  }
  rect(mat, u1, v1, u2, v2, w = 0, opt) {
    if (u2 - u1 < 1e-3 || v2 - v1 < 1e-3) return;
    this.m.quad(mat, this.at(u1, v1, w), this.at(u2, v1, w), this.at(u2, v2, w), this.at(u1, v2, w), opt);
  }
  // a block standing out of the wall from depth w1 to w2 (no back: nobody sees it)
  block(mat, u1, v1, u2, v2, w1, w2, opt) {
    const A = (u, v, w) => this.at(u, v, w), q = (...p) => this.m.quad(mat, ...p, opt);
    q(A(u1, v1, w2), A(u2, v1, w2), A(u2, v2, w2), A(u1, v2, w2));
    q(A(u1, v1, w1), A(u1, v1, w2), A(u1, v2, w2), A(u1, v2, w1));
    q(A(u2, v1, w2), A(u2, v1, w1), A(u2, v2, w1), A(u2, v2, w2));
    q(A(u1, v2, w2), A(u2, v2, w2), A(u2, v2, w1), A(u1, v2, w1));
    q(A(u1, v1, w1), A(u2, v1, w1), A(u2, v1, w2), A(u1, v1, w2));
  }
  // the four sides of a hole cut into the wall, from the face back to depth -d
  reveal(mat, u1, v1, u2, v2, d, opt) {
    const A = (u, v, w) => this.at(u, v, w), q = (...p) => this.m.quad(mat, ...p, { cast: false, ...opt });
    q(A(u1, v1, 0), A(u1, v1, -d), A(u1, v2, -d), A(u1, v2, 0));
    q(A(u2, v1, -d), A(u2, v1, 0), A(u2, v2, 0), A(u2, v2, -d));
    q(A(u1, v1, 0), A(u2, v1, 0), A(u2, v1, -d), A(u1, v1, -d));
    q(A(u1, v2, -d), A(u2, v2, -d), A(u2, v2, 0), A(u1, v2, 0));
  }
}
