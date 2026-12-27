// The passages under houses, and the lanes too tight for a person.
//   node tools/passages.mjs        run it after tools/banks.mjs and before tools/humps.mjs
//
// Porto has streets that go through a house: a carriage arch in the front and a court behind. On the
// map they are a line across an outline. Here the house is cut in three along that line, and the
// middle part stands on an arch. And where two surveyed outlines leave a lane less than a man's
// width, the line is put in the middle and the fronts are set back until there is room to walk.
import fs from 'node:fs'; import zlib from 'node:zlib';
const FILE = process.argv[2] || 'public/porto.bin', map = JSON.parse(zlib.gunzipSync(fs.readFileSync(FILE))); if (map.passages) { console.log('the passages are in already'); process.exit(0); }
const pts = (q) => q.reduce((o, v, k) => (k % 2 ? o[o.length - 1].push(v / 20) : o.push([v / 20]), o), []), flat = (p) => p.flatMap((v) => [Math.round(v[0] * 20), Math.round(v[1] * 20)]);
const inside = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
const area = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
const B = map.buildings.map((b) => ({ p: pts(b[0]), e: [...b[2]], raw: b })), touched = new Set();

// a street through a house: a point on the line in every house it crosses, how wide the arch is (0 for the whole house), and how high x10 (0 for a gap)
const THROUGH = [
  [[-487.7, -142.9], [-484.6, -139.15], 2.8, 33, [-486.1, -141]],                              // Rua da Arménia
  [[-543.45, -641.75], [-548.75, -646], 0, 32, [-546.1, -643.9]],                              // the gate of the hospital, all of it on arches
  [[493.95, -1205.9], [506.7, -1201.2], 4.2, 36, [500.3, -1203.6]],                            // Pátio do Bolhão
  [[55.6, -39.75], [48.9, -37.85], 3, 34, [52.2, -38.8]],                                      // down to the Barredo
  [[743.8, -499.85], [746.55, -508.3], 3.2, 33, [745.2, -504.2]],                              // the garage on the hill
  [[555.1, -375.2], [568.4, -404.8], 4.2, 38, [559.5, -385], [566, -399]],                     // a long one, into the courts
  [[-169.9, -1078.45], [-154.1, -1079.9], 3.4, 36, [-162, -1079.2]],
  [[519.5, -213.95], [531.75, -228.45], 3.4, 0, [522.9, -218.1]],                              // straight through a ruin
];
// The part of an outline on one side of a line, and the part on the other: each new wall is a shared one.
function split(b, a, u) {
  const n = b.p.length, s = b.p.map((v) => (v[0] - a[0]) * -u[1] + (v[1] - a[1]) * u[0]).map((v) => (Math.abs(v) < 0.03 ? 0.03 : v)), P = [], cuts = [];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; P.push({ v: b.p[i], e: b.e[i], s: s[i] }); if (s[i] * s[j] < 0) { const t = s[i] / (s[i] - s[j]), v = [b.p[i][0] + (b.p[j][0] - b.p[i][0]) * t, b.p[i][1] + (b.p[j][1] - b.p[i][1]) * t], c = { v, e: b.e[i], s: 0, t: (v[0] - a[0]) * u[0] + (v[1] - a[1]) * u[1] }; P.push(c); cuts.push(c); } }
  if (!cuts.length) return s[0] > 0 ? [[b], []] : [[], [b]];
  cuts.sort((x, y) => x.t - y.t); for (let i = 0; i + 1 < cuts.length; i += 2) { cuts[i].to = cuts[i + 1]; cuts[i + 1].to = cuts[i]; }
  const out = [[], []]; for (const [w, sign] of [[0, 1], [1, -1]]) { const used = new Set(); for (let i = 0; i < P.length; i++) { if (P[i].s * sign <= 0 || used.has(P[i])) continue; const p = [], e = []; let k = i, guard = 0; do { const c = P[k]; if (c.s !== 0) { used.add(c); p.push(c.v); e.push(c.e); k = (k + 1) % P.length; } else { p.push(c.v); e.push('0'); const d = c.to; p.push(d.v); e.push(d.e); k = (P.indexOf(d) + 1) % P.length; } } while (P[k] !== P[i] && guard++ < 400); out[w].push({ p, e, raw: b.raw }); } }
  return out;
}
const tidy = (b) => { for (let i = 0; i < b.p.length && b.p.length > 3; i++) { const c = b.p[(i + 1) % b.p.length]; if (Math.hypot(c[0] - b.p[i][0], c[1] - b.p[i][1]) < 0.12) { b.p.splice(i, 1); b.e.splice(i, 1); i--; } } return b; };
let arches = 0; for (const [a, c, wide, high, ...at] of THROUGH) {
  const L = Math.hypot(c[0] - a[0], c[1] - a[1]), u = [(c[0] - a[0]) / L, (c[1] - a[1]) / L], off = (d) => [a[0] - u[1] * d, a[1] + u[0] * d];
  for (const q of at) { const i = B.findIndex((b) => !b.gone && inside(b.p, ...q)); if (i < 0) { console.log('no house at', q); continue; } const b = B[i]; if (!wide) { b.arch = high; touched.add(b); arches++; continue; }
    const [right, rest] = split(b, off(wide / 2), u), left = [], mid = []; for (const r of rest) { const [m, l] = split(r, off(-wide / 2), u); mid.push(...m); left.push(...l); }
    const parts = [...right, ...left].map(tidy).filter((v) => Math.abs(area(v.p)) > 3).sort((x, y) => Math.abs(area(y.p)) - Math.abs(area(x.p))), arch = mid.map(tidy).filter((v) => Math.abs(area(v.p)) > 1.5);
    if (high) for (const m of arch) { if (inside(m.p, ...q) || at.some((o) => inside(m.p, ...o))) m.arch = high; parts.push(m); } const [first, ...more] = parts; B[i] = first; touched.add(first); for (const m of more) { B.push(m); touched.add(m); } arches++; console.log(`#${i} at ${q.map(Math.round)}: ${parts.map((v) => `${Math.abs(area(v.p)).toFixed(0)}${v.arch ? '^' : ''}`).join(' + ')} m²`); }
}

// the tight lanes, by a point on each and how far along the line either side of it to look
const LANES = [['Travessa do Souto', 0.85], ['Rua dos Mercadores', 1.05], ['Rua de São Francisco de Borja', 0.8], ['Travessa Barredo', 0.8], ['Beco de Redemoínhos', 0.8], ['Rua das Aldas', 0.95], ['Beco de São Marçal', 0.8], ['Travessa do Loureiro', 0.85], ['Viela do Buraco', 0.8], ['Viela do Bairro Herculano', 0.85]];
const near = (p, x, z) => { let m = 1e9, at = null; for (let k = 0; k + 1 < p.length; k++) { const [a, b] = [p[k], p[k + 1]], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))), X = a[0] + dx * t, Z = a[1] + dz * t, d = Math.hypot(x - X, z - Z); if (d < m) { m = d; at = [X, Z]; } } return [m, at]; };
let moved = 0; for (const [name, R] of LANES) for (const s of map.streets) {
  if (s[3] !== name || s[4] || s[1] === 'steps') continue; let p = pts(s[0]); const xs = p.map((v) => v[0]), zs = p.map((v) => v[1]), by = B.filter((b) => b.p.some((v) => v[0] > Math.min(...xs) - 25 && v[0] < Math.max(...xs) + 25 && v[1] > Math.min(...zs) - 25 && v[1] < Math.max(...zs) + 25)), hit = (x, z) => by.some((b) => !b.arch && inside(b.p, x, z));
  // the line to the middle of the gap, wherever the gap is a narrow one
  const q = []; for (let k = 0; k + 1 < p.length; k++) { const [a, b] = [p[k], p[k + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 1.5)); for (let t = 0; t < n; t++) q.push([a[0] + ((b[0] - a[0]) * t) / n, a[1] + ((b[1] - a[1]) * t) / n, !t]); } q.push([...p.at(-1), true]);
  const mid = q.map((v, i) => { const a = q[Math.max(0, i - 1)], b = q[Math.min(q.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L, go = (s) => { let d = 0; while (d < 2.6 && !hit(v[0] + nx * d * s, v[1] + nz * d * s)) d += 0.05; return d; }; if (hit(v[0], v[1])) { for (let d = 0.05; d < 1.4; d += 0.05) for (const s of [1, -1]) if (!hit(v[0] + nx * d * s, v[1] + nz * d * s)) { let e = d; while (e < d + 2.6 && !hit(v[0] + nx * e * s, v[1] + nz * e * s)) e += 0.05; return [nx, nz, e - d < 2.6 ? ((d + e) / 2) * s : (d + R) * s]; } return [nx, nz, 0]; } const l = go(1), r = go(-1); return [nx, nz, l + r < 2.6 ? (l - r) / 2 : l < R ? l - R : r < R ? R - r : 0]; });
  const w = mid.map((m) => m[2]), soft = w.map((v, i) => (i && i < w.length - 1 ? (w[i - 1] + 2 * v + w[i + 1]) / 4 : v)); let line = q.map((v, i) => (i && i < q.length - 1 ? [v[0] + mid[i][0] * soft[i], v[1] + mid[i][1] * soft[i]] : [v[0], v[1]]));
  { const keep = [line[0]]; let i = 0; while (i < line.length - 1) { let j = line.length - 1; while (j > i + 1 && line.slice(i + 1, j).some((v) => near([line[i], line[j]], ...v)[0] > 0.07)) j--; keep.push(line[j]); i = j; } line = keep; }
  // and the fronts back from it
  let n = 0; for (const b of by) { if (b.arch) continue; const out = [], e = []; let any = false; b.p.forEach((a, k) => { const c = b.p[(k + 1) % b.p.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]), at = (t) => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t], d = (t) => near(line, ...at(t))[0] - R; out.push(a); e.push(b.e[k]); const m = Math.max(1, Math.ceil(L / 0.1)); let was = d(0); for (let i = 1; i <= m; i++) { const now = d(i / m); if (was * now < 0) { let lo = (i - 1) / m, hi = i / m; for (let g = 0; g < 20; g++) { const h = (lo + hi) / 2; d(h) * was < 0 ? (hi = h) : (lo = h); } if (lo * L > 0.25 && (1 - lo) * L > 0.25) { out.push(at(lo)); e.push(b.e[k]); } } was = now; }
      // a bend in the lane is a bend in the wall
      for (const v of line.slice(1, -1)) { const [dd, f] = near([a, c], ...v), t = Math.hypot(f[0] - a[0], f[1] - a[1]) / (L || 1); if (dd < R - 0.05 && t * L > 0.5 && (1 - t) * L > 0.5) { let i = out.length; const T = (o) => Math.hypot(o[0] - a[0], o[1] - a[1]) / (L || 1); while (i > 0 && out[i - 1] !== a && T(out[i - 1]) > t) i--; if (Math.abs(T(out[i - 1]) - t) * L > 0.4 && (i === out.length || Math.abs(T(out[i]) - t) * L > 0.4)) { out.splice(i, 0, f); e.splice(i, 0, b.e[k]); } } } });
    const back = out.map((v) => { const [d, f] = near(line, ...v); if (d >= R - 0.01) return v; let nx = (v[0] - f[0]) / (d || 1), nz = (v[1] - f[1]) / (d || 1); if (d < 0.05 || inside(b.p, f[0], f[1])) { const c = b.p.reduce((o, g) => [o[0] + g[0] / b.p.length, o[1] + g[1] / b.p.length], [0, 0]), l = Math.hypot(c[0] - f[0], c[1] - f[1]); nx = (c[0] - f[0]) / l; nz = (c[1] - f[1]) / l; } any = true; n = Math.max(n, R - d); return [f[0] + nx * R, f[1] + nz * R]; });
    if (any) { b.p = back; b.e = e; tidy(b); touched.add(b); moved++; } }
  if (line.some((v, i) => !p[i] || Math.hypot(v[0] - p[i][0], v[1] - p[i][1]) > 0.04)) { s[0] = flat(line); s[6] = null; } if (n) (map.lanes ||= []).push([s[0], Math.round(R * 20)]); console.log(`${name} ${p[0].map(Math.round)}: fronts back by up to ${n.toFixed(2)} m`);
}
// Short climbs the map calls a path, too steep for anything but steps; and a flight that began to rise in
// the mouth of the lane that comes out beside it, which leaves the lane a landing.
const at = (s, x, z) => Math.hypot(s[0][0] / 20 - x, s[0][1] / 20 - z) < 0.3; let stairs = 0;
for (const [x, z, w] of [[-234.9, -243.5, 24], [-220.6, -247.8, 24], [-505.8, -434.6, 30]]) for (const s of map.streets) if (s[1] !== 'steps' && !s[4] && at(s, x, z)) { s[1] = 'steps'; s[2] = w; s[5] = 0; s[6] = 1; stairs++; }
const LANDING = [[77.45, -33.6, 1.5]]; for (const s of map.streets) if (s[1] === 'steps' && !s[4]) { const p = pts(s[0]); for (const [x, z, r] of LANDING) for (const end of [0, 1]) { if (end) p.reverse(); if (Math.hypot(p[0][0] - x, p[0][1] - z) < 0.6) { let left = r; while (p.length > 2 && Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]) <= left) { left -= Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]); p.shift(); } const L = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]); p[0] = [p[0][0] + ((p[1][0] - p[0][0]) * left) / L, p[0][1] + ((p[1][1] - p[0][1]) * left) / L]; s[6] = 2; stairs++; } if (end) p.reverse(); } if (s[6] === 2) { s[0] = flat(p); s[6] = 1; } } console.log(`${stairs} stairs put right`);
// which stretches of a shared wall nobody leans on, for every house that changed and whoever stands beside it
const cells = new Map(), key = (x, z) => Math.floor(x / 20) * 9973 + Math.floor(z / 20); B.forEach((b) => { const xs = b.p.map((v) => v[0]), zs = b.p.map((v) => v[1]); for (let i = Math.floor(Math.min(...xs) / 20); i <= Math.max(...xs) / 20; i++) for (let j = Math.floor(Math.min(...zs) / 20); j <= Math.max(...zs) / 20; j++) { const k = i * 9973 + j; cells.has(k) ? cells.get(k).push(b) : cells.set(k, [b]); } });
const other = (x, z, me) => (cells.get(key(x, z)) || []).some((b) => b !== me && inside(b.p, x, z)), all = new Set(touched); for (const b of touched) for (const v of b.p) for (const o of cells.get(key(...v)) || []) if (o.p.some((w) => Math.hypot(w[0] - v[0], w[1] - v[1]) < 3)) all.add(o);
for (const b of all) { const ccw = Math.sign(area(b.p)), out = []; b.p.forEach((a, k) => { if (b.e[k] !== '0') return; const c = b.p[(k + 1) % b.p.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 0.4) return; const nx = ((c[1] - a[1]) / L) * ccw, nz = (-(c[0] - a[0]) / L) * ccw, step = Math.min(0.5, L / 4), free = (u) => [0.35, 0.9, 1.5].every((d) => !other(a[0] + ((c[0] - a[0]) * u) / L + nx * d, a[1] + ((c[1] - a[1]) * u) / L + nz * d, b)); if (b.arch && L > 2.6 && free(L / 2)) { b.e[k] = '1'; return; } let from = null; for (let u = step / 2; u < L + step; u += step) { const on = u < L && free(u); if (on && from === null) from = u - step / 2; else if (!on && from !== null) { const to = Math.min(L, u - step / 2); if (to - from >= Math.min(4, L * 0.9)) { if (to - from >= L * 0.9) b.e[k] = '1'; else out.push(k, Math.round(from * 10), Math.round(to * 10)); } from = null; } } }); b.bare = out.length ? out : 0; }
map.buildings = B.map((b) => { if (!all.has(b)) return b.raw; const r = [flat(b.p), b.raw[1], b.e.join(''), b.raw[3], b.raw[4], b.raw[5], b.bare || 0]; if (b.arch) r.push(0, b.arch); else if (b.raw[8]) r.push(b.raw[7] || 0, b.raw[8]); return r; });
map.passages = 1; fs.writeFileSync(FILE, zlib.gzipSync(JSON.stringify(map), { level: 9 })); console.log(`${arches} houses cut for a passage, ${moved} fronts set back, ${touched.size} outlines new, ${map.buildings.length} houses`);
