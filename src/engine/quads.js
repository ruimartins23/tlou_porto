// CINZA engine — geometry as plain numbers. One bucket per material per piece of the map, so
// a street of houses is a handful of draw calls however much is on it. Knows nothing of the
// renderer, so a worker can use it as well as the page.

export class Quads {
  constructor(cell = 72) { this.cell = cell; this.buckets = new Map(); }

  _bucket(mat, x, z, cast) {
    const key = `${mat.uuid}|${Math.floor(x / this.cell)}|${Math.floor(z / this.cell)}|${cast ? 1 : 0}`;
    let b = this.buckets.get(key);
    if (!b) this.buckets.set(key, b = { mat, cast, p: [], n: [], uv: [], c: [], i: [] });
    return b;
  }

  // four corners, counter-clockwise seen from the front. uv runs 0..us, 0..vs along a->b, a->d
  // `round`: a normal for each corner, where the surface is not really flat; `colors`: a colour for each
  quad(mat, a, b, c, d, { color = null, us = 1, vs = 1, cast = true, round = null, uv = null, colors = null } = {}) {
    const k = this._bucket(mat, a[0], a[2], cast), base = k.p.length / 3;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    [a, b, c, d].forEach((v, i) => { k.p.push(v[0], v[1], v[2]); if (round) k.n.push(...round[i]); else k.n.push(nx, ny, nz); });
    if (uv) k.uv.push(...uv); else k.uv.push(0, 0, us, 0, us, vs, 0, vs);
    if (mat.userData.painted) { const q = color || [1, 1, 1]; for (let i = 0; i < 4; i++) k.c.push(...(colors ? colors[i] : q)); }
    k.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  // Rings of points (P) and their normals (N) as one skin, closed all the way round. Facets share their corners, which
  // for anything round is a quarter of the work. `give`: a number for each ring, written where a picture would be.
  tube(mat, P, N, give) {
    const k = this._bucket(mat, P[0][0][0], P[0][0][2], true), base = k.p.length / 3, m = P[0].length;
    P.forEach((R, j) => R.forEach((v, i) => { k.p.push(v[0], v[1], v[2]); k.n.push(N[j][i][0], N[j][i][1], N[j][i][2]); k.uv.push(give[j], 0); }));
    for (let j = 0; j + 1 < P.length; j++) for (let i = 0; i < m; i++) { const a = base + j * m + i, b = base + j * m + (i + 1) % m; k.i.push(a, b, b + m, a, b + m, a + m); }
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
