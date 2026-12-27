// CINZA engine — collision world.
//
// The game used to answer every physical question with axis-aligned boxes and a linear
// scan: a car parked at an angle wore a 4.4 m square of invisible wall, a heap of rocks
// was a cube, and bullets, sight lines and bodies each consulted a different list. This
// is one collision world for all of them: rotated boxes and upright cylinders in a
// spatial hash, plus the walkable floor as real triangles.
//
// Conventions: y is up, `yaw` matches three's rotation.y, bodies are described by their
// feet. Nothing here allocates per query once warmed up — it runs for every body, every
// frame, several times.

export const BODY = 1;    // stops people walking through it
export const SHOT = 2;    // stops bullets and thrown things
export const SIGHT = 4;   // hides what is behind it
export const LENS = 8;    // too big for a camera to pass through
export const ALL = BODY | SHOT | SIGHT;

const KEY = (ix, iz) => (ix + 2048) * 4096 + (iz + 2048);

export class Physics {
  constructor({ cell = 4 } = {}) {
    this.cell = cell;
    this.colliders = [];
    this.grid = new Map();
    this.tris = [];
    this.triGrid = new Map();
    this.land = null;          // the hills, asked by formula instead of by triangle
    this._stamp = 0;
    this._hit = { x: 0, z: 0, nx: 0, nz: 0, depth: 0 };
    this._cand = [];
  }

  // ------------------------------------------------------------------ building
  // Every collider carries its own world bounds as x1..z2, so anything that only needs a
  // rough volume (prop placement, the test harnesses) can keep reading plain boxes.
  addBox(cx, cz, hx, hz, y1, y2, yaw = 0, mask = ALL) {
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    const ex = Math.abs(cos) * hx + Math.abs(sin) * hz;
    const ez = Math.abs(sin) * hx + Math.abs(cos) * hz;
    return this._insert({
      round: false, cx, cz, hx, hz, cos, sin, yaw, y1, y2, mask,
      x1: cx - ex, x2: cx + ex, z1: cz - ez, z2: cz + ez, _s: 0,
    });
  }

  addCylinder(cx, cz, r, y1, y2, mask = ALL) {
    return this._insert({
      round: true, cx, cz, r, hx: r, hz: r, cos: 1, sin: 0, yaw: 0, y1, y2, mask,
      x1: cx - r, x2: cx + r, z1: cz - r, z2: cz + r, _s: 0,
    });
  }

  // An upright solid with any outline: `pts` is a flat x, z ring, inside on the left.
  addPrism(pts, y1, y2, mask = ALL) {
    let x1 = Infinity, x2 = -Infinity, z1 = Infinity, z2 = -Infinity;
    for (let i = 0; i < pts.length; i += 2) { x1 = Math.min(x1, pts[i]); x2 = Math.max(x2, pts[i]); z1 = Math.min(z1, pts[i + 1]); z2 = Math.max(z2, pts[i + 1]); }
    return this._insert({ round: false, ring: Float64Array.from(pts), cx: (x1 + x2) / 2, cz: (z1 + z2) / 2, hx: (x2 - x1) / 2, hz: (z2 - z1) / 2, cos: 1, sin: 0, yaw: 0, y1, y2, mask, x1, x2, z1, z2, _s: 0 });
  }

  // whatever is put in while fn runs is made of this
  made(of, fn) { const was = this.of; this.of = of; try { return fn(); } finally { this.of = was; } }

  _insert(c) {
    if (this.of) c.of = this.of;
    if ((c.mask & SHOT) && Math.max(c.hx, c.hz) > 0.24 && c.y2 - c.y1 > 0.3) c.mask |= LENS;      // not a post, not a kerb
    this.colliders.push(c);
    const k = this.cell;
    for (let ix = Math.floor(c.x1 / k); ix <= Math.floor(c.x2 / k); ix++) {
      for (let iz = Math.floor(c.z1 / k); iz <= Math.floor(c.z2 / k); iz++) {
        const key = KEY(ix, iz);
        let list = this.grid.get(key);
        if (!list) this.grid.set(key, list = []);
        list.push(c);
      }
    }
    return c;
  }

  // Walkable ground, as the triangles it is drawn with. Only faces you could stand on
  // are kept, so a bridge deck contributes its top and not its sides.
  addFloor(mesh) {
    mesh.updateWorldMatrix(true, false);
    const e = mesh.matrixWorld.elements;
    const pos = mesh.geometry.attributes.position, idx = mesh.geometry.index;
    const n = idx ? idx.count : pos.count;
    const P = (i) => {
      const v = idx ? idx.getX(i) : i;
      const x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v);
      return [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]];
    };
    for (let i = 0; i < n; i += 3) {
      const a = P(i), b = P(i + 1), c = P(i + 2);
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz);
      if (l < 1e-9) continue;
      nx /= l; ny /= l; nz /= l;
      if (ny < 0.35) continue;
      const t = {
        ax: a[0], ay: a[1], az: a[2], bx: b[0], bz: b[2], cx: c[0], cz: c[2], nx, ny, nz, _s: 0,
      };
      this.tris.push(t);
      const k = this.cell;
      const x1 = Math.min(a[0], b[0], c[0]), x2 = Math.max(a[0], b[0], c[0]);
      const z1 = Math.min(a[2], b[2], c[2]), z2 = Math.max(a[2], b[2], c[2]);
      for (let ix = Math.floor(x1 / k); ix <= Math.floor(x2 / k); ix++) {
        for (let iz = Math.floor(z1 / k); iz <= Math.floor(z2 / k); iz++) {
          const key = KEY(ix, iz);
          let list = this.triGrid.get(key);
          if (!list) this.triGrid.set(key, list = []);
          list.push(t);
        }
      }
    }
  }

  // ------------------------------------------------------------------ floors
  // Highest floor at (x, z) that is at or below `maxY`, or null.
  floorAt(x, z, maxY) {
    const list = this.triGrid.get(KEY(Math.floor(x / this.cell), Math.floor(z / this.cell)));
    let best = this.land ? this.land.floor(x, z) : null;
    if (best !== null && best > maxY) best = null;
    if (this.land) { const s = this.land.flight(x, z, maxY); if (s !== null && (best === null || s > best)) best = s; }
    if (!list) return best;
    for (let i = 0; i < list.length; i++) {
      const y = triY(list[i], x, z);
      if (y !== null && y <= maxY && (best === null || y > best)) best = y;
    }
    return best;
  }

  // Every floor in the column, highest first. For callers that care about storeys.
  floorsAt(x, z, out = []) {
    out.length = 0;
    const g = this.land ? this.land.floor(x, z) : null;
    if (g !== null) out.push(g);
    const s = this.land ? this.land.flight(x, z, Infinity) : null; if (s !== null) out.push(s);
    const list = this.triGrid.get(KEY(Math.floor(x / this.cell), Math.floor(z / this.cell)));
    if (!list) return out;
    for (let i = 0; i < list.length; i++) {
      const y = triY(list[i], x, z);
      if (y !== null) out.push(y);
    }
    return out.sort((a, b) => b - a);
  }

  // What would hold a pair of feet up here: floor, or the top of anything solid that is
  // no more than `up` above them. Tops count, so a kerb or a step is stood on instead of
  // walked through.
  support(x, z, feet, up, foot = 0.2) {
    const maxY = feet + up;
    // The body of a ramp is built in 12cm steps just under its surface. Reaching that much
    // further for floor than for solids means feet always find the surface first.
    let best = this.floorAt(x, z, up > 0.3 ? maxY + 0.13 : maxY);
    if (best === null) {
      // a seam narrower than the body is not a hole
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.4;
        const y = this.floorAt(x + Math.cos(a) * 0.38, z + Math.sin(a) * 0.38, maxY);
        if (y !== null && (best === null || y > best)) best = y;
      }
    }
    const list = this.grid.get(KEY(Math.floor(x / this.cell), Math.floor(z / this.cell)));
    if (list) {
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (!(c.mask & BODY) || c.y2 > maxY || (best !== null && c.y2 <= best)) continue;
        if (circleHit(c, x, z, foot, this._hit)) best = c.y2;
      }
    }
    return best;
  }

  // ------------------------------------------------------------------ bodies
  _near(x, z, r) {
    const k = this.cell, out = this._cand, s = ++this._stamp;
    out.length = 0;
    for (let ix = Math.floor((x - r) / k); ix <= Math.floor((x + r) / k); ix++) {
      for (let iz = Math.floor((z - r) / k); iz <= Math.floor((z + r) / k); iz++) {
        const list = this.grid.get(KEY(ix, iz));
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          if (list[i]._s !== s) { list[i]._s = s; out.push(list[i]); }
        }
      }
    }
    return out;
  }

  // Move a body {x, y (feet), z, r, h, step} horizontally, sliding along what it meets.
  // Long moves are cut into short ones, so speed can never carry a body through a wall.
  // Returns true if anything was touched; body.nx/nz hold the last contact normal, which
  // is what a caller needs to kill the velocity going into the wall.
  move(b, dx, dz) {
    const dist = Math.hypot(dx, dz);
    const n = Math.max(1, Math.ceil(dist / (b.r * 0.6)));
    let touched = false;
    b.nx = 0; b.nz = 0;
    for (let i = 0; i < n; i++) {
      const x = b.x, z = b.z;
      b.x += dx / n;
      b.z += dz / n;
      if (this.resolve(b)) touched = true;
      if (this.land && this._bank(b, x, z)) touched = true;
    }
    return touched;
  }

  // The river and the cliffs stop a body like a wall does: it slides along them if it can.
  _bank(b, x, z) {
    const L = this.land, bad = (px, pz) => {
      if (!L.within(px, pz)) return true;
      if (b.y - L.at(px, pz) > 1.2 || this.floorAt(px, pz, b.y + b.step) > L.at(px, pz) + 0.3) return false;     // on a bridge or a stair, not on the ground
      const wet = L.shore(px, pz); if (wet < b.r + 0.25) {
        // a floor that goes out over the water level with the bank: the lower road of the bridge, a landing stage
        const on = (u, v) => this.floorAt(u, v, b.y + b.step) !== null; if (wet <= 0) return !on(px, pz);
        const gx = L.shore(px + 0.5, pz) - L.shore(px - 0.5, pz), gz = L.shore(px, pz + 0.5) - L.shore(px, pz - 0.5), g = Math.hypot(gx, gz); return g < 1e-4 || !on(px - (gx / g) * (wet + 0.4), pz - (gz / g) * (wet + 0.4));
      }
      const dx = px - x, dz = pz - z, l = Math.hypot(dx, dz); return l > 1e-5 && L.grade(px, pz, dx / l, dz / l) > 0.95;
    };
    if (!bad(b.x, b.z)) return false;
    if (!bad(b.x, z)) { b.z = z; b.nx = 0; b.nz = 1; } else if (!bad(x, b.z)) { b.x = x; b.nx = 1; b.nz = 0; } else if (!L.within(x, z) || L.shore(x, z) >= b.r + 0.25) { b.x = x; b.z = z; }
    return true;
  }

  // Push a body out of everything it overlaps. Deepest contact first: in a corner,
  // resolving the shallow one first just hands the overlap to the other wall.
  resolve(b) {
    const list = this._near(b.x, b.z, b.r);
    const lo = b.y + b.step, hi = b.y + b.h;
    let any = false;
    for (let pass = 0; pass < 5; pass++) {
      let depth = 1e-4, nx = 0, nz = 0;
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (!(c.mask & BODY) || c.y2 <= lo || c.y1 >= hi) continue;
        if (circleHit(c, b.x, b.z, b.r, this._hit) && this._hit.depth > depth) {
          depth = this._hit.depth; nx = this._hit.nx; nz = this._hit.nz;
        }
      }
      if (nx === 0 && nz === 0) break;
      b.x += nx * depth; b.z += nz * depth;
      b.nx = nx; b.nz = nz;
      any = true;
    }
    return any;
  }

  // Would a body of this size overlap anything here?
  blocked(x, z, feet, r = 0.34, h = 1.7, step = 0.42) {
    const list = this._near(x, z, r);
    const lo = feet + step, hi = feet + h;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (!(c.mask & BODY) || c.y2 <= lo || c.y1 >= hi) continue;
      if (circleHit(c, x, z, r, this._hit)) return true;
    }
    return false;
  }

  inside(x, y, z) {
    const list = this.grid.get(KEY(Math.floor(x / this.cell), Math.floor(z / this.cell)));
    if (!list) return false;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (!(c.mask & BODY) || y <= c.y1 || y >= c.y2 - 0.05) continue;
      if (circleHit(c, x, z, 0, this._hit)) return true;
    }
    return false;
  }

  // ------------------------------------------------------------------ rays
  // Nearest thing on a ray, walking the hash cell by cell so a shot down a long street
  // only looks at that street. `dir` must be unit length. Returns the shared result
  // object, or null; copy what you need before the next cast.
  raycast(ox, oy, oz, dx, dy, dz, far, mask = SHOT) {
    const k = this.cell, s = ++this._stamp;
    const res = this._ray || (this._ray = { t: 0, nx: 0, ny: 0, nz: 0, x: 0, y: 0, z: 0, collider: null });
    let best = far, found = false;
    let ix = Math.floor(ox / k), iz = Math.floor(oz / k);
    const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    const tdx = Math.abs(dx) < 1e-9 ? Infinity : k / Math.abs(dx);
    const tdz = Math.abs(dz) < 1e-9 ? Infinity : k / Math.abs(dz);
    let tx = Math.abs(dx) < 1e-9 ? Infinity : ((ix + (sx > 0 ? 1 : 0)) * k - ox) / dx;
    let tz = Math.abs(dz) < 1e-9 ? Infinity : ((iz + (sz > 0 ? 1 : 0)) * k - oz) / dz;
    let t = 0;
    while (t <= best) {
      const key = KEY(ix, iz);
      const list = this.grid.get(key);
      if (list) {
        for (let i = 0; i < list.length; i++) {
          const c = list[i];
          if (c._s === s || !(c.mask & mask)) continue;
          c._s = s;
          if (rayCollider(c, ox, oy, oz, dx, dy, dz, best, RAY)) {
            best = RAY.t; found = true;
            res.nx = RAY.nx; res.ny = RAY.ny; res.nz = RAY.nz; res.collider = c;
          }
        }
      }
      const tl = this.triGrid.get(key);
      if (tl) {
        for (let i = 0; i < tl.length; i++) {
          const q = tl[i];
          if (q._s === s) continue;
          q._s = s;
          const den = q.nx * dx + q.ny * dy + q.nz * dz;
          if (Math.abs(den) < 1e-6) continue;
          const tt = (q.nx * (q.ax - ox) + q.ny * (q.ay - oy) + q.nz * (q.az - oz)) / den;
          if (tt <= 1e-4 || tt >= best) continue;
          if (!inTri(q, ox + dx * tt, oz + dz * tt)) continue;
          best = tt; found = true;
          const f = den > 0 ? -1 : 1;
          res.nx = q.nx * f; res.ny = q.ny * f; res.nz = q.nz * f; res.collider = null;
        }
      }
      if (tx < tz) { t = tx; tx += tdx; ix += sx; } else { t = tz; tz += tdz; iz += sz; }
      if (t === Infinity) break;
    }
    if (this.land && dy < 0.6) {
      // the hill: stride along the ray until it is underground, then close in
      let a = 0, y0 = oy - this.land.at(ox, oz);
      if (y0 > 0) for (let q = 0; a < best && q < 90; q++) {
        const b = Math.min(best, a + Math.max(0.6, y0 * 0.7)), px = ox + dx * b, pz = oz + dz * b, y1 = this.land.shore(px, pz) > 0 ? oy + dy * b - this.land.at(px, pz) : 1;
        if (y1 <= 0) { let lo = a, hi = b; for (let c = 0; c < 9; c++) { const m = (lo + hi) / 2; if (oy + dy * m > this.land.at(ox + dx * m, oz + dz * m)) lo = m; else hi = m; } best = hi; found = true; res.nx = 0; res.ny = 1; res.nz = 0; res.collider = null; break; }
        a = b; y0 = y1;
      }
    }
    if (!found) return null;
    res.t = best;
    res.x = ox + dx * best; res.y = oy + dy * best; res.z = oz + dz * best;
    return res;
  }

  // Can one point see another?
  clear(ax, ay, az, bx, by, bz, mask = SIGHT, slack = 0.15) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const d = Math.hypot(dx, dy, dz);
    if (d < 1e-4) return true;
    return this.raycast(ax, ay, az, dx / d, dy / d, dz / d, Math.max(0, d - slack), mask) === null;
  }
}

// ---------------------------------------------------------------------- shapes
const RAY = { t: 0, nx: 0, ny: 0, nz: 0 };

function inTri(t, x, z) {
  const d1 = (x - t.bx) * (t.az - t.bz) - (t.ax - t.bx) * (z - t.bz);
  const d2 = (x - t.cx) * (t.bz - t.cz) - (t.bx - t.cx) * (z - t.cz);
  const d3 = (x - t.ax) * (t.cz - t.az) - (t.cx - t.ax) * (z - t.az);
  const E = 1e-5;
  return !((d1 < -E || d2 < -E || d3 < -E) && (d1 > E || d2 > E || d3 > E));
}

function triY(t, x, z) {
  if (!inTri(t, x, z)) return null;
  return t.ay - (t.nx * (x - t.ax) + t.nz * (z - t.az)) / t.ny;
}

// Circle against a collider's footprint. Fills `out` with how deep and which way is out.
function circleHit(c, x, z, r, out) {
  if (c.ring) return ringHit(c, x, z, r, out);
  const dx = x - c.cx, dz = z - c.cz;
  if (c.round) {
    const R = c.r + r, d2 = dx * dx + dz * dz;
    if (d2 >= R * R) return false;
    const d = Math.sqrt(d2);
    out.depth = R - d;
    if (d > 1e-5) { out.nx = dx / d; out.nz = dz / d; } else { out.nx = 1; out.nz = 0; }
    return true;
  }
  const lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos;
  const ax = Math.abs(lx) - c.hx, az = Math.abs(lz) - c.hz;
  if (ax >= r || az >= r) return false;
  let nx, nz, depth;
  if (ax > 0 && az > 0) {                      // off a corner
    const d2 = ax * ax + az * az;
    if (d2 >= r * r) return false;
    const d = Math.sqrt(d2);
    depth = r - d;
    nx = (lx > 0 ? ax : -ax) / (d || 1); nz = (lz > 0 ? az : -az) / (d || 1);
  } else if (ax > az) {                        // out through the nearer face
    depth = r - ax; nx = lx > 0 ? 1 : -1; nz = 0;
  } else {
    depth = r - az; nx = 0; nz = lz > 0 ? 1 : -1;
  }
  out.depth = depth;
  out.nx = nx * c.cos + nz * c.sin;
  out.nz = -nx * c.sin + nz * c.cos;
  return true;
}

// The same for a building's real outline.
function ringHit(c, x, z, r, out) {
  if (x < c.x1 - r || x > c.x2 + r || z < c.z1 - r || z > c.z2 + r) return false;
  const p = c.ring, n = p.length; let ins = false, bd = Infinity, bx = 0, bz = 0;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const ax = p[j], az = p[j + 1], ex = p[i] - ax, ez = p[i + 1] - az;
    if ((p[i + 1] > z) !== (az > z) && x < (ex * (z - az)) / ez + ax) ins = !ins;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))), qx = ax + ex * t - x, qz = az + ez * t - z, d = qx * qx + qz * qz;
    if (d < bd) { bd = d; bx = qx; bz = qz; }
  }
  if (!ins && bd >= r * r) return false;
  const d = Math.sqrt(bd) || 1e-6;
  out.depth = ins ? d + r : r - d; const s = ins ? 1 : -1; out.nx = (bx / d) * s; out.nz = (bz / d) * s;
  return true;
}

function rayRing(c, ox, oy, oz, dx, dy, dz, far, out) {
  const p = c.ring, n = p.length; let best = far, hit = false;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const ex = p[i] - p[j], ez = p[i + 1] - p[j + 1], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue;
    const wx = p[j] - ox, wz = p[j + 1] - oz, t = (wx * ez - wz * ex) / den, u = (wx * dz - wz * dx) / den; if (t <= 1e-4 || t >= best || u < 0 || u > 1) continue;
    const y = oy + dy * t; if (y < c.y1 || y > c.y2) continue;
    const l = Math.hypot(ex, ez) || 1, s = den > 0 ? -1 : 1; best = t; hit = true; out.nx = (ez / l) * s; out.ny = 0; out.nz = (-ex / l) * s;
  }
  if (dy < -1e-6 && oy > c.y2) { const t = (c.y2 - oy) / dy; if (t > 1e-4 && t < best && ringHit(c, ox + dx * t, oz + dz * t, 0, RH)) { best = t; hit = true; out.nx = 0; out.ny = 1; out.nz = 0; } }
  if (hit) out.t = best;
  return hit;
}
const RH = { depth: 0, nx: 0, nz: 0 };

function rayCollider(c, ox, oy, oz, dx, dy, dz, far, out) {
  if (c.ring) return rayRing(c, ox, oy, oz, dx, dy, dz, far, out);
  const rx = ox - c.cx, rz = oz - c.cz;
  let t0 = 0, t1 = far, nx = 0, ny = 0, nz = 0;
  // the slab between bottom and top is shared by both shapes
  if (Math.abs(dy) < 1e-9) {
    if (oy < c.y1 || oy > c.y2) return false;
  } else {
    let a = (c.y1 - oy) / dy, b = (c.y2 - oy) / dy, s = -1;
    if (a > b) { const q = a; a = b; b = q; s = 1; }
    if (a > t0) { t0 = a; ny = s; }
    if (b < t1) t1 = b;
    if (t0 > t1) return false;
  }
  if (c.round) {
    const A = dx * dx + dz * dz, B = rx * dx + rz * dz, C = rx * rx + rz * rz - c.r * c.r;
    if (A < 1e-12) { if (C > 0) return false; } else {
      const D = B * B - A * C;
      if (D < 0) return false;
      const q = Math.sqrt(D), a = (-B - q) / A, b = (-B + q) / A;
      if (a > t0) { t0 = a; ny = 0; nx = (rx + dx * a) / c.r; nz = (rz + dz * a) / c.r; }
      if (b < t1) t1 = b;
      if (t0 > t1) return false;
    }
  } else {
    const lx = rx * c.cos - rz * c.sin, lz = rx * c.sin + rz * c.cos;
    const vx = dx * c.cos - dz * c.sin, vz = dx * c.sin + dz * c.cos;
    let ln = 0, lm = 0;
    if (Math.abs(vx) < 1e-9) { if (Math.abs(lx) > c.hx) return false; } else {
      let a = (-c.hx - lx) / vx, b = (c.hx - lx) / vx, s = -1;
      if (a > b) { const q = a; a = b; b = q; s = 1; }
      if (a > t0) { t0 = a; ny = 0; ln = s; lm = 0; }
      if (b < t1) t1 = b;
      if (t0 > t1) return false;
    }
    if (Math.abs(vz) < 1e-9) { if (Math.abs(lz) > c.hz) return false; } else {
      let a = (-c.hz - lz) / vz, b = (c.hz - lz) / vz, s = -1;
      if (a > b) { const q = a; a = b; b = q; s = 1; }
      if (a > t0) { t0 = a; ny = 0; ln = 0; lm = s; }
      if (b < t1) t1 = b;
      if (t0 > t1) return false;
    }
    nx = ln * c.cos + lm * c.sin;
    nz = -ln * c.sin + lm * c.cos;
  }
  if (t0 <= 1e-4) return false;    // started inside: do not trap a ray fired from cover
  out.t = t0; out.nx = nx; out.ny = ny; out.nz = nz;
  return true;
}
