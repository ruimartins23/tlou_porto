// CINZA engine — navigation.
//
// Everyone used to steer straight at their target and slide along whatever they hit,
// which is why chases died against the side of the cathedral and why Beatriz teleported.
// This is a walkable map of the city: half-metre cells, stacked where the city is
// (bridge over quay, gallery over market floor), grown outwards from the shelter so that
// a cell exists only if you could really have walked to it.
//
// Two ways to use it. Many bodies converging on one goal share a flow field, one sweep
// that answers "which way from here?" for all of them. One body going somewhere of its
// own gets a path.

const DX = [1, -1, 0, 0, 1, 1, -1, -1];
const DZ = [0, 0, 1, -1, 1, -1, 1, -1];
const COST = [10, 10, 10, 10, 14, 14, 14, 14];
const FAR = 0x7fffffff;

export class Nav {
  constructor(physics, { cell = 0.5, bounds, radius = 0.34, height = 1.65, step = 0.42 }) {
    this.physics = physics;
    this.cell = cell;
    this.r = radius; this.h = height; this.step = step;
    this.x0 = bounds.x1; this.z0 = bounds.z1;
    this.w = Math.ceil((bounds.x2 - bounds.x1) / cell);
    this.d = Math.ceil((bounds.z2 - bounds.z1) / cell);
    this.first = new Int32Array(this.w * this.d).fill(-1);
    this.count = 0;
    this._grow(1 << 16);
    this.goal = -1;
    this.fieldAge = 0;
  }

  _grow(n) {
    const up = (old, T, k = 1) => { const a = new T(n * k); if (old) a.set(old); return a; };
    this.ix = up(this.ix, Int16Array); this.iz = up(this.iz, Int16Array);
    this.y = up(this.y, Float32Array);
    this.next = up(this.next, Int32Array);            // next storey in the same column
    this.link = up(this.link, Int32Array, 8);         // neighbours, -1 where you cannot go
    this.wall = up(this.wall, Uint8Array);            // how hemmed in a cell is, 0..8
    this.cap = n;
  }

  cx(i) { return this.x0 + (this.ix[i] + 0.5) * this.cell; }
  cz(i) { return this.z0 + (this.iz[i] + 0.5) * this.cell; }

  // The cell under a point, within a storey of the given height. -1 if you cannot stand there.
  at(x, y, z, tol = 1.0) {
    const ix = Math.floor((x - this.x0) / this.cell), iz = Math.floor((z - this.z0) / this.cell);
    if (ix < 0 || iz < 0 || ix >= this.w || iz >= this.d) return -1;
    let best = -1, bd = tol;
    for (let n = this.first[iz * this.w + ix]; n >= 0; n = this.next[n]) {
      const dy = Math.abs(this.y[n] - y);
      if (dy < bd) { bd = dy; best = n; }
    }
    return best;
  }

  // As above, but looks around a little: bodies stand closer to walls than cell centres do.
  near(x, y, z, reach = 1.6, tol = 1.2) {
    // what is underfoot first: beside a staircase the step at your elbow is not where you are
    let n = this.at(x, y, z, 0.35);
    if (n >= 0 && Math.abs(this.y[n] - y) > 0.18) {      // or at the foot of a ramp's side: the square beside, level with your feet, is the truer one
      let bm = -1, bq = 9;
      for (let k = 0; k < 8; k++) { const m = this.at(x + DX[k] * this.cell, y, z + DZ[k] * this.cell, 0.09); if (m < 0) continue; const q = Math.hypot(this.cx(m) - x, this.cz(m) - z); if (q < bq) { bq = q; bm = m; } }
      if (bm >= 0) return bm;
    }
    if (n >= 0) return n;
    let best = -1, bd = 7;
    if (tol > 0.35) for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const d = i * i + j * j; if (d >= bd) continue; const m = this.at(x + i * this.cell, y, z + j * this.cell, 0.35); if (m >= 0) { bd = d; best = m; } }
    if (best >= 0) return best;
    n = this.at(x, y, z, tol);
    if (n >= 0) return n;
    bd = Infinity;
    const R = Math.ceil(reach / this.cell);
    for (let j = -R; j <= R; j++) {
      for (let i = -R; i <= R; i++) {
        const d = i * i + j * j;
        if (d >= bd || d > R * R) continue;
        const m = this.at(x + i * this.cell, y, z + j * this.cell, tol);
        if (m >= 0) { bd = d; best = m; }
      }
    }
    return best;
  }

  reachable(x, y, z) { return this.near(x, y, z, 0.8, 0.7) >= 0; }

  // The ground a body would stand on in this cell, coming from `fromY`; null if it could not.
  _probe(ix, iz, fromY, maxDy) {
    if (ix < 0 || iz < 0 || ix >= this.w || iz >= this.d) return null;
    const x = this.x0 + (ix + 0.5) * this.cell, z = this.z0 + (iz + 0.5) * this.cell;
    const y = this.physics.support(x, z, fromY, maxDy, 0.12);
    if (y === null || fromY - y > maxDy) return null;
    return y;
  }

  // The node for that ground, made on first sight. Only ever called for ground already
  // known to be reachable: a node made on spec would go on to grow a map of its own.
  _node(ix, iz, y) {
    const col = iz * this.w + ix;
    for (let n = this.first[col]; n >= 0; n = this.next[n]) if (Math.abs(this.y[n] - y) < 0.2) return n;
    const x = this.x0 + (ix + 0.5) * this.cell, z = this.z0 + (iz + 0.5) * this.cell;
    if (this.physics.blocked(x, z, y, this.r, this.h, this.step)) return -1;
    if (this.count >= this.cap) this._grow(this.cap * 2);
    const n = this.count++;
    this.ix[n] = ix; this.iz[n] = iz; this.y[n] = y;
    this.next[n] = this.first[col];
    this.first[col] = n;
    return n;
  }

  // Grow the map from a point known to be on the way through the game.
  build(x, y, z) { for (const _ of this.grow(x, y, z)) { /* all at once */ } return this; }

  *grow(x, y, z) {
    // the seed may be beside furniture; take the nearest open floor to it
    let seed = -1;
    const sx = Math.floor((x - this.x0) / this.cell), sz = Math.floor((z - this.z0) / this.cell);
    for (let r = 0; r <= 6 && seed < 0; r++) {
      for (let j = -r; j <= r && seed < 0; j++) {
        for (let i = -r; i <= r && seed < 0; i++) {
          if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
          const g = this._probe(sx + i, sz + j, y, 0.1);
          if (g !== null) seed = this._node(sx + i, sz + j, g);
        }
      }
    }
    if (seed < 0) return;
    const P = this.physics;
    for (let head = 0; head < this.count; head++) {
      if ((head & 31) === 31) yield head;
      const ax = this.cx(head), az = this.cz(head), ay = this.y[head];
      let open = 0;
      for (let k = 0; k < 8; k++) {
        const run = k < 4 ? this.cell : this.cell * 1.4142;
        const ny = this._probe(this.ix[head] + DX[k], this.iz[head] + DZ[k], ay, run * 1.15 + 0.06);
        let ok = ny !== null;
        const mx = ax + DX[k] * this.cell * 0.5, mz = az + DZ[k] * this.cell * 0.5;
        // steep is fine, a ledge is not: whatever is climbed has to be climbed gradually,
        // so check the ground halfway as well
        if (ok && Math.abs(ny - ay) > this.step) {
          const m = P.support(mx, mz, Math.max(ay, ny), 0.05, 0.05);
          if (m === null || Math.abs(m - ay) > this.step || Math.abs(m - ny) > this.step) ok = false;
        }
        // no cutting a corner a body cannot fit round
        if (ok && k >= 4 && P.blocked(mx, mz, Math.min(ay, ny), this.r * 0.9, this.h, this.step + 0.3)) ok = false;
        // and a ledge is only a step if there is room for a whole body all the way over it:
        // the side of a ramp is knee-high at one shoulder and waist-high at the other
        if (ok && ny - ay > 0.2) { let y = ay; for (let q = 1; q < 6 && ok; q++) { const x = ax + DX[k] * this.cell * q / 6, z = az + DZ[k] * this.cell * q / 6, m = P.support(x, z, y, this.step, 0.12); if (m === null || P.blocked(x, z, m, this.r, this.h, this.step)) ok = false; else y = m; } }
        const n = ok ? this._node(this.ix[head] + DX[k], this.iz[head] + DZ[k], ny) : -1;
        this.link[head * 8 + k] = n;
        if (n >= 0) open++;
      }
      this.wall[head] = 8 - open;
    }
    this.dist = new Int32Array(this.count).fill(FAR);
    this.g = new Int32Array(this.count);
    this.from = new Int32Array(this.count);
    this.mark = new Int32Array(this.count);
    this._mark = 0;
    this._touched = [];
  }

  _enter(n) { return this.wall[n] * 3; }      // walls cost a little, so routes keep off them

  // -------------------------------------------------------------- flow field
  // Distances from every cell within `range` metres of walking to the goal. Reused until
  // the goal moves to another cell, and never swept more than a few times a second.
  updateField(x, y, z, dt, range = 75) {
    this.fieldAge += dt;
    const goal = this.near(x, y, z);
    if (goal < 0 || goal === this.goal || (this.goal >= 0 && this.fieldAge < 0.2)) return;
    this.goal = goal;
    this.fieldAge = 0;
    const dist = this.dist, link = this.link;
    for (const n of this._touched) dist[n] = FAR;
    const touched = this._touched;
    touched.length = 0;
    // costs are small integers, so a ring of buckets does the work of a priority queue
    const B = 64;
    const ring = this._ring || (this._ring = Array.from({ length: B }, () => []));
    for (const b of ring) b.length = 0;
    const limit = Math.round((range / this.cell) * 10);
    dist[goal] = 0; touched.push(goal); ring[0].push(goal);
    let left = 1;
    for (let c = 0; left > 0 && c < limit; c++) {
      const b = ring[c % B];
      for (let i = 0; i < b.length; i++) {
        const n = b[i];
        left--;
        if (dist[n] !== c) continue;
        for (let k = 0; k < 8; k++) {
          const m = link[n * 8 + k];
          if (m < 0) continue;
          const nc = c + COST[k] + this._enter(m);
          if (nc < dist[m]) {
            if (dist[m] === FAR) touched.push(m);
            dist[m] = nc;
            ring[nc % B].push(m);
            left++;
          }
        }
      }
      b.length = 0;
    }
  }

  // Metres of walking from here to the field's goal, or Infinity.
  walkTo(x, y, z) {
    const n = this.near(x, y, z);
    return n < 0 || this.dist[n] === FAR ? Infinity : (this.dist[n] / 10) * this.cell;
  }

  // The point to walk at from here to follow the field: as far down it as a body can go
  // in a straight line. Returns null when the field does not reach.
  flow(x, y, z, out) {
    let n = this.near(x, y, z);
    if (n < 0 || this.dist[n] === FAR) return null;
    let pick = -1;
    for (let i = 0; i < 14; i++) {
      let best = -1, bd = this.dist[n];
      for (let k = 0; k < 8; k++) {
        const m = this.link[n * 8 + k];
        if (m >= 0 && this.dist[m] < bd) { bd = this.dist[m]; best = m; }
      }
      if (best < 0) break;
      n = best;
      if (i < 1 || (i % 2 === 1 && this.walkable(x, y, z, this.cx(n), this.y[n], this.cz(n)))) pick = n;
      else if (i % 2 === 1) break;
    }
    if (pick < 0) return null;
    out.x = this.cx(pick); out.y = this.y[pick]; out.z = this.cz(pick);
    return out;
  }

  // Can a body walk this line without leaving the map? Follows the ground as it goes.
  walkable(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    const n = Math.ceil(len / (this.cell * 0.5));
    let y = ay, last = -1;
    for (let i = 1; i <= n; i++) {
      const c = this.at(ax + (dx * i) / n, y, az + (dz * i) / n, 0.7);
      // only along links the map has proved: two cells can be near in height and still
      // have a ledge between them
      if (c >= 0 && last >= 0 && c !== last) {
        let linked = false;
        for (let k = 0; k < 8 && !linked; k++) linked = this.link[last * 8 + k] === c;
        if (!linked) return false;
      }
      if (c >= 0) last = c;
      if (c < 0) {
        // the first stride may start off the grid, hard against a wall
        if (i <= 2) continue;
        return false;
      }
      y = this.y[c];
    }
    return Math.abs(y - by) < 2;       // callers may hand over an eye, not a foot
  }

  // -------------------------------------------------------------- single paths
  // A*, thinned to the corners. Returns an array of {x,y,z} or null.
  path(ax, ay, az, bx, by, bz, maxVisits = 24000) {
    const s = this.near(ax, ay, az), e = this.near(bx, by, bz, 2.5, 2.2);
    if (s < 0 || e < 0) return null;
    if (s === e) return [{ x: bx, y: this.y[e], z: bz }];
    const mark = ++this._mark, M = this.mark, G = this.g, F = this.from;
    const ex = this.ix[e], ez = this.iz[e];
    const H = (n) => {
      const i = Math.abs(this.ix[n] - ex), j = Math.abs(this.iz[n] - ez);
      return 10 * Math.max(i, j) + 4 * Math.min(i, j);
    };
    const heap = this._heap || (this._heap = new Heap());
    heap.clear();
    M[s] = mark; G[s] = 0; F[s] = -1;
    heap.push(s, H(s));
    let visits = 0, ok = false;
    while (heap.size > 0 && visits++ < maxVisits) {
      const n = heap.pop();
      if (n === e) { ok = true; break; }
      for (let k = 0; k < 8; k++) {
        const m = this.link[n * 8 + k];
        if (m < 0) continue;
        const nc = G[n] + COST[k] + this._enter(m);
        if (M[m] === mark && nc >= G[m]) continue;
        M[m] = mark; G[m] = nc; F[m] = n;
        heap.push(m, nc + H(m));
      }
    }
    if (!ok) return null;
    const cells = [];
    for (let n = e; n >= 0; n = F[n]) cells.push(n);
    cells.reverse();
    const out = [];
    let i = 0;
    while (i < cells.length - 1) {
      let j = Math.min(cells.length - 1, i + 24);
      const a = cells[i];
      for (; j > i + 1; j--) {
        const b = cells[j];
        if (this.walkable(this.cx(a), this.y[a], this.cz(a), this.cx(b), this.y[b], this.cz(b))) break;
      }
      const b = cells[j];
      out.push({ x: this.cx(b), y: this.y[b], z: this.cz(b) });
      i = j;
    }
    return out;
  }
}

// The city is too big to hold at half a metre. This keeps the piece round the player: while
// one is in use the next is grown a millisecond or two at a time, and then they change over.
export class Navigator {
  constructor(physics, { reach = 105, ahead = 34 } = {}) { this.physics = physics; this.reach = reach; this.ahead = ahead; this.now = null; this.next = null; this.x = this.z = 1e9; this.idle = 0; }

  _start(x, y, z) {
    const r = this.reach, n = new Nav(this.physics, { bounds: { x1: Math.floor(x - r), x2: Math.ceil(x + r), z1: Math.floor(z - r), z2: Math.ceil(z + r) } });
    this.next = { n, x, z, y, run: n.grow(x, y, z) };
  }
  // something solid moved: work the neighbourhood out again, a little each frame
  refresh() { if (this.now) this._start(this.lx ?? this.x, this.ly ?? 0, this.lz ?? this.z); }
  // here, now, whole
  settle(x, y, z) { this._start(x, y, z); for (const _ of this.next.run) { /* finish it */ } this._swap(); return this; }
  _swap() { const { n, x, z } = this.next; this.next = null; if (n.count < 40) return; this.now = n; this.x = x; this.z = z; }

  update(x, y, z, budget = 1.3) {
    this.lx = x; this.ly = y; this.lz = z;
    if (!this.next && Math.hypot(x - this.x, z - this.z) > this.ahead) this._start(x, y, z);
    if (!this.next) return;
    if (!this.now || Math.hypot(x - this.x, z - this.z) > this.reach * 0.9) return void this.settle(x, y, z);         // thrown across the city
    for (const t = performance.now(); performance.now() - t < budget;) if (this.next.run.next().done) { this._swap(); return; }
  }

  get goal() { return this.now ? this.now.goal : -1; }
  get count() { return this.now ? this.now.count : 0; }
  get y() { return this.now.y; }
  get dist() { return this.now.dist; }
  get link() { return this.now.link; }
  cx(i) { return this.now.cx(i); }
  cz(i) { return this.now.cz(i); }
  at(...a) { return this.now ? this.now.at(...a) : -1; }
  near(...a) { return this.now ? this.now.near(...a) : -1; }
  reachable(...a) { return this.now ? this.now.reachable(...a) : false; }
  updateField(...a) { this.now?.updateField(...a); }
  walkTo(...a) { return this.now ? this.now.walkTo(...a) : Infinity; }
  flow(...a) { return this.now ? this.now.flow(...a) : null; }
  walkable(...a) { return this.now ? this.now.walkable(...a) : false; }
  path(...a) { return this.now ? this.now.path(...a) : null; }
}

class Heap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  clear() { this.k.length = 0; this.v.length = 0; }
  push(v, k) {
    const K = this.k, V = this.v;
    let i = K.length;
    K.push(k); V.push(v);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (K[p] <= k) break;
      K[i] = K[p]; V[i] = V[p]; i = p;
    }
    K[i] = k; V[i] = v;
  }
  pop() {
    const K = this.k, V = this.v, top = V[0], k = K.pop(), v = V.pop(), n = K.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && K[c + 1] < K[c]) c++;
        if (K[c] >= k) break;
        K[i] = K[c]; V[i] = V[c]; i = c;
      }
      K[i] = k; V[i] = v;
    }
    return top;
  }
}
