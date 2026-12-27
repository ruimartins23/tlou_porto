// The humps in the streets.
//   node tools/humps.mjs [folder with ground.bin and light.bin to start from]        run it after tools/banks.mjs and tools/passages.mjs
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
  [[350, 266], [358, 262], [384, 253], [405, 245], [405, 262], [394, 268], [391, 282], [380, 304], [350, 304]],                                                             // the terrace of the Serra do Pilar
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
// where the survey is no help: roads laid by hand, half their width and then x, z and height, corner by corner
const LAID = [
  [3.8, [348.8, 261.5, 61], [354.3, 255.8, 59.8], [363.3, 251.3, 57.8], [377, 241, 54.2], [396, 227, 49.6], [415, 213, 45.3], [434, 199, 41.2], [455, 188, 37.3], [466, 183.6, 35.4]],      // Rua do Casino da Ponte
  [4.2, [348.8, 261.5, 61], [356.6, 260.6, 60.95], [371, 254, 61.3], [382, 249, 61.6], [393, 244, 61.9], [404, 239, 62.4], [415, 234, 63], [426, 229, 62.4]],                                // the track along the cliff
  [3.4, [316.4, 239.2, 26.9], [322.8, 231.7, 25.6], [337, 221.7, 23.6], [345.6, 211.9, 22.4]],                                                                                               // Calçada da Serra, under the bridge
  [1.9, [345.6, 209.3, 22.2], [336.6, 213.4, 22.8]],                                                                                                                                        // the footpath there
  [1.9, [336.6, 213.4, 22.8], [333.8, 214, 22.7], [322.6, 215.9, 22.6], [320.2, 218.5, 23.2], [322.2, 224.7, 24.6]],                                                                        // and on round the foot of the pier
  [2.8, [300, 308, 50.8], [296.1, 304.5, 50.1], [290, 299, 49], [283.5, 292.8, 48.2], [282.4, 294.6, 48.2], [287, 299, 48.7], [294, 305.1, 49.8]],                                         // round the corner house at the edge
  [2.4, [292.4, 309.9, 49.7], [287, 304.5, 49.1], [281.4, 299.3, 48.3], [279.1, 304.9, 48.2], [289.1, 308.8, 49.4], [288.2, 310.4, 49.1], [276.7, 306.2, 47.8]],
  [1.8, [276.7, 306.2, 47.8], [272.9, 315.7, 47], [270.6, 322.2, 47.1], [285.9, 329.1, 49.2]],
  [2.4, [117.7, 481.4, 13.5], [119, 481.4, 13.7], [119.6, 474, 13.9], [120.4, 464, 14.5], [121, 456.3, 14.9], [126.5, 443.7, 15.5], [130.4, 436.1, 15.6]],                                // Rua da Barroca, a storey below
  [2.3, [120.1, 511, 22.6], [122.3, 492, 20.5], [123.8, 479, 20.1], [125.2, 467.4, 19.4], [125.6, 462.9, 18.9], [126.8, 455.5, 17.9], [128.6, 449.1, 16.9], [131, 442.5, 16.2]],             // the pavement of Rua de General Torres
  [4.2, [277, 2.9, 8.75], [277.5, 5, 8.82], [280.1, 15.8, 8.82]],                                    // the quay in the Ribeira, level with the lower road of the bridge
  [4.2, [314.9, 162.7, 9.37], [317.1, 171.9, 9.4]],                                                 // and in Gaia
];
const PAVE = new Set([0, 1, 2, 3, 4]), OPENLY = new Set([2, 3, 4, 8, 10, 11]);       // the ones to pave where the map had hillside, and the ones that need no wall
// ways the map draws on top of each other though a storey lies between them, and a path through a pier: a stride or two aside
const MOVED = [[120.3, 481.4, 119, 481.4], [122.8, 456.3, 121, 456.3], [123.7, 467.4, 125.2, 467.4], [124.3, 462.9, 125.6, 462.9], [125.5, 455.5, 126.8, 455.5], [127.7, 449.1, 128.6, 449.1],
  [334.9, 214.3, 336.6, 213.4], [333.4, 211.1, 333.8, 214], [322, 212.7, 322.6, 215.9], [319.8, 214.4, 320.2, 218.5]];
for (const [p] of map.streets) for (let k = 0; k < p.length; k += 2) for (const [x, z, x2, z2] of MOVED) if (Math.abs(p[k] / 20 - x) < 0.08 && Math.abs(p[k + 1] / 20 - z) < 0.08) { p[k] = Math.round(x2 * 20); p[k + 1] = Math.round(z2 * 20); break; }
// lines that ran into a pier, a corner or somebody's hall, drawn again round it (artifacts/reroute.mjs finds them)
{ let n = 0, gone = 0; const list = JSON.parse(fs.readFileSync(new URL('./detours.json', import.meta.url))), was = new Map(list.map(([a, b]) => [a.join(), b])); map.gone ||= []; const before = [...map.gone], seat = (i) => { for (const g of before) if (g <= i) i++; return i; }; map.streets = map.streets.filter((s, i) => { const to = was.get(s[0].join()); if (!to) return true; if (!to.length) { gone++; map.gone.push(seat(i)); return false; } s[0] = to; n++; if (s[6]) s[6] = null; return true; }); map.gone.sort((a, b) => a - b); console.log(`${n} ways drawn round what stood on them, ${gone} that were inside a building left out`); }
// the stairs that tools/passages.mjs put right have their heights from the ground they stand on
for (const s of map.streets) if (s[6] === 1) s[6] = s[0].flatMap((v, k) => (k % 2 ? [] : [Math.round(H[Math.round((s[0][k + 1] / 20 - box.z1) / G) * W + Math.round((v / 20 - box.x1) / G)] * 20)]));
// the quay walls stop where the lower road of the bridge goes out over the water
map.walls = map.walls.flatMap((w) => { const q = w[0].map((v) => v / 20), is = (...p) => p.length <= q.length && p.every((v, k) => Math.abs(v - q[k]) < 0.06); if (is(316.65, 164.65, 314.95, 165)) return []; if (is(273.45, 20.35, 297.45, 1.9)) return [[[273.45, 20.35, 276.3, 18.15].map((v) => Math.round(v * 20)), ...w.slice(1)], [[283.65, 12.5, ...q.slice(2)].map((v) => Math.round(v * 20)), ...w.slice(1)]]; return [w]; });
// houses that stand over a street, and how high the arch under them is, x10
const ARCH = [[149.3, 355.4, 36], [498, 650, 38]];
for (const b of map.buildings) { const p = []; for (let k = 0; k < b[0].length; k += 2) p.push([b[0][k] / 20, b[0][k + 1] / 20]); const h = ARCH.find(([x, z]) => inside(p, x, z))?.[2]; if (h) { while (b.length < 8) b.push(0); b[8] = h; } if (!b[8]) continue; const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]); for (let v = Math.min(...zs); v <= Math.max(...zs); v += K) for (let u = Math.min(...xs); u <= Math.max(...xs); u += K) if (inside(p, u, v) && kind[cell(u, v)] > 2) kind[cell(u, v)] = 0; }
// a lane that was given room (tools/passages.mjs) is paved to the wall
for (const [q, r20] of map.lanes || []) for (let k = 0; k + 3 < q.length; k += 2) { const ax = q[k] / 20, az = q[k + 1] / 20, bx = q[k + 2] / 20, bz = q[k + 3] / 20, L = Math.hypot(bx - ax, bz - az), r = r20 / 20 + 0.3; for (let t = 0; t <= L; t += 0.3) for (let u = -r; u <= r; u += 0.3) { const n = cell(ax + ((bx - ax) * t - (bz - az) * u) / L, az + ((bz - az) * t + (bx - ax) * u) / L); if (kind[n] > 2) kind[n] = 0; } }
const EVEN = (process.argv[3] || '-581,150,831,681').split(',').map(Number);     // and in here every way is made even along its own length
const built = new Uint8Array(N), lip = new Uint8Array(N), zone = new Float32Array(N), pin = new Uint8Array(N);
for (const b of map.buildings) { if (b[8]) continue; const p = []; for (let k = 0; k < b[0].length; k += 2) p.push([b[0][k] / 20, b[0][k + 1] / 20]); const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]); for (let j = Math.max(0, Math.ceil((Math.min(...zs) - box.z1) / G)); j <= Math.min(D - 1, (Math.max(...zs) - box.z1) / G); j++) for (let i = Math.max(0, Math.ceil((Math.min(...xs) - box.x1) / G)); i <= Math.min(W - 1, (Math.max(...xs) - box.x1) / G); i++) if (inside(p, X(i), Z(j))) built[j * W + i] = 1; }
for (let n = 0; n < N; n++) if (OPEN.some((p) => inside(p, X(n % W), Z((n / W) | 0)))) zone[n] = 1; else if (LIPS.some((p) => inside(p, X(n % W), Z((n / W) | 0)))) lip[n] = 1;
const soften = (a, rounds, ok = null) => { for (let r = 0; r < rounds; r++) { const o = a.slice(); for (let j = 1; j < D - 1; j++) for (let i = 1; i < W - 1; i++) { const n = j * W + i; if (ok && !ok[n]) continue; let s = 2 * a[n], w = 2; for (const m of [n - 1, n + 1, n - W, n + W]) if (!ok || ok[m]) { s += a[m]; w++; } o[n] = s / w; } a = o; } return a; };

// ---- the end of the bridge in Gaia. From above it is one mound with the hill; in truth the deck runs on over
// Calçada da Serra to a wall of stone. The ground under it is laid between the street and the houses.
const H0 = H.slice(), END = { x: 322.8, z: 231.7, ux: 0.8176, uz: -0.5758, foot: 3.6, back: 5.7 };
{ const c = LAID[2].slice(1), low = [], held = new Map(), o = (x, z) => (x - END.x) * -END.uz + (z - END.z) * END.ux, t = (x, z) => (x - END.x) * END.ux + (z - END.z) * END.uz;
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) { const x = X(i), z = Z(j), n = j * W + i; if (x < 321 || x > 345 || z < 207 || z > 240 || o(x, z) >= END.back || t(x, z) < -3 || built[n]) continue; low.push(n); let e = 1e9, y = 0; for (let k = 1; k < c.length; k++) { const a = c[k - 1], b = c[k], dx = b[0] - a[0], dz = b[1] - a[1], u = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1), m = Math.hypot(a[0] + dx * u - x, a[1] + dz * u - z); if (m < e) { e = m; y = a[2] + (b[2] - a[2]) * u; } } if (e < 3.2 || o(x, z) > 0) held.set(n, y); }
  const cut = new Set(low); for (const n of low) H[n] = held.get(n) ?? 23; for (let r = 0; r < 600; r++) for (const n of low) { if (held.has(n)) continue; let s = 0, w = 0; for (const m of [n - 1, n + 1, n - W, n + W]) if (cut.has(m) || (!built[m] && o(X(m % W), Z((m / W) | 0)) < END.back)) { s += H[m]; w++; } if (w) H[n] = s / w; }
  console.log(`under the end of the bridge: ${low.length * G * G} m² cut, ${Math.max(...low.map((n) => H0[n] - H[n])).toFixed(1)} m at most`); }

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

// a height to aim for: along the roads laid by hand, and along every way that is rough
const goal = new Float64Array(N), sure = new Float64Array(N), hand = new Uint8Array(N); const aim = (q, R, h, by, half) => { const near = new Map(); q.forEach(([x, z], i) => round(x, z, R, (n) => { const e = Math.hypot(X(n % W) - x, Z((n / W) | 0) - z), o = near.get(n); if ((built[n] && e > 1.5) || pin[n] || zone[n]) return; if (!o || e < o[0]) near.set(n, [e, h[i]]); })); for (const [n, [e, v]] of near) { if (!asked.has(n)) asked.set(n, []); asked.get(n).push([1.05 - e / (R + 0.2), v, e - half - (by ? 0.5 : 0)]); if (by) hand[n] = 1; } }, asked = new Map();
for (const [R, ...c] of LAID) { const q = [], h = []; for (let k = 0; k + 1 < c.length; k++) { const [ax, az, ah] = c[k], [bx, bz, bh] = c[k + 1], L = Math.hypot(bx - ax, bz - az); for (let t = 0; t < L; t += 0.5) { q.push([ax + ((bx - ax) * t) / L, az + ((bz - az) * t) / L]); h.push(ah + ((bh - ah) * t) / L); } } aim(q, R, h, true, R - 1.05); }
const byHand = (x, z) => LAID.some(([, ...c]) => c.some((b, i) => { if (!i) return false; const a = c[i - 1], dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1); return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) < 1.5; }));
let evened = 0; ways.forEach(([q, R], w) => {
  const o = first[w]; if (!o.some((v) => v > 0.12) || !q.some(([x, z]) => x > EVEN[0] && z > EVEN[1] && x < EVEN[2] && z < EVEN[3])) return;
  const raw = q.map((c) => at(H, ...c)), n = raw.length, tall = raw.map((_, i) => { let m = 0; for (let k = Math.max(5, i - 12); k <= Math.min(n - 6, i + 12); k++) m = Math.max(m, o[k]); return m > 2.6; }), fix = q.map(([x, z], i) => i === 0 || i === n - 1 || tall[i] || pin[Math.round((z - box.z1) / G) * W + Math.round((x - box.x1) / G)]);
  let h = raw.slice(); for (let r = 0; r < 90; r++) { const t = h.slice(); for (let i = 1; i < n - 1; i++) if (!fix[i]) t[i] = (h[i - 1] + 2 * h[i] + h[i + 1]) / 4; h = t; }
  const c = [], v = []; q.forEach((p, i) => { if (!tall[i] && !byHand(...p)) { c.push(p); v.push(h[i]); } }); aim(c, Math.max(3, Math.min(R, 3.6)), v, false, R - 0.6); evened += n;
});
// where two ways pass close by at different heights, the ground belongs to the one whose edge is nearer
for (const [n, l] of asked) { l.sort((a, b) => a[2] - b[2]); for (const [w, v] of l) if (Math.abs(v - l[0][1]) < 0.8) { goal[n] += Math.max(0.05, w) * v; sure[n] += Math.max(0.05, w); } goal[n] /= sure[n]; }
console.log(`${evened} m of way made even along its length`);

// ---- a sheet as stiff as it needs to be, and free to move where it must
const sheet = new Uint8Array(N), stiff = new Float64Array(N), soft = soften(zone, 6);
for (let n = 0; n < N; n++) { const z = built[n] || pin[n] ? 0 : zone[n]; if (z || (lip[n] && !built[n] && !pin[n] && (paved[n] || sl[n] < 0.5)) || mend[n] || sure[n] || (walk[n] && (bad[n] > 0.02 || soft[n] > 0.02))) sheet[n] = 1; stiff[n] = Math.max(14, 34 * soft[n]); }
const d = new Float64Array(N), leave = new Uint8Array(N); let most = 0, moved = 0;
for (let go = 0; go < 9; go++) {
const free = [], id = new Int32Array(N).fill(-1); most = moved = 0; d.fill(0); for (let n = 0; n < N; n++) if (leave[n] && !sure[n]) sheet[n] = mend[n] = 0; for (let j = 2; j < D - 2; j++) for (let i = 2; i < W - 2; i++) { const n = j * W + i; if (sheet[n]) { id[n] = free.length; free.push(n); } }
// a node beside the sheet takes part, unmoved, if a street or a stair runs on from it
const now = (n) => (sure[n] ? goal[n] : H[n]), cut = (a, b) => Math.abs(now(a) - now(b)) > 0.8 && !(zone[a] && zone[b]) && !(mend[a] && mend[b] && !sure[a] && !sure[b]) && !((lip[a] || pin[a]) && (lip[b] || pin[b])), part = (n) => sheet[n] || (!built[n] && (paved[n] || pin[n]) && sl[n] < 0.5);
const rows = [], add = (ns, cs, w) => { if (w > 0 && ns.some((n) => id[n] >= 0)) rows.push([ns, cs, w]); }, S = (ns) => { let s = 0; for (const n of ns) s = Math.max(s, sheet[n] ? stiff[n] : 0); return s; }, level = (ns) => ns.every((n) => zone[n]) ? 1 : 0;
for (let j = 1; j < D - 2; j++) for (let i = 1; i < W - 2; i++) {
  const n = j * W + i; if (!part(n)) continue;
  for (const s of [1, W]) if (part(n - s) && part(n + s) && !cut(n - s, n) && !cut(n, n + s)) { const t = [n - s, n, n + s]; add(t, [1, -2, 1], (S(t) / G) ** 4); }
  if (part(n + 1) && part(n + W) && part(n + W + 1) && !cut(n, n + 1) && !cut(n, n + W) && !cut(n + 1, n + W + 1) && !cut(n + W, n + W + 1)) { const t = [n, n + 1, n + W, n + W + 1]; add(t, [1, -1, -1, 1], 2 * (S(t) / G) ** 4); }
  for (const s of [1, W]) if (part(n + s) && !cut(n, n + s)) add([n, n + s], [1, -1], level([n, n + s]) * 24);
}
const M = free.length, x = new Float64Array(M), b = new Float64Array(M), dg = new Float64Array(M), hold2 = Float64Array.from({ length: N }, (_, n) => (sure[n] ? (hand[n] ? 60 : 24) : zone[n] ? 0.2 : lip[n] ? 0.08 : 0.4 + 30 * (1 - Math.max(bad[n], Math.min(1, soft[n] * 1.6))) ** 2)), keep = (n) => hold2[n]; for (let k = 0; k < M; k++) { const n = free[k], v = sure[n] ? goal[n] : H[n]; x[k] = v; b[k] = keep(n) * v; dg[k] = keep(free[k]); }
for (const [ns, cs, w] of rows) for (let a = 0; a < ns.length; a++) { const k = id[ns[a]]; if (k < 0) continue; dg[k] += w * cs[a] * cs[a]; for (let c = 0; c < ns.length; c++) if (id[ns[c]] < 0) b[k] -= w * cs[a] * cs[c] * H[ns[c]]; }
const R4 = rows.length, ri = new Int32Array(R4 * 4).fill(-1), rc = new Float64Array(R4 * 4), rw = new Float64Array(R4), kf = Float64Array.from(free, keep); rows.forEach(([ns, cs, w], r) => { rw[r] = w; ns.forEach((n, a) => { ri[r * 4 + a] = id[n]; rc[r * 4 + a] = id[n] < 0 ? 0 : cs[a]; }); }); for (let k = 0; k < R4 * 4; k++) if (ri[k] < 0) ri[k] = 0;
const mul = (v, o) => { for (let k = 0; k < M; k++) o[k] = kf[k] * v[k]; for (let r = 0, k = 0; r < R4; r++, k += 4) { const s = rw[r] * (rc[k] * v[ri[k]] + rc[k + 1] * v[ri[k + 1]] + rc[k + 2] * v[ri[k + 2]] + rc[k + 3] * v[ri[k + 3]]); o[ri[k]] += rc[k] * s; o[ri[k + 1]] += rc[k + 1] * s; o[ri[k + 2]] += rc[k + 2] * s; o[ri[k + 3]] += rc[k + 3] * s; } };
{ const r = new Float64Array(M), p = new Float64Array(M), q = new Float64Array(M); mul(x, q); let rz = 0; for (let k = 0; k < M; k++) { r[k] = b[k] - q[k]; p[k] = r[k] / dg[k]; rz += r[k] * p[k]; } const r0 = rz; let it = 0; for (; it < 30000 && rz > r0 * 1e-11; it++) { mul(p, q); let pq = 0; for (let k = 0; k < M; k++) pq += p[k] * q[k]; const a = rz / pq; let z2 = 0; for (let k = 0; k < M; k++) { x[k] += a * p[k]; r[k] -= a * q[k]; z2 += (r[k] * r[k]) / dg[k]; } const be = z2 / rz; rz = z2; for (let k = 0; k < M; k++) p[k] = r[k] / dg[k] + be * p[k]; } console.log(`sheet of ${M} points, ${rows.length} ties, settled in ${it} rounds`); }

// ---- everything beside it follows, less and less over a few metres
for (let k = 0; k < M; k++) { d[free[k]] = x[k] - H[free[k]]; most = Math.max(most, Math.abs(d[free[k]])); if (Math.abs(d[free[k]]) > 0.05) moved++; }
{ const still = new Uint8Array(N); for (let n = 0; n < N; n++) still[n] = sheet[n] || (pin[n] && !built[n]) || (paved[n] && !built[n] && sl[n] < 0.5) ? 1 : 0; const near = []; { const by = new Uint8Array(N); for (const n of free) if (Math.abs(d[n]) > 0.01) for (let a = -12; a <= 12; a++) for (let c = -12; c <= 12; c++) { const m = n + a * W + c; if (m > W && m < N - W) by[m] = 1; } for (let n = 0; n < N; n++) if (by[n] && !still[n]) near.push(n); } for (let r = 0; r < 260; r++) for (const n of near) d[n] = (d[n - 1] + d[n + 1] + d[n - W] + d[n + W]) / (4 + (built[n] ? 0.06 : 0.16)); }

// ---- and looked over: a street that came out worse than it went in is left as it was
let worse = 0, more = 0; const sore = []; { const h = Float64Array.from(H, (v, n) => v + d[n]); ways.forEach(([q], w) => { rough(h, q).forEach((v, i) => { const [x, z] = q[i], n = Math.round((z - box.z1) / G) * W + Math.round((x - box.x1) / G); if (v < 0.12 || v < first[w][i] + 0.06 || zone[n] || lip[n]) return; worse++; if (!sore.some((s) => Math.hypot(s[0] - x, s[1] - z) < 20)) sore.push([x, z, v, first[w][i]]); round(x, z, 15, (m) => { if (!zone[m] && !lip[m] && sheet[m] && !sure[m]) { leave[m] = 1; more++; } }); }); }); console.log(`  ${worse} m of street came out worse`); if (!more) { console.log('  still:', sore.map((s) => `${s[0].toFixed(0)},${s[1].toFixed(0)} ${s[3].toFixed(2)}>${s[2].toFixed(2)}`).join('  ')); break; } }
}

// a bank may not come out steeper than it was
{ const grade = (h, n) => Math.max(Math.abs(h[n + 1] - h[n]), Math.abs(h[n + W] - h[n]), Math.abs(h[n - 1] - h[n]), Math.abs(h[n - W] - h[n])) / G, h = Float64Array.from(H, (v, n) => v + d[n]), out = []; for (let j = 1; j < D - 1; j++) for (let i = 1; i < W - 1; i++) { const n = j * W + i; if (built[n] || !d[n]) continue; const a = grade(H, n), b = grade(h, n); if (b > 0.8 && b > a + 0.25 && !out.some((o) => Math.hypot(o[0] - X(i), o[1] - Z(j)) < 8)) out.push([X(i), Z(j), a, b]); } console.log(`steeper banks: ${out.length}  ${out.sort((p, q) => q[3] - p[3]).slice(0, 14).map((o) => `${o[0]},${o[1]} ${o[2].toFixed(1)}>${o[3].toFixed(1)}`).join('  ')}`); }

// ---- a bank that is no longer a bank is paved like what lies round it
let laid = 0; { const steep = (x, z) => { const i = clamp(Math.round((x - box.x1) / G), 0, W - 1), j = clamp(Math.round((z - box.z1) / G), 0, D - 1); return j * W + i; }, was = kind.slice(), seen = new Uint8Array(KW * KD), st = []; const ns = (() => { const s = new Float32Array(N); for (let j = 1; j < D - 1; j++) for (let i = 1; i < W - 1; i++) { const n = j * W + i, h = (m) => H[m] + d[m]; s[n] = Math.hypot(h(n + 1) - h(n - 1), h(n + W) - h(n - W)) / (2 * G); } return soften(s, 1); })();
  for (let n0 = 0; n0 < KW * KD; n0++) { if (seen[n0] || (was[n0] !== 3 && was[n0] !== 4)) continue; const at = (n) => steep(box.x1 + ((n % KW) + 0.5) * K, box.z1 + (((n / KW) | 0) + 0.5) * K); if (!zone[at(n0)]) continue; const cells = [], g0 = []; st.push(n0); seen[n0] = 1; while (st.length) { const n = st.pop(); cells.push(n); g0.push(sl[at(n)]); for (const m of [n - 1, n + 1, n - KW, n + KW]) if (m >= 0 && m < KW * KD && !seen[m] && (was[m] === 3 || was[m] === 4) && zone[at(m)]) { seen[m] = 1; st.push(m); } }
    const mean = g0.reduce((s, v) => s + v, 0) / g0.length, now = cells.reduce((s, n) => s + ns[at(n)], 0) / cells.length; if (now > 0.3 || (mean < 0.3 && cells.length * K * K > 60)) continue;
    for (const n of cells) { let to = -1; for (let r = 1; r < 60 && to < 0; r++) for (let k = -r; k <= r && to < 0; k++) for (const m of [n - r * KW + k, n + r * KW + k, n + k * KW - r, n + k * KW + r]) if (m >= 0 && m < KW * KD && was[m] < 3) { to = m; break; } if (to >= 0) { kind[n] = was[to]; side[n] = side[to]; laid++; } } } }

// ---- beside a road laid by hand, a bank is grass; under it, the road is paved from edge to edge
{ const h = Float64Array.from(H, (v, n) => v + d[n]), ways2 = map.streets.filter((s) => !s[4]), near = (p, x, z) => { let m = 1e9; for (let k = 0; k + 3 < p.length; k += 2) { const ax = p[k] / 20, az = p[k + 1] / 20, dx = p[k + 2] / 20 - ax, dz = p[k + 3] / 20 - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); m = Math.min(m, Math.hypot(ax + dx * t - x, az + dz * t - z)); } return m; }; let turf = 0, stones = 0;
  for (const row of LAID) { const [R, ...c] = row, line = c.flatMap(([x, z]) => [x * 20, z * 20]), xs = c.map((q) => q[0]), zs = c.map((q) => q[1]), x1 = Math.min(...xs) - R - 7, x2 = Math.max(...xs) + R + 7, z1 = Math.min(...zs) - R - 7, z2 = Math.max(...zs) + R + 7, L = ways2.filter(([p]) => p.some((v, k) => k % 2 === 0 && v / 20 > x1 - 40 && v / 20 < x2 + 40 && p[k + 1] / 20 > z1 - 40 && p[k + 1] / 20 < z2 + 40));
    for (let z = z1; z < z2; z += K) for (let x = x1; x < x2; x += K) { const n = cell(x, z), e = near(line, x, z); if (kind[n] > 2) { if (PAVE.has(LAID.indexOf(row)) && kind[n] < 5 && (e < (R > 4 ? 1.7 : R - 0.7) || (x < 366 && z > 252 && e < 5.5 && near([6976, 5230, 7032, 5220, 7300, 5080], x, z) < 6.5))) { kind[n] = R > 4 ? 1 : 0; side[n] = side[cell(372, 292)]; stones++; } continue; } if (e > R + 6) continue; const g = Math.hypot(at(h, x + 1, z) - at(h, x - 1, z), at(h, x, z + 1) - at(h, x, z - 1)) / 2; if (g < 0.5 || L.some(([p, , w10]) => near(p, x, z) < w10 / 20 + 0.3)) continue; kind[n] = 4; turf++; } }
  console.log(`${(turf * K * K) | 0} m² of bank under grass, ${(stones * K * K) | 0} m² of road paved`); }

// ---- where a road laid by hand has a drop beside it, a wall holds it up (the lane at the bottom of one needs none)
map.walls = map.walls.filter((w) => w[3] !== 'laid'); { const h = Float64Array.from(H, (v, n) => v + d[n]), node = (x, z) => Math.round((z - box.z1) / G) * W + Math.round((x - box.x1) / G); let runs = 0, metres = 0; const mine = [];
  const lines = map.streets.filter((s) => !s[4]).map((s) => s[0]), streetsBy = map.streets.filter((s) => !s[4] && s[0].some((v, k) => k % 2 === 0 && LAID.some(([, ...c]) => c.some((q) => Math.hypot(q[0] - v / 20, q[1] - s[0][k + 1] / 20) < 60)))).map((s) => [s[0], s[2] / 20]), off = (p, x, z, y) => { let m = 1e9; for (let k = 0; k + 3 < p.length; k += 2) { const ax = p[k] / 20, az = p[k + 1] / 20, dx = p[k + 2] / 20 - ax, dz = p[k + 3] / 20 - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); const e = Math.hypot(ax + dx * t - x, az + dz * t - z); if (e < m && at(h, ax + dx * t, az + dz * t) > y - 1.5) m = e; } return m; };
  for (const [w, [R, ...c]] of LAID.entries()) for (const side of OPENLY.has(w) ? [] : [-1, 1]) { const pts = []; for (let k = 0; k + 1 < c.length; k++) { const [ax, az] = c[k], [bx, bz] = c[k + 1], L = Math.hypot(bx - ax, bz - az), nx = (-(bz - az) / L) * side, nz = ((bx - ax) / L) * side; for (let t = 0; t < L; t += 1) { const mx = ax + ((bx - ax) * t) / L, mz = az + ((bz - az) * t) / L, x = mx + nx * (R - 0.35), z = mz + nz * (R - 0.35), near = c.reduce((m, q, i) => { if (!i) return m; const a = c[i - 1], dx = q[0] - a[0], dz = q[1] - a[1], u = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1); return Math.min(m, Math.hypot(a[0] + dx * u - x, a[1] + dz * u - z)); }, 1e9);
      const fall = at(h, mx, mz) - Math.min(at(h, x + nx * 1.6, z + nz * 1.6), at(h, x + nx * 2.4, z + nz * 2.4)), ok = fall > 1.1 && near > R - 0.5 && ![0, 0.5, 1].some((e) => built[node(x + nx * e, z + nz * e)]) && !lines.some((p) => { const y = at(h, mx, mz); return off(p, x, z, y) < 1.7 && off(p, mx, mz, y) > 0.4; }); const free = !built[node(x, z)] && !lines.some((p) => { const y = at(h, mx, mz); return off(p, x, z, y) < 1.7 && off(p, mx, mz, y) > 0.4; }); pts.push(free ? [x, z, ok ? 1 : 0, Math.min(...streetsBy.map(([p, half]) => (off(p, mx, mz, -1e9) < 0.4 ? 99 : off(p, x, z, -1e9) - half)))] : null); } }
    for (let i = 0; i < pts.length; i++) if (!pts[i]?.[2]) { let a = i, e = i; while (a >= 0 && !pts[a]?.[2]) a--; while (e < pts.length && !pts[e]?.[2]) e++; if (a >= 0 && e < pts.length && e - a <= 6 && pts.slice(a, e).every((q) => q)) for (let k = a + 1; k < e; k++) pts[k][2] = 1; }
    let run = []; const end = () => { if (run.length > 3) mine.push([run.filter((_, i) => i % 4 === 0 || i === run.length - 1), run[0][3] ? side : 0]); run = []; };
    for (let i = 0; i < pts.length; i++) if (pts[i]) pts[i][3] = pts[i][3] > 0.6; for (let i = 0; i < pts.length;) { if (!pts[i]?.[2]) { i++; continue; } let e = i; while (pts[e]?.[2] && pts[e][3] === pts[i][3]) e++; if (e - i < 9) for (let k = i; k < e; k++) pts[k][3] = false; i = e; }      // it stands out only where there is room below, for a good stretch
    for (const q of pts) { if (!q?.[2]) { end(); continue; } if (run.length && run[0][3] !== q[3]) { const l = run.at(-1); end(); if (!q[3]) run.push([l[0], l[1], 1, false]); } run.push(q); } end(); }
  // two walls that stop within a stride or two of each other are one wall
  for (let a = 0, n = mine.length; a < n; a++) for (let c = a + 1; c < n; c++) for (const u of [mine[a][0][0], mine[a][0].at(-1)]) for (const v of [mine[c][0][0], mine[c][0].at(-1)]) { const l = Math.hypot(u[0] - v[0], u[1] - v[1]); if (l > 0.3 && l < 5) mine.push([[u, v], 0]); }
  for (const [q, out] of mine) { map.walls.push([q.flatMap(([x, z]) => [Math.round(x * 20), Math.round(z * 20)]), 'retaining_wall', 0, 'laid', out]); runs++; for (let k = 1; k < q.length; k++) metres += Math.hypot(q[k][0] - q[k - 1][0], q[k][1] - q[k - 1][1]); console.log(`  wall ${q[0].slice(0, 2).map((v) => v.toFixed(0))} to ${q.at(-1).slice(0, 2).map((v) => v.toFixed(0))}${out ? ' standing out' : ''}`); }
  // and the stone the deck comes to rest on: a parapet on it, except where the deck runs over
  for (const [a, b, bare] of [[-2.5, 2.6, 0], [2.6, 12, 1], [12, 24, 0]]) map.walls.push([[a, b].flatMap((t) => [END.x + END.ux * t - END.uz * END.foot, END.z + END.uz * t + END.ux * END.foot]).map((v) => Math.round(v * 20)), 'abutment', 9.5, 'laid', -1, bare]);
  fs.writeFileSync('public/porto.bin', zlib.gzipSync(JSON.stringify(map), { level: 9 })); console.log(`${runs} walls, ${metres | 0} m`); }

// ---- and written down, with the height of whatever stands there
for (let n = 0; n < N; n++) { d[n] += H[n] - H0[n]; H[n] = H0[n]; } const deck = (x, z) => { const a = x - 278, b = z - 7; return Math.abs(a * 0.9731 - b * 0.2304) < 4.6 && a * 0.2304 + b * 0.9731 < 236; };
for (let n = 0; n < N; n++) buf.writeUInt16LE(Math.max(0, Math.round((H[n] + d[n] + 10) * 100)), n * 2);
{ const [LX, LY, LZ] = map.light, o = LX * LY * LZ * 4, TW = Math.round(box.x2 - box.x1), TD = Math.round(box.z2 - box.z1); for (let j = 0; j < TD; j++) for (let i = 0; i < TW; i++) { const n = Math.min(D - 1, Math.round((j + 0.5) / G)) * W + Math.min(W - 1, Math.round((i + 0.5) / G)); if (d[n] && light[o + j * TW + i] && !deck(box.x1 + i + 0.5, box.z1 + j + 0.5)) light[o + j * TW + i] = clamp(Math.round(light[o + j * TW + i] + d[n] * 1.8), 1, 255); } }
fs.writeFileSync('public/ground.bin', zlib.gzipSync(buf, { level: 9 })); fs.writeFileSync('public/light.bin', zlib.gzipSync(light, { level: 9 }));
console.log(`${(moved * G * G) | 0} m² of street moved, ${most.toFixed(2)} m at most; ${(laid * K * K) | 0} m² of bank paved again`);
