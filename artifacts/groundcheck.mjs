// The ground itself, read straight from the files the game loads: no browser, a second or two.
//   node artifacts/groundcheck.mjs [folder with public/ in it]
// 1. a flight of stairs has treads you could stand on, not slabs the length of a car
// 2. nothing paved is steeper than a street can be, or its cobbles are stretched down a bank
// 3. the two sides of a street are level with each other
// 4. a pavement is level with the street it runs beside
// 5. no sliver of paving slabs lies up the middle of a road
// 6. a square or an avenue has no ridge across it
// 7. nor has a lane a hump along it
import fs from 'node:fs'; import zlib from 'node:zlib';
const root = process.argv[2] || '.', gun = (f) => zlib.gunzipSync(fs.readFileSync(`${root}/public/${f}`));
const M = JSON.parse(gun('porto.bin')), b = gun('ground.bin'), [W, D, G] = M.grid, [KW, KD, K] = M.kinds, box = M.box, N = W * D;
const H = new Float32Array(N), kinds = b.subarray(N * 3, N * 3 + KW * KD); for (let i = 0; i < N; i++) H[i] = b.readUInt16LE(i * 2) / 100 - 10;
const at = (x, z) => { const i = Math.max(0, Math.min(W - 1.001, (x - box.x1) / G)), j = Math.max(0, Math.min(D - 1.001, (z - box.z1) / G)), a = Math.floor(i), c = Math.floor(j), u = i - a, v = j - c, n = c * W + a; return (H[n] * (1 - u) + H[n + 1] * u) * (1 - v) + (H[n + W] * (1 - u) + H[n + W + 1] * u) * v; };
const kindAt = (x, z) => { const i = Math.floor((x - box.x1) / K), j = Math.floor((z - box.z1) / K); return i < 0 || j < 0 || i >= KW || j >= KD ? 3 : kinds[j * KW + i]; };
const rows = [], ok = (v, n, note) => rows.push([v, n, note]), where = (q) => q.slice(0, 5).map(([v, x, z]) => `${v.toFixed(2)} at ${x.toFixed(0)},${z.toFixed(0)}`).join('; ');

// 1. the stairs as the game builds them: a stairway may have landings, but it is not a slope with lines across it
const { Heights, flights: build } = await import("../src/city/shape.js"), F = build(M, new Heights({ h: H, W, D, G, box })), flights = F.length, depth = F.flatMap((f) => Array.from({ length: f.n }, (_, i) => f.ts[i + 1] - f.ts[i])).sort((a, b) => a - b), rise = F.flatMap((f) => Array.from(f.ys, (y, i) => y - (i ? f.ys[i - 1] : f.y0)));
ok(depth[(depth.length * 0.85) | 0] <= 0.9 && Math.max(...rise) < 0.26, 'treads are a stride deep and risers a step high', `treads ${depth[depth.length >> 1].toFixed(2)} m, one in seven over ${depth[(depth.length * 0.85) | 0].toFixed(2)}, tallest riser ${Math.max(...rise).toFixed(2)}`);
ok(flights > 40, 'the stairs of Porto are still there', `${flights} flights`);

// 2.
let paved = 0; const steep = [];
for (let j = 1; j < D - 1; j++) for (let i = 1; i < W - 1; i++) { const x = box.x1 + i * G, z = box.z1 + j * G; if (kindAt(x, z) > 1) continue; paved++; const n = j * W + i, s = Math.hypot(H[n + 1] - H[n - 1], H[n + W] - H[n - W]) / (2 * G); if (s > 0.62) steep.push([s, x, z]); }
steep.sort((p, q) => q[0] - p[0]); ok(steep.length / paved < 0.002, 'no cobbles stretched down a bank', `${steep.length} of ${paved} paved cells${steep.length ? ', worst ' + where(steep) : ''}`);

// 3 and 4.
const DRIVE = /^(primary|secondary|tertiary|residential|living_street|unclassified|service|pedestrian)/, tilt = [], kerb = [];
for (const s of M.streets) { if (s[4] || !DRIVE.test(s[1])) continue; const w = s[2] / 10; for (let k = 0; k + 3 < s[0].length; k += 2) { const [x1, z1, x2, z2] = s[0].slice(k, k + 4).map((v) => v / 20), L = Math.hypot(x2 - x1, z2 - z1); if (L < 2) continue; const ux = (x2 - x1) / L, uz = (z2 - z1) / L; for (let t = 1; t < L; t += 4) { const x = x1 + ux * t, z = z1 + uz * t, h = w / 2 - 0.4, y = at(x, z); tilt.push([Math.abs(at(x - uz * h, z + ux * h) - at(x + uz * h, z - ux * h)) / (2 * h), x, z]); for (const q of [-1, 1]) { const px = x - uz * q * (w / 2 + 1.2), pz = z + ux * q * (w / 2 + 1.2); if (kindAt(px, pz) <= 1) kerb.push([Math.abs(at(px, pz) - y), px, pz]); } } } }
for (const q of [tilt, kerb]) q.sort((p, r) => p[0] - r[0]); const part = (q, f) => q[Math.floor(q.length * f)][0];
ok(part(tilt, 0.5) < 0.02 && part(tilt, 0.9) < 0.13, 'streets are level from side to side', `half under ${part(tilt, 0.5).toFixed(3)}, nine in ten under ${part(tilt, 0.9).toFixed(3)}`);
ok(part(kerb, 0.5) < 0.12 && part(kerb, 0.9) < 0.7, 'pavements are level with their street', `half within ${part(kerb, 0.5).toFixed(2)} m, nine in ten within ${part(kerb, 0.9).toFixed(2)} m`);

// 5. what is left of the slabs after everything under two metres wide has been rubbed out
{
  const under = new Uint8Array(KW * KD), X = (v) => (v - box.x1) / K - 0.5, Z = (v) => (v - box.z1) / K - 0.5;
  for (const q of M.buildings) { const p = []; for (let i = 0; i < q[0].length; i += 2) p.push([X(q[0][i] / 20), Z(q[0][i + 1] / 20)]); const zs = p.map((v) => v[1]); for (let j = Math.max(0, Math.ceil(Math.min(...zs))); j <= Math.min(KD - 1, Math.max(...zs)); j++) { const c = []; for (let a = 0, e = p.length - 1; a < p.length; e = a++) if ((p[a][1] > j) !== (p[e][1] > j)) c.push(((p[e][0] - p[a][0]) * (j - p[a][1])) / (p[e][1] - p[a][1]) + p[a][0]); c.sort((x, y) => x - y); for (let u = 0; u + 1 < c.length; u += 2) for (let i = Math.max(0, Math.ceil(c[u])); i <= Math.min(KW - 1, c[u + 1]); i++) under[j * KW + i] = 1; } }
  const run = (s, d, any) => { const o = new Uint8Array(s.length); for (let n = 2 * KW; n < s.length - 2 * KW; n++) { let v = any ? 0 : 1; for (let k = -2; k <= 2; k++) if (!!s[n + d * k] === any) { v = any ? 1 : 0; break; } o[n] = v; } return o; };
  const wide = run(run(run(run(kinds.map((k, n) => (under[n] || (k !== 0 && k !== 2) ? 1 : 0)), 1, false), KW, false), 1, true), KW, true), thin = (n) => kinds[n] === 1 && !under[n] && !wide[n], seen = new Uint8Array(KW * KD), strips = [];
  for (let j = 6; j < KD - 6; j++) for (let i = 6; i < KW - 6; i++) { const n0 = j * KW + i; if (seen[n0] || !thin(n0)) continue; const st = [n0]; seen[n0] = 1; let x1 = i, x2 = i, z1 = j, z2 = j; while (st.length) { const n = st.pop(), a = n % KW, c = (n - a) / KW; x1 = Math.min(x1, a); x2 = Math.max(x2, a); z1 = Math.min(z1, c); z2 = Math.max(z2, c); for (let q = -1; q <= 1; q++) for (let w = -1; w <= 1; w++) { const m = n + q * KW + w, e = a + w; if (e > 5 && e < KW - 6 && c + q > 5 && c + q < KD - 6 && !seen[m] && thin(m)) { seen[m] = 1; st.push(m); } } } const len = Math.hypot(x2 - x1, z2 - z1) * K; if (len > 4) strips.push([len, box.x1 + (x1 + x2) / 2 * K, box.z1 + (z1 + z2) / 2 * K]); }
  strips.sort((p, q) => q[0] - p[0]); ok(strips.length <= 6, 'no slivers of slabs up the middle of a road', `${strips.length} strips over 4 m${strips.length ? ', longest ' + where(strips.slice(0, 3)) : ''}`);
}

// 6. across an open square the ground is one sheet: how far any point is out of line with those six metres either side
{
  let worst = [0], n = 0; for (const [x1, z1, x2, z2] of [[138, -876, 162, -620], [172, -552, 184, -474], [300, -790, 350, -776], [237, -236, 241, -176]]) for (let x = x1; x <= x2; x += 2) for (let z = z1; z <= z2; z += 2) for (const [a, c] of [[6, 0], [0, 6]]) { const v = Math.abs(at(x, z) - (at(x - a, z - c) + at(x + a, z + c)) / 2); n++; if (v > worst[0]) worst = [v, x, z]; }
  ok(worst[0] < 0.4, 'squares and avenues have no ridges', `${n} places, worst ${worst[0].toFixed(2)} m at ${worst[1]},${worst[2]}`);
}

// 7. along the middle of every street that is not a stair, and straight on through every corner: how far it is out of line with those six metres before and behind
{
  const off = [], ends = new Map(), use = new Map(), segs = [], ways = M.streets.filter((s) => !s[4]).map((s) => { const q = []; for (let k = 0; k < s[0].length; k += 2) q.push([s[0][k] / 20, s[0][k + 1] / 20]); return { q, stair: s[1] === 'steps' }; }); let all = 0;
  for (const w of ways) for (const c of w.q) use.set(c.join(), (use.get(c.join()) || 0) + 1);
  for (const w of ways) { let cur = [w.q[0]]; for (let i = 1; i < w.q.length; i++) { cur.push(w.q[i]); if (i === w.q.length - 1 || use.get(w.q[i].join()) > 1) { segs.push({ q: cur, stair: w.stair }); cur = [w.q[i]]; } } }
  segs.forEach((s, i) => { for (const e of [0, 1]) { const k = (e ? s.q.at(-1) : s.q[0]).join(); if (!ends.has(k)) ends.set(k, []); ends.get(k).push([i, e]); } });
  const go = (s, e, far) => { const q = e ? [...s.q].reverse() : s.q, o = []; let L = 0; for (let k = 1; k < q.length && L < far; k++) { const dx = q[k][0] - q[k - 1][0], dz = q[k][1] - q[k - 1][1], l = Math.hypot(dx, dz) || 1e-6; for (let t = Math.ceil(L) - L || 1; t <= l + 1e-9; t++) o.push([q[k - 1][0] + (dx * t) / l, q[k - 1][1] + (dz * t) / l]); L += l; } return o; };
  const inside = ([x, z]) => x > box.x1 + 4 && x < box.x2 - 4 && z > box.z1 + 4 && z < box.z2 - 4, test = (c, a, e) => { if (!inside(c) || !inside(a) || !inside(e) || Math.hypot(a[0] - e[0], a[1] - e[1]) < 11) return; all++; off.push([Math.abs(at(...c) - (at(...a) + at(...e)) / 2), ...c]); };
  for (const s of segs) if (!s.stair) { const q = [s.q[0], ...go(s, 0, 1e9)]; for (let i = 6; i < q.length - 6; i++) test(q[i], q[i - 6], q[i + 6]); }
  for (const [k, l] of ends) for (let a = 0; a < l.length; a++) for (let c = a + 1; c < l.length; c++) { const A = segs[l[a][0]], B = segs[l[c][0]]; if (A.stair || B.stair) continue; const p = go(A, l[a][1], 14), q = go(B, l[c][1], 14), o = k.split(',').map(Number); if (p.length < 6 || q.length < 6) continue; const u = [p[5][0] - o[0], p[5][1] - o[1]], v = [q[5][0] - o[0], q[5][1] - o[1]]; if ((u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v)) > -0.5) continue; const line = [...[...p].reverse(), o, ...q], m = p.length; for (let i = Math.max(6, m - 5); i <= Math.min(line.length - 7, m + 5); i++) test(line[i], line[i - 6], line[i + 6]); }
  off.sort((p, r) => r[0] - p[0]); const over = (v) => off.filter((o) => o[0] > v).length; ok(over(0.15) < 720 && over(0.3) < 70, 'the streets are even, corners too', `${over(0.15)} m of ${all} bend by more than 15 cm in 12 m, ${over(0.3)} m by more than 30; worst ${where(off.slice(0, 1))}`);
}

for (const [v, n, note] of rows) console.log(v ? 'PASS ' : 'FAIL ', n.padEnd(44), note); const good = rows.filter((r) => r[0]).length;
console.log(`\n${good}/${rows.length} ground checks passed`); process.exitCode = good === rows.length ? 0 : 1;
