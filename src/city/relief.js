// CINZA — the shape of bare rock. The hills are known every two metres, and between two of those
// a cliff is as smooth as an egg. Granite is not: it parts along joints into blocks as big as a
// cart, each standing a little prouder than the next, with cracks between them that hold soil.
// This lays such a skin over whatever is too steep to walk on. It only ever stands out from the
// hill, and sinks back into it well before a street, a wall or a stair.
const hash = (i, j, k) => { let n = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1440662683)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const wave = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let u = x - i, v = y - j, w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w); let s = 0; for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++) s += hash(i + a, j + b, k + c) * (a ? u : 1 - u) * (b ? v : 1 - v) * (c ? w : 1 - w); return s; };
const step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// which block a point is in, and how far it is from the crack round it
const _b = [0, 0];
function block(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let d1 = 99, d2 = 99, id = 0;
  for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (let c = k - 1; c <= k + 1; c++) { const h = hash(a, b, c), px = a + 0.2 + 0.6 * h - x, py = b + 0.2 + 0.6 * ((h * 97.13) % 1) - y, pz = c + 0.2 + 0.6 * ((h * 541.7) % 1) - z, d = px * px + py * py + pz * pz; if (d < d1) { d2 = d1; d1 = d; id = h; } else if (d < d2) d2 = d; }
  _b[0] = (id * 7919.3) % 1; _b[1] = Math.sqrt(d2) - Math.sqrt(d1); return _b;
}

// how many metres the rock stands out here, and how open it lies (cracks are dark)
const _o = [0, 0];
export function proud(x, y, z) {
  // the joints are not ruled lines
  const wx = (wave(x / 2.1, y / 2.1, z / 2.1) - 0.5) * 0.9, wy = (wave(x / 1.7 + 40, y / 1.7, z / 1.7) - 0.5) * 0.6, zone = step(0.30, 0.62, wave(x / 17, y / 17, z / 17 + 9));
  const [a, e] = block((x + wx) / 2.7, (y + wy) / 1.55, (z + wx) / 2.7), big = step(0.0, 0.20, e), n = 0.10 + 0.78 * a * a; const [c, f] = block((x - wy) / 0.95 + 31, (y + wx * 0.4) / 0.62, (z + wy) / 0.95 + 17), small = step(0.0, 0.24, f);
  _o[0] = (n * big * (0.35 + 0.65 * zone) + 0.17 * c * small * (0.4 + 0.6 * big) + (wave(x / 6, y / 6, z / 6) - 0.35) * 0.5) * (0.55 + 0.45 * zone); _o[1] = 0.42 + 0.58 * Math.min(big * 0.55 + 0.45, small * 0.35 + 0.65); return _o;
}

const N = 4;                       // pieces to a square of the hill
export class Relief {
  // `mask`: how much of the relief there is at each corner of the hill's grid, 0 to 255
  // `open`: whether anybody will ask how much sky gets in between the stones, as whoever draws them does
  constructor(land, mask, open = false) { this.land = land; this.mask = mask; this.FW = land.W * N; this.out = new Uint8Array(this.FW * land.D * N); this.gap = open && new Uint8Array(this.out.length); this.known = new Uint8Array(mask.length); }

  // Worked out once for each square, when it is first asked about: 5 mm to a step.
  square(i, j) {
    const { W, G, box } = this.land, n = j * W + i; if (this.known[n]) return; this.known[n] = 1;
    for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) { const x = box.x1 + (i + a / N) * G, z = box.z1 + (j + b / N) * G, o = proud(x, this.land.at(x, z), z), k = (j * N + b) * this.FW + i * N + a; this.out[k] = Math.max(0, Math.min(255, Math.round(o[0] * 200))); if (this.gap) this.gap[k] = Math.round(o[1] * 255); }
  }
  of(fi, fj) { this.square(Math.floor(fi / N), Math.floor(fj / N)); return fj * this.FW + fi; }

  static over(land, physics) {
    const { W, D, G, box, h } = land, mask = new Uint8Array(W * D), hard = (x, z) => { const k = land.kindAt(x, z); return k !== 3 && k !== 4; };
    for (let j = 2; j < D - 2; j++) for (let i = 2; i < W - 2; i++) {
      const n = j * W + i, g = Math.hypot(h[n + 1] - h[n - 1], h[n + W] - h[n - W]) / (2 * G); if (g < 0.9) continue; const x = box.x1 + i * G, z = box.z1 + j * G; if (hard(x, z) || land.shore(x, z) < 1.4) continue;
      let ok = true; for (let k = 0; ok && k < 8; k++) { const a = k * 0.785, c = Math.cos(a), s = Math.sin(a); if (hard(x + c * 0.9, z + s * 0.9) || hard(x + c * 1.7, z + s * 1.7) || land.flight(x + c * 1.2, z + s * 1.2, 1e4) !== null) { ok = false; break; } for (const r of [0.6, 1.3]) { const X = x + c * r, Z = z + s * r, y = land.at(X, Z); if (physics.inside(X, y + 0.4, Z) || physics.inside(X, y + 1.2, Z)) { ok = false; break; } } }
      if (ok) mask[n] = Math.round(255 * step(0.9, 1.25, g));
    }
    return new Relief(land, mask, true);
  }

  weight(x, z) { const { W, D, G, box } = this.land, m = this.mask, u = Math.max(0, Math.min(W - 1.001, (x - box.x1) / G)), v = Math.max(0, Math.min(D - 1.001, (z - box.z1) / G)), i = u | 0, j = v | 0, p = u - i, q = v - j, n = j * W + i; return ((m[n] * (1 - p) + m[n + 1] * p) * (1 - q) + (m[n + W] * (1 - p) + m[n + W + 1] * p) * q) / 255; }

  // how much higher than the hill the rock stands at this point
  rise(x, z) {
    const w = this.weight(x, z); if (w <= 0) return 0; const { W, G, box, h } = this.land, i = Math.round((x - box.x1) / G), j = Math.round((z - box.z1) / G), n = j * W + i, gx = (h[n + 1] - h[n - 1]) / (2 * G), gz = (h[n + W] - h[n - W]) / (2 * G);
    const u = ((x - box.x1) / G) * N, v = ((z - box.z1) / G) * N, a = Math.floor(u), b = Math.floor(v), p = u - a, q = v - b, O = this.out, d = ((O[this.of(a, b)] * (1 - p) + O[this.of(a + 1, b)] * p) * (1 - q) + (O[this.of(a, b + 1)] * (1 - p) + O[this.of(a + 1, b + 1)] * p) * q) / 200 * w - 0.05;
    return Math.max(0, d * Math.hypot(1, gx, gz));
  }

  // the skin over one tile of ground, added to what that tile is made of
  tile(I, J, w, d, p, n, idx) {
    const { W, G, box, h } = this.land, m = this.mask, id = new Map(), first = p.length / 3, at = [], FW = W * N, sum = [];
    const slope = (i, j) => { const k = j * W + i; return [-(h[k + 1] - h[k - 1]) / (2 * G), -(h[k + W] - h[k - W]) / (2 * G)]; };
    const V = (fi, fj) => {
      const key = fj * FW + fi; let v = id.get(key); if (v !== undefined) return v; id.set(key, v = first + at.length);
      const x = box.x1 + (fi * G) / N, z = box.z1 + (fj * G) / N, y = this.land.at(x, z), i = Math.floor(fi / N), j = Math.floor(fj / N), a = fi / N - i, b = fj / N - j, q = [slope(i, j), slope(i + 1, j), slope(i, j + 1), slope(i + 1, j + 1)], S = [0, 1].map((c) => (q[0][c] * (1 - a) + q[1][c] * a) * (1 - b) + (q[2][c] * (1 - a) + q[3][c] * a) * b), l = Math.hypot(S[0], 1, S[1]), k = this.weight(x, z);
      const c = this.of(fi, fj), o = this.out[c] / 200, open = this.gap[c] / 255, t = o * k - 0.05; p.push(x + (S[0] / l) * t, y + t / l, z + (S[1] / l) * t); n.push(0, 0, 0); at.push(t); sum.push(1 - (1 - open) * k); return v;
    };
    for (let j = J; j < J + d; j++) for (let i = I; i < I + w; i++) {
      const k = j * W + i; if (!(m[k] | m[k + 1] | m[k + W] | m[k + W + 1])) continue;
      for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) { const A = V(i * N + a, j * N + b), B = V(i * N + a, j * N + b + 1), C = V(i * N + a + 1, j * N + b), E = V(i * N + a + 1, j * N + b + 1), up = (...q) => q.some((v) => at[v - first] > 0); if (up(A, B, C)) idx.push(A, B, C); if (up(C, B, E)) idx.push(C, B, E); }
    }
    // Which way each corner faces, from what meets there. Its length says how open it lies.
    for (let k = 0; k < idx.length; k += 3) { const a = idx[k] * 3, b = idx[k + 1] * 3, c = idx[k + 2] * 3; if (idx[k] < first) continue; const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const q of [a, b, c]) { n[q] += x; n[q + 1] += y; n[q + 2] += z; } }
    for (let v = 0; v < at.length; v++) { const q = (first + v) * 3, l = Math.hypot(n[q], n[q + 1], n[q + 2]) || 1, s = l === 1 && !n[q] ? 0 : sum[v] / l; if (!s) { n[q + 1] = 1; continue; } n[q] *= s; n[q + 1] *= s; n[q + 2] *= s; }
    return at.length;
  }
}
