// The humps in the streets.
//   node tools/humps.mjs [folder with ground.bin and light.bin to start from]        run it after tools/banks.mjs
//
// porto.mjs settles the heights along the middle of every mapped way. Down a street with one such
// line that is all there is to say. Across a square, where half a dozen ways run side by side, each
// had its own idea of the height, and the ground between them was left in ridges. Here the open
// places are laid again as one sheet, as stiff as paving is, and so is every street that bends
// harder than a cart could take. Stairs, halls, river banks and steep hillsides are held as they are.
import fs from 'node:fs'; import zlib from 'node:zlib';
const from = process.argv[2] || 'public', un = (d, f) => zlib.gunzipSync(fs.readFileSync(`${d}/${f}`)), map = JSON.parse(un('public', 'porto.bin')), buf = un(from, 'ground.bin'), light = un(from, 'light.bin');
const [W, D, G] = map.grid, [KW, KD, K] = map.kinds, box = map.box, N = W * D, kind = buf.subarray(N * 3, N * 3 + KW * KD), side = buf.subarray(N * 3 + KW * KD, N * 3 + KW * KD * 2);
const X = (i) => box.x1 + i * G, Z = (j) => box.z1 + j * G, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), H = new Float64Array(N), shore = (n) => (buf[N * 2 + n] - 128) / 16; for (let n = 0; n < N; n++) H[n] = buf.readUInt16LE(n * 2) / 100 - 10;
const cell = (x, z) => clamp(Math.floor((z - box.z1) / K), 0, KD - 1) * KW + clamp(Math.floor((x - box.x1) / K), 0, KW - 1);
const inside = (p, x, z) => { let o = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[i], [c, d] = p[j]; if ((b > z) !== (d > z) && x < ((c - a) * (z - b)) / (d - b) + a) o = !o; } return o; };

// ---- the open places: squares and the avenue, corner by corner
const OPEN = [
  [[116, -912], [226, -912], [204, -856], [190, -760], [178, -700], [186, -668], [262, -598], [262, -572], [176, -592], [66, -574], [66, -612], [108, -700], [118, -770]],     // Aliados and Liberdade
  [[176, -596], [262, -596], [262, -566], [204, -566], [206, -470], [180, -444], [134, -444], [126, -500], [160, -540]],                                                     // in front of São Bento
  [[298, -876], [330, -880], [372, -800], [398, -742], [350, -728], [296, -744]],                                                                                            // Dom João I
  [[128, -330], [214, -330], [214, -268], [140, -268]],                                                                                                                      // north of the Sé
];
// and the lips: where a street meets the level floor of a hall, or a landing, all at once
const LIPS = [
  [[221, -264], [244, -264], [254, -186], [252, -164], [226, -164], [226, -200]],       // down to the bridge
  [[120, -265], [152, -265], [152, -250], [110, -250], [110, -258]],                                  // off the terrace of the Sé
  [[318, 279], [327, 279], [331, 268], [343, 268], [345, 302], [318, 302]],                                 // up to the avenue in Gaia
  [[430, -954], [524, -954], [524, -860], [430, -860]],                                  // round the market
  [[-66, 28], [-26, 28], [-26, 56], [-66, 56]],                                          // the shelter's door
  [[-78, 408], [-38, 408], [-38, 433], [-78, 433]],                                      // and the lodge's
];
const built = new Uint8Array(N), lip = new Uint8Array(N), zone = new Float32Array(N), pin = new Uint8Array(N);
for (const b of map.buildings) { const p = []; for (let k = 0; k < b[0].length; k += 2) p.push([b[0][k] / 20, b[0][k + 1] / 20]); const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]); for (let j = Math.max(0, Math.ceil((Math.min(...zs) - box.z1) / G)); j <= Math.min(D - 1, (Math.max(...zs) - box.z1) / G); j++) for (let i = Math.max(0, Math.ceil((Math.min(...xs) - box.x1) / G)); i <= Math.min(W - 1, (Math.max(...xs) - box.x1) / G); i++) if (inside(p, X(i), Z(j))) built[j * W + i] = 1; }
for (let n = 0; n < N; n++) if (OPEN.some((p) => inside(p, X(n % W), Z((n / W) | 0)))) zone[n] = 1; else if (LIPS.some((p) => inside(p, X(n % W), Z((n / W) | 0)))) lip[n] = 1;
const soften = (a, rounds, ok = null) => { for (let r = 0; r < rounds; r++) { const o = a.slice(); for (let j = 1; j < D - 1; j++) for (let i = 1; i < W - 1; i++) { const n = j * W + i; if (ok && !ok[n]) continue; let s = 2 * a[n], w = 2; for (const m of [n - 1, n + 1, n - W, n + W]) if (!ok || ok[m]) { s += a[m]; w++; } o[n] = s / w; } a = o; } return a; };

// ---- what is held: stairs, the halls, the landings of the bridge, the edge of the river
const hold = (x, z, r) => { for (let j = Math.max(0, Math.ceil((z - r - box.z1) / G)); j <= Math.min(D - 1, (z + r - box.z1) / G); j++) for (let i = Math.max(0, Math.ceil((x - r - box.x1) / G)); i <= Math.min(W - 1, (x + r - box.x1) / G); i++) if ((X(i) - x) ** 2 + (Z(j) - z) ** 2 <= r * r) pin[j * W + i] = 1; };
// (the mouths of a subway in the middle of a square go nowhere here: the square runs over them)
const mouth = (p, h) => h && Math.max(...h) - Math.min(...h) < 26 && ((n) => zone[n] || lip[n])(Math.round((p[1] / 20 - box.z1) / G) * W + Math.round((p[0] / 20 - box.x1) / G));
for (const [p, type, w10, , up, , hs] of map.streets) if ((type === 'steps' && !mouth(p, hs)) || up) for (let k = 0; k + 3 < p.length; k += 2) { const ax = p[k] / 20, az = p[k + 1] / 20, bx = p[k + 2] / 20, bz = p[k + 3] / 20, n = Math.ceil(Math.hypot(bx - ax, bz - az)) || 1; for (let t = 0; t <= n; t++) if (!up || t === 0 || t === n) hold(ax + ((bx - ax) * t) / n, az + ((bz - az) * t) / n, w10 / 20 + 2.6); }
for (const s of Object.values(map.sites)) { const [x1, x2, z1, z2] = s.rect, c = Math.cos(s.yaw), n = Math.sin(s.yaw), m = 1.5; for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) { const dx = X(i) - s.o[0], dz = Z(j) - s.o[2]; if (Math.abs(dx) > 220 || Math.abs(dz) > 220) continue; const x = dx * c - dz * n + s.a[0], z = dx * n + dz * c + s.a[2]; if (x > x1 - m && x < x2 + m && z > z1 - m && z < z2 + m) pin[j * W + i] = 1; } }
for (let n = 0; n < N; n++) if (shore(n) < 5) pin[n] = 1;

// ---- which streets bend too hard
const paved = new Uint8Array(N), slope = new Float32Array(N); for (let n = 0; n < N; n++) { const x = X(n % W), z = Z((n / W) | 0); let c = 0; for (const [a, b] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6], [0, 0]]) if (kind[cell(x + a, z + b)] < 3) c++; paved[n] = c > 2 ? 1 : 0; }
for (let j = 1; j < D - 1; j++) for (let i = 1; i < W - 1; i++) { const n = j * W + i; slope[n] = Math.hypot(H[n + 1] - H[n - 1], H[n + W] - H[n - W]) / (2 * G); }
const sl = soften(slope, 2), walk = new Uint8Array(N); for (let n = 0; n < N; n++) walk[n] = !built[n] && !pin[n] && paved[n] && sl[n] < 0.34 ? 1 : 0;
let bad = new Float32Array(N); for (let j = 3; j < D - 3; j++) for (let i = 3; i < W - 3; i++) { const n = j * W + i; if (!walk[n]) continue; for (const s of [1, W]) if (walk[n - s] && walk[n + s] && walk[n - 2 * s] && walk[n + 2 * s]) bad[n] = Math.max(bad[n], clamp((Math.abs(H[n] - (H[n - 2 * s] + H[n + 2 * s]) / 2) - 0.10) / 0.12, 0, 1)); }
{ const R = 5, t = bad.slice(), o = new Float32Array(N); for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) { let m = 0; for (let k = Math.max(0, i - R); k <= Math.min(W - 1, i + R); k++) m = Math.max(m, bad[j * W + k] * (1 - Math.abs(k - i) / (R + 1))); t[j * W + i] = m; } for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) { let m = 0; for (let k = Math.max(0, j - R); k <= Math.min(D - 1, j + R); k++) m = Math.max(m, t[k * W + i] * (1 - Math.abs(k - j) / (R + 1))); o[j * W + i] = m; } bad = o; }

// and along the middle of each way, whatever lies beside it: a step or a ridge across the road, unless it is a whole storey
const mend = new Uint8Array(N), at = (h, x, z) => { const u = (x - box.x1) / G, v = (z - box.z1) / G, i = Math.floor(u), j = Math.floor(v), a = u - i, c = v - j, n = j * W + i; return (h[n] * (1 - a) + h[n + 1] * a) * (1 - c) + (h[n + W] * (1 - a) + h[n + W + 1] * a) * c; }, ways = [];
for (const [p, type, w10, , up] of map.streets) { if (up || type === 'steps') continue; const q = []; for (let k = 0; k + 3 < p.length; k += 2) { const ax = p[k] / 20, az = p[k + 1] / 20, dx = p[k + 2] / 20 - ax, dz = p[k + 3] / 20 - az, L = Math.hypot(dx, dz); for (let t = 0; t < L; t += 1) q.push([ax + (dx * t) / L, az + (dz * t) / L]); } if (!q.some(([x, z]) => x < box.x1 + 6 || x > box.x2 - 6 || z < box.z1 + 6 || z > box.z2 - 6)) ways.push([q, Math.max(1.6, Math.min(5, w10 / 20 + 0.6))]); }
const rough = (H, q) => { const h = q.map((c) => at(H, ...c)); return h.map((v, i) => (i < 5 || i > h.length - 6 ? 0 : Math.abs(v - (h[i - 5] + h[i + 5]) / 2))); }, round = (x, z, R, f) => { for (let b = Math.ceil((z - R - box.z1) / G); b <= (z + R - box.z1) / G; b++) for (let a = Math.ceil((x - R - box.x1) / G); a <= (x + R - box.x1) / G; a++) if (a >= 0 && b >= 0 && a < W && b < D && (X(a) - x) ** 2 + (Z(b) - z) ** 2 <= R * R) f(b * W + a); };
const first = ways.map(([q]) => rough(H, q));
ways.forEach(([q, R], w) => { const off = first[w]; for (let i = 0; i < q.length; i++) { if (off[i] < 0.13) continue; let tall = 0; for (let k = Math.max(5, i - 9); k <= Math.min(q.length - 6, i + 9); k++) tall = Math.max(tall, off[k]); if (tall > 2) continue; for (let k = Math.max(0, i - 10); k <= Math.min(q.length - 1, i + 10); k++) { const near = 1 - Math.abs(k - i) / 12; round(...q[k], R, (n) => { if (built[n] || pin[n]) return; mend[n] = 1; bad[n] = Math.max(bad[n], near * clamp((off[i] - 0.1) / 0.1, 0, 1)); }); } } });

// ---- a sheet as stiff as it needs to be, and free to move where it must
const sheet = new Uint8Array(N), stiff = new Float64Array(N), soft = soften(zone, 6);
for (let n = 0; n < N; n++) { const z = built[n] || pin[n] ? 0 : zone[n]; if (z || (lip[n] && !built[n] && !pin[n] && (paved[n] || sl[n] < 0.5)) || mend[n] || (walk[n] && (bad[n] > 0.02 || soft[n] > 0.02))) sheet[n] = 1; stiff[n] = Math.max(14, 34 * soft[n]); }
const d = new Float64Array(N), leave = new Uint8Array(N); let most = 0, moved = 0;
for (let go = 0; go < 9; go++) {
const free = [], id = new Int32Array(N).fill(-1); most = moved = 0; d.fill(0); for (let n = 0; n < N; n++) if (leave[n]) sheet[n] = mend[n] = 0; for (let j = 2; j < D - 2; j++) for (let i = 2; i < W - 2; i++) { const n = j * W + i; if (sheet[n]) { id[n] = free.length; free.push(n); } }
// a node beside the sheet takes part, unmoved, if a street or a stair runs on from it
const cut = (a, b) => Math.abs(H[a] - H[b]) > 0.8 && !(zone[a] && zone[b]) && !(mend[a] && mend[b]) && !((lip[a] || pin[a]) && (lip[b] || pin[b])), part = (n) => sheet[n] || (!built[n] && (paved[n] || pin[n]) && sl[n] < 0.5);
const rows = [], add = (ns, cs, w) => { if (w > 0 && ns.some((n) => id[n] >= 0)) rows.push([ns, cs, w]); }, S = (ns) => { let s = 0; for (const n of ns) s = Math.max(s, sheet[n] ? stiff[n] : 0); return s; }, level = (ns) => ns.every((n) => zone[n]) ? 1 : 0;
for (let j = 1; j < D - 2; j++) for (let i = 1; i < W - 2; i++) {
  const n = j * W + i; if (!part(n)) continue;
  for (const s of [1, W]) if (part(n - s) && part(n + s) && !cut(n - s, n) && !cut(n, n + s)) { const t = [n - s, n, n + s]; add(t, [1, -2, 1], (S(t) / G) ** 4); }
  if (part(n + 1) && part(n + W) && part(n + W + 1) && !cut(n, n + 1) && !cut(n, n + W) && !cut(n + 1, n + W + 1) && !cut(n + W, n + W + 1)) { const t = [n, n + 1, n + W, n + W + 1]; add(t, [1, -1, -1, 1], 2 * (S(t) / G) ** 4); }
  for (const s of [1, W]) if (part(n + s) && !cut(n, n + s)) add([n, n + s], [1, -1], level([n, n + s]) * 24);
}
const M = free.length, x = new Float64Array(M), b = new Float64Array(M), dg = new Float64Array(M), hold2 = Float64Array.from({ length: N }, (_, n) => (zone[n] ? 0.2 : lip[n] ? 0.08 : 0.4 + 30 * (1 - Math.max(bad[n], Math.min(1, soft[n] * 1.6))) ** 2)), keep = (n) => hold2[n]; for (let k = 0; k < M; k++) { x[k] = H[free[k]]; b[k] = keep(free[k]) * H[free[k]]; dg[k] = keep(free[k]); }
for (const [ns, cs, w] of rows) for (let a = 0; a < ns.length; a++) { const k = id[ns[a]]; if (k < 0) continue; dg[k] += w * cs[a] * cs[a]; for (let c = 0; c < ns.length; c++) if (id[ns[c]] < 0) b[k] -= w * cs[a] * cs[c] * H[ns[c]]; }
const R4 = rows.length, ri = new Int32Array(R4 * 4).fill(-1), rc = new Float64Array(R4 * 4), rw = new Float64Array(R4), kf = Float64Array.from(free, keep); rows.forEach(([ns, cs, w], r) => { rw[r] = w; ns.forEach((n, a) => { ri[r * 4 + a] = id[n]; rc[r * 4 + a] = id[n] < 0 ? 0 : cs[a]; }); }); for (let k = 0; k < R4 * 4; k++) if (ri[k] < 0) ri[k] = 0;
const mul = (v, o) => { for (let k = 0; k < M; k++) o[k] = kf[k] * v[k]; for (let r = 0, k = 0; r < R4; r++, k += 4) { const s = rw[r] * (rc[k] * v[ri[k]] + rc[k + 1] * v[ri[k + 1]] + rc[k + 2] * v[ri[k + 2]] + rc[k + 3] * v[ri[k + 3]]); o[ri[k]] += rc[k] * s; o[ri[k + 1]] += rc[k + 1] * s; o[ri[k + 2]] += rc[k + 2] * s; o[ri[k + 3]] += rc[k + 3] * s; } };
{ const r = new Float64Array(M), p = new Float64Array(M), q = new Float64Array(M); mul(x, q); let rz = 0; for (let k = 0; k < M; k++) { r[k] = b[k] - q[k]; p[k] = r[k] / dg[k]; rz += r[k] * p[k]; } const r0 = rz; let it = 0; for (; it < 30000 && rz > r0 * 1e-11; it++) { mul(p, q); let pq = 0; for (let k = 0; k < M; k++) pq += p[k] * q[k]; const a = rz / pq; let z2 = 0; for (let k = 0; k < M; k++) { x[k] += a * p[k]; r[k] -= a * q[k]; z2 += (r[k] * r[k]) / dg[k]; } const be = z2 / rz; rz = z2; for (let k = 0; k < M; k++) p[k] = r[k] / dg[k] + be * p[k]; } console.log(`sheet of ${M} points, ${rows.length} ties, settled in ${it} rounds`); }

// ---- everything beside it follows, less and less over a few metres
for (let k = 0; k < M; k++) { d[free[k]] = x[k] - H[free[k]]; most = Math.max(most, Math.abs(d[free[k]])); if (Math.abs(d[free[k]]) > 0.05) moved++; }
{ const still = new Uint8Array(N); for (let n = 0; n < N; n++) still[n] = sheet[n] || (pin[n] && !built[n]) || (paved[n] && !built[n] && sl[n] < 0.5) ? 1 : 0; const near = []; { const by = new Uint8Array(N); for (const n of free) if (Math.abs(d[n]) > 0.01) for (let a = -12; a <= 12; a++) for (let c = -12; c <= 12; c++) { const m = n + a * W + c; if (m > W && m < N - W) by[m] = 1; } for (let n = 0; n < N; n++) if (by[n] && !still[n]) near.push(n); } for (let r = 0; r < 260; r++) for (const n of near) d[n] = (d[n - 1] + d[n + 1] + d[n - W] + d[n + W]) / (4 + (built[n] ? 0.06 : 0.16)); }

// ---- and looked over: a street that came out worse than it went in is left as it was
let worse = 0, more = 0; const sore = []; { const h = Float64Array.from(H, (v, n) => v + d[n]); ways.forEach(([q], w) => { rough(h, q).forEach((v, i) => { const [x, z] = q[i], n = Math.round((z - box.z1) / G) * W + Math.round((x - box.x1) / G); if (v < 0.12 || v < first[w][i] + 0.06 || zone[n] || lip[n]) return; worse++; if (!sore.some((s) => Math.hypot(s[0] - x, s[1] - z) < 20)) sore.push([x, z, v, first[w][i]]); round(x, z, 15, (m) => { if (!zone[m] && !lip[m] && sheet[m]) { leave[m] = 1; more++; } }); }); }); console.log(`  ${worse} m of street came out worse`); if (!more) { console.log('  still:', sore.map((s) => `${s[0].toFixed(0)},${s[1].toFixed(0)} ${s[3].toFixed(2)}>${s[2].toFixed(2)}`).join('  ')); break; } }
}

// a bank may not come out steeper than it was
{ const grade = (h, n) => Math.max(Math.abs(h[n + 1] - h[n]), Math.abs(h[n + W] - h[n]), Math.abs(h[n - 1] - h[n]), Math.abs(h[n - W] - h[n])) / G, h = Float64Array.from(H, (v, n) => v + d[n]), out = []; for (let j = 1; j < D - 1; j++) for (let i = 1; i < W - 1; i++) { const n = j * W + i; if (built[n] || !d[n]) continue; const a = grade(H, n), b = grade(h, n); if (b > 0.8 && b > a + 0.25 && !out.some((o) => Math.hypot(o[0] - X(i), o[1] - Z(j)) < 8)) out.push([X(i), Z(j), a, b]); } console.log(`steeper banks: ${out.length}  ${out.sort((p, q) => q[3] - p[3]).slice(0, 14).map((o) => `${o[0]},${o[1]} ${o[2].toFixed(1)}>${o[3].toFixed(1)}`).join('  ')}`); }

// ---- a bank that is no longer a bank is paved like what lies round it
let laid = 0; { const steep = (x, z) => { const i = clamp(Math.round((x - box.x1) / G), 0, W - 1), j = clamp(Math.round((z - box.z1) / G), 0, D - 1); return j * W + i; }, was = kind.slice(), seen = new Uint8Array(KW * KD), st = []; const ns = (() => { const s = new Float32Array(N); for (let j = 1; j < D - 1; j++) for (let i = 1; i < W - 1; i++) { const n = j * W + i, h = (m) => H[m] + d[m]; s[n] = Math.hypot(h(n + 1) - h(n - 1), h(n + W) - h(n - W)) / (2 * G); } return soften(s, 1); })();
  for (let n0 = 0; n0 < KW * KD; n0++) { if (seen[n0] || (was[n0] !== 3 && was[n0] !== 4)) continue; const at = (n) => steep(box.x1 + ((n % KW) + 0.5) * K, box.z1 + (((n / KW) | 0) + 0.5) * K); if (!zone[at(n0)]) continue; const cells = [], g0 = []; st.push(n0); seen[n0] = 1; while (st.length) { const n = st.pop(); cells.push(n); g0.push(sl[at(n)]); for (const m of [n - 1, n + 1, n - KW, n + KW]) if (m >= 0 && m < KW * KD && !seen[m] && (was[m] === 3 || was[m] === 4) && zone[at(m)]) { seen[m] = 1; st.push(m); } }
    const mean = g0.reduce((s, v) => s + v, 0) / g0.length, now = cells.reduce((s, n) => s + ns[at(n)], 0) / cells.length; if (now > 0.3 || (mean < 0.3 && cells.length * K * K > 60)) continue;
    for (const n of cells) { let to = -1; for (let r = 1; r < 60 && to < 0; r++) for (let k = -r; k <= r && to < 0; k++) for (const m of [n - r * KW + k, n + r * KW + k, n + k * KW - r, n + k * KW + r]) if (m >= 0 && m < KW * KD && was[m] < 3) { to = m; break; } if (to >= 0) { kind[n] = was[to]; side[n] = side[to]; laid++; } } } }

// ---- and written down, with the height of whatever stands there
for (let n = 0; n < N; n++) buf.writeUInt16LE(Math.max(0, Math.round((H[n] + d[n] + 10) * 100)), n * 2);
{ const [LX, LY, LZ] = map.light, o = LX * LY * LZ * 4, TW = Math.round(box.x2 - box.x1), TD = Math.round(box.z2 - box.z1); for (let j = 0; j < TD; j++) for (let i = 0; i < TW; i++) { const n = Math.min(D - 1, Math.round((j + 0.5) / G)) * W + Math.min(W - 1, Math.round((i + 0.5) / G)); if (d[n] && light[o + j * TW + i]) light[o + j * TW + i] = clamp(Math.round(light[o + j * TW + i] + d[n] * 1.8), 1, 255); } }
fs.writeFileSync('public/ground.bin', zlib.gzipSync(buf, { level: 9 })); fs.writeFileSync('public/light.bin', zlib.gzipSync(light, { level: 9 }));
console.log(`${(moved * G * G) | 0} m² of street moved, ${most.toFixed(2)} m at most; ${(laid * K * K) | 0} m² of bank paved again`);
