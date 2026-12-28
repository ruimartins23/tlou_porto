// CINZA — what climbs. Eight years without a pair of shears: ivy up the retaining walls and the
// corners of empty houses, bindweed with its violet trumpets over whole hillsides, brambles in
// heaps, ferns in every joint that stays damp. All of it is laid out of one sheet of sixteen
// pictures (tools/wild.mjs) and drawn by the workers that build the city, a square at a time.
const frac = (n) => n - Math.floor(n), dot = (i, j) => frac(Math.sin(i * 127.1 + j * 311.7) * 43758.5453);
const noise = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (dot(i, j) * (1 - a) + dot(i + 1, j) * a) * (1 - b) + (dot(i, j + 1) * (1 - a) + dot(i + 1, j + 1) * a) * b; };
const rng = (s) => { s = (Math.abs(Math.floor(s)) % 2147483646) + 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
const step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export const IVY = 0, TURNING = 1, BINDWEED = 2, BRAMBLE = 3, HANG = [4, 5, 6], CANES = 7, FERN = [8, 9], NETTLE = 10, WILLOW = 11, BROOM = 12, BUSH = 13, DOCK = 14, SORREL = 15;

// How thick it grows at a point of a hillside, and which of the three has won there.
export function cover(x, y, z) {
  const a = noise(x / 15 + y / 11, z / 15 + 7) * 0.52 + noise(x / 5.3, z / 5.3 + y / 4) * 0.33 + noise(x / 1.9 + y / 1.6, z / 1.9) * 0.15, b = noise(x / 41 + 5, z / 41) * 0.75 + noise(x / 9 + 2, z / 9 + y / 9) * 0.25;
  return [step(0.455, 0.545, a), b < 0.44 ? IVY : b < 0.62 ? BINDWEED : BRAMBLE];
}
const pick = (kind, r) => (kind === IVY ? (r < 0.72 ? IVY : TURNING) : r < 0.9 ? kind : IVY);

// how bright each stands: the pictures were lit from all round, and leaves are darker than they look
const TONE = [[0.62, 0.62, 0.60], [0.68, 0.64, 0.58], [0.92, 0.98, 0.86], [1.05, 1.12, 1.0], [0.62, 0.62, 0.60], [0.66, 0.64, 0.58], [0.92, 0.98, 0.86], [1.0, 1.06, 0.95], [0.72, 0.78, 0.62], [0.72, 0.78, 0.62], [0.72, 0.78, 0.64], [0.75, 0.8, 0.7], [1.5, 1.5, 1.2], [1.05, 1.1, 0.95], [1.0, 1.05, 0.9], [0.9, 0.95, 0.85]];
const tone = (cell, k, r) => { const t = TONE[cell], w = (r() - 0.5) * 0.14; return [t[0] * k * (1 + w), t[1] * k, t[2] * k * (1 - w)]; };

export class Creep {
  // `mat`: what it is drawn with; `bank`: for every corner of the hills, how far open ground goes on round it
  constructor(land, relief, bank, mat) { this.land = land; this.relief = relief; this.bank = bank; this.mat = mat; }
  skin(x, z) { return this.land.at(x, z) + (this.relief ? this.relief.rise(x, z) : 0); }

  // a piece of cloth nu by nv, corners row by row from the bottom left. A normal shorter than one says how far that corner gives in the wind
  weave(q, P, N, cell, cl, nu, nv, rows = null, flip = false) {
    const k = q._bucket(this.mat, P[0], P[2], true), base = k.p.length / 3, U = (cell % 4) / 4, V = 1 - (Math.floor(cell / 4) + 1) / 4, e = 0.002;
    for (let i = 0; i < P.length; i++) { k.p.push(P[i]); k.n.push(N[i]); }
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = i / nu, b = rows ? rows[j] : j / nv; k.uv.push(U + e + (0.25 - 2 * e) * (flip ? 1 - a : a), V + e + (0.25 - 2 * e) * b); k.c.push(cl[0], cl[1], cl[2]); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i, b = a + nu + 1; k.i.push(a, a + 1, b + 1, a, b + 1, b); }
  }

  // which way is along the face and which is up it
  frame(n, roll) {
    let a = Math.hypot(n[0], n[2]) > 0.06 ? unit([n[2], 0, -n[0]]) : [1, 0, 0]; const b = cross(n, a), c = Math.cos(roll), s = Math.sin(roll);
    return [[a[0] * c + b[0] * s, a[1] * c + b[1] * s, a[2] * c + b[2] * s], [b[0] * c - a[0] * s, b[1] * c - a[1] * s, b[2] * c - a[2] * s]];
  }

  // A mat on something flat or nearly: thicker in the middle than at the rim. `s`: half its width
  pad(q, p, n, s, cell, roll, cl, puff = 0.12, m = 2, flip = false) {
    const [a, b] = this.frame(n, roll), P = [], N = [];
    for (let j = 0; j <= m; j++) for (let i = 0; i <= m; i++) {
      const u = (i / m) * 2 - 1, v = (j / m) * 2 - 1, r = (u * u + v * v) / 2, d = m > 1 ? puff * (1 - r) - 0.05 * r : puff * 0.5; for (let c = 0; c < 3; c++) P.push(p[c] + (a[c] * u + b[c] * v) * s + n[c] * d);
      const w = unit([0, 1, 2].map((c) => n[c] + (a[c] * u + b[c] * v) * 0.42)); N.push(w[0], w[1], w[2]);
    }
    this.weave(q, P, N, cell, cl, m, m, null, flip);
  }

  // the same laid over the shape of the hill, block by block
  drape(q, x, z, s, cell, roll, cl, lift = 0.1, m = 3, flip = false) {
    const L = this.land, e = 1.1, gx = (L.at(x + e, z) - L.at(x - e, z)) / (2 * e), gz = (L.at(x, z + e) - L.at(x, z - e)) / (2 * e), n = unit([-gx, 1, -gz]), [a, b] = this.frame(n, roll), y = this.skin(x, z), P = [], N = [], w = m + 1;
    for (let j = 0; j <= m; j++) for (let i = 0; i <= m; i++) {
      const u = (i / m) * 2 - 1, v = (j / m) * 2 - 1, X = x + (a[0] * u + b[0] * v) * s, Y = y + (a[1] * u + b[1] * v) * s, Z = z + (a[2] * u + b[2] * v) * s, h = Math.max(-0.75 * s, Math.min(0.75 * s, (this.skin(X, Z) - Y) * n[1])), d = h + lift * (1.05 - 0.45 * (u * u + v * v));
      P.push(X + n[0] * d, Y + n[1] * d, Z + n[2] * d);
    }
    const at = (i, j) => { const k = (Math.max(0, Math.min(m, j)) * w + Math.max(0, Math.min(m, i))) * 3; return [P[k], P[k + 1], P[k + 2]]; }, less = (p, o) => [p[0] - o[0], p[1] - o[1], p[2] - o[2]];
    for (let j = 0; j <= m; j++) for (let i = 0; i <= m; i++) { const g = unit(cross(less(at(i + 1, j), at(i - 1, j)), less(at(i, j + 1), at(i, j - 1)))), u = (i / m) * 2 - 1, v = (j / m) * 2 - 1, f = unit([0, 1, 2].map((c) => n[c] * 0.6 + g[c] * 0.5 + (a[c] * u + b[c] * v) * 0.24)); N.push(f[0], f[1], f[2]); }
    this.weave(q, P, N, cell, cl, m, m, null, flip);
  }

  // A curtain over an edge. `p`: the edge; U along it, F out from it; w wide and h long
  hang(q, p, U, F, w, h, cell, cl, out = 0.06, flip = false) {
    const rows = [[out + 0.02, -h, 0.2], [out + 0.12, -h * 0.55, 0.08], [out + 0.07, -0.05, 0], [-0.26, 0.05, 0]], len = [h * 0.45, h * 0.52, 0.32], all = len[0] + len[1] + len[2], vs = [0, len[0] / all, (len[0] + len[1]) / all, 1], P = [], N = [];
    rows.forEach(([d, y, give], j) => { for (let i = 0; i <= 2; i++) { const u = i - 1, o = d + (1 - u * u) * 0.05; P.push(p[0] + U[0] * u * w / 2 + F[0] * o, p[1] + y, p[2] + U[2] * u * w / 2 + F[2] * o); const n = unit([F[0] + U[0] * u * 0.35, j === 3 ? 2.2 : j === 2 ? 0.7 : 0.12, F[2] + U[2] * u * 0.35]), l = 1 - give; N.push(n[0] * l, n[1] * l, n[2] * l); } });
    this.weave(q, P, N, cell, cl, 2, 3, vs, flip);
  }

  // Something with a stalk: two or three pictures of it, crossed.
  stand(q, x, y, z, w, h, cell, turn, cl, n = 2, lean = [0, 0]) {
    for (let k = 0; k < n; k++) { const t = turn + (k * Math.PI) / n, e = Math.cos(t) * w / 2, f = Math.sin(t) * w / 2, g = 1 - Math.min(0.4, h * 0.2), up = unit([0.0, 1, 0]), A = unit([-e / w * 1.5, 0.75, -f / w * 1.5]), B = unit([e / w * 1.5, 0.75, f / w * 1.5]); this.weave(q, [x - e, y, z - f, x + e, y, z + f, x - e + lean[0], y + h, z - f + lean[1], x + e + lean[0], y + h, z + f + lean[1]], [...A, ...B, (A[0] + up[0]) * 0.5 * g, (A[1] + up[1]) * 0.5 * g, (A[2] + up[2]) * 0.5 * g, (B[0] + up[0]) * 0.5 * g, (B[1] + up[1]) * 0.5 * g, (B[2] + up[2]) * 0.5 * g], cell, cl, 1, 1, null, k & 1); }
  }

  // Brambles pile up on themselves: a heap with a skin of leaves and canes arching out of it.
  heap(q, x, z, R, H, kind, r, near) {
    const y = this.land.at(x, z); if (!near) { for (let k = 0; k < 3; k++) { const a = r() * 6.28, n = unit([Math.cos(a) * 0.8, 0.8, Math.sin(a) * 0.8]); this.pad(q, [x + n[0] * R * 0.55, y + H * 0.5, z + n[2] * R * 0.55], n, Math.max(R, H) * 0.95, pick(kind, r()), r() * 0.8 - 0.4, tone(kind, 0.85, r), 0.1, 1); } return; }
    const n = Math.round(7 + 13 * R * Math.max(R, H));
    for (let k = 0; k < n; k++) { const a = r() * 6.283, c = 0.05 + 0.95 * r(), s = Math.sqrt(1 - c * c), d = 0.78 + r() * 0.24, p = [x + Math.cos(a) * s * R * d, 0, z + Math.sin(a) * s * R * d]; p[1] = this.land.at(p[0], p[2]) + c * H * d; const e = unit([Math.cos(a) * s / R, c / H + 0.12, Math.sin(a) * s / R]), g = 0.55 + 0.45 * c, cell = pick(kind, r()); this.pad(q, p, unit([e[0] + (r() - 0.5) * 0.5, e[1] + (r() - 0.5) * 0.3, e[2] + (r() - 0.5) * 0.5]), 0.36 + r() * 0.26, cell, (r() - 0.5) * 1.6, tone(cell, g * (0.85 + r() * 0.25), r), 0.1, 2, r() < 0.5); }
    if (kind === BRAMBLE) for (let k = 0, m = 3 + Math.round(R * 4); k < m; k++) { const a = r() * 6.283, d = 0.35 + r() * 0.65, X = x + Math.cos(a) * R * d, Z = z + Math.sin(a) * R * d; this.stand(q, X, this.land.at(X, Z) - 0.05, Z, 0.9 + r() * 0.5, H * (0.75 + r() * 0.5), CANES, r() * 3.14, tone(CANES, 0.8 + r() * 0.3, r), 1, [Math.cos(a) * 0.3, Math.sin(a) * 0.3]); }
  }

  // Two metres by two of a hillside.
  plot(q, i, j, near) {
    const L = this.land, { W, G, box, h } = L, B = this.bank, n = j * W + i, b = Math.min(B[n], B[n + 1], B[n + W], B[n + W + 1]) / 32; if (!b) return;
    const x = box.x1 + (i + 0.5) * G, z = box.z1 + (j + 0.5) * G, gx = (h[n + 1] - h[n] + h[n + W + 1] - h[n + W]) / (2 * G), gz = (h[n + W] - h[n] + h[n + W + 1] - h[n + 1]) / (2 * G), g = Math.hypot(gx, gz), y = L.at(x, z), r = rng(i * 7919 + j * 104729 + 13), [k0, kind] = cover(x, y, z), area = 4 * Math.hypot(1, g);
    // it likes a bank, and has only begun on what lies level
    const k = k0 * step(0.36, 0.7, g + (b > 3 ? 0.06 : 0));
    if (!near) { if (k > 0.5) { const s = 1.45 + r() * 0.35, cell = pick(kind, r()); this.drape(q, x + r() - 0.5, z + r() - 0.5, s, cell, (r() - 0.5) * 0.9, tone(cell, 0.92 + r() * 0.2, r), 0.12, 1, r() < 0.5); } return; }
    const X = () => x + (r() - 0.5) * G, thick = area * (0.35 + 1.15 * k), many = k < 0.06 ? 0 : Math.floor(thick * k + r());
    for (let m = 0; m < many; m++) { const px = X(), pz = z + (r() - 0.5) * G, cell = pick(kind, r()), edge = Math.min(1, b / 1.2), s = (0.6 + r() * 0.34) * (0.55 + 0.45 * edge); this.drape(q, px, pz, s, cell, (r() - 0.5) * 1.3, tone(cell, 0.82 + r() * 0.32, r), (kind === IVY ? 0.05 : 0.09) + r() * 0.1, 3, r() < 0.5); }
    // canes and seedlings that stand up out of the carpet
    if (k > 0.5 && b > 0.8 && r() < 0.2) { const px = X(), pz = z + (r() - 0.5) * G, c = kind === BRAMBLE ? CANES : r() < 0.5 ? WILLOW : BROOM, t = 0.7 + r() * 0.7; this.stand(q, px, this.skin(px, pz) - 0.1, pz, t * 0.95, t, c, r() * 3.14, tone(c, 0.8 + r() * 0.3, r), 2, [gx * -0.12, gz * -0.12]); }
    if (k > 0.35) return;
    // bare rock: something in the cracks
    const m = g > 0.8 ? 0.34 : g > 0.3 ? 0.3 : b < 1.6 ? 0.16 : 0.035; if (r() < m * area / 5) {
      const px = X(), pz = z + (r() - 0.5) * G, a = r(), y0 = this.skin(px, pz) - 0.04; if (g > 0.8) { const c = a < 0.62 ? FERN[Math.floor(r() * 2)] : a < 0.82 ? BROOM : WILLOW, t = c > 9 ? 0.5 + r() * 0.6 : 0.42 + r() * 0.45; this.stand(q, px, y0, pz, c > 9 ? t * 0.95 : t * 1.25, t, c, r() * 3.14, tone(c, 0.85 + r() * 0.3, r), 2, [gx * -0.08, gz * -0.08]); }
      else if (a < 0.34) this.drape(q, px, pz, 0.3 + r() * 0.26, DOCK, r() * 6.28, tone(DOCK, 0.85 + r() * 0.3, r), 0.09, 2); else if (a < 0.62) { const t = 0.55 + r() * 0.5; this.stand(q, px, y0, pz, t, t, NETTLE, r() * 3.14, tone(NETTLE, 0.85 + r() * 0.25, r), 2); if (r() < 0.6) this.stand(q, px + r() - 0.5, this.skin(px, pz) - 0.05, pz + r() - 0.5, t * 0.9, t * 0.8, NETTLE, r() * 3.14, tone(NETTLE, 0.8 + r() * 0.25, r), 2); } else if (a < 0.84) { const t = 0.4 + r() * 0.35; this.stand(q, px, y0, pz, t * 1.3, t, FERN[Math.floor(r() * 2)], r() * 3.14, tone(FERN[0], 0.85 + r() * 0.3, r), 3); } else { const t = 0.5 + r() * 0.3; this.stand(q, px, y0, pz, t, t * 0.75, SORREL, r() * 3.14, tone(SORREL, 0.9 + r() * 0.2, r), 2); }
    }
  }

  // Everything on one square of the city, `T` metres wide.
  field(q, tx, tz, T, near) {
    if (!this.bank) return; const { W, D, G, box } = this.land, i1 = Math.max(0, Math.ceil((tx * T - box.x1) / G - 0.5)), i2 = Math.min(W - 2, Math.ceil(((tx + 1) * T - box.x1) / G - 0.5) - 1), j1 = Math.max(0, Math.ceil((tz * T - box.z1) / G - 0.5)), j2 = Math.min(D - 2, Math.ceil(((tz + 1) * T - box.z1) / G - 0.5) - 1);
    for (let j = j1; j <= j2; j++) for (let i = i1; i <= i2; i++) this.plot(q, i, j, near);
  }

  // The floor of a house with no roof: `spot` finds a place inside it, so far from its walls
  yard(q, spot, y, area, r, near) {
    const kind = [IVY, BRAMBLE, BINDWEED, BRAMBLE][Math.floor(r() * 4)], n = near ? Math.min(260, area * 0.62) : Math.min(70, area * 0.13);
    for (let k = 0; k < n; k++) { const s = spot(near ? 0.3 : 0.9); if (!s) break; const cell = pick(r() < 0.75 ? kind : IVY, r()), h = near ? 0.05 + r() * r() * 0.5 : 0.2; this.pad(q, [s[0], y + h, s[1]], unit([(r() - 0.5) * 0.6, 1, (r() - 0.5) * 0.6]), near ? 0.5 + r() * 0.45 : 1.3 + r() * 0.5, cell, r() * 6.28, tone(cell, 0.72 + r() * 0.35, r), 0.2, near ? 2 : 1, r() < 0.5); }
    if (near) for (let k = 0, m = Math.min(40, area * 0.1); k < m; k++) { const s = spot(0.5); if (!s) break; const c = [CANES, NETTLE, BROOM, WILLOW, FERN[0], CANES][Math.floor(r() * 6)], t = 0.6 + r() * 0.8; this.stand(q, s[0], y, s[1], t, t, c, r() * 3.14, tone(c, 0.75 + r() * 0.3, r), 2); }
  }

  // on an outcrop: where, and which way the stone faces there, was worked out when it was set down
  rock(q, [x, y, z, nx, ny, nz, s, seed], near) { const r = rng(seed * 7919 + 3), [, kind] = cover(x, y, z), cell = pick(kind, r()); this.pad(q, [x, y, z], [nx, ny, nz], s * (near ? 1 : 1.25), cell, (r() - 0.5) * 1.2, tone(cell, 0.84 + r() * 0.3, r), 0.13, near ? 2 : 1, r() < 0.5); }

  // A retaining wall: over the top of it from whatever is behind, and up it from the foot. `skip`: the sides somebody wrote on
  wall(q, w, near, skip) {
    const ux = (w.x2 - w.x1) / w.L, uz = (w.z2 - w.z1) / w.L, x = (w.x1 + w.x2) / 2, z = (w.z1 + w.z2) / 2, wild = noise(x / 27 + 3, z / 27) * 0.65 + noise(x / 7, z / 7 + 4) * 0.35; if (wild < 0.47) return; const thick = step(0.47, 0.62, wild), U = [ux, 0, uz], L = this.land;
    for (const s of [-1, 1]) {
      if (skip & (s < 0 ? 1 : 2)) continue; const F = [-uz * s, 0, ux * s], foot = Math.min(L.at(x + F[0] * 0.9, z + F[2] * 0.9), L.at(w.x1 + F[0] * 0.9, w.z1 + F[2] * 0.9), L.at(w.x2 + F[0] * 0.9, w.z2 + F[2] * 0.9)), H = w.y2 - foot; if (H < 0.9) continue;
      const r = rng(w.x1 * 41 + w.z1 * 23 + s * 5), kind = noise(x / 40 + 9, z / 40) < 0.55 ? IVY : BINDWEED, at = (u, y, d) => [x + ux * u + F[0] * (w.t / 2 + d), y, z + uz * u + F[2] * (w.t / 2 + d)], V = [-ux, 0, -uz];
      if (!near) { for (let u = -w.L / 2 + 0.9; u < w.L / 2; u += 1.8) { if (r() > thick) continue; const h = Math.min(H * 0.95, 1.2 + r() * 1.8), c = kind === IVY ? 4 : 6; this.hang(q, at(u, w.y2, 0), U, F, 2.3, h, c, tone(c, 0.9, r), 0.08, r() < 0.5); if (H > 3 && r() < thick * 0.7) this.pad(q, at(u, foot + H * (0.2 + r() * 0.4), 0.08), F, 1.1 + r() * 0.5, kind, (r() - 0.5) * 0.6, tone(kind, 0.85, r), 0.1, 1); } continue; }
      for (let u = -w.L / 2 + 0.3; u < w.L / 2; u += 0.62) { if (r() > 0.25 + thick * 0.8) continue; const c = kind === IVY ? HANG[r() < 0.6 ? 0 : 1] : HANG[r() < 0.85 ? 2 : 0], h = Math.min(H * 0.96, (0.7 + r() * 1.5) * (0.6 + 0.6 * thick)); this.hang(q, at(u + (r() - 0.5) * 0.3, w.y2 + 0.01, 0.05), U, F, 0.95 + r() * 0.45, h, c, tone(c, 0.82 + r() * 0.3, r), 0.02 + r() * 0.05, r() < 0.5); }
      // up from the foot, thinner the higher
      const n = Math.round(w.L * H * 1.5 * thick); for (let k = 0; k < n; k++) { const u = (r() - 0.5) * w.L, v = r() ** 1.2 * H, g = noise((x + ux * u) / 2.3 + s * 3, v / 1.9 + z / 7) + (1 - v / H) * 0.18 * thick; if (g < 0.56 - thick * 0.12) continue; const cell = pick(kind, r()); this.pad(q, at(u, Math.min(w.y2 - 0.3, foot + 0.1 + v), 0.03), F, 0.36 + r() * 0.24, cell, (r() - 0.5) * 1.1, tone(cell, 0.78 + r() * 0.34, r), 0.09, 2, r() < 0.5); }
      for (let k = 0, m = w.L * 0.45; k < m; k++) if (r() < 0.45) { const u = (r() - 0.5) * w.L, t = 0.3 + r() * 0.32, p = at(u, 0, 0.12 + r() * 0.1), c = r() < 0.7 ? FERN[Math.floor(r() * 2)] : NETTLE; this.stand(q, p[0], L.at(p[0], p[2]) - 0.03, p[2], t * 1.3, t, c, r() * 3.14, tone(c, 0.8 + r() * 0.3, r), 2); }
    }
  }

  zone(x, z) { return step(0.42, 0.66, noise(x / 58 + 21, z / 58) * 0.7 + noise(x / 17, z / 17 + 6) * 0.3); }

  // Up the corner of a house nobody has lived in. `F`: the wall; it starts at u0 on the pavement and spreads as it climbs.
  climb(q, F, L, H, base, r, near, left) {
    const u0 = left ? Math.min(L * 0.3, 0.3 + r() * 1.1) : Math.max(L * 0.7, L - 0.3 - r() * 1.1), top = base + (H - base) * (0.42 + r() * 0.62), kind = r() < 0.8 ? IVY : BINDWEED, wide = Math.min(L, 1.5 + r() * 3.2), sx = r() * 90, dv = near ? 0.42 : 1.15, du = near ? 0.46 : 1.25; let last = 0;
    for (let v = base + 0.1; v < Math.min(top, H - 0.1); v += dv) {
      const t = (v - base) / (top - base), half = 0.32 + (wide * 0.62 - 0.32) * Math.min(1, t * 1.7) ** 1.3 * (1 - step(0.7, 1, t) * 0.75), lean = (noise(v / 2.6 + sx, 3) - 0.5) * 1.6 * Math.min(1, t * 2); last = v;
      for (let u = u0 + lean - half; u <= u0 + lean + half; u += du) {
        const X = u + (r() - 0.5) * du * 0.8, Y = v + (r() - 0.5) * dv * 0.8, e = 1 - Math.abs(X - u0 - lean) / (half + 0.01); if (X < 0.12 || X > L - 0.12 || noise(X / 1.35 + sx, Y / 1.35) * 0.9 + e * 0.55 + (1 - t) * 0.12 < 0.52) continue;
        const cell = pick(kind, r()), n = unit([F.n[0], 0.04, F.n[2]]); this.pad(q, F.at(X, Y, near ? 0.05 + r() * 0.07 : 0.12), n, near ? Math.min(0.62, 0.34 + r() * 0.26) : 0.95 + r() * 0.25, cell, (r() - 0.5) * 1.2, tone(cell, 0.76 + r() * 0.34, r), 0.1, near ? 2 : 1, r() < 0.5);
      }
    }
    // the wood of it, as thick as a wrist at the pavement
    return [u0, last];
  }
}
