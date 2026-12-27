// CINZA — knowing the way. The real streets as a network: which corners follow which, and
// how far it is from any of them to where the story is going. The marker and the arrows
// lead round the houses, the way somebody who grew up here would take you.
const KEY = (x, z) => `${Math.round(x * 2)}|${Math.round(z * 2)}`;

export class Ways {
  constructor(map, { extra = [], blocked = null } = {}) {
    this.x = []; this.z = []; this.l = []; this.at = new Map(); this.grid = new Map(); this.B = 20;
    const line = (pts, cost = 1) => { let last = -1; for (let i = 0; i < pts.length; i += 2) {
      const X = pts[i], Z = pts[i + 1]; if (last >= 0) { const ax = this.x[last], az = this.z[last], L = Math.hypot(X - ax, Z - az), n = Math.max(1, Math.round(L / 6)); for (let k = 1; k <= n; k++) { const a = this.node(ax + ((X - ax) * k) / n, az + ((Z - az) * k) / n); this.join(last, a, cost); last = a; } } else last = this.node(X, Z);
    } };
    for (const [pts, kind, , name, up] of map.streets) if (!up && !/inferior/.test(name || '')) line(pts.map((v) => v / 20), kind === 'steps' ? 1.15 : kind === 'footway' || kind === 'path' ? 1.05 : 1);
    for (const e of extra) line(e, 0.9);
    // ends that stop short of the street they obviously belong to
    const deg = this.l.map((v) => v.length); for (let i = 0; i < deg.length; i++) if (deg[i] <= 1) { let b = -1, bd = 9; for (const j of this.around(this.x[i], this.z[i], 9)) { if (j === i || this.l[i].some((e) => e[0] === j)) continue; const d = Math.hypot(this.x[j] - this.x[i], this.z[j] - this.z[i]); if (d < bd && d > 0.01) { bd = d; b = j; } } if (b >= 0) this.join(i, b, 1.4); }
    // only the part of the network the rest of the city hangs off counts; a piece that comes within a few
    // steps of it is tied on where the two are nearest
    const n = this.x.length, part = new Int32Array(n), split = () => { part.fill(-1); const size = []; for (let i = 0; i < n; i++) { if (part[i] >= 0) continue; const q = [i], id = size.length; part[i] = id; let c = 0; while (q.length) { const a = q.pop(); c++; for (const [b] of this.l[a]) if (part[b] < 0) { part[b] = id; q.push(b); } } size.push(c); } return size; };
    let size = split(), main = size.indexOf(Math.max(...size)); const tie = new Map();
    for (let i = 0; i < n; i++) if (part[i] !== main) for (const j of this.around(this.x[i], this.z[i], 6)) if (part[j] === main) { const d = Math.hypot(this.x[j] - this.x[i], this.z[j] - this.z[i]), t = tie.get(part[i]); if (!t || d < t[2]) tie.set(part[i], [i, j, d]); }
    for (const [i, j] of tie.values()) this.join(i, j, 1.4); if (tie.size) { size = split(); main = size.indexOf(Math.max(...size)); }
    this.ok = (i) => part[i] === main; this.share = size[main] / n;
    this.blocked = blocked; this.dist = null; this.goal = null;
  }
  node(x, z) { const k = KEY(x, z); let i = this.at.get(k); if (i !== undefined) return i; i = this.x.length; this.at.set(k, i); this.x.push(x); this.z.push(z); this.l.push([]); const g = `${Math.floor(x / this.B)}|${Math.floor(z / this.B)}`; if (!this.grid.has(g)) this.grid.set(g, []); this.grid.get(g).push(i); return i; }
  join(a, b, cost) { if (a === b || this.l[a].some((e) => e[0] === b)) return; const d = Math.hypot(this.x[a] - this.x[b], this.z[a] - this.z[b]) * cost; this.l[a].push([b, d]); this.l[b].push([a, d]); }
  *around(x, z, r) { const B = this.B; for (let i = Math.floor((x - r) / B); i <= Math.floor((x + r) / B); i++) for (let j = Math.floor((z - r) / B); j <= Math.floor((z + r) / B); j++) for (const n of this.grid.get(`${i}|${j}`) || []) if (Math.hypot(this.x[n] - x, this.z[n] - z) <= r) yield n; }
  near(x, z, ok = null) { for (const r of [12, 30, 70, 160]) { let b = -1, bd = 1e9; for (const n of this.around(x, z, r)) { if (ok && !ok(n)) continue; const d = Math.hypot(this.x[n] - x, this.z[n] - z); if (d < bd) { bd = d; b = n; } } if (b >= 0) return b; } return -1; }

  // how far every corner is from the goal
  aim(x, z) {
    if (this.goal && Math.hypot(this.goal[0] - x, this.goal[1] - z) < 0.5) return this; this.goal = [x, z]; const n = this.x.length, D = this.dist = new Float64Array(n).fill(Infinity), H = [], P = []; let c = 0;
    const push = (i, d) => { let k = c++; H[k] = i; P[k] = d; while (k) { const u = (k - 1) >> 1; if (P[u] <= d) break; H[k] = H[u]; P[k] = P[u]; k = u; } H[k] = i; P[k] = d; }, pop = () => { const r = [H[0], P[0]]; const i = H[--c], d = P[c]; let k = 0; for (;;) { let s = 2 * k + 1; if (s >= c) break; if (s + 1 < c && P[s + 1] < P[s]) s++; if (P[s] >= d) break; H[k] = H[s]; P[k] = P[s]; k = s; } H[k] = i; P[k] = d; return r; };
    const s = this.near(x, z, this.ok); if (s < 0) return this; D[s] = Math.hypot(this.x[s] - x, this.z[s] - z); push(s, D[s]);
    while (c) { const [i, d] = pop(); if (d > D[i]) continue; for (const [j, w] of this.l[i]) { if (this.blocked?.(this.x[j], this.z[j])) continue; if (d + w < D[j]) { D[j] = d + w; push(j, d + w); } } }
    return this;
  }
  left(x, z) { const n = this.near(x, z, (i) => this.dist[i] < Infinity); return n < 0 ? Infinity : this.dist[n] + Math.hypot(this.x[n] - x, this.z[n] - z); }

  // the corners from here to the goal, up to `ahead` metres on
  path(x, z, ahead = Infinity) {
    let b = -1, bd = Infinity; for (const r of [14, 34, 80, 170]) { for (const n of this.around(x, z, r)) { if (!this.ok(n)) continue; const d = this.dist[n] + Math.hypot(this.x[n] - x, this.z[n] - z) * 1.6; if (d < bd) { bd = d; b = n; } } if (b >= 0) break; }
    const out = []; let w = 0; while (b >= 0 && w < ahead) { out.push([this.x[b], this.z[b]]); let nx = -1, nd = this.dist[b]; for (const [j] of this.l[b]) if (this.dist[j] < nd) { nd = this.dist[j]; nx = j; } if (nx < 0) break; w += Math.hypot(this.x[nx] - this.x[b], this.z[nx] - this.z[b]); b = nx; } return out;
  }
}
