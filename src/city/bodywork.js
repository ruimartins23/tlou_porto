// CINZA — three cars, drawn the way a coachbuilder would: an outline seen from above, how the sides lean in as they go
// up, a deck, a cabin, a roof. A small hatchback, a tall one with a door at the back, and a saloon.
//
// x runs to the nose, y up, z to the right, in metres; the ground is at 0. Every point carries what it is made of.
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const WHEELS = [-1.10, 1.17], AXLE = 0.262, ARCH = 0.335;

export const KIND = { paint: 0, trim: 1, chrome: 2, lamp: 3, red: 4, amber: 5, grille: 6, cloth: 7, under: 8, tyre: 9, rim: 10, plate: 11, sign: 12, seam: 13 };
// colour, how rough, how much of a metal
const LOOK = {
  paint: [1, 1, 1, 0.4, 0], trim: [0.030, 0.030, 0.032, 0.7, 0], chrome: [0.60, 0.60, 0.58, 0.24, 1], lamp: [0.42, 0.44, 0.43, 0.12, 0], red: [0.24, 0.014, 0.012, 0.2, 0], amber: [0.42, 0.14, 0.016, 0.2, 0], grille: [0.030, 0.030, 0.032, 0.6, 0],
  cloth: [0.070, 0.058, 0.046, 0.95, 0], under: [0.016, 0.015, 0.014, 0.95, 0], tyre: [0.032, 0.031, 0.030, 0.93, 0], rim: [1, 1, 1, 0.8, 0.5], plate: [1, 1, 1, 0.5, 0], sign: [1, 1, 1, 0.4, 0], seam: [0.010, 0.010, 0.010, 0.9, 0],
};

// a smooth line through [x, y] pairs that never swings past them
function curve(pts) {
  const n = pts.length, X = pts.map((p) => p[0]), Y = pts.map((p) => p[1]), d = [], m = [];
  for (let i = 0; i + 1 < n; i++) d.push((Y[i + 1] - Y[i]) / (X[i + 1] - X[i]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]));
  return (x) => { if (x <= X[0]) return Y[0]; if (x >= X[n - 1]) return Y[n - 1]; let i = 0; while (x > X[i + 1]) i++; const h = X[i + 1] - X[i], t = (x - X[i]) / h, a = t * t, b = a * t; return Y[i] * (2 * b - 3 * a + 1) + m[i] * h * (b - 2 * a + t) + Y[i + 1] * (3 * a - 2 * b) + m[i + 1] * h * (b - a); };
}

const LEAN = curve([[0, 0.052], [0.06, 0.018], [0.25, 0.002], [0.5, 0], [0.75, 0.006], [0.9, 0.02], [0.965, 0.036], [1, 0.058]]);
export const STYLES = {
  hatch: {
    xr: -1.80, xf: 1.80, W: 0.78, rr: 0.15, rf: 0.20, bowR: 0.05, bowF: 0.09, nr: -0.95, nf: 0.95, thinR: 0.05, thinF: 0.085, sill: 0.20, crown: 0.04,
    edge: curve([[-1.85, 0.885], [-1.0, 0.925], [0, 0.915], [0.9, 0.885], [1.35, 0.815], [1.65, 0.725], [1.85, 0.675]]), rakeF: curve([[0, 0.05], [0.25, 0], [0.55, 0.005], [1, 0.075]]), rakeR: curve([[0, 0.06], [0.2, 0], [0.6, 0.006], [1, 0.05]]),
    cabin: { x: [-1.72, 0.93], X: [-1.36, 0.14], G: 0.728, g: 0.575, r: 0.11, R: 0.12, bow: [0.05, 0.085], roof: curve([[-1.4, 1.350], [-1.1, 1.392], [-0.5, 1.415], [0, 1.392], [0.2, 1.368]]), side: [[0.05, 0.375], [0.425, 0.945]] },
    doors: [-0.46, 0.60], boot: null, bumper: { kind: 'trim', y: [0.315, 0.50], out: 0.062 }, lamps: 'square', tail: [0.60, 0.83], cap: [-1.36, 0.76],
  },
  tall: {
    xr: -1.78, xf: 1.74, W: 0.765, rr: 0.12, rf: 0.19, bowR: 0.03, bowF: 0.07, nr: -1.0, nf: 0.80, thinR: 0.035, thinF: 0.11, sill: 0.22, crown: 0.075,
    edge: curve([[-1.85, 0.955], [-1.0, 0.965], [0, 0.955], [0.75, 0.93], [1.2, 0.885], [1.55, 0.82], [1.78, 0.775]]), rakeF: curve([[0, 0.05], [0.25, 0], [0.6, 0], [1, 0.045]]), rakeR: curve([[0, 0.05], [0.2, 0], [1, 0.035]]),
    cabin: { x: [-1.73, 0.80], X: [-1.55, 0.33], G: 0.712, g: 0.590, r: 0.10, R: 0.12, bow: [0.03, 0.06], roof: curve([[-1.6, 1.435], [-1.3, 1.472], [-0.6, 1.488], [0.1, 1.468], [0.4, 1.440]]), side: [[0.05, 0.30], [0.335, 0.635], [0.67, 0.955]] },
    doors: [-0.98, -0.16, 0.60], boot: null, bumper: { kind: 'chrome', y: [0.375, 0.465], out: 0.085 }, lamps: 'round', tail: [0.62, 0.86], cap: [-1.40, 0.80],
  },
  saloon: {
    xr: -1.84, xf: 1.82, W: 0.785, rr: 0.14, rf: 0.17, bowR: 0.045, bowF: 0.06, nr: -1.0, nf: 1.0, thinR: 0.06, thinF: 0.06, sill: 0.20, crown: 0.035,
    edge: curve([[-1.85, 0.850], [-1.4, 0.890], [-0.9, 0.915], [0, 0.910], [0.9, 0.890], [1.4, 0.845], [1.70, 0.790], [1.85, 0.765]]), rakeF: curve([[0, 0.05], [0.25, 0], [0.6, 0], [1, 0.03]]), rakeR: curve([[0, 0.05], [0.2, 0], [0.7, 0.004], [1, 0.045]]),
    cabin: { x: [-1.20, 0.92], X: [-0.74, 0.20], G: 0.732, g: 0.580, r: 0.10, R: 0.12, bow: [0.07, 0.08], roof: curve([[-0.8, 1.335], [-0.5, 1.372], [-0.2, 1.385], [0.05, 1.372], [0.25, 1.345]]), side: [[0.07, 0.435], [0.475, 0.945]] },
    doors: [-1.02, -0.20, 0.60], boot: -1.12, bumper: { kind: 'chrome', y: [0.36, 0.47], out: 0.085 }, lamps: 'round', tail: [0.56, 0.74], cap: [-1.45, 0.72],
  },
};

class Kit {
  constructor() { this.p = []; this.n = []; this.l = []; this.u = []; this.i = []; }

  // Rows of points as one skin, smooth within itself. `kind(r, c)`: what each field is made of, null for a hole. Seen from
  // outside the columns run to the right and the rows up. Whatever is on the right-hand side is there on the left as well.
  skin(P, kind, { mirror = true, flat = false, uv = null, id = null } = {}) {
    const R = P.length, C = P[0].length, N = Array.from({ length: R * C }, () => [0, 0, 0]), at = (r, c) => P[r][c];
    for (let r = 0; r + 1 < R; r++) for (let c = 0; c + 1 < C; c++) {
      const a = at(r, c), b = at(r, c + 1), d = at(r + 1, c + 1), e = at(r + 1, c), u = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], v = [e[0] - b[0], e[1] - b[1], e[2] - b[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      for (const k of [r * C + c, r * C + c + 1, (r + 1) * C + c + 1, (r + 1) * C + c]) for (let i = 0; i < 3; i++) N[k][i] += n[i];
    }
    const joined = Math.hypot(...[0, 1, 2].map((i) => P[0][0][i] - P[0][C - 1][i])) < 1e-6 && C > 3; if (joined) for (let r = 0; r < R; r++) { const a = N[r * C], b = N[r * C + C - 1]; for (let i = 0; i < 3; i++) a[i] = b[i] = a[i] + b[i]; }
    for (let k = 0; k < N.length; k++) { if (mirror && Math.abs(P[(k / C) | 0][k % C][2]) < 1e-5) N[k][2] = 0; const l = Math.hypot(...N[k]) || 1; for (let i = 0; i < 3; i++) N[k][i] /= l; }
    for (const s of mirror ? [1, -1] : [1]) {
      const seen = new Map(), put = (r, c, k) => { const key = `${k}|${r}|${c}`; let v = seen.get(key); if (v !== undefined) return v; seen.set(key, v = this.p.length / 3); const [x, y, z] = at(r, c), n = N[r * C + c], L = LOOK[k]; this.p.push(x, y, z * s); this.n.push(n[0], n[1], n[2] * s); this.l.push(L[0], L[1], L[2], id === null ? KIND[k] : id + (s < 0 ? 10 : 0)); const t = uv?.(r, c); this.u.push(...(t || [L[3], L[4]])); return v; };
      for (let r = 0; r + 1 < R; r++) for (let c = 0; c + 1 < C; c++) { const k = kind(r, c); if (!k) continue; const [a, b, d, e] = [[r, c], [r, c + 1], [r + 1, c + 1], [r + 1, c]].map(([i, j]) => put(i, j, k)); if (s > 0) this.i.push(a, b, d, a, d, e); else this.i.push(a, d, b, a, e, d); }
    }
    return this;
  }

  // a cushion: a box with everything rounded off
  pod(x, y, z, a, b, c, kind, { tip = 0, sq = 0.45, n = 8, m = 5, mirror = true, uv = null } = {}) {
    const pw = (v) => Math.sign(v) * Math.abs(v) ** sq, ct = Math.cos(tip), st = Math.sin(tip), P = Array.from({ length: m + 1 }, (_, r) => Array.from({ length: n + 1 }, (_, q) => { const e = -Math.PI / 2 + (r / m) * Math.PI, f = -(((q % n) + 0.5) / n) * 2 * Math.PI, X = a * pw(Math.cos(e)) * pw(Math.cos(f)), Y = b * pw(Math.sin(e)), Z = c * pw(Math.cos(e)) * pw(Math.sin(f)); return [x + X * ct - Y * st, y + X * st + Y * ct, z + Z]; }));
    return this.skin(P, () => kind, { mirror, uv: uv && ((r, q) => uv(P[r][q])) });
  }
}

// `lod` 0: whatever can be made out from beside it, 1: from across the street, 2: from the end of it.
export function bodywork(name, lod, rim) {
  const S = STYLES[name], K = new Kit(), G = new Kit(), C = S.cabin, pick = (...a) => a[lod], H = Math.PI / 2, near = lod === 0;

  // ---------------------------------------------------------------- the tub: once round from the middle of the back
  const bottom = (x) => { let y = S.sill + 0.05 * ease(1.35, 1.7, Math.abs(x)); for (const w of WHEELS) { const k = ARCH ** 2 - (x - w) ** 2; if (k > -1e-9) y = Math.max(y, AXLE + Math.sqrt(Math.max(0, k))); } return y; };
  const warp = ([x, y, z]) => { const a = clamp((x - S.nf) / (S.xf - S.nf)) ** 2, b = clamp((S.nr - x) / (S.nr - S.xr)) ** 2, k = (z / S.W) ** 2; return [x - S.bowF * k * a + S.bowR * k * b, y, z * (1 - S.thinF * a - S.thinR * b)]; };
  const st = {
    rear: (t) => ({ x: S.xr, z: lerp(0, S.W - S.rr, t), nx: -1, nz: 0, f: 0, r: 1 }), rc: (a) => ({ x: S.xr + S.rr * (1 - Math.cos(a)), z: S.W - S.rr + S.rr * Math.sin(a), nx: -Math.cos(a), nz: Math.sin(a), f: 0, r: Math.cos(a) }),
    side: (x) => ({ x, z: S.W, nx: 0, nz: 1, f: 0, r: 0 }), fc: (a) => ({ x: S.xf - S.rf + S.rf * Math.sin(a), z: S.W - S.rf + S.rf * Math.cos(a), nx: Math.sin(a), nz: Math.cos(a), f: Math.sin(a), r: 0 }), front: (t) => ({ x: S.xf, z: lerp(S.W - S.rf, 0, t), nx: 1, nz: 0, f: 1, r: 0 }),
  };
  const inset = (s, y) => { const v = clamp((y - S.sill) / (S.edge(s.x) - S.sill)); let d = LEAN(v) + s.f * S.rakeF(v) + s.r * S.rakeR(v); if (!s.f && !s.r) { for (const w of WHEELS) { const q = Math.hypot(s.x - w, y - AXLE) - ARCH; d -= 0.014 * Math.exp(-((q / 0.045) ** 2)); } d += 0.007 * ease(0.70, 0.685, y) * ease(0.40, 0.60, y); } return d; };
  const tub = (s, y, out = 0) => { const d = inset(s, y) - out; return warp([s.x - s.nx * d, y, s.z - s.nz * d]); };
  const xs = new Set(), a0 = S.xr + S.rr, a1 = S.xf - S.rf, step = pick(0.13, 0.3, 0.75); for (let x = a0; x < a1 - step * 0.4; x += step) if (!WHEELS.some((w) => Math.abs(x - w) < ARCH + 0.03)) xs.add(+x.toFixed(4)); xs.add(a0); xs.add(a1);
  for (const w of WHEELS) { const n = pick(12, 6, 4); for (let i = 0; i <= n; i++) xs.add(+(w - ARCH * Math.cos((i / n) * Math.PI)).toFixed(4)); for (const s of [-1, 1]) { const x = w + s * (ARCH + 0.018); if (x > a0 && x < a1) xs.add(+x.toFixed(4)); } }
  const span = (n) => Array.from({ length: n + 1 }, (_, i) => i / n), around = [...span(pick(4, 2, 1)).slice(0, -1).map(st.rear), ...span(pick(5, 3, 1)).map((t) => st.rc(t * H)).slice(0, -1), ...[...xs].filter((x) => x >= a0 - 1e-6 && x <= a1 + 1e-6).sort((a, b) => a - b).map(st.side), ...span(pick(5, 3, 1)).map((t) => st.fc(t * H)).slice(1), ...span(pick(5, 2, 1)).slice(1).map(st.front)];
  const hs = pick([0, 0.05, 0.14, 0.3, 0.48, 0.64, 0.78, 0.89, 0.955, 1], [0, 0.1, 0.42, 0.75, 0.93, 1], [0, 0.5, 0.92, 1]);
  K.skin(hs.map((h) => around.map((s) => tub(s, lerp(bottom(s.x), S.edge(s.x), h)))), () => 'paint');

  // ---------------------------------------------------------------- bonnet, and the boot if it has one
  const lift = (x) => S.crown * (1 - ease(S.xf - 0.62, S.xf - 0.04, x)) * ease(S.xr + 0.04, S.xr + 0.5, x), plateau = (x, z) => S.edge(x) + lift(x) * (1 - Math.abs(z / S.W) ** 2.4);
  const deck = (s, q) => { const d = inset(s, S.edge(s.x)), z = (s.z - s.nz * d) * (1 - q); return warp([s.x - s.nx * d, S.edge(s.x) + lift(s.x) * (1 - (1 - q) ** 2.4), z]); }, qs = pick([0, 0.035, 0.1, 0.24, 0.45, 0.7, 1], [0, 0.08, 0.35, 0.7, 1], [0, 0.4, 1]);
  { const on = around.filter((s) => s.x >= C.x[1] - 0.24 && s.f < 1); on.push(st.fc(H)); K.skin(qs.map((q) => on.map((s) => deck(s, q))), () => 'paint'); }
  if (S.boot) { const on = [st.rc(0), ...around.filter((s) => s.x <= S.boot + 0.12 && s.r < 1), st.side(S.boot + 0.16)]; K.skin(qs.map((q) => on.map((s) => deck(s, q))), () => 'paint'); }

  // ---------------------------------------------------------------- the cabin
  const box = (part, t, x0, x1, g, r) => (part === 'rear' ? [x0, lerp(0, g - r, t)] : part === 'rc' ? [x0 + r * (1 - Math.cos(t * H)), g - r + r * Math.sin(t * H)] : part === 'side' ? [lerp(x0 + r, x1 - r, t), g] : part === 'fc' ? [x1 - r + r * Math.sin(t * H), g - r + r * Math.cos(t * H)] : [x1, lerp(g - r, 0, t)]);
  const swell = (x, z, [x0, x1], g, k) => x + (1 - (z / g) ** 2) * (C.bow[1] * k * ease(x1 - 0.32, x1, x) - C.bow[0] * k * ease(x0 + 0.32, x0, x)), top = (x, z) => C.roof(x) + 0.022 * (1 - (z / C.g) ** 2);
  const hut = ([part, t], h, out = 0) => {
    const [ax, az] = box(part, t, ...C.x, C.G, C.r), [bx, bz] = box(part, t, ...C.X, C.g, C.R), ang = part === 'rear' ? Math.PI : part === 'rc' ? Math.PI - t * H : part === 'side' ? H : part === 'fc' ? H - t * H : 0, o = 0.018 * Math.sin(Math.PI * h) + out;
    return [lerp(swell(ax, az, C.x, C.G, 1), swell(bx, bz, C.X, C.g, 0.6), h) + Math.cos(ang) * o, lerp(plateau(ax, az) - 0.03, top(bx, bz), h), lerp(az, bz, h) + Math.sin(ang) * o];
  };
  const seal = near ? 0.012 : 0, cols = [], add = (part, ...t) => { for (const v of t) cols.push([part, v]); }; let front0, back1;
  add('rear', ...pick([0, 0.45, 0.88, 0.94], [0, 0.9], [0, 0.9])); add('rc', 0, ...pick([0.5], [], [])); back1 = 0.9;
  { const u = new Set([0, 1]); for (const [a, b] of C.side) { for (const v of near ? [a - seal, a, lerp(a, b, 0.5), b, b + seal] : [a, b]) u.add(+v.toFixed(4)); } add('side', ...[...u].sort((a, b) => a - b)); } add('fc', ...pick([0.5, 1], [1], [1])); add('front', ...pick([0.07, 0.4, 0.7, 1], [0.08, 0.5, 1], [0.08, 1]));
  const rows = pick([0, 0.055, 0.095, 0.35, 0.62, 0.875, 0.915, 1], [0, 0.08, 0.5, 0.89, 1], [0, 0.08, 0.89, 1]), sill = near ? [0.095, 0.875] : [0.08, 0.89];
  const pane = (r, c) => {      // which window a field belongs to, and whether it is only the rubber round it
    const h = (rows[r] + rows[r + 1]) / 2, [p, a] = cols[c], [p2, b] = cols[c + 1] || cols[c], m = (a + b) / 2, high = h > sill[0] && h < sill[1], rim = h > sill[0] - 0.045 && h < sill[1] + 0.045;
    if (p === 'rear' && p2 === 'rear' && rim) return m < 0.88 && high ? 1 : near ? -1 : null; if (p === 'front' && p2 === 'front' && rim) return high ? 0 : near ? -1 : null; if (p === 'fc' && p2 === 'front' && rim) return near ? -1 : null;
    if (p === 'side' && p2 === 'side' && rim) { const k = C.side.findIndex(([x, y]) => m > x - seal && m < y + seal); if (k >= 0) return high && m > C.side[k][0] && m < C.side[k][1] ? 2 + k : near ? -1 : null; } return null;
  };
  const hutP = rows.map((h) => cols.map((s) => hut(s, h))); K.skin(hutP, (r, c) => { const k = pane(r, c); return k === null ? 'paint' : k < 0 ? 'trim' : null; });
  // the glass lies a little deeper than the frame, each pane by itself
  for (const k of [0, 1, ...C.side.map((_, i) => i + 2)]) { const on = []; for (let r = 0; r + 1 < rows.length; r++) for (let c = 0; c + 1 < cols.length; c++) if (pane(r, c) === k) on.push([r, c]); if (!on.length) continue; const r0 = Math.min(...on.map((o) => o[0])), r1 = Math.max(...on.map((o) => o[0])) + 1, c0 = Math.min(...on.map((o) => o[1])), c1 = Math.max(...on.map((o) => o[1])) + 1; const P = []; for (let r = r0; r <= r1; r++) { P.push([]); for (let c = c0; c <= c1; c++) P.at(-1).push(hut(cols[c], rows[r], -0.006)); } G.skin(P, () => 'lamp', { id: k, uv: (r, c) => [c / (c1 - c0), r / (r1 - r0)] }); }

  // ---------------------------------------------------------------- the roof
  { const X = [], n = pick(4, 2, 1); for (const t of span(n)) X.push(box('rc', t, ...C.X, C.g, C.R)); for (const t of span(pick(8, 4, 2)).slice(1, -1)) X.push(box('side', t, ...C.X, C.g, C.R)); for (const t of span(n)) X.push(box('fc', t, ...C.X, C.g, C.R));
    const zs = pick([0, 0.025, 0.07, 0.17, 0.4, 0.7, 1], [0, 0.07, 0.4, 1], [0, 0.12, 1]), P = zs.map((q) => X.map(([x, z]) => { const Z = z * (1 - q), e = Math.min(z - Z, (x - C.X[0]) + 0.0, (C.X[1] - x) + 0.0), k = 1 - clamp(e / 0.075); return [swell(x, Z, C.X, C.g, 0.6), top(x, Z) + 0.028 * Math.sqrt(1 - k * k), Z]; })); K.skin(P, () => 'paint');
    if (near) for (const z of [0.93]) K.skin([[-0.012, 0], [-0.004, 0.012], [0.010, 0.010], [0.014, 0]].map(([o, u]) => X.slice(n - 1, -n + 1).map(([x, w]) => [swell(x, w * z, C.X, C.g, 0.6), top(x, w * z) + 0.02 + u, w * z - o])), () => 'trim'); }

  // ---------------------------------------------------------------- what is bolted on
  const front = (n, from = 0) => [...span(n).map((t) => st.fc(lerp(from, 1, t) * H)), ...span(n).slice(1).map(st.front)], back = (n, to = 1) => [...span(n).map(st.rear), ...span(n).slice(1).map((t) => st.rc(t * to * H))];
  { const B = S.bumper, [y0, y1] = B.y, o = B.out, prof = pick([[0, 0], [0.55, 0.02], [0.92, 0.12], [1, 0.45], [0.92, 0.86], [0.55, 0.98], [0, 1]], [[0, 0], [1, 0.1], [1, 0.9], [0, 1]], [[0, 0], [1, 0.1], [1, 0.9], [0, 1]]), run = (l, end) => K.skin(prof.map(([d, h]) => l.map((s, i) => { const [x, y, z] = tub(s, lerp(y0, y1, h), d * o * (i === end ? 0.05 : 1)); return [x, y, z]; })), () => B.kind);
    const F = [st.side(S.wheelF ?? 1.525), ...front(pick(5, 2, 1))], R = [...back(pick(5, 2, 1)), st.side(-1.46)]; run(F, 0); run(R, R.length - 1); if (near && B.kind === 'chrome') { K.skin([[1.02, 0.36], [1.13, 0.42], [1.13, 0.6], [1.02, 0.66]].map(([d, h]) => F.slice(2).map((s) => tub(s, lerp(y0, y1, h), d * o))), () => 'trim'); K.skin([[1.02, 0.36], [1.13, 0.42], [1.13, 0.6], [1.02, 0.66]].map(([d, h]) => R.slice(0, -2).map((s) => tub(s, lerp(y0, y1, h), d * o))), () => 'trim'); } }
  // a piece laid on the body: over these stations, between these heights, so far out
  const patch = (list, y0, y1, out, kind, n = 1) => { const l = [list[0], ...list, list.at(-1)], y = [y0, ...span(n).map((t) => lerp(y0, y1, t)), y1]; K.skin(y.map((v, r) => l.map((s, c) => tub(s, v, r === 0 || r === y.length - 1 || c === 0 || c === l.length - 1 ? -0.004 : out))), () => kind); };
  const between = (a, b, n) => span(n).map((t) => { const u = lerp(a, b, t); return u <= 1 ? st.front(u) : null; });      // along the nose, by share of its flat part, from the wing in
  const nose = S.edge(S.xf) - 0.03, N = pick(4, 2, 1);
  if (S.lamps === 'square') { patch([...span(N).map((t) => st.fc(lerp(0.55, 1, t) * H)), ...between(0.12, 0.42, N)], 0.535, nose, 0.012, 'lamp', pick(3, 1, 1)); if (lod < 2) patch(span(N).map((t) => st.fc(lerp(0.12, 0.5, t) * H)), 0.545, nose - 0.005, 0.010, 'amber'); patch(between(0.47, 1, pick(5, 2, 1)), 0.545, nose - 0.01, 0.006, 'grille', pick(4, 2, 1)); }
  else {
    patch([...between(0.05, 1, pick(6, 3, 1))], 0.53, nose, 0.008, 'grille', pick(5, 3, 2)); const c = tub(st.front(0.17), 0.632, 0), R = 0.086, m = pick(16, 10, 6), dome = (r0, l, kind) => K.skin(l.map(([r, o]) => Array.from({ length: m + 1 }, (_, i) => { const a = -((i % m) / m) * 2 * Math.PI; return [c[0] + o, c[1] + Math.sin(a) * r * r0, c[2] + Math.cos(a) * r * r0]; })), () => kind);
    dome(R, [[1, 0.026], [0.72, 0.040], [0.38, 0.049], [0, 0.052]], 'lamp'); if (lod < 2) dome(R, [[1.24, -0.03], [1.24, 0.018], [1.12, 0.032], [1.0, 0.026]], 'chrome'); if (lod < 2) patch(span(2).map((t) => st.fc(lerp(0.45, 0.85, t) * H)), 0.50, 0.555, 0.012, 'amber');
  }
  { const [t0, t1] = S.tail, at = [...between(0, 0, 0).slice(1), ...[0.80, 0.90].map(st.rear), ...span(N).map((t) => st.rc(t * 0.62 * H))], h = (t) => lerp(t0, t1, t); if (lod < 2) { patch(at, h(0), h(0.52), 0.010, 'red'); patch(at, h(0.53), h(0.74), 0.010, 'lamp'); patch(at, h(0.75), h(1), 0.010, 'amber'); } else patch(at, h(0), h(1), 0.010, 'red'); }
  // number plates, one on the bumper and one at the back
  { const o = S.bumper.out + (S.bumper.kind === 'chrome' ? 0.016 : 0.004), y = (S.bumper.y[0] + S.bumper.y[1]) / 2, f = tub(st.front(1), y, o)[0] + 0.004, r = tub(st.rear(0), 0.70, 0)[0] - 0.010, uv = (i, c) => [c, i]; K.skin([[f, y - 0.055, 0.26], [f, y + 0.055, 0.26]].map(([a, b, z]) => [[a, b, z], [a, b, -z]]), () => 'plate', { mirror: false, uv }); K.skin([0.645, 0.755].map((v) => [[r - (S.boot ? 0.004 : 0), v, -0.26], [r - (S.boot ? 0.004 : 0), v, 0.26]]), () => 'plate', { mirror: false, uv }); }

  // ---------------------------------------------------------------- underneath, and the wells the wheels stand in
  { const y = S.sill + 0.03, B = [[S.xr + 0.12, S.W - 0.24], [S.xr + 0.32, S.W - 0.075], [S.xf - 0.42, S.W - 0.085], [S.xf - 0.16, S.W - 0.30]]; K.skin([B.map(([x, z]) => [x, y, z]), B.map(([x]) => [x, y, 0])], () => 'under'); B.reverse(); K.skin([B.map(([x, z]) => [x, y - 0.01, z]), B.map(([x]) => [x, y - 0.01, 0])], () => 'under');
    for (const w of WHEELS) { const n = pick(12, 6, 4), low = S.sill + 0.012, arc = Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI - (i / n) * Math.PI; return [w + Math.cos(a) * (ARCH - 0.002), AXLE + Math.sin(a) * (ARCH - 0.002)]; }), z1 = S.W - 0.30, side = [[arc[0][0], low], ...arc, [arc[n][0], low]]; K.skin([side.map(([x, y]) => [x, y, z1]), side.map(([x, y]) => [x, y, tub(st.side(x), y)[2] - 0.006])], () => 'under'); K.skin([arc.map(([x]) => [x, low, z1]), arc.map(([x, y]) => [x, y, z1])], () => 'under'); } }
  // ---------------------------------------------------------------- wheels: flat these eight years
  for (const w of WHEELS) {
    const zc = S.W - 0.105, prof = pick([[0.168, -0.066], [0.205, -0.080], [0.250, -0.084], [0.277, -0.070], [0.286, -0.040], [0.287, 0], [0.286, 0.040], [0.277, 0.070], [0.250, 0.084], [0.205, 0.080], [0.168, 0.066]], [[0.168, -0.06], [0.25, -0.082], [0.286, -0.05], [0.286, 0.05], [0.25, 0.082], [0.168, 0.06]], [[0.286, -0.07], [0.286, 0.07], [0.168, 0.06], [0, 0.05]]), m = pick(26, 14, 8);
    K.skin(prof.map(([r, o]) => Array.from({ length: m + 1 }, (_, i) => { const a = ((i % m) / m) * 2 * Math.PI, y = AXLE + Math.sin(a) * r, k = Math.max(0, 0.030 - y); return [w + Math.cos(a) * r * (1 + k * 0.4), Math.max(y, 0.004 + (0.030 - k) * 0.0), zc + o * (1 + k * 6)]; })), () => 'tyre');
    const L = rim?.[Math.min(lod, rim.length - 1)]; if (L && lod < 2) for (const s of [1, -1]) { const b = K.p.length / 3, k = 0.845, T = LOOK.rim, tw = w * 3.1, c = Math.cos(tw), n = Math.sin(tw); for (let i = 0; i < L.pos.length; i += 3) { const [x, y, z] = [L.pos[i], L.pos[i + 1], L.pos[i + 2]], [a, e, f] = [L.nor[i], L.nor[i + 1], L.nor[i + 2]], rx = x * c - y * n, ry = x * n + y * c, na = a * c - e * n, ne = a * n + e * c; K.p.push(w + s * rx * k, AXLE + ry * k, s * (zc + z * 0.9)); K.n.push(s * na, ne, s * f); K.l.push(T[0], T[1], T[2], KIND.rim); K.u.push(L.uv[i / 3 * 2], L.uv[i / 3 * 2 + 1]); } for (const i of L.ind) K.i.push(b + i); }
  }
  // ---------------------------------------------------------------- inside, as much as dusty glass lets through
  if (lod < 2) {
    K.skin([[-1.5, 0.80].map((x) => [x, 0.30, S.W - 0.07]), [-1.5, 0.80].map((x) => [x, 0.30, 0])], () => 'under'); const n = pick(8, 6), m = pick(5, 3), seat = (x, z, w, h) => { K.pod(x, 0.50, z, 0.25, 0.085, w, 'cloth', { n, m }); K.pod(x - 0.25, 0.78, z, 0.075, h, w, 'cloth', { tip: 0.22, n, m }); };
    seat(-0.02, 0.36, 0.235, 0.30); K.pod(-0.36, 1.10, 0.36, 0.045, 0.085, 0.12, 'cloth', { tip: 0.2, n, m }); K.pod(S.boot ? -0.80 : -0.98, 0.49, 0, 0.24, 0.09, 0.60, 'cloth', { n, m, mirror: false }); K.pod(S.boot ? -1.03 : -1.22, 0.76, 0, 0.08, 0.27, 0.60, 'cloth', { tip: 0.24, n, m, mirror: false });
    K.pod(0.70, 0.83, 0, 0.17, 0.10, 0.66, 'trim', { n: 10, m, mirror: false }); if (near) { const c = [0.42, 0.90, -0.36], r = 0.185, tip = 0.42; K.skin(Array.from({ length: 6 }, (_, j) => Array.from({ length: 19 }, (_, i) => { const a = -((i % 18) / 18) * 2 * Math.PI, b = ((j % 5) / 5) * 2 * Math.PI, R = r + 0.013 * Math.cos(b), u = Math.sin(a) * R, o = 0.013 * Math.sin(b); return [c[0] + u * Math.sin(tip) - o * Math.cos(tip), c[1] + u * Math.cos(tip) + o * Math.sin(tip), c[2] + Math.cos(a) * R]; })), () => 'trim', { mirror: false }); K.pod(c[0] + 0.05, c[1] - 0.02, c[2], 0.03, 0.16, 0.022, 'trim', { tip: tip * -1, mirror: false }); K.pod(0.30, 0.42, 0, 0.13, 0.06, 0.05, 'trim', { mirror: false }); }
  } else K.skin([[0.10, 0.99], [0.96, 0.985]].map(([h, k]) => cols.map((s) => { const [x, y, z] = hut(s, h, -0.03); return [x * k, y, z]; })), () => 'under');
  // ---------------------------------------------------------------- and the small things
  if (lod < 2) { K.pod(0.62, 1.005, S.W + 0.055, 0.045, 0.058, 0.075, 'trim', { sq: 0.55, n: 8, m: 4 }); if (near) K.pod(0.63, 0.965, S.W - 0.02, 0.022, 0.018, 0.055, 'trim', { n: 6, m: 3 }); }
  K.pod(-0.18, top(-0.18, 0) + 0.075, 0, 0.055, 0.052, 0.17, 'sign', { sq: 0.35, n: pick(12, 8, 8), m: pick(6, 4, 4), mirror: false, uv: ([, y, z]) => [0.5 - z / 0.34, 0.5 + (y - top(-0.18, 0) - 0.075) / 0.104] });
  if (near) {
    // the gaps round doors, bonnet and boot: ribbons of dark a finger's width
    const line = (P, w = 0.0045) => { const up = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], d = [b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]], n = p.n, c = [d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]], l = Math.hypot(...c) || 1; return c.map((v) => (v / l) * w); }), o = (p, k, s) => p.p.map((v, i) => v + p.n[i] * 0.0028 + up[k][i] * s); K.skin([P.map((p, k) => o(p, k, 1)), P.map((p, k) => o(p, k, -1))], () => 'seam'); };
    const on = (s, y) => { const e = 0.004, p = tub(s, y), q = tub(s, y + e), r = s.f || s.r ? null : tub(st.side(s.x + e), y), u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], v = r ? [r[0] - p[0], r[1] - p[1], r[2] - p[2]] : [-s.nz, 0, s.nx].map((t) => -t), n = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]], l = Math.hypot(...n) || 1; return { p, n: n.map((t) => t / l) }; };
    const D = S.doors, y0 = S.sill + 0.075; for (const x of D) { const arch = WHEELS.find((w) => Math.abs(x - w) < ARCH + 0.05); const lo = arch !== undefined ? Math.max(y0, AXLE + Math.sqrt(Math.max(0, (ARCH + 0.05) ** 2 - (x - arch) ** 2))) : y0; line(span(16).map((t) => on(st.side(x), lerp(lo, S.edge(x) - 0.012, t)))); }
    { const x0 = D[0], w = WHEELS[0], n = 26, P = span(n).map((t) => { const x = lerp(x0, D.at(-1), t), k = (ARCH + 0.05) ** 2 - (x - w) ** 2; return on(st.side(x), k > 0 ? Math.max(y0, AXLE + Math.sqrt(k)) : y0); }); line(P); }
    for (let i = 0; i + 1 < D.length; i++) { const x = D[i] + 0.10, y = S.edge(x) - 0.135, p = tub(st.side(x), y, 0.006); K.pod(p[0], p[1], p[2], 0.062, 0.013, 0.012, S.bumper.kind === 'chrome' ? 'chrome' : 'trim', { n: 8, m: 4 }); }
    { const [x, y] = S.cap, R = 0.062, P = span(20).map((t) => on(st.side(x + Math.cos(t * 6.8) * R), y + Math.sin(t * 6.8) * R)); line(P, 0.003); }
    const lid = (x, q) => { const s = st.side(x), e = 0.01, p = deck(s, q), a = deck(st.side(x + e), q), b = deck(s, q + e), u = [a[0] - p[0], a[1] - p[1], a[2] - p[2]], v = [b[0] - p[0], b[1] - p[1], b[2] - p[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; return { p, n: n.map((t) => t / l) }; };
    line(span(10).map((t) => lid(lerp(C.x[1] - 0.02, S.xf - S.rf - 0.02, t), 0.075))); if (S.boot) { line(span(8).map((t) => lid(lerp(S.xr + S.rr + 0.02, S.boot + 0.02, t), 0.075))); line(span(6).map((t) => on(st.rear(t), 0.60))); } else { const at = C.X[0]; line(span(8).map((t) => ({ p: hut(['rc', 0.45], t, 0), n: [-0.7, 0.2, 0.68] }))); line(span(6).map((t) => on(st.rear(t), 0.565))); }
    line(span(7).map((t) => on(st.front(t), S.edge(S.xf) - 0.014)), 0.005);
    // a strip along the side against other people's doors, the wipers, and the pipe
    K.skin([[0, -0.018], [0.013, -0.014], [0.013, 0.014], [0, 0.018]].map(([o, u]) => span(16).map((t) => { const x = lerp(WHEELS[0] + ARCH + 0.05, WHEELS[1] - ARCH - 0.05, t); return tub(st.side(x), 0.505 + u, o); })), () => 'trim');
    for (const [t0, t1] of [[0.92, 0.30], [0.1, 0.5]]) { const P = [0, 0.5, 1].map((k) => hut(['front', t0], 0.10 + 0.0 * k, 0.012).map((v, i) => lerp(v, hut(['front', lerp(t0, t1, 1)], 0.40, 0.012)[i], k))); if (t0 > 0.5) K.skin([P.map((p) => [p[0], p[1] - 0.006, p[2]]), P.map((p) => [p[0] + 0.004, p[1] + 0.006, p[2]])].reverse(), () => 'trim', { mirror: false }); }
    K.pod(S.xr + 0.02, 0.235, 0.42, 0.07, 0.022, 0.022, 'trim', { n: 8, m: 4, mirror: false });
  }
  const out = (k) => ({ pos: new Float32Array(k.p), nor: new Float32Array(k.n), look: new Float32Array(k.l), uv: new Float32Array(k.u), ind: new Uint32Array(k.i) });
  return { body: out(K), glass: out(G) };
}
