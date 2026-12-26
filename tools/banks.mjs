// The line where paving gives way to the hill.
//   node tools/banks.mjs [ground.bin to start from]        run it after tools/porto.mjs
//
// porto.mjs decides what is too steep to pave from the ground as it is stored, two metres at a
// time, and its line follows every facet like the teeth of a saw. Here the slope is read as the
// smooth thing it stands for, the line is drawn along it, and scraps too small to have been
// anybody's intention go to whatever lies round them. Level ground is left exactly as it was.
import fs from 'node:fs'; import zlib from 'node:zlib';
const from = process.argv[2] || 'public/ground.bin', map = JSON.parse(zlib.gunzipSync(fs.readFileSync('public/porto.bin'))), buf = zlib.gunzipSync(fs.readFileSync(from));
const [W, D, G] = map.grid, [FW, FD, F] = map.kinds, box = map.box, N = W * D, M = FW * FD, kind = buf.subarray(N * 3, N * 3 + M), side = buf.subarray(N * 3 + M, N * 3 + M * 2), was = Uint8Array.from(kind);
const px = (i) => box.x1 + (i + 0.5) * F, pz = (j) => box.z1 + (j + 0.5) * F, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---- how steep it is, without the facets
let H = new Float32Array(N); for (let n = 0; n < N; n++) H[n] = buf.readUInt16LE(n * 2) / 100 - 10;
const soften = (a, w, d) => { const t = new Float32Array(a.length), o = new Float32Array(a.length); for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { const n = j * w + i; t[n] = (a[n - (i > 0 ? 1 : 0)] + 2 * a[n] + a[n + (i < w - 1 ? 1 : 0)]) / 4; } for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { const n = j * w + i; o[n] = (t[n - (j > 0 ? w : 0)] + 2 * t[n] + t[n + (j < d - 1 ? w : 0)]) / 4; } return o; };
const S0 = new Float32Array(N); { const h = soften(H, W, D); for (let j = 1; j < D - 1; j++) for (let i = 1; i < W - 1; i++) { const n = j * W + i; S0[n] = Math.hypot(h[n + 1] - h[n - 1], h[n + W] - h[n - W]) / (2 * G); } }
const SG = soften(S0, W, D), slope = new Float32Array(M);
for (let j = 0; j < FD; j++) for (let i = 0; i < FW; i++) { const u = clamp((px(i) - box.x1) / G, 0, W - 1.001), v = clamp((pz(j) - box.z1) / G, 0, D - 1.001), a = u | 0, b = v | 0, p = u - a, q = v - b, n = b * W + a, s = (t) => t * t * (3 - 2 * t), P = s(p), Q = s(q); slope[j * FW + i] = (SG[n] * (1 - P) + SG[n + 1] * P) * (1 - Q) + (SG[n + W] * (1 - P) + SG[n + W + 1] * P) * Q; }

// ---- the ways people walk: these keep their paving while a foot can hold on it
const way = new Uint8Array(M), stair = new Uint8Array(M);
for (const [p, type, w10, , up] of map.streets) { if (up) continue; const st = type === 'steps', r = st ? w10 / 20 + 0.1 : Math.max(0.8, w10 / 20 - 0.3); for (let k = 0; k + 3 < p.length; k += 2) { const ax = p[k] / 20, az = p[k + 1] / 20, ux = p[k + 2] / 20 - ax, uz = p[k + 3] / 20 - az, L = ux * ux + uz * uz || 1; for (let j = Math.max(0, Math.floor((Math.min(az, az + uz) - r - box.z1) / F)); j <= Math.min(FD - 1, (Math.max(az, az + uz) + r - box.z1) / F); j++) for (let i = Math.max(0, Math.floor((Math.min(ax, ax + ux) - r - box.x1) / F)); i <= Math.min(FW - 1, (Math.max(ax, ax + ux) + r - box.x1) / F); i++) { const x = px(i) - ax, z = pz(j) - az, t = clamp((x * ux + z * uz) / L, 0, 1); if (Math.hypot(x - ux * t, z - uz * t) <= r) (st ? stair : way)[j * FW + i] = 1; } } }

// ---- only the hillside is touched: ground that is steep, or close to it
let hill = new Uint8Array(M); { const R = 5, t = new Uint8Array(M); for (let n = 0; n < M; n++) hill[n] = slope[n] > 0.3 && kind[n] !== 5 ? 1 : 0; for (let j = 0; j < FD; j++) { let last = -99; for (let i = 0; i < FW + R; i++) { if (i < FW && hill[j * FW + i]) last = i; if (i - R >= 0 && i - last <= 2 * R) t[j * FW + i - R] = 1; } } hill = new Uint8Array(M); for (let i = 0; i < FW; i++) { let last = -99; for (let j = 0; j < FD + R; j++) { if (j < FD && t[j * FW + i]) last = j; if (j - R >= 0 && j - last <= 2 * R) hill[(j - R) * FW + i] = 1; } } for (let n = 0; n < M; n++) if (kind[n] === 5) hill[n] = 0; }

let paved = new Float32Array(M); for (let n = 0; n < M; n++) paved[n] = kind[n] < 3 ? 1 : 0;
const steep = (n) => (way[n] ? 0.8 : 0.5), hold = (n) => (way[n] && slope[n] < 0.62 ? 1 : stair[n] && slope[n] < 0.5 ? 1 : -1);
for (let n = 0; n < M; n++) if (hill[n]) { if (paved[n] && slope[n] > steep(n)) paved[n] = 0; if (hold(n) === 1) paved[n] = 1; }

// ---- the line itself: let it pull straight, like a string laid along the bank
const relax = (rounds) => { for (let it = 0; it < rounds; it++) { let a = paved; for (let k = 0; k < 4; k++) a = soften(a, FW, FD); const o = paved.slice(); for (let n = 0; n < M; n++) if (hill[n]) { o[n] = a[n] > 0.5 ? 1 : 0; if (hold(n) === 1) o[n] = 1; else if (o[n] && slope[n] > 0.8) o[n] = 0; } paved = o; } };
// scraps go to what surrounds them
const scraps = (least) => { const seen = new Uint8Array(M), st = []; let gone = 0; for (let n0 = 0; n0 < M; n0++) { if (seen[n0] || !hill[n0]) continue; const v = paved[n0], cells = []; let rim = 0, keep = false, sum = 0; st.push(n0); seen[n0] = 1; while (st.length) { const n = st.pop(); cells.push(n); sum += slope[n]; if (v && hold(n) === 1) keep = true; const i = n % FW; for (const m of [i ? n - 1 : -1, i < FW - 1 ? n + 1 : -1, n - FW, n + FW]) { if (m < 0 || m >= M || seen[m]) continue; if (paved[m] === v) { if (cells.length + st.length > 4000) { keep = true; continue; } seen[m] = 1; st.push(m); } else if (kind[m] !== 5) rim++; } }
    if (keep || !rim || cells.length * F * F >= least || (!v && sum / cells.length > 0.58)) continue; for (const n of cells) if (hill[n]) paved[n] = 1 - v; gone++; } return gone; };
relax(2); const g1 = scraps(36); relax(3); const g2 = scraps(36); relax(1);

// ---- what each square is now
{ const near = (n, ok, d) => { for (let r = 1; r < 26; r++) { const c = new Uint16Array(6); let any = 0; for (let k = -r; k <= r; k++) for (const m of [n - r * FW + k, n + r * FW + k, n + k * FW - r, n + k * FW + r]) if (m >= 0 && m < M && ok(was[m])) { c[was[m]]++; any++; } if (any) { let b = 0; for (let k = 1; k < 6; k++) if (c[k] > c[b]) b = k; return b; } } return d; };
  for (let n = 0; n < M; n++) { if (!hill[n]) continue; if (paved[n] && was[n] > 2) kind[n] = near(n, (k) => k < 3, 1); else if (!paved[n] && was[n] < 3) kind[n] = slope[n] > 0.72 ? 3 : 4; }
  // grass holds to about forty degrees, and gives out along a line as smooth as the other
  let turf = new Float32Array(M); for (let n = 0; n < M; n++) turf[n] = kind[n] === 4 ? 1 : 0; let a = turf; for (let k = 0; k < 6; k++) a = soften(a, FW, FD); const un = new Float32Array(M); for (let n = 0; n < M; n++) un[n] = kind[n] === 3 || kind[n] === 4 ? 1 : 0; let b = un; for (let k = 0; k < 6; k++) b = soften(b, FW, FD);
  for (let n = 0; n < M; n++) if (hill[n] && un[n]) kind[n] = a[n] > b[n] * 0.5 ? 4 : 3; }

// ---- and the kerb, wherever the paving beside it changed (as in porto.mjs)
let changed = 0; { const by = new Uint8Array(M), R = 5; for (let n = 0; n < M; n++) if (kind[n] !== was[n]) { changed++; if ((kind[n] < 3) === (was[n] < 3)) continue; const i = n % FW, j = (n / FW) | 0; for (let a = Math.max(0, j - R); a <= Math.min(FD - 1, j + R); a++) by.fill(1, a * FW + Math.max(0, i - R), a * FW + Math.min(FW - 1, i + R) + 1); }
  let num = new Float32Array(M), den = new Float32Array(M); for (let n = 0; n < M; n++) if (kind[n] < 3) { den[n] = 1; num[n] = kind[n] === 1 ? 1 : 0; }
  const five = (a) => { const b = new Float32Array(M), c = new Float32Array(M); for (let j = 0; j < FD; j++) for (let i = 2; i < FW - 2; i++) { const n = j * FW + i; b[n] = a[n - 2] + a[n - 1] + a[n] + a[n + 1] + a[n + 2]; } for (let j = 2; j < FD - 2; j++) for (let i = 0; i < FW; i++) { const n = j * FW + i; c[n] = b[n - 2 * FW] + b[n - FW] + b[n] + b[n + FW] + b[n + 2 * FW]; } return c; };
  num = five(five(num)); den = five(five(den)); const src = kind.slice();
  for (let n = 0; n < M; n++) { if (!by[n]) continue; side[n] = den[n] > 0.01 ? Math.round(clamp(num[n] / den[n], 0, 1) * 255) : 0; if (kind[n] > 2) continue; if (side[n] > 127) kind[n] = 1; else if (kind[n] === 1) { let c0 = 0, c2 = 0; for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { const k = src[n + a * FW + b]; if (k === 0) c0++; else if (k === 2) c2++; } kind[n] = c2 > c0 ? 2 : 0; } } }

let up = 0, down = 0; for (let n = 0; n < M; n++) { if (was[n] < 3 && kind[n] > 2) down++; if (was[n] > 2 && kind[n] < 3) up++; }
fs.writeFileSync('public/ground.bin', zlib.gzipSync(buf, { level: 9 })); console.log(`scraps gone ${g1 + g2}, paving given to the hill ${(down * F * F) | 0} m², hill given to paving ${(up * F * F) | 0} m², squares changed ${(changed * F * F) | 0} m²`);
