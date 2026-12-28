// CINZA — where the sun gets to, over the whole city.
//
//   node tools/shade.mjs          (after tools/lanes.mjs, before tools/bounce.mjs; two seconds)
//
// Over each square metre: how high the shade reaches. Walk away from the sun and carry the height of the last thing
// it met, falling as it goes. A house does not stand in its own light, though: over a roof is written the shade that
// falls on it from everything else, or every roof in the distance would be half dark, and the wide ones all of it.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { building, separate } from '../src/city/shape.js';

const un = (f) => { const b = zlib.gunzipSync(fs.readFileSync(`public/${f}`)); return new Uint8Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const raw = JSON.parse(new TextDecoder().decode(un('porto.bin'))), box = raw.box, [W, D, G] = raw.grid, [LX, LY, LZ] = raw.light, light = un('light.bin'), o = LX * LY * LZ * 4, TW = Math.round(box.x2 - box.x1), TD = Math.round(box.z2 - box.z1);
const h = new Uint16Array(un('ground.bin').buffer, 0, W * D), top = Float32Array.from(light.subarray(o, o + TW * TD), (v) => v / 1.8 - 2);
const land = { at(x, z) { const u = Math.max(0, Math.min(W - 1.001, (x - box.x1) / G)), v = Math.max(0, Math.min(D - 1.001, (z - box.z1) / G)), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, n = j * W + i, H = (k) => h[k] / 100 - 10; return (H(n) * (1 - f) + H(n + 1) * f) * (1 - g) + (H(n + W) * (1 - f) + H(n + W + 1) * f) * g; } };

// whose roof is over each square metre, and how high it is there: it climbs from the eaves
const own = new Uint16Array(TW * TD), map = separate(raw), cast = top.slice();
map.buildings.forEach((q, k) => {
  const b = building(q, k, land), p = b.p, n = p.length; if (b.ruin) return; const xs = p.map((v) => v[0]), zs = p.map((v) => v[1]), eaves = b.y + b.H, flat = b.area > 1100;
  for (let j = Math.max(0, Math.floor(Math.min(...zs) - box.z1)); j <= Math.min(TD - 1, Math.max(...zs) - box.z1); j++) for (let i = Math.max(0, Math.floor(Math.min(...xs) - box.x1)); i <= Math.min(TW - 1, Math.max(...xs) - box.x1); i++) {
    const x = box.x1 + i + 0.5, z = box.z1 + j + 0.5; let is = false, near = 1e9;
    for (let a = 0, c = n - 1; a < n; c = a++) { const A = p[a], C = p[c], u = C[0] - A[0], v = C[1] - A[1]; if (A[1] > z !== C[1] > z && x < (u * (z - A[1])) / v + A[0]) is = !is; const t = Math.max(0, Math.min(1, ((x - A[0]) * u + (z - A[1]) * v) / (u * u + v * v || 1))); near = Math.min(near, Math.hypot(A[0] + u * t - x, A[1] + v * t - z)); }
    if (!is) continue; const m = j * TW + i; own[m] = k + 1; cast[m] = Math.max(eaves + Math.min(flat ? 1.1 : 2.4, near * 0.46), top[m] > eaves + 4 ? top[m] : -1e3);
  }
});

const SX = -160, SY = 76, SZ = 95, SL = Math.hypot(SX, SZ), ux = SX / SL, uz = SZ / SL, fall = SY / SL, st = 1 / Math.max(Math.abs(ux), Math.abs(uz)), all = new Float32Array(TW * TD).fill(-10), else_ = new Float32Array(TW * TD).fill(-10);
for (let j = TD - 1; j >= 0; j--) for (let i = 0; i < TW; i++) {
  const x = i + ux * st, z = j + uz * st, i0 = Math.floor(x + 1e-6), j0 = Math.floor(z + 1e-6), f = z - j0, n = j * TW + i; if (i0 < 0 || j0 < 0 || i0 >= TW || j0 >= TD) continue;
  const a = j0 * TW + i0, b = Math.min(TD - 1, j0 + 1) * TW + i0, up = (k) => Math.max(cast[k], all[k]), mine = (k) => (own[n] && own[k] === own[n] ? else_[k] : up(k));
  all[n] = up(a) * (1 - f) + up(b) * f - fall * st; else_[n] = mine(a) * (1 - f) + mine(b) * f - fall * st;
}
let dark = 0, was = 0, roofs = 0; for (let n = 0; n < TW * TD; n++) { const s = own[n] ? else_[n] : all[n], v = Math.max(0, Math.min(255, Math.round((s + 2) * 1.8))); if (own[n]) { roofs++; if (s > cast[n] - 0.2) dark++; if (light[o + TW * TD + n] / 1.8 - 2 > cast[n] - 0.2) was++; } light[o + TW * TD + n] = v; }
console.log(`roofs out of the sun: ${((was / roofs) * 100).toFixed(1)}% before, ${((dark / roofs) * 100).toFixed(1)}% now, of ${roofs} m2`);
fs.writeFileSync('public/light.bin', zlib.gzipSync(light, { level: 9 }));
