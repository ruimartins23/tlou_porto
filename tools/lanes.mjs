// The lanes of both banks, made even.
//   node tools/lanes.mjs          run it after tools/humps.mjs, which starts the ground afresh; then tools/bounce.mjs
//
// humps.mjs looks at one street at a time and holds its two ends and every stair where they are. In
// the old town a street is thirty metres long and begins on a stair, so there was nothing left to move.
// Here all the streets and stairs are one net, joined at their corners: it is drawn
// as smooth as the hill allows, a stair keeping its shape and leaning with whatever it stands on, and
// then the ground is fitted to it. Squares, halls, quays and bridges stay as they are.
import fs from 'node:fs'; import zlib from 'node:zlib'; import { OPEN, LAID } from './places.mjs';
const un = (f) => zlib.gunzipSync(fs.readFileSync(`public/${f}`)), map = JSON.parse(un('porto.bin')), buf = un('ground.bin'), light = un('light.bin'), [W, D, G] = map.grid, box = map.box, N = W * D;
const REACH = 30, BY = 14;                  // how far along the net a bump is felt; how far beside a street the ground follows
const X = (i) => box.x1 + i * G, Z = (j) => box.z1 + j * G, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), H = new Float64Array(N), shore = (n) => (buf[N * 2 + n] - 128) / 16; for (let n = 0; n < N; n++) H[n] = buf.readUInt16LE(n * 2) / 100 - 10;
const spot = (x, z) => { const u = clamp((x - box.x1) / G, 0, W - 1.001), v = clamp((z - box.z1) / G, 0, D - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, c = v - j, n = j * W + i; return [[n, n + 1, n + W, n + W + 1], [(1 - a) * (1 - c), a * (1 - c), (1 - a) * c, a * c]]; }, at = (h, x, z) => { const [n, w] = spot(x, z); return h[n[0]] * w[0] + h[n[1]] * w[1] + h[n[2]] * w[2] + h[n[3]] * w[3]; };
const node = (x, z) => clamp(Math.round((z - box.z1) / G), 0, D - 1) * W + clamp(Math.round((x - box.x1) / G), 0, W - 1), inside = (p, x, z) => { let o = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[i], [c, d] = p[j]; if ((b > z) !== (d > z) && x < ((c - a) * (z - b)) / (d - b) + a) o = !o; } return o; };
const eachIn = (p, f, r = 0) => { const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]); for (let j = Math.max(1, Math.ceil((Math.min(...zs) - r - box.z1) / G)); j <= Math.min(D - 2, (Math.max(...zs) + r - box.z1) / G); j++) for (let i = Math.max(1, Math.ceil((Math.min(...xs) - r - box.x1) / G)); i <= Math.min(W - 2, (Math.max(...xs) + r - box.x1) / G); i++) f(j * W + i, X(i), Z(j)); };
const pairs = (p) => { const o = []; for (let k = 0; k < p.length; k += 2) o.push([p[k] / 20, p[k + 1] / 20]); return o; };

// least squares: rows of up to four numbers that ought to add up to something, solved by conjugate gradients
function solve(M, rows, x) {
  const R = rows.length, id = new Int32Array(R * 4), co = new Float64Array(R * 4), w = new Float64Array(R), b = new Float64Array(M), dg = new Float64Array(M).fill(1e-9);
  rows.forEach(([ns, cs, wt, rhs], r) => { w[r] = wt; ns.forEach((n, k) => { id[r * 4 + k] = n; co[r * 4 + k] = cs[k]; b[n] += wt * cs[k] * rhs; dg[n] += wt * cs[k] * cs[k]; }); });
  const mul = (v, o) => { o.fill(0); for (let r = 0, k = 0; r < R; r++, k += 4) { const s = w[r] * (co[k] * v[id[k]] + co[k + 1] * v[id[k + 1]] + co[k + 2] * v[id[k + 2]] + co[k + 3] * v[id[k + 3]]); o[id[k]] += co[k] * s; o[id[k + 1]] += co[k + 1] * s; o[id[k + 2]] += co[k + 2] * s; o[id[k + 3]] += co[k + 3] * s; } };
  const r = new Float64Array(M), p = new Float64Array(M), q = new Float64Array(M); mul(x, q); let rz = 0; for (let k = 0; k < M; k++) { r[k] = b[k] - q[k]; p[k] = r[k] / dg[k]; rz += r[k] * p[k]; } let it = 0; const r0 = rz;
  for (; it < 20000 && rz > r0 * 1e-11 && rz > 1e-12; it++) { mul(p, q); let pq = 0; for (let k = 0; k < M; k++) pq += p[k] * q[k]; const a = rz / pq; let z2 = 0; for (let k = 0; k < M; k++) { x[k] += a * p[k]; r[k] -= a * q[k]; z2 += (r[k] * r[k]) / dg[k]; } const be = z2 / rz; rz = z2; for (let k = 0; k < M; k++) p[k] = r[k] / dg[k] + be * p[k]; }
  return it;
}

// ---- what stays: squares, halls, the river's edge, where a bridge comes down, the edge of the map
const pin = new Uint8Array(N), built = new Uint8Array(N); for (const p of OPEN) eachIn(p, (n, x, z) => { if (inside(p, x, z)) pin[n] = 1; });
for (const s of Object.values(map.sites)) { const [x1, x2, z1, z2] = s.rect, c = Math.cos(s.yaw), n = Math.sin(s.yaw), m = 1.5; for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) { const dx = X(i) - s.o[0], dz = Z(j) - s.o[2]; if (Math.abs(dx) > 220 || Math.abs(dz) > 220) continue; const x = dx * c - dz * n + s.a[0], z = dx * n + dz * c + s.a[2]; if (x > x1 - m && x < x2 + m && z > z1 - m && z < z2 + m) pin[j * W + i] = 2; } }
for (let n = 0; n < N; n++) { const i = n % W, j = (n / W) | 0; if (shore(n) < 1.5) pin[n] = 3; if (i < 4 || j < 4 || i > W - 5 || j > D - 5) pin[n] = 4; }
const round = (x, z, r, f) => { for (let j = Math.max(0, Math.ceil((z - r - box.z1) / G)); j <= Math.min(D - 1, (z + r - box.z1) / G); j++) for (let i = Math.max(0, Math.ceil((x - r - box.x1) / G)); i <= Math.min(W - 1, (x + r - box.x1) / G); i++) { const e = Math.hypot(X(i) - x, Z(j) - z); if (e <= r) f(j * W + i, e); } };
// (only the iron bridge is really there: the small ones the map has are not built, and hold nothing)
for (const s of map.streets) if (s[4]) { const p = pairs(s[0]); if (!/Ponte|Sousa Dias/.test(s[3] || '') && (s[3] || Math.hypot(p.at(-1)[0] - p[0][0], p.at(-1)[1] - p[0][1]) < 100)) continue; for (const [x, z] of [p[0], p.at(-1)]) round(x, z, s[2] / 20 + 2.6, (n) => { pin[n] = 5; }); } round(278, 9, 9, (n) => { pin[n] = 1; });
for (const [half, ...c] of LAID) for (let k = 1; k < c.length; k++) { const [a, b] = [c[k - 1], c[k]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let t = 0; t <= L; t += 1) round(a[0] + ((b[0] - a[0]) * t) / L, a[1] + ((b[1] - a[1]) * t) / L, half + 1.2, (n) => { if (Math.abs(H[n] - a[2] - ((b[2] - a[2]) * t) / L) < 1.2) pin[n] = 6; }); }
const homes = map.buildings.filter((b) => !b[8]).map((b) => pairs(b[0])), bins = new Map(), BIN = 20; for (const p of homes) { eachIn(p, (n, x, z) => { if (inside(p, x, z)) built[n] = 1; }); const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]); for (let u = Math.floor(Math.min(...xs) / BIN); u <= Math.max(...xs) / BIN; u++) for (let v = Math.floor(Math.min(...zs) / BIN); v <= Math.max(...zs) / BIN; v++) { const k = u + '|' + v; if (!bins.has(k)) bins.set(k, []); bins.get(k).push(p); } }
const housed = (x, z) => (bins.get(Math.floor(x / BIN) + '|' + Math.floor(z / BIN)) || []).some((p) => inside(p, x, z));
const bars = new Map(); for (const w of map.walls) { const p = pairs(w[0]); for (let k = 1; k < p.length; k++) { const n = Math.ceil(Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]) / 5) || 1, on = new Set(); for (let t = 0; t <= n; t++) on.add(Math.floor((p[k - 1][0] + ((p[k][0] - p[k - 1][0]) * t) / n) / 10) + '|' + Math.floor((p[k - 1][1] + ((p[k][1] - p[k - 1][1]) * t) / n) / 10)); for (const c of on) { if (!bars.has(c)) bars.set(c, []); bars.get(c).push([p[k - 1], p[k]]); } } }
const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), walled = (a, b) => { const u = Math.floor((a[0] + b[0]) / 20), v = Math.floor((a[1] + b[1]) / 20); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [c, d] of bars.get(u + i + '|' + (v + j)) || []) if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return true; return [0.2, 0.4, 0.6, 0.8].some((t) => housed(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)); };

// ---- the net: a point every metre along every way, and one point where ways meet
const P = [], byKey = new Map(), ways = []; const point = (x, z) => P.push([x, z]) - 1;
for (const s of map.streets) { if (s[4]) continue; const p = pairs(s[0]), ids = []; p.forEach(([x, z], k) => { const key = s[0][k * 2] + ',' + s[0][k * 2 + 1]; let v = byKey.get(key); if (v === undefined) byKey.set(key, (v = point(x, z))); if (k) { const [a, c] = p[k - 1], L = Math.hypot(x - a, z - c), n = Math.max(1, Math.round(L)); for (let t = 1; t < n; t++) ids.push(point(a + ((x - a) * t) / n, c + ((z - c) * t) / n)); } if (ids.at(-1) !== v) ids.push(v); }); if (ids.length > 1) ways.push({ ids, stair: s[1] === 'steps', half: clamp(s[2] / 20, 0.8, 7), s }); }
const M = P.length, raw = Float64Array.from(P, (q) => at(H, ...q)), dist = (a, b) => Math.max(0.3, Math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1])),
edges = Array.from({ length: M }, () => []);
for (const w of ways) if (!w.stair) for (let i = 1; i < w.ids.length; i++) { edges[w.ids[i]].push(w.ids[i - 1]); edges[w.ids[i - 1]].push(w.ids[i]); }
// A bump is measured the way it is walked: some six metres either side of a point, straight on through every corner.
// (Where a path turns, a level slope looks like a bump and is none.)
const turn = (a, v, b) => ((P[a][0] - P[v][0]) * (P[b][0] - P[v][0]) + (P[a][1] - P[v][1]) * (P[b][1] - P[v][1])) / (dist(a, v) * dist(v, b)), spans = [];
const within = ([x, z]) => x > box.x1 + 4 && x < box.x2 - 4 && z > box.z1 + 4 && z < box.z2 - 4;
const onward = (v, u) => { const o = [u]; let a = v, L = dist(v, u); while (L < 5.6) { let best = -0.5, to = -1; for (const w of edges[u]) if (w !== a) { const c = turn(a, u, w); if (c < best) { best = c; to = w; } } if (to < 0 || o.length > 24) break; a = u; u = to; o.push(u); L += dist(a, u); } return [o, L]; };
for (let v = 0; v < M; v++) { const n = [...new Set(edges[v])]; for (let a = 0; a < n.length; a++) for (let c = a + 1; c < n.length; c++) { if (turn(n[a], v, n[c]) > -0.5) continue; const [p, la] = onward(v, n[a]), [q, lb] = onward(v, n[c]); const [i, j] = [P[p.at(-1)], P[q.at(-1)]]; if (la < 4 || lb < 4 || Math.hypot(i[0] - j[0], i[1] - j[1]) < 0.92 * (la + lb) || [v, p.at(-1), q.at(-1)].some((m) => !within(P[m]))) continue; spans.push({ v, a: p.at(-1), b: q.at(-1), la, lb, ids: [v, ...p, ...q] }); } }
const off12 = (h, s) => Math.abs(h[s.v] - (h[s.a] * s.lb + h[s.b] * s.la) / (s.la + s.lb));
// a bump is felt some way up and down the net, and no further: elsewhere nothing moves
const next = Array.from({ length: M }, () => []), felt = new Float64Array(M).fill(1e9); for (const { ids } of ways) for (let i = 1; i < ids.length; i++) { const L = dist(ids[i - 1], ids[i]); next[ids[i]].push([ids[i - 1], L]); next[ids[i - 1]].push([ids[i], L]); }
{ const q = []; for (const s of spans) if (off12(raw, s) > 0.09) for (const v of s.ids) if (felt[v]) { felt[v] = 0; q.push(v); } for (let k = 0; k < q.length; k++) for (const [m, L] of next[q[k]]) if (felt[q[k]] + L < felt[m] - 0.01 && felt[q[k]] + L < REACH) { felt[m] = felt[q[k]] + L; q.push(m); } }
const fixed = P.map(([x, z], v) => felt[v] > REACH || spot(x, z)[0].some((n) => pin[n])), id = new Int32Array(M).fill(-1), free = []; for (let v = 0; v < M; v++) if (!fixed[v]) { id[v] = free.length; free.push(v); }

// ---- ties: a street bends as little as it can, a stair keeps its shape, two ways over the same paving are level with each other
const stiff = new Float64Array(M).fill(7), bends = [], ties = [];
const bend = (a, m, b, stair) => { const p = dist(a, m), q = dist(m, b), k = 2 / (p + q); bends.push([[a, m, b], [k / p, -k / p - k / q, k / q], (p + q) / 2, stair]); };
for (const { ids, stair } of ways) for (let i = 1; i < ids.length - 1; i++) bend(ids[i - 1], ids[i], ids[i + 1], stair);
{ const along = new Set(); for (const { ids } of ways) for (let i = 1; i < ids.length - 1; i++) { along.add(ids[i - 1] + ',' + ids[i] + ',' + ids[i + 1]); along.add(ids[i + 1] + ',' + ids[i] + ',' + ids[i - 1]); }
  for (let v = 0; v < M; v++) { const n = [...new Set(edges[v])]; for (let a = 0; a < n.length; a++) for (let c = a + 1; c < n.length; c++) if (turn(n[a], v, n[c]) < -0.5 && !along.has(n[a] + ',' + v + ',' + n[c])) bend(n[a], v, n[c], false); } }
{ const near = new Map(); ways.forEach((w, k) => { if (!w.stair) w.ids.forEach((v) => { const c = Math.floor(P[v][0] / 8) + '|' + Math.floor(P[v][1] / 8); if (!near.has(c)) near.set(c, []); near.get(c).push([v, k]); }); });
  for (const l of near.values()) for (const [v, k] of l) { const u = Math.floor(P[v][0] / 8), c = Math.floor(P[v][1] / 8); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [m, o] of near.get(u + i + '|' + (c + j)) || []) { if (m <= v || k === o || (fixed[m] && fixed[v])) continue; const L = Math.hypot(P[m][0] - P[v][0], P[m][1] - P[v][1]), on = Math.max(ways[k].half, ways[o].half); if (L > on + 1.6 || L < 0.3 || Math.abs(raw[m] - raw[v]) > 0.35 * L + 0.3 || walled(P[v], P[m])) continue; ties.push([v, m, L < on ? 0 : raw[v] - raw[m], L < on ? 0.5 : 0.25]); } } }
// it trusts the survey more the further it is from a bump, and most of all where a way comes to an end
const trust = Float64Array.from(felt, (f) => 1 + (Math.max(0, Math.min(f, REACH) - 8) / 7) ** 2); next.forEach((l, v) => { if (new Set(l.map((q) => q[0])).size < 2) trust[v] = 1e5; });
// corners where the net would swing past the mark: a height to keep to, or none to keep the survey's
const KNOWN = [[136, -524, 2, 56.9], [129.5, -528, 4, 56.7], [-30, 37, 5], [345, 190, 11], [321, 192, 8], [-246, -9, 7]], mark = raw.slice(); for (const [x, z, r, y] of KNOWN) P.forEach((q, v) => { if (Math.hypot(q[0] - x, q[1] - z) < r) { trust[v] = 1e5; mark[v] = y ?? raw[v]; } });
const grade = (f, ids) => ids.map((_, i) => (i < 2 || i > ids.length - 3 ? 0 : Math.abs(f[ids[i + 2]] - f[ids[i - 2]]) / (dist(ids[i - 2], ids[i - 1]) + dist(ids[i - 1], ids[i]) + dist(ids[i], ids[i + 1]) + dist(ids[i + 1], ids[i + 2]))));
const was = ways.map((w) => [grade(raw, w.ids)]), cap = new Float64Array(M).fill(17), spots = new Map(); P.forEach(([x, z], v) => { const c = Math.floor(x / 12) + '|' + Math.floor(z / 12); if (!spots.has(c)) spots.set(c, []); spots.get(c).push(v); });
const h = raw.slice(); let rounds = 0;
for (let go = 0; go < 11; go++) {
  const rows = [], add = (ns, cs, w, rhs = 0) => { const a = [], c = []; ns.forEach((v, k) => { if (id[v] < 0) rhs -= cs[k] * raw[v]; else { a.push(id[v]); c.push(cs[k]); } }); if (a.length) rows.push([a, c, w, rhs]); };
  for (const [ns, cs, L, stair] of bends) { const s = stair ? 5 : Math.max(stiff[ns[0]], stiff[ns[1]], stiff[ns[2]]); add(ns, cs, s ** 4 * L, stair ? ns.reduce((t, v, k) => t + cs[k] * raw[v], 0) : 0); }
  for (const [a, b, off, w] of ties) add([a, b], [1, -1], w * 4, off); free.forEach((v) => add([v], [1], trust[v], mark[v]));
  const x = Float64Array.from(free, (v) => h[v]); rounds += solve(free.length, rows, x); free.forEach((v, k) => { h[v] = x[k]; });
  // and where that was not enough, stiffer; but where a street came out steeper or rougher than it was, it gives way
  let left = 0, worse = 0; for (const s of spans) if (off12(h, s) > 0.11) { left++; for (const v of s.ids) stiff[v] = Math.max(stiff[v], 7 * 1.18 ** (go + 1)); }
  // no street is taken far from where the survey has it to please another
  for (const v of free) { const far = Math.abs(h[v] - mark[v]); if (far > 0.5) trust[v] = Math.min(300, trust[v] * (far > 0.9 ? 1.8 : 1.3)); }
  const ease = new Set(); ways.forEach((w, k) => { if (w.stair) return; const g = grade(h, w.ids); w.ids.forEach((v, i) => { if (g[i] > 0.24 && g[i] > was[k][0][i] + 0.1) { worse++; const [x, z] = P[v], a = Math.floor(x / 12), b = Math.floor(z / 12); for (let c = -1; c <= 1; c++) for (let e = -1; e <= 1; e++) for (const m of spots.get(a + c + '|' + (b + e)) || []) if (Math.hypot(P[m][0] - x, P[m][1] - z) < 10) ease.add(m); } }); });
  for (const v of ease) cap[v] = Math.max(4, cap[v] * 0.8); for (let v = 0; v < M; v++) stiff[v] = Math.min(stiff[v], cap[v]); console.log(`  net of ${free.length} points: ${left} m still bend, ${worse} m came out worse`);
}

if (process.env.WHY) {      // what holds the bends that are left: said for each, worst first
  const stairs = new Set(ways.flatMap((w) => (w.stair ? w.ids : []))), tied = new Map(); for (const [a, b, off] of ties) for (const [p, q, o] of [[a, b, off], [b, a, -off]]) { if (!tied.has(p)) tied.set(p, []); tied.get(p).push([q, o]); }
  const l = spans.map((s) => [off12(h, s), s]).filter((q) => q[0] > 0.2).sort((a, b) => b[0] - a[0]), done = []; for (const [m, s] of l) { const [x, z] = P[s.v]; if (done.some((d) => Math.hypot(d[0] - x, d[1] - z) < 14)) continue; done.push([x, z]);
    console.log(`WHY ${m.toFixed(2)} ${x.toFixed(0)},${z.toFixed(0)} raw ${off12(raw, s).toFixed(2)} | ${raw[s.a].toFixed(1)}>${h[s.a].toFixed(1)}  ${raw[s.v].toFixed(1)}>${h[s.v].toFixed(1)}  ${raw[s.b].toFixed(1)}>${h[s.b].toFixed(1)} over ${s.la.toFixed(0)}+${s.lb.toFixed(0)} | fixed ${s.ids.filter((v) => fixed[v]).length}/${s.ids.length} on a stair ${s.ids.filter((v) => stairs.has(v)).length} dead end ${s.ids.filter((v) => trust[v] > 1e4).length} tied ${s.ids.filter((v) => tied.has(v)).length} stiff ${stiff[s.v].toFixed(0)} held by ${[...new Set(s.ids.flatMap((v) => spot(...P[v])[0].map((n) => pin[n])))].filter(Boolean).map((k) => ['', 'square', 'hall', 'river', 'edge', 'bridge', 'by hand'][k]).join('+') || 'nothing'}`); if (done.length > 75) break; }
}

// ---- the ground is fitted to the net, and what lies beside a street follows it, less and less
const by = new Uint8Array(N), road = new Uint8Array(N), rows = [], want = []; let lifted = 0;
const own = new Map(); for (const w of ways) w.ids.forEach((v) => round(...P[v], w.half + 1.5, (n, e) => { const o = own.get(n), d = e - w.half; if (!o || d < o[0]) own.set(n, [d, h[v]]); }));
for (const w of ways) { const { ids, half } = w, shift = ids.map((v) => h[v] - raw[v]); if (!shift.some((v) => Math.abs(v) > 0.004)) continue;
  const reach = half > 1.6 ? [-1, -0.5, 0, 0.5, 1] : [-1, 0, 1], cross = reach.map(() => []); ids.forEach((v, i) => { const a = P[ids[Math.max(0, i - 1)]], b = P[ids[Math.min(ids.length - 1, i + 1)]], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; reach.forEach((o, k) => { const x = P[v][0] - ((b[1] - a[1]) / L) * o * half, z = P[v][1] + ((b[0] - a[0]) / L) * o * half; cross[k].push([x, z, at(H, x, z) - raw[v]]); }); });
  reach.forEach((o, k) => cross[k].forEach(([x, z, off], i) => { if (fixed[ids[i]] && Math.abs(shift[i]) < 0.004 && o === 0) { want.push([x, z, raw[ids[i]], 1]); return; } const other = (d) => o && Math.abs(d) > 1.5 * Math.max(1, half / 2.5); if ((o && housed(x, z)) || (other(off) && !w.stair)) return;      // (the edge of a street under a cliff is not the top of the cliff)
    let s = 0, n = 0; for (let q = Math.max(0, i - 6); q <= Math.min(ids.length - 1, i + 6); q++) if (!other(cross[k][q][2])) { s += cross[k][q][2]; n++; } const y = h[ids[i]] + (w.stair ? off : s / (n || 1)), mine = own.get(node(x, z)); if (o && mine && Math.abs(mine[1] - h[ids[i]]) > 0.4) return; want.push([x, z, y, o ? 0.4 : 1.5]); })); }
for (const [x, z, y] of want) { round(x, z, BY, (n) => { if (!pin[n]) by[n] = 1; }); round(x, z, 2.1, (n) => { if (Math.abs(H[n] - y) < 2) road[n] = 1; }); }
// a sheer drop stays sheer: only what is walked on moves there
for (let n = W; n < N - W; n++) if (by[n] && !road[n] && [1, -1, W, -W].some((s) => Math.abs(H[n + s] - H[n]) > 3)) by[n] = 0;
const gid = new Int32Array(N).fill(-1), cells = []; for (let n = 0; n < N; n++) if (by[n]) { gid[n] = cells.length; cells.push(n); }
const put = (ns, cs, w, rhs) => { const a = [], c = []; ns.forEach((n, k) => { if (gid[n] >= 0 && cs[k]) { a.push(gid[n]); c.push(cs[k]); } }); if (a.length) rows.push([a, c, w, rhs]); };
for (const [x, z, y, w] of want) { const [ns, cs] = spot(x, z); put(ns, cs, 40 * w, y - at(H, x, z)); }
for (const n of cells) { for (const s of [1, W]) { const t = [n - s, n, n + s]; put(t, [1, -2, 1], 1.5, t.every((m) => road[m]) ? -(H[n - s] - 2 * H[n] + H[n + s]) : 0); put([n, n + s], [1, -1], road[n] ? 0 : 0.06, 0); } put([n], [1], road[n] ? 1e-4 : built[n] ? 0.002 : 0.008, 0); }
const d = new Float64Array(N); { const x = new Float64Array(cells.length); rounds = solve(cells.length, rows, x); cells.forEach((n, k) => { d[n] = x[k]; }); }

const h2 = Float64Array.from(H, (v, n) => v + d[n]); let most = 0, moved = 0; for (const n of cells) { most = Math.max(most, Math.abs(d[n])); if (Math.abs(d[n]) > 0.05) moved++; }
{ const count = (f) => { let a = 0, b = 0; for (const s of spans) { const v = off12(f, s); if (v > 0.15) a++; if (v > 0.3) b++; } return `${a} m bend by more than 15 cm in 12 m, ${b} m by more than 30`; }, now = Float64Array.from(P, (q) => at(h2, ...q)); console.log(`before: ${count(raw)}\nthe net: ${count(h)}\nthe ground: ${count(now)}`); }
{ const grade = (f, n) => Math.max(...[1, -1, W, -W].map((s) => Math.abs(f[n + s] - f[n]))) / G, out = []; for (const n of cells) { if (built[n]) continue; const a = grade(H, n), b = grade(h2, n); if (b > 0.7 && b > a + 0.2 && !out.some((o) => Math.hypot(o[0] - X(n % W), o[1] - Z((n / W) | 0)) < 8)) out.push([X(n % W), Z((n / W) | 0), a, b]); } console.log(`banks that came out steeper: ${out.length}  ${out.sort((p, q) => q[3] - q[2] - p[3] + p[2]).slice(0, 16).map((o) => `${o[0]},${o[1]} ${o[2].toFixed(1)}>${o[3].toFixed(1)}`).join('  ')}`); }
for (let n = 0; n < N; n++) if (d[n]) buf.writeUInt16LE(Math.max(0, Math.round((h2[n] + 10) * 100)), n * 2);
{ const [LX, LY, LZ] = map.light, o = LX * LY * LZ * 4, TW = Math.round(box.x2 - box.x1), TD = Math.round(box.z2 - box.z1); for (let j = 0; j < TD; j++) for (let i = 0; i < TW; i++) { const n = Math.min(D - 1, Math.round((j + 0.5) / G)) * W + Math.min(W - 1, Math.round((i + 0.5) / G)); if (d[n] && light[o + j * TW + i]) light[o + j * TW + i] = clamp(Math.round(light[o + j * TW + i] + d[n] * 1.8), 1, 255); } }
fs.writeFileSync('public/ground.bin', zlib.gzipSync(buf, { level: 9 })); fs.writeFileSync('public/light.bin', zlib.gzipSync(light, { level: 9 }));
console.log(`${ways.length} ways; ${(moved * G * G) | 0} m² of ground moved, ${most.toFixed(2)} m at most`);
