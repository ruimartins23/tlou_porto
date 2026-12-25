// The ground itself, read straight from the files the game loads: no browser, a second or two.
//   node artifacts/groundcheck.mjs [folder with public/ in it]
// 1. a flight of stairs has treads you could stand on, not slabs the length of a car
// 2. nothing paved is steeper than a street can be, or its cobbles are stretched down a bank
// 3. the two sides of a street are level with each other
// 4. a pavement is level with the street it runs beside
import fs from 'node:fs'; import zlib from 'node:zlib';
const root = process.argv[2] || '.', gun = (f) => zlib.gunzipSync(fs.readFileSync(`${root}/public/${f}`));
const M = JSON.parse(gun('porto.bin')), b = gun('ground.bin'), [W, D, G] = M.grid, [KW, KD, K] = M.kinds, box = M.box, N = W * D;
const H = new Float32Array(N), kinds = b.subarray(N * 3, N * 3 + KW * KD); for (let i = 0; i < N; i++) H[i] = b.readUInt16LE(i * 2) / 100 - 10;
const at = (x, z) => { const i = Math.max(0, Math.min(W - 1.001, (x - box.x1) / G)), j = Math.max(0, Math.min(D - 1.001, (z - box.z1) / G)), a = Math.floor(i), c = Math.floor(j), u = i - a, v = j - c, n = c * W + a; return (H[n] * (1 - u) + H[n + 1] * u) * (1 - v) + (H[n + W] * (1 - u) + H[n + W + 1] * u) * v; };
const kindAt = (x, z) => { const i = Math.floor((x - box.x1) / K), j = Math.floor((z - box.z1) / K); return i < 0 || j < 0 || i >= KW || j >= KD ? 3 : kinds[j * KW + i]; };
const rows = [], ok = (v, n, note) => rows.push([v, n, note]), where = (q) => q.slice(0, 5).map(([v, x, z]) => `${v.toFixed(2)} at ${x.toFixed(0)},${z.toFixed(0)}`).join('; ');

// 1. the same sum build.js does
const treads = []; let flights = 0;
for (const s of M.streets) if (s[1] === 'steps' && !s[4] && s[6]) for (let k = 0; k + 3 < s[0].length; k += 2) {
  const [x1, z1, x2, z2] = s[0].slice(k, k + 4).map((v) => v / 20), L = Math.hypot(x2 - x1, z2 - z1), r = Math.abs(at(x1, z1) - at(x2, z2)), t = L / Math.max(1, Math.round(r / 0.165));
  if (L < 0.4 || r < 0.15 || t > 0.8) continue; flights++; if (t < 0.12) treads.push([t, x1, z1]);
}
const rule = fs.readFileSync(`${root}/src/city/build.js`, 'utf8').match(/L \/ n > ([\d.]+)\) return/);
ok(rule && +rule[1] <= 0.9, 'no stair has treads longer than a stride', `${flights} flights, limit ${rule ? rule[1] : 'missing from build.js'} m`);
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

for (const [v, n, note] of rows) console.log(v ? 'PASS ' : 'FAIL ', n.padEnd(44), note); const good = rows.filter((r) => r[0]).length;
console.log(`\n${good}/${rows.length} ground checks passed`); process.exit(good === rows.length ? 0 : 1);
